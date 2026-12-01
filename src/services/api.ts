import {
  FieldReportType,
  GnssConstellation,
  IncidentStateSnapshot,
  MissionStatus,
  OperatingMode,
  RosWeights,
  SystemQualityMetrics,
  UserRole,
  WhatIfComparisonResult,
  WhatIfScenarioInput,
} from '../types/resq';

// Session token held strictly in memory (never written to localStorage/sessionStorage)
let inMemoryBearerToken: string | null = null;
let inMemoryActor = 'Commander Arjun V.';
let inMemoryRole: UserRole = 'Commander';

export function getActiveSessionInfo() {
  return {
    authenticated: Boolean(inMemoryBearerToken),
    actor: inMemoryActor,
    role: inMemoryRole,
  };
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  if (inMemoryBearerToken) {
    headers.Authorization = `Bearer ${inMemoryBearerToken}`;
  }
  return headers;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function authenticateSession(
  role: UserRole,
  actor: string,
  passcode?: string
): Promise<{ token: string; actor: string; role: UserRole; adminPasscodeConfigured: boolean }> {
  const res = await fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role, actor, passcode }),
  });
  const data = await parseJsonOrThrow<{
    token: string;
    actor: string;
    role: UserRole;
    adminPasscodeConfigured: boolean;
  }>(res);
  inMemoryBearerToken = data.token;
  inMemoryActor = data.actor;
  inMemoryRole = data.role;
  return data;
}

export async function bootstrapAdminPasscode(passcode: string) {
  const res = await fetch('/api/auth/bootstrap-admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  const data = await parseJsonOrThrow<{
    token: string;
    actor: string;
    role: UserRole;
    adminPasscodeConfigured: boolean;
  }>(res);
  inMemoryBearerToken = data.token;
  inMemoryActor = data.actor;
  inMemoryRole = data.role;
  return data;
}

export async function fetchIncidentState(tickGnss = false): Promise<IncidentStateSnapshot> {
  const res = await fetch(`/api/state${tickGnss ? '?tick=1' : ''}`, {
    headers: authHeaders(),
  });
  return parseJsonOrThrow<IncidentStateSnapshot>(res);
}

export async function updateModeOrReset(payload: {
  operatingMode?: OperatingMode;
  reset?: boolean;
  demoStep?: number;
  gnssPaused?: boolean;
}): Promise<IncidentStateSnapshot> {
  const res = await fetch('/api/mode', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<IncidentStateSnapshot>(res);
}

export async function updateRosWeights(weights: RosWeights): Promise<IncidentStateSnapshot> {
  const res = await fetch('/api/ros/weights', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ weights }),
  });
  return parseJsonOrThrow<IncidentStateSnapshot>(res);
}

export async function runWhatIfApi(
  scenario: WhatIfScenarioInput
): Promise<WhatIfComparisonResult> {
  const res = await fetch('/api/simulate', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(scenario),
  });
  return parseJsonOrThrow<WhatIfComparisonResult>(res);
}

export async function submitFieldReportApi(payload: {
  reporterName: string;
  locationId: string;
  reportType: FieldReportType;
  details: string;
  peopleCount?: number;
  latitude?: number;
  longitude?: number;
  syncedFromOffline?: boolean;
}): Promise<{ state: IncidentStateSnapshot }> {
  const res = await fetch('/api/field-reports', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<{ state: IncidentStateSnapshot }>(res);
}

export async function transitionMissionApi(
  missionId: string,
  status: MissionStatus,
  note: string
): Promise<{ state: IncidentStateSnapshot }> {
  const res = await fetch(`/api/missions/${encodeURIComponent(missionId)}/transition`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ status, note }),
  });
  return parseJsonOrThrow<{ state: IncidentStateSnapshot }>(res);
}

export async function ingestGnssTelemetryApi(payload: {
  nmea?: string;
  latitude?: number;
  longitude?: number;
  altitudeM?: number;
  constellations?: GnssConstellation[];
  horizontalAccuracyM?: number;
  switchToSimulated?: boolean;
}): Promise<{ state: IncidentStateSnapshot }> {
  const res = await fetch('/api/gnss/ingest', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<{ state: IncidentStateSnapshot }>(res);
}

export async function uploadAndAnalyzeMedia(
  file: File,
  category: 'satellite_pre' | 'satellite_post' | 'uav_image' | 'uav_video' | 'field_photo',
  useGemini: boolean,
  locationId: string,
  signal?: AbortSignal
): Promise<{
  summary: string;
  modelUsed: string;
  durationMs: number;
  detectionsAdded: number;
  state: IncidentStateSnapshot;
}> {
  const form = new FormData();
  form.append('file', file);
  form.append('category', category);
  form.append('useGemini', String(useGemini));
  form.append('locationId', locationId);

  const res = await fetch('/api/uploads/analyze', {
    method: 'POST',
    headers: authHeaders(),
    body: form,
    signal,
  });
  return parseJsonOrThrow(res);
}

export async function requestCommanderBriefApi(): Promise<{
  executiveBrief: string;
  topActionItems: string[];
  uncertaintyCaveats: string[];
  modelUsed: string;
  generatedAt: string;
  durationMs: number;
}> {
  const res = await fetch('/api/ai/commander-brief', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
  });
  return parseJsonOrThrow(res);
}

export async function fetchQualityMetrics(): Promise<SystemQualityMetrics> {
  const res = await fetch('/api/quality/metrics', {
    headers: authHeaders(),
  });
  return parseJsonOrThrow<SystemQualityMetrics>(res);
}
