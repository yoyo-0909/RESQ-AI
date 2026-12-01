import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  buildDetectionsCsvExport,
  buildGeoJsonExport,
  buildMissionReportExport,
} from './src/lib/exports';
import { projectPixelToWgs84 } from './src/lib/georeferencing';
import { runWhatIfSimulation } from './src/lib/simulator';
import {
  analyzeUploadedImageWithGemini,
  generateCommanderBriefWithGemini,
} from './src/server/geminiService';
import {
  claimInitialAdminPasscode,
  createRateLimiter,
  isAdminPasscodeConfigured,
  issueSessionToken,
  persistIsolatedUpload,
  resolveBearerSession,
  validateUploadedFileBuffer,
  verifyCommanderPasscode,
} from './src/server/security';
import { resqStore } from './src/server/stateStore';
import {
  FieldReportType,
  MissionStatus,
  ObjectDetectionRecord,
  OperatingMode,
  RosWeights,
  UserRole,
  WhatIfScenarioInput,
} from './src/types/resq';

const PORT = 3000;
const MAX_UPLOAD_MB = Math.max(1, Math.min(50, Number(process.env.RESQ_UPLOAD_MAX_MB) || 25));
const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
});

interface AuthedRequest extends Request {
  resqSession?: { actor: string; role: UserRole };
}

