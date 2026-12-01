import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { NextFunction, Request, Response } from 'express';
import { AuditEvent, MissionStatus, UserRole } from '../types/resq';

const ALLOWED_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.tif',
  '.tiff',
  '.mp4',
  '.webm',
]);

const ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/tiff',
  'video/mp4',
  'video/webm',
]);

export const UPLOAD_CONFINEMENT_DIR = path.resolve('/tmp/resq-uploads');

export interface AuthSession {
  token: string;
  actor: string;
  role: UserRole;
  issuedAt: number;
  expiresAt: number;
}

const activeSessions = new Map<string, AuthSession>();
let claimedAdminHash: string | null = null;
let claimedAdminSalt: string | null = null;

function hashPasscode(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 32).toString('hex');
}

export function isAdminPasscodeConfigured(): boolean {
  return Boolean((process.env.RESQ_ADMIN_PASSCODE && process.env.RESQ_ADMIN_PASSCODE.trim().length >= 4) || claimedAdminHash);
}

export function claimInitialAdminPasscode(passcode: string): { ok: boolean; error?: string } {
  if (isAdminPasscodeConfigured()) {
    return { ok: false, error: 'Commander passcode has already been configured.' };
  }
  const clean = passcode.trim();
  if (clean.length < 6) {
    return { ok: false, error: 'Passcode must be at least 6 characters.' };
  }
  const salt = crypto.randomBytes(16).toString('hex');
  claimedAdminSalt = salt;
  claimedAdminHash = hashPasscode(clean, salt);
  return { ok: true };
}

export function verifyCommanderPasscode(passcode: string): boolean {
  const envPass = process.env.RESQ_ADMIN_PASSCODE?.trim();
  if (envPass && envPass.length >= 4) {
    const a = Buffer.from(passcode);
    const b = Buffer.from(envPass);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
  if (claimedAdminHash && claimedAdminSalt) {
    const candidate = hashPasscode(passcode, claimedAdminSalt);
    const a = Buffer.from(candidate, 'hex');
    const b = Buffer.from(claimedAdminHash, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
  return false;
}

export function issueSessionToken(actor: string, role: UserRole): AuthSession {
  const token = crypto.randomBytes(24).toString('hex');
  const now = Date.now();
  const session: AuthSession = {
    token,
    actor: actor.trim().slice(0, 64) || 'Operator',
    role,
    issuedAt: now,
    expiresAt: now + 1000 * 60 * 60 * 8, // 8 hours
  };
  activeSessions.set(token, session);
  return session;
}

export function resolveBearerSession(authHeader?: string): AuthSession | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const session = activeSessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    activeSessions.delete(token);
    return null;
  }
  return session;
}

/**
 * Validates file signature (magic bytes), extension, MIME type, and size bounds
 * to block disguised scripts, HTML payloads, or oversized files.
 */
export function validateUploadedFileBuffer(
  originalName: string,
  mimeType: string,
  buffer: Buffer,
  maxBytes: number
): { valid: boolean; reason?: string; safeExtension?: string } {
  if (!buffer || buffer.length === 0) {
    return { valid: false, reason: 'Empty file upload rejected.' };
  }
  if (buffer.length > maxBytes) {
    return {
      valid: false,
      reason: `File exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`,
    };
  }

  const baseName = path.basename(originalName);
  if (originalName.includes('..') || originalName.includes('/') || originalName.includes('\\')) {
    if (baseName !== originalName) {
      return { valid: false, reason: 'Path traversal characters detected in filename.' };
    }
  }

  const ext = path.extname(baseName).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return { valid: false, reason: `Unsupported file extension "${ext || 'none'}". Allowed: JPG, PNG, WebP, GeoTIFF, MP4, WebM.` };
  }
  if (!ALLOWED_MIMES.has(mimeType)) {
    return { valid: false, reason: `Unsupported MIME type "${mimeType}".` };
  }

  // Verify magic bytes for binary authenticity
  const h = buffer.subarray(0, 12);
  const isJpeg = h.length >= 3 && h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff;
  const isPng =
    h.length >= 8 &&
    h[0] === 0x89 &&
    h[1] === 0x50 &&
    h[2] === 0x4e &&
    h[3] === 0x47;
  const isWebp =
    h.length >= 12 &&
    h.subarray(0, 4).toString('ascii') === 'RIFF' &&
    h.subarray(8, 12).toString('ascii') === 'WEBP';
  const isTiff =
    h.length >= 4 &&
    ((h[0] === 0x49 && h[1] === 0x49 && h[2] === 0x2a && h[3] === 0x00) ||
      (h[0] === 0x4d && h[1] === 0x4d && h[2] === 0x00 && h[3] === 0x2a));
  const isMp4 = h.length >= 8 && h.subarray(4, 8).toString('ascii') === 'ftyp';
  const isWebm =
    h.length >= 4 &&
    h[0] === 0x1a &&
    h[1] === 0x45 &&
    h[2] === 0xdf &&
    h[3] === 0xa3;

  const signatureValid =
    (mimeType === 'image/jpeg' && isJpeg) ||
    (mimeType === 'image/png' && isPng) ||
    (mimeType === 'image/webp' && isWebp) ||
    (mimeType === 'image/tiff' && isTiff) ||
    (mimeType === 'video/mp4' && isMp4) ||
    (mimeType === 'video/webm' && isWebm);

  if (!signatureValid) {
    return {
      valid: false,
      reason: 'File header magic bytes do not match declared media type; potential spoofed upload blocked.',
    };
  }

  return { valid: true, safeExtension: ext };
}

