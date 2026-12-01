import assert from 'node:assert/strict';
import test from 'node:test';
import { runNineAgentPipeline } from './agents';
import { recommendNextDroneMissions } from './droneMission';
import { buildDetectionsCsvExport, buildGeoJsonExport } from './exports';
import {
  evaluateGeoreferencingAccuracy,
  haversineDistanceMeters,
  projectPixelToWgs84,
} from './georeferencing';
import { generateSimulatedNavicTelemetry, parseNmeaGgaSentence } from './gnss';
import { optimizeResourceAllocation } from './optimizer';
import { calculateRescueOpportunityScore, DEFAULT_ROS_WEIGHTS } from './ros';
import { computeShortestPath, planRouteForLocation } from './routing';
import {
  createGcpValidationSamples,
  createInitialDamageAssessments,
  createInitialDetections,
  createInitialFacilities,
  createInitialFieldReports,
  createInitialGraphEdges,
  createInitialGraphNodes,
  createInitialLocations,
  createInitialResources,
  INCIDENT_ID,
  INCIDENT_NAME,
} from './scenarioData';
import { runWhatIfSimulation } from './simulator';
import {
  isValidMissionTransition,
  resolveConfinedUploadPath,
  validateUploadedFileBuffer,
} from '../server/security';
import { IncidentStateSnapshot } from '../types/resq';

test('1. Georeferencing pinhole projection & Haversine GCP error evaluation against <=10m target', () => {
  const proj = projectPixelToWgs84({
    pixelU: 960,
    pixelV: 540,
    uavLat: 12.425,
    uavLng: 78.221,
    uavAltitudeM: 460,
    terrainElevationM: 380,
    orientation: { yawDeg: 0, pitchDeg: -90, rollDeg: 0 },
    gnssHorizontalAccuracyM: 2.5,
  });
  // Pure nadir principal point should project directly beneath UAV
  assert.equal(haversineDistanceMeters(12.425, 78.221, proj.latitude, proj.longitude) < 0.5, true);

  const report = evaluateGeoreferencingAccuracy(
    createGcpValidationSamples(),
    'SIMULATED GNSS / NAVIC TELEMETRY',
    10.0
  );
  assert.equal(report.sampleCount, 5);
  assert.equal(report.meanErrorMeters > 0, true);
  assert.equal(report.meanErrorMeters <= 10.0, true);
  assert.equal(report.withinTarget, true);
});

test('2. Rescue Opportunity Score (ROS) formula & configurable weights', () => {
  const ros = calculateRescueOpportunityScore(
    {
      humanImpact: 100,
      urgency: 80,
      dangerSeverity: 60,
      timeSensitivity: 80,
      infrastructureImpact: 50,
      evidenceConfidence: 90,
    },
    DEFAULT_ROS_WEIGHTS
  );
  // 0.30*100 + 0.20*80 + 0.15*60 + 0.15*80 + 0.10*50 + 0.10*90 = 30+16+9+12+5+9 = 81
  assert.equal(ros.score, 81);
  assert.equal(ros.riskCategory, 'Critical');

  const infraWeighted = calculateRescueOpportunityScore(
    {
      humanImpact: 20,
      urgency: 20,
      dangerSeverity: 20,
      timeSensitivity: 20,
      infrastructureImpact: 100,
      evidenceConfidence: 20,
    },
    {
      humanImpact: 0.05,
      urgency: 0.05,
      dangerSeverity: 0.05,
      timeSensitivity: 0.05,
      infrastructureImpact: 0.75,
      evidenceConfidence: 0.05,
    }
  );
  assert.equal(infraWeighted.score, 80);
});

