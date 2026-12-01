export type LanguageCode = 'en' | 'ta';

export type OperatingMode = 'SIMULATED_DISASTER' | 'REAL_DATA';

export type UserRole = 'Commander' | 'Analyst' | 'Field Operator';

export type ModuleId =
  | 'overview'
  | 'command-centre'
  | 'satellite'
  | 'drone'
  | 'navic'
  | 'damage'
  | 'priority'
  | 'missions'
  | 'what-if'
  | 'field-ops'
  | 'analytics'
  | 'quality'
  | 'settings';

export type DamageSeverity =
  | 'No apparent damage'
  | 'Possible damage'
  | 'Moderate damage'
  | 'Severe damage'
  | 'Destroyed'
  | 'Unknown / insufficient evidence';

export type DetectionClass =
  | 'person_visual'
  | 'vehicle'
  | 'building'
  | 'road_segment'
  | 'bridge'
  | 'flood_area'
  | 'blocked_route'
  | 'critical_infrastructure';

export type EvidenceVerificationType =
  | 'visual_detection'
  | 'estimated_presence'
  | 'field_confirmed';

export type MissionStatus =
  | 'Identified'
  | 'Awaiting verification'
  | 'Prioritized'
  | 'Approved'
  | 'Assigned'
  | 'In progress'
  | 'Completed'
  | 'Reassessment required';

export type RiskCategory = 'Critical' | 'High' | 'Elevated' | 'Moderate' | 'Low';

export type GnssConstellation = 'NavIC' | 'GPS' | 'Galileo' | 'GLONASS';

export type VehicleCapability = 'boat' | 'amphibious' | 'ambulance' | 'truck_4x4' | 'foot';

export interface CameraIntrinsics {
  focalLengthPx: number;
  principalPointX: number;
  principalPointY: number;
  imageWidth: number;
  imageHeight: number;
  sensorWidthMm: number;
}

export interface UavOrientation {
  yawDeg: number;
  pitchDeg: number; // -90 is pure nadir
  rollDeg: number;
}

export interface GnssTelemetry {
  id: string;
  timestamp: string;
  latitude: number;
  longitude: number;
  altitudeM: number;
  terrainElevationM: number;
  speedMs: number;
  headingDeg: number;
  horizontalAccuracyM: number;
  verticalAccuracyM: number;
  receiverStatus: '3D Fix' | 'DGPS / NavIC Aided' | 'Degraded' | 'No Fix';
  supportedConstellations: GnssConstellation[];
  activeConstellations: GnssConstellation[];
  positioningSource: 'SIMULATED GNSS / NAVIC TELEMETRY' | 'LIVE HARDWARE RECEIVER (NMEA/JSON)';
  isSimulated: boolean;
  freshnessMs: number;
  hdop: number;
  rawSentence?: string;
}

export interface BoundingBox {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0..1
  height: number; // normalized 0..1
}

export interface ObjectDetectionRecord {
  id: string;
  incidentId: string;
  locationId: string;
  source: 'UAV_VIDEO' | 'UAV_IMAGE' | 'SATELLITE_POST' | 'SATELLITE_PRE';
  sourceLabel: string;
  timestamp: string;
  objectClass: DetectionClass;
  label: string;
  bbox: BoundingBox;
  confidence: number; // 0..1
  latitude: number;
  longitude: number;
  positionalUncertaintyM: number;
  verificationType: EvidenceVerificationType;
  estimatedPeopleCount?: number;
  notes: string;
  isSimulated: boolean;
}

export interface DamageAssessmentRecord {
  id: string;
  incidentId: string;
  locationId: string;
  assetName: string;
  assetType: 'Building' | 'Road' | 'Bridge' | 'Flood Inundation' | 'Critical Infrastructure';
  severity: DamageSeverity;
  confidence: number; // 0..1
  preTimestamp: string;
  postTimestamp: string;
  floodDepthM: number;
  changeScore: number; // 0..100
  evidenceSummary: string;
  detectionIds: string[];
  latitude: number;
  longitude: number;
  isSimulated: boolean;
}

export interface GroundControlPoint {
  id: string;
  name: string;
  trueLat: number;
  trueLng: number;
  estimatedLat: number;
  estimatedLng: number;
  pixelU: number;
  pixelV: number;
  uavLat: number;
  uavLng: number;
  uavAltitudeM: number;
  terrainElevationM: number;
  errorMeters: number;
  source: string;
}

export interface GeoreferencingAccuracyReport {
  evaluatedAt: string;
  targetThresholdMeters: number;
  sampleCount: number;
  meanErrorMeters: number;
  rmseMeters: number;
  maxErrorMeters: number;
  p95ErrorMeters: number;
  withinTarget: boolean;
  positioningSource: string;
  gcpResults: GroundControlPoint[];
  methodologyNote: string;
}

export interface RosWeights {
  humanImpact: number; // default 0.30
  urgency: number; // default 0.20
  dangerSeverity: number; // default 0.15
  timeSensitivity: number; // default 0.15
  infrastructureImpact: number; // default 0.10
  evidenceConfidence: number; // default 0.10
}