/**
 * Resolves a safe confined path inside UPLOAD_CONFINEMENT_DIR preventing path traversal.
 */
export function resolveConfinedUploadPath(filename: string, baseDir = UPLOAD_CONFINEMENT_DIR): string {
  const safeBase = path.resolve(baseDir);
  const resolved = path.resolve(safeBase, filename);
  if (!resolved.startsWith(safeBase + path.sep)) {
    throw new Error('Path traversal attempt blocked.');
  }
  return resolved;
}

export function persistIsolatedUpload(buffer: Buffer, extension: string): string {
  fs.mkdirSync(UPLOAD_CONFINEMENT_DIR, { recursive: true, mode: 0o700 });
  const safeFile = `${crypto.randomUUID()}${extension}`;
  const fullPath = resolveConfinedUploadPath(safeFile, UPLOAD_CONFINEMENT_DIR);
  fs.writeFileSync(fullPath, buffer, { mode: 0o600 });
  return fullPath;
}

/**
 * Valid mission status transition matrix ensuring human approval precedes active dispatch/completion.
 */
const ALLOWED_TRANSITIONS: Record<MissionStatus, MissionStatus[]> = {
  Identified: ['Awaiting verification', 'Prioritized', 'Approved'],
  'Awaiting verification': ['Prioritized', 'Approved', 'Reassessment required'],
  Prioritized: ['Approved', 'Awaiting verification', 'Reassessment required'],
  Approved: ['Assigned', 'In progress', 'Reassessment required'],
  Assigned: ['In progress', 'Completed', 'Reassessment required'],
  'In progress': ['Completed', 'Reassessment required'],
  Completed: ['Reassessment required'],
  'Reassessment required': ['Prioritized', 'Approved', 'Awaiting verification'],
};

export function isValidMissionTransition(from: MissionStatus, to: MissionStatus): boolean {
  if (from === to) return true;
  return (ALLOWED_TRANSITIONS[from] ?? []).includes(to);
}

/**
 * Simple in-memory sliding-window rate limiter middleware.
 */
export function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip || req.socket.remoteAddress || 'local';
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({
        error: 'Rate limit exceeded. Please wait briefly before repeating this operation.',
      });
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

export function createAuditEvent(
  actor: string,
  role: UserRole | 'System',
  action: string,
  entityId: string,
  details: string,
  severity: AuditEvent['severity'] = 'info'
): AuditEvent {
  return {
    id: `AUD-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
    timestamp: new Date().toISOString(),
    actor,
    role,
    action,
    entityId,
    details,
    severity,
  };
}