test('3. Multi-modal Dijkstra routing & blocked bridge rerouting', () => {
  const nodes = createInitialGraphNodes();
  const edges = createInitialGraphEdges();

  const boatRoute = computeShortestPath(nodes, edges, 'N-BASE', 'N-WARD4', 'boat');
  assert.equal(boatRoute.reachable, true);
  assert.equal(boatRoute.pathNodeIds[0], 'N-BASE');
  assert.equal(boatRoute.pathNodeIds[boatRoute.pathNodeIds.length - 1], 'N-WARD4');

  // Block Kaveri Bridge and verify route planner warns and uses safe alternative
  const blockedEdges = edges.map((e) =>
    e.id === 'E-KAVERI-BRIDGE' ? { ...e, status: 'Blocked' as const, allowedVehicles: [] } : e
  );
  const plan = planRouteForLocation(nodes, blockedEdges, 'LOC-MARKET', 'N-BASE', 'N-MARKET');
  assert.equal(plan.reachable, true);
  assert.equal(plan.edgeStatuses.some((e) => e.edgeId === 'E-KAVERI-BRIDGE'), false);
  assert.equal(plan.warnings.some((w) => w.includes('Kaveri Central Concrete Bridge')), true);
});

test('4. Resource Scarcity Optimizer avoids duplicate assignments and mandates human approval', () => {
  const nodes = createInitialGraphNodes();
  const edges = createInitialGraphEdges();
  const locations = createInitialLocations().map((l) => {
    const r = calculateRescueOpportunityScore(l.rosFactors, DEFAULT_ROS_WEIGHTS);
    return { ...l, rosScore: r.score, riskCategory: r.riskCategory };
  });
  const routes = locations.map((l) => planRouteForLocation(nodes, edges, l.id, 'N-BASE', l.graphNodeId));
  const allocations = optimizeResourceAllocation(locations, routes, createInitialResources());

  const allAssignedIds = allocations.flatMap((a) => a.assignedResourceIds);
  const uniqueAssignedIds = new Set(allAssignedIds);
  assert.equal(allAssignedIds.length, uniqueAssignedIds.size, 'No duplicate resource IDs allowed');
  assert.equal(allocations.every((a) => a.requiresHumanApproval === true), true);
});

test('5. NavIC NMEA-0183 parser accurately distinguishes NavIC ($GI) from GPS-only ($GP)', () => {
  const navicSentence = '$GIGGA,142510.00,1225.5120,N,07813.2600,E,2,09,1.1,461.2,M,0.0,M,,*4B';
  const navicParsed = parseNmeaGgaSentence(navicSentence);
  assert.ok(navicParsed);
  assert.deepEqual(navicParsed.activeConstellations, ['NavIC']);
  assert.equal(navicParsed.isSimulated, false);

  const gpsOnlySentence = '$GPGGA,142510.00,1225.5120,N,07813.2600,E,1,07,1.5,461.2,M,0.0,M,,*4B';
  const gpsParsed = parseNmeaGgaSentence(gpsOnlySentence);
  assert.ok(gpsParsed);
  assert.deepEqual(gpsParsed.activeConstellations, ['GPS']);
  assert.equal(gpsParsed.activeConstellations?.includes('NavIC'), false);
});

test('6. Next Best Drone Mission prioritizes high-uncertainty / conflicting zones', () => {
  const locations = createInitialLocations().map((l) => {
    const r = calculateRescueOpportunityScore(l.rosFactors, DEFAULT_ROS_WEIGHTS);
    return { ...l, rosScore: r.score, riskCategory: r.riskCategory };
  });
  const uav = generateSimulatedNavicTelemetry(2);
  const recs = recommendNextDroneMissions(locations, createInitialGraphEdges(), uav, 78);
  assert.equal(recs.length, locations.length);
  // LOC-LOWLAND has conflicting field reports & low confidence — should rank at top
  assert.equal(recs[0].locationId, 'LOC-LOWLAND');
  assert.equal(recs[0].informationBenefitScore > recs[recs.length - 1].informationBenefitScore, true);
});