export interface RosFactors {
  humanImpact: number; // 0..100
  urgency: number; // 0..100
  dangerSeverity: number; // 0..100
  timeSensitivity: number; // 0..100
  infrastructureImpact: number; // 0..100
  evidenceConfidence: number; // 0..100
}

export interface AffectedLocation {
  id: string;
  code: string;
  name: string;
  tamilName: string;
  ward: string;
  latitude: number;
  longitude: number;
  graphNodeId: string;
  floodDepthM: number;
  damageLevel: DamageSeverity;
  visualDetectedPeople: number;
  estimatedExposedPopulation: number;
  fieldConfirmedRescued: number;
  fieldConfirmedStranded: number | null;
  accessibilityStatus: 'Accessible by Road' | 'Boat / Amphibious Only' | 'Isolated — Bridge Blocked' | 'Partial Access';
  rosFactors: RosFactors;
  rosScore: number;
  riskCategory: RiskCategory;
  scoreReasons: string[];
  cascadingRisks: string[];
  hasConflictingReports: boolean;
  lastInspectedAt: string;
  evidenceIds: string[];
  recommendedAction: string;
  isSimulated: boolean;
}

export interface CriticalFacility {
  id: string;
  name: string;
  tamilName: string;
  type: 'Hospital' | 'Emergency Shelter' | 'Water & Power' | 'Staging Base';
  latitude: number;
  longitude: number;
  graphNodeId: string;
  operationalStatus: 'Operational' | 'Generator Backup' | 'Power Outage' | 'At Capacity' | 'Flooded';
  capacity?: number;
  occupancy?: number;
  notes: string;
}

export interface GraphNode {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  elevationM: number;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  name: string;
  distanceKm: number;
  isBridge: boolean;
  isWaterway: boolean;
  floodDepthM: number;
  status: 'Open' | 'Flooded' | 'Blocked' | 'Unsafe';
  allowedVehicles: VehicleCapability[];
}

export interface RouteRecommendation {
  locationId: string;
  originNodeId: string;
  targetNodeId: string;
  vehicleType: VehicleCapability;
  reachable: boolean;
  distanceKm: number;
  estimatedMinutes: number;
  pathNodeIds: string[];
  pathCoordinates: [number, number][];
  edgeStatuses: { edgeId: string; name: string; status: string }[];
  alternativeRoute?: {
    vehicleType: VehicleCapability;
    distanceKm: number;
    estimatedMinutes: number;
    pathNodeIds: string[];
    pathCoordinates: [number, number][];
    note: string;
  };
  warnings: string[];
}

export interface RescueResource {
  id: string;
  name: string;
  type: 'Rescue Team' | 'Motor Boat' | 'Ambulance' | 'Medical Kit' | 'Food & Water' | 'Generator';
  vehicleCapability: VehicleCapability;
  status: 'Available' | 'Assigned' | 'Deployed' | 'Unavailable';
  capacityPeople: number;
  baseNodeId: string;
  latitude: number;
  longitude: number;
  assignedMissionId?: string;
}

export interface ResourceAllocationDecision {
  locationId: string;
  locationName: string;
  priorityScore: number;
  assignedResourceIds: string[];
  assignedResourceNames: string[];
  recommendedVehicle: VehicleCapability;
  estimatedTravelMin: number;
  rationale: string;
  alternativesConsidered: string[];
  requiresHumanApproval: boolean;
}

export interface DroneMissionRecommendation {
  id: string;
  locationId: string;
  locationName: string;
  latitude: number;
  longitude: number;
  informationBenefitScore: number; // 0..100
  distanceKm: number;
  estimatedBatteryPct: number;
  flightDurationMin: number;
  reason: string;
  targetGaps: string[];
  status: 'Recommended' | 'Queued' | 'Completed';
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  actor: string;
  role: UserRole | 'System';
  action: string;
  entityId: string;
  details: string;
  severity: 'info' | 'warning' | 'security';
}

export interface RescueMission {
  id: string;
  incidentId: string;
  locationId: string;
  locationName: string;
  latitude: number;
  longitude: number;
  priorityScore: number;
  riskCategory: RiskCategory;
  status: MissionStatus;
  recommendedAction: string;
  assignedTeam: string;
  assignedResourceIds: string[];
  recommendedRouteSummary: string;
  shelterTarget: string;
  contributingAgents: string[];
  detectionIds: string[];
  evidenceSummary: string;
  confidence: number;
  lastVerifiedAt: string;
  approvedBy?: string;
  approvedAt?: string;
  timeline: { timestamp: string; status: MissionStatus; actor: string; note: string }[];
}

export type FieldReportType =
  | 'Road blocked'
  | 'Road accessible'
  | 'People rescued'
  | 'Medical assistance required'
  | 'Shelter full'
  | 'Water level increasing'
  | 'Bridge unsafe'
  | 'Equipment unavailable'
  | 'Other emergency';