function attachSession(req: AuthedRequest, _res: Response, next: NextFunction) {
  const session = resolveBearerSession(req.headers.authorization);
  if (session) {
    req.resqSession = { actor: session.actor, role: session.role };
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.resqSession) {
    resqStore.recordSecurityEvent(
      'Anonymous',
      'System',
      'UNAUTHORIZED_API_ACCESS',
      req.path,
      `Blocked unauthenticated request to ${req.method} ${req.path}.`
    );
    res.status(401).json({ error: 'Authentication required. Acquire an operator session token first.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  // Measure real API latency for the Engineering & AI Quality Centre
  app.use('/api', (req, res, next) => {
    const start = performance.now();
    res.on('finish', () => {
      resqStore.recordApiDuration(Number((performance.now() - start).toFixed(2)));
    });
    next();
  });

  // Strict non-wildcard CORS boundary
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    const host = req.headers.host;
    if (origin && host && (origin.includes(host) || origin.startsWith('http://localhost:'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use('/api', attachSession);

  const mutationLimiter = createRateLimiter(120, 60_000);
  const aiLimiter = createRateLimiter(20, 60_000);

  // Health probe
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'RESQ AI Disaster Intelligence Engine',
      timestamp: new Date().toISOString(),
    });
  });

  // First-run Commander passcode setup (when RESQ_ADMIN_PASSCODE is unset)
  app.post('/api/auth/bootstrap-admin', mutationLimiter, (req, res) => {
    const passcode = String(req.body?.passcode ?? '');
    const result = claimInitialAdminPasscode(passcode);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const session = issueSessionToken('Commander (Authorized)', 'Commander');
    resqStore.recordSecurityEvent(
      session.actor,
      'Commander',
      'ADMIN_PASSCODE_CLAIMED',
      'AUTH',
      'Initial Commander authorization passcode configured securely with scrypt.'
    );
    res.json({
      token: session.token,
      actor: session.actor,
      role: session.role,
      adminPasscodeConfigured: true,
    });
  });

  // Operator session authentication (RBAC)
  app.post('/api/auth/session', mutationLimiter, (req, res) => {
    const requestedRole = (req.body?.role as UserRole) || 'Commander';
    const actor = String(req.body?.actor ?? '').trim() || `Demo ${requestedRole}`;
    const passcode = String(req.body?.passcode ?? '');

    const validRoles: UserRole[] = ['Commander', 'Analyst', 'Field Operator'];
    if (!validRoles.includes(requestedRole)) {
      res.status(400).json({ error: 'Invalid role specified.' });
      return;
    }

    // If a Commander passcode is configured, verify it before issuing Commander privileges
    if (requestedRole === 'Commander' && isAdminPasscodeConfigured()) {
      if (!passcode || !verifyCommanderPasscode(passcode)) {
        resqStore.recordSecurityEvent(
          actor,
          'System',
          'COMMANDER_AUTH_FAILED',
          'AUTH',
          'Invalid Commander passcode provided during role elevation.'
        );
        res.status(403).json({
          error: 'Valid Commander passcode required to activate Commander role.',
          requiresPasscode: true,
        });
        return;
      }
    }

    const session = issueSessionToken(actor, requestedRole);
    res.json({
      token: session.token,
      actor: session.actor,
      role: session.role,
      adminPasscodeConfigured: isAdminPasscodeConfigured(),
    });
  });

  // Read full live operational state
  app.get('/api/state', (req: AuthedRequest, res) => {
    if (req.query.tick === '1') {
      resqStore.advanceSimulatedGnss();
    }
    const role = req.resqSession?.role ?? 'Commander';
    res.json(resqStore.getSnapshot(role));
  });

  // Switch mode, reset scenario, or advance demo step
  app.post('/api/mode', requireAuth, mutationLimiter, (req: AuthedRequest, res) => {
    const session = req.resqSession!;
    const { operatingMode, reset, demoStep, gnssPaused } = req.body ?? {};
    if (reset === true) {
      resqStore.resetScenario(session.actor);
    }
    if (operatingMode === 'SIMULATED_DISASTER' || operatingMode === 'REAL_DATA') {
      resqStore.setOperatingMode(operatingMode as OperatingMode, session.actor, session.role);
    }
    if (typeof demoStep === 'number') {
      resqStore.setDemoStep(demoStep);
    }
    if (typeof gnssPaused === 'boolean') {
      resqStore.advanceSimulatedGnss(gnssPaused);
    }
    res.json(resqStore.getSnapshot(session.role));
  });

  // Update dynamic ROS formula weights
  app.post('/api/ros/weights', requireAuth, mutationLimiter, (req: AuthedRequest, res) => {
    const session = req.resqSession!;
    const weights = req.body?.weights as RosWeights | undefined;
    if (!weights || typeof weights.humanImpact !== 'number') {
      res.status(400).json({ error: 'Valid numeric ROS weights object required.' });
      return;
    }
    resqStore.updateRosWeights(weights, session.actor, session.role);
    res.json(resqStore.getSnapshot(session.role));
  });

  // Isolated What-If Disaster Simulator (never alters genuine live records)
  app.post('/api/simulate', mutationLimiter, (req: AuthedRequest, res) => {
    const body = req.body as Partial<WhatIfScenarioInput> | undefined;
    const scenario: WhatIfScenarioInput = {
      waterLevelDeltaM: Math.max(0, Math.min(2.5, Number(body?.waterLevelDeltaM) || 0)),
      kaveriBridgeBlocked: Boolean(body?.kaveriBridgeBlocked),
      hospitalPowerOutage: Boolean(body?.hospitalPowerOutage),
      boatOneUnavailable: Boolean(body?.boatOneUnavailable),
      newStrandedGroupCount: Math.max(0, Math.min(80, Math.round(Number(body?.newStrandedGroupCount) || 0))),
      northernRoadCleared: Boolean(body?.northernRoadCleared),
      mainShelterFull: Boolean(body?.mainShelterFull),
    };
    const liveSnap = resqStore.getSnapshot(req.resqSession?.role ?? 'Commander');
    const comparison = runWhatIfSimulation(liveSnap, scenario);
    res.json(comparison);
  });

  // Submit Live Ground Truth Field Report (recalculates live operational state)
  app.post('/api/field-reports', requireAuth, mutationLimiter, (req: AuthedRequest, res) => {
    const session = req.resqSession!;
    const { reporterName, locationId, reportType, details, peopleCount, latitude, longitude, syncedFromOffline } =
      req.body ?? {};
    const result = resqStore.submitFieldReport({
      reporterName: String(reporterName || session.actor),
      role: session.role,
      locationId: String(locationId || ''),
      reportType: reportType as FieldReportType,
      details: String(details || ''),
      peopleCount: peopleCount !== undefined && peopleCount !== '' ? Number(peopleCount) : undefined,
      latitude: typeof latitude === 'number' ? latitude : undefined,
      longitude: typeof longitude === 'number' ? longitude : undefined,
      syncedFromOffline: Boolean(syncedFromOffline),
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({
      report: result.report,
      state: resqStore.getSnapshot(session.role),
    });
  });

  // Human-in-the-loop Mission Status Transition (RBAC + valid transition check)
  app.post('/api/missions/:id/transition', requireAuth, mutationLimiter, (req: AuthedRequest, res) => {
    const session = req.resqSession!;
    const targetStatus = req.body?.status as MissionStatus;
    const note = String(req.body?.note ?? '');
    const result = resqStore.transitionMissionStatus(
      req.params.id,
      targetStatus,
      session.actor,
      session.role,
      note
    );
    if (!result.ok) {
      const code = result.error?.includes('Commander') ? 403 : 400;
      res.status(code).json({ error: result.error });
      return;
    }
    res.json({
      mission: result.mission,
      state: resqStore.getSnapshot(session.role),
    });
  });

  // Live NavIC / Multi-GNSS Telemetry Ingestion or Simulated Mode Switch
  app.post('/api/gnss/ingest', requireAuth, mutationLimiter, (req: AuthedRequest, res) => {
    const session = req.resqSession!;
    const result = resqStore.ingestLiveGnssTelemetry(req.body ?? {}, session.actor, session.role);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({
      telemetry: result.telemetry,
      state: resqStore.getSnapshot(session.role),
    });
  });

  // Secure Satellite/UAV File Upload + Georeferenced Analysis
  app.post(
    '/api/uploads/analyze',
    requireAuth,
    mutationLimiter,
    upload.single('file'),
    async (req: AuthedRequest, res: Response) => {
      const session = req.resqSession!;
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No media file attached.' });
        return;
      }

      const validation = validateUploadedFileBuffer(
        file.originalname,
        file.mimetype,
        file.buffer,
        MAX_UPLOAD_BYTES
      );
      if (!validation.valid) {
        resqStore.recordSecurityEvent(
          session.actor,
          session.role,
          'INVALID_UPLOAD_BLOCKED',
          file.originalname.slice(0, 64),
          validation.reason || 'File validation failed.'
        );
        res.status(400).json({ error: validation.reason });
        return;
      }

      const category = (req.body?.category as 'satellite_pre' | 'satellite_post' | 'uav_image' | 'uav_video' | 'field_photo') || 'uav_image';
      const useGemini = String(req.body?.useGemini ?? 'false') === 'true';
      const locationId = String(req.body?.locationId || 'LOC-WARD4');
      const started = performance.now();

      try {
        // Persist safely in confined directory with UUID name (never executed)
        persistIsolatedUpload(file.buffer, validation.safeExtension!);

        const state = resqStore.getSnapshot(session.role);
        const uav = state.gnssTelemetry;
        let detectionsToAdd: ObjectDetectionRecord[] = [];
        let analysisSummary = '';
        let modelUsed = 'Deterministic Metadata + Pinhole Georeferencing';

        if (useGemini && file.mimetype.startsWith('image/')) {
          const geminiRes = await analyzeUploadedImageWithGemini(
            file.buffer,
            file.mimetype,
            `${category} over ${state.incidentName}`
          );
          modelUsed = `Gemini Vision (${geminiRes.modelUsed})`;
          analysisSummary = `${geminiRes.summary} (Damage: ${geminiRes.damageCategory})`;
          detectionsToAdd = geminiRes.detections.map((d, idx) => {
            const proj = projectPixelToWgs84({
              pixelU: (d.bbox.x + d.bbox.width / 2) * 1920,
              pixelV: (d.bbox.y + d.bbox.height / 2) * 1080,
              uavLat: uav.latitude,
              uavLng: uav.longitude,
              uavAltitudeM: uav.altitudeM,
              terrainElevationM: uav.terrainElevationM,
              orientation: { yawDeg: uav.headingDeg, pitchDeg: -88.5, rollDeg: 0.2 },
              gnssHorizontalAccuracyM: uav.horizontalAccuracyM,
            });
            return {
              id: `DET-UPL-${Date.now().toString().slice(-4)}-${idx + 1}`,
              incidentId: state.incidentId,
              locationId,
              source: category.startsWith('satellite') ? 'SATELLITE_POST' : 'UAV_IMAGE',
              sourceLabel: `Uploaded ${file.originalname} (${modelUsed})`,
              timestamp: new Date().toISOString(),
              objectClass: d.objectClass,
              label: d.label,
              bbox: d.bbox,
              confidence: d.confidence,
              latitude: proj.latitude,
              longitude: proj.longitude,
              positionalUncertaintyM: proj.positionalUncertaintyM,
              verificationType: 'visual_detection',
              estimatedPeopleCount: d.estimatedPeopleCount,
              notes: d.notes,
              isSimulated: false,
            };
          });
        } else {
          // Honest deterministic metadata registration when live Gemini vision is not requested or media is video
          const proj = projectPixelToWgs84({
            pixelU: 980,
            pixelV: 540,
            uavLat: uav.latitude,
            uavLng: uav.longitude,
            uavAltitudeM: uav.altitudeM,
            terrainElevationM: uav.terrainElevationM,
            orientation: { yawDeg: uav.headingDeg, pitchDeg: -89.0, rollDeg: 0 },
            gnssHorizontalAccuracyM: uav.horizontalAccuracyM,
          });
          analysisSummary = file.mimetype.startsWith('video/')
            ? `Validated UAV video (${Math.round(file.size / 1024)} KB). Frame sampling metadata indexed; enable live Gemini Vision on extracted frames for model detections.`
            : `Validated imagery (${Math.round(file.size / 1024)} KB) and georeferenced frame center to (${proj.latitude}, ${proj.longitude}) ±${proj.positionalUncertaintyM}m. Toggle "Run Gemini Vision" for automated object extraction.`;
        }

        const durationMs = Math.max(1, Math.round(performance.now() - started));
        resqStore.recordInferenceDuration(
          file.mimetype.startsWith('video/') ? 'video' : 'image',
          durationMs
        );

        resqStore.addUploadedDatasetAndDetections(
          {
            id: `DS-${Date.now().toString().slice(-5)}`,
            name: path.basename(file.originalname),
            category,
            mimeType: file.mimetype,
            sizeBytes: file.size,
            uploadedAt: new Date().toISOString(),
            source: `Operator Upload (${session.actor})`,
            inferenceDurationMs: durationMs,
            detectionsAdded: detectionsToAdd.length,
          },
          detectionsToAdd,
          session.actor,
          session.role
        );

        res.status(201).json({
          summary: analysisSummary,
          modelUsed,
          durationMs,
          detectionsAdded: detectionsToAdd.length,
          state: resqStore.getSnapshot(session.role),
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Upload processing failed.';
        res.status(502).json({ error: message });
      }
    }
  );

  // Server-side Gemini Commander Synthesis
  app.post('/api/ai/commander-brief', requireAuth, aiLimiter, async (req: AuthedRequest, res) => {
    try {
      const state = resqStore.getSnapshot(req.resqSession!.role);
      const brief = await generateCommanderBriefWithGemini(state);
      res.json(brief);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gemini Commander synthesis unavailable.';
      res.status(502).json({ error: message });
    }
  });

  // Real GeoJSON, CSV, Accuracy, and Mission Report Exports
  app.get('/api/exports/:format', (req: AuthedRequest, res) => {
    const state = resqStore.getSnapshot(req.resqSession?.role ?? 'Commander');
    const format = req.params.format;

    if (format === 'geojson') {
      const geojson = buildGeoJsonExport(state);
      res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="resq-ai-detections.geojson"');
      res.send(JSON.stringify(geojson, null, 2));
      return;
    }
    if (format === 'csv') {
      const csv = buildDetectionsCsvExport(state);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="resq-ai-detections.csv"');
      res.send(csv);
      return;
    }
    if (format === 'accuracy') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="resq-ai-georeferencing-accuracy.json"');
      res.send(JSON.stringify(state.gcpAccuracy, null, 2));
      return;
    }
    if (format === 'mission-report') {
      const report = buildMissionReportExport(state);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="resq-ai-mission-report.json"');
      res.send(JSON.stringify(report, null, 2));
      return;
    }
    res.status(404).json({ error: 'Unknown export format.' });
  });

  // Real System & Quality Metrics
  app.get('/api/quality/metrics', (_req, res) => {
    res.json(resqStore.getQualityMetrics());
  });

  // Multer & global API error handler (never leak raw stack traces)
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      res.status(400).json({ error: `Upload rejected: ${err.message}` });
      return;
    }
    res.status(500).json({ error: 'Internal processing error handled safely.' });
  });

  // Frontend serving: Vite middleware in development, static dist in production
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve('dist/index.html'));
  if (isProd) {
    app.use(express.static(path.resolve('dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve('dist/index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RESQ AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RESQ AI server:', err);
  process.exit(1);
});