test('7. Nine-Agent Pipeline executes all 9 specialized agents with evidence traceability', () => {
  const gcp = evaluateGeoreferencingAccuracy(createGcpValidationSamples(), 'SIMULATED GNSS / NAVIC TELEMETRY');
  const out = runNineAgentPipeline({
    incidentId: INCIDENT_ID,
    locations: createInitialLocations(),
    facilities: createInitialFacilities(),
    detections: createInitialDetections(),
    damageAssessments: createInitialDamageAssessments(),
    graphNodes: createInitialGraphNodes(),
    graphEdges: createInitialGraphEdges(),
    resources: createInitialResources(),
    fieldReports: createInitialFieldReports(),
    gnssTelemetry: generateSimulatedNavicTelemetry(0),
    gcpAccuracy: gcp,
    rosWeights: DEFAULT_ROS_WEIGHTS,
  });

  assert.equal(out.agentExecutions.length, 9);
  assert.equal(out.agentExecutions[0].agentName, 'Vision Agent');
  assert.equal(out.agentExecutions[8].agentName, 'Commander Agent');
  assert.equal(out.missions.length, 6);
  assert.equal(out.missions.every((m) => m.contributingAgents.length >= 5), true);
});

test('8. What-If Simulator recalculates plans while strictly isolating live state', () => {
  const gcp = evaluateGeoreferencingAccuracy(createGcpValidationSamples(), 'SIMULATED GNSS / NAVIC TELEMETRY');
  const gnss = generateSimulatedNavicTelemetry(0);
  const pipe = runNineAgentPipeline({
    incidentId: INCIDENT_ID,
    locations: createInitialLocations(),
    facilities: createInitialFacilities(),
    detections: createInitialDetections(),
    damageAssessments: createInitialDamageAssessments(),
    graphNodes: createInitialGraphNodes(),
    graphEdges: createInitialGraphEdges(),
    resources: createInitialResources(),
    fieldReports: createInitialFieldReports(),
    gnssTelemetry: gnss,
    gcpAccuracy: gcp,
    rosWeights: DEFAULT_ROS_WEIGHTS,
  });

  const liveSnapshot: IncidentStateSnapshot = {
    incidentId: INCIDENT_ID,
    incidentName: INCIDENT_NAME,
    disasterType: 'Flood',
    incidentStatus: 'Active Emergency Response',
    operatingMode: 'SIMULATED_DISASTER',
    timezone: 'IST',
    updatedAt: new Date().toISOString(),
    demoStep: 1,
    rosWeights: DEFAULT_ROS_WEIGHTS,
    gnssTelemetry: gnss,
    gnssHistory: [gnss],
    gcpAccuracy: gcp,
    locations: pipe.locations,
    facilities: createInitialFacilities(),
    detections: createInitialDetections(),
    damageAssessments: createInitialDamageAssessments(),
    graphNodes: createInitialGraphNodes(),
    graphEdges: createInitialGraphEdges(),
    routes: pipe.routes,
    resources: createInitialResources(),
    allocations: pipe.allocations,
    droneRecommendations: pipe.droneRecommendations,
    missions: pipe.missions,
    fieldReports: createInitialFieldReports(),
    agentExecutions: pipe.agentExecutions,
    commanderSummary: pipe.commanderSummary,
    auditEvents: [],
    uploadedDatasets: [],
    authState: { adminPasscodeConfigured: false, activeRole: 'Commander' },
  };

  const beforeBridgeStatus = liveSnapshot.graphEdges.find((e) => e.id === 'E-KAVERI-BRIDGE')?.status;
  const beforeTopRos = liveSnapshot.locations[0].rosScore;

  const sim = runWhatIfSimulation(liveSnapshot, {
    waterLevelDeltaM: 1.5,
    kaveriBridgeBlocked: true,
    hospitalPowerOutage: true,
    boatOneUnavailable: true,
    newStrandedGroupCount: 15,
    northernRoadCleared: false,
    mainShelterFull: true,
  });

  assert.equal(sim.isSimulation, true);
  assert.equal(sim.locationDiffs.some((d) => d.changed), true);
  assert.equal(sim.simulatedSummary.availableBoats, 1);
  // Ensure live state was NEVER mutated
  assert.equal(
    liveSnapshot.graphEdges.find((e) => e.id === 'E-KAVERI-BRIDGE')?.status,
    beforeBridgeStatus
  );
  assert.equal(liveSnapshot.locations[0].rosScore, beforeTopRos);
});