export interface FieldReport {
  id: string;
  incidentId: string;
  timestamp: string;
  reporterName: string;
  role: UserRole;
  locationId: string;
  reportType: FieldReportType;
  details: string;
  peopleCount?: number;
  latitude: number;
  longitude: number;
  photoUrl?: string;
  verified: boolean;
  conflictFlag?: string;
  syncedFromOffline?: boolean;
}

export interface AgentExecutionRecord {
  id: string;
  agentNumber: number;
  agentName:
    | 'Vision Agent'
    | 'Damage Assessment Agent'
    | 'Geospatial Agent'
    | 'Population Impact Agent'
    | 'Risk Assessment Agent'
    | 'Route Intelligence Agent'
    | 'Resource Allocation Agent'
    | 'Verification Agent'
    | 'Commander Agent';
  executionMethod: 'Deterministic CV/Metadata' | 'Geospatial Projection' | 'Graph Optimization' | 'Heuristic & Scoring' | 'Orchestration & Gemini Synthesis';
  status: 'Completed' | 'Active' | 'Attention';
  timestamp: string;
  durationMs: number;
  confidence: number;
  summary: string;
  evidenceIds: string[];
  structuredOutput: Record<string, unknown>;
}

export interface WhatIfScenarioInput {
  waterLevelDeltaM: number; // 0 to +2.5m
  kaveriBridgeBlocked: boolean;
  hospitalPowerOutage: boolean;
  boatOneUnavailable: boolean;
  newStrandedGroupCount: number;
  northernRoadCleared: boolean;
  mainShelterFull: boolean;
}

export interface WhatIfComparisonResult {
  isSimulation: true;
  simulatedAt: string;
  scenario: WhatIfScenarioInput;
  baselineSummary: {
    topLocationId: string;
    topLocationName: string;
    topRos: number;
    reachableRoadCount: number;
    availableBoats: number;
    avgRos: number;
  };
  simulatedSummary: {
    topLocationId: string;
    topLocationName: string;
    topRos: number;
    reachableRoadCount: number;
    availableBoats: number;
    avgRos: number;
  };
  locationDiffs: {
    locationId: string;
    name: string;
    baselineRos: number;
    simulatedRos: number;
    deltaRos: number;
    baselineAccess: string;
    simulatedAccess: string;
    baselineRouteMin: number;
    simulatedRouteMin: number;
    baselineVehicle: string;
    simulatedVehicle: string;
    changed: boolean;
  }[];
  allocationDiffs: ResourceAllocationDecision[];
  commanderNotes: string[];
}

export interface SystemQualityMetrics {
  measuredAt: string;
  uptimeSeconds: number;
  memoryRssMb: number;
  heapUsedMb: number;
  cpuUserMs: number;
  cpuSystemMs: number;
  gpuStatus: string;
  apiAvgResponseMs: number;
  apiRequestCount: number;
  lastImageInferenceMs: number;
  lastVideoSamplingMs: number;
  gnssTelemetryHealth: 'Nominal (Simulated)' | 'Nominal (Live)' | 'Degraded';
  meanPositionalErrorM: number;
  positionalTargetMet: boolean;
  automatedTests: {
    suiteName: string;
    total: number;
    passed: number;
    failed: number;
    lastRunAt: string;
    status: 'Verified' | 'Pending';
  };
  securityEventsCount: number;
  recentSecurityEvents: AuditEvent[];
}

export interface IncidentStateSnapshot {
  incidentId: string;
  incidentName: string;
  disasterType: string;
  incidentStatus: 'Active Emergency Response' | 'Monitoring' | 'Stabilizing';
  operatingMode: OperatingMode;
  timezone: string;
  updatedAt: string;
  demoStep: number;
  rosWeights: RosWeights;
  gnssTelemetry: GnssTelemetry;
  gnssHistory: GnssTelemetry[];
  gcpAccuracy: GeoreferencingAccuracyReport;
  locations: AffectedLocation[];
  facilities: CriticalFacility[];
  detections: ObjectDetectionRecord[];
  damageAssessments: DamageAssessmentRecord[];
  graphNodes: GraphNode[];
  graphEdges: GraphEdge[];
  routes: RouteRecommendation[];
  resources: RescueResource[];
  allocations: ResourceAllocationDecision[];
  droneRecommendations: DroneMissionRecommendation[];
  missions: RescueMission[];
  fieldReports: FieldReport[];
  agentExecutions: AgentExecutionRecord[];
  commanderSummary: string;
  auditEvents: AuditEvent[];
  uploadedDatasets: {
    id: string;
    name: string;
    category: 'satellite_pre' | 'satellite_post' | 'uav_image' | 'uav_video' | 'field_photo';
    mimeType: string;
    sizeBytes: number;
    uploadedAt: string;
    source: string;
    inferenceDurationMs: number;
    detectionsAdded: number;
  }[];
  authState: {
    adminPasscodeConfigured: boolean;
    activeRole: UserRole;
  };
}