test('9. GeoJSON and CSV exports produce valid RFC 7946 / RFC 4180 structures', () => {
  const gcp = evaluateGeoreferencingAccuracy(createGcpValidationSamples(), 'SIMULATED GNSS / NAVIC TELEMETRY');
  const gnss = generateSimulatedNavicTelemetry(0);
  const pipe = runNineAgentPipeline({
    incidentId: INCIDENT_ID,
    locations: createInitialLocations(),
    facilities: createInitialFacilities(),
    detections: createInitialDetections(),
    damageAssessments: createInitialDamageAssessments(),
    graphNodes: createInitialGraphNodes(),
    graphEdges: createInitialGraphEdges(),
    resources: createInitialResources(),
    fieldReports: createInitialFieldReports(),
    gnssTelemetry: gnss,
    gcpAccuracy: gcp,
    rosWeights: DEFAULT_ROS_WEIGHTS,
  });

  const snap: IncidentStateSnapshot = {
    incidentId: INCIDENT_ID,
    incidentName: INCIDENT_NAME,
    disasterType: 'Flood',
    incidentStatus: 'Active Emergency Response',
    operatingMode: 'SIMULATED_DISASTER',
    timezone: 'IST',
    updatedAt: new Date().toISOString(),
    demoStep: 1,
    rosWeights: DEFAULT_ROS_WEIGHTS,
    gnssTelemetry: gnss,
    gnssHistory: [gnss],
    gcpAccuracy: gcp,
    locations: pipe.locations,
    facilities: createInitialFacilities(),
    detections: createInitialDetections(),
    damageAssessments: createInitialDamageAssessments(),
    graphNodes: createInitialGraphNodes(),
    graphEdges: createInitialGraphEdges(),
    routes: pipe.routes,
    resources: createInitialResources(),
    allocations: pipe.allocations,
    droneRecommendations: pipe.droneRecommendations,
    missions: pipe.missions,
    fieldReports: createInitialFieldReports(),
    agentExecutions: pipe.agentExecutions,
    commanderSummary: pipe.commanderSummary,
    auditEvents: [],
    uploadedDatasets: [],
    authState: { adminPasscodeConfigured: false, activeRole: 'Commander' },
  };

  const geo = buildGeoJsonExport(snap);
  assert.equal(geo.type, 'FeatureCollection');
  assert.equal(geo.features.length > 10, true);

  const csv = buildDetectionsCsvExport(snap);
  const lines = csv.trim().split('\n');
  assert.equal(lines[0].includes('latitude_wgs84'), true);
  assert.equal(lines.length, snap.detections.length + 1);
});

test('10. Security validation blocks spoofed uploads, path traversal, and invalid mission jumps', () => {
  const fakeJpg = Buffer.from('<script>alert(1)</script>', 'utf8');
  const spoofCheck = validateUploadedFileBuffer('malicious.jpg', 'image/jpeg', fakeJpg, 1024 * 1024);
  assert.equal(spoofCheck.valid, false);

  const validPngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  const goodPng = validateUploadedFileBuffer('drone_frame.png', 'image/png', validPngHeader, 1024 * 1024);
  assert.equal(goodPng.valid, true);

  assert.throws(() => resolveConfinedUploadPath('../../etc/passwd', '/tmp/resq-uploads'));

  // Mission state machine prevents jumping directly from Identified -> Completed
  assert.equal(isValidMissionTransition('Identified', 'Completed'), false);
  assert.equal(isValidMissionTransition('Prioritized', 'Approved'), true);
  assert.equal(isValidMissionTransition('Approved', 'Assigned'), true);
  assert.equal(isValidMissionTransition('In progress', 'Completed'), true);
});
