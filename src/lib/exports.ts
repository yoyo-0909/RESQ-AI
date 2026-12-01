import { IncidentStateSnapshot } from '../types/resq';

/**
 * Generates an RFC 7946 compliant GeoJSON FeatureCollection containing all georeferenced
 * detections, affected locations, critical facilities, and planned rescue routes.
 */
export function buildGeoJsonExport(state: IncidentStateSnapshot) {
  const detectionFeatures = state.detections.map((d) => ({
    type: 'Feature' as const,
    id: d.id,
    geometry: {
      type: 'Point' as const,
      coordinates: [d.longitude, d.latitude],
    },
    properties: {
      featureType: 'object_detection',
      incidentId: d.incidentId,
      locationId: d.locationId,
      objectClass: d.objectClass,
      label: d.label,
      confidence: d.confidence,
      verificationType: d.verificationType,
      positionalUncertaintyM: d.positionalUncertaintyM,
      source: d.sourceLabel,
      timestamp: d.timestamp,
      isSimulated: d.isSimulated,
    },
  }));

  const locationFeatures = state.locations.map((loc) => ({
    type: 'Feature' as const,
    id: loc.id,
    geometry: {
      type: 'Point' as const,
      coordinates: [loc.longitude, loc.latitude],
    },
    properties: {
      featureType: 'affected_location',
      code: loc.code,
      name: loc.name,
      ward: loc.ward,
      rosScore: loc.rosScore,
      riskCategory: loc.riskCategory,
      damageLevel: loc.damageLevel,
      floodDepthM: loc.floodDepthM,
      visualDetectedPeople: loc.visualDetectedPeople,
      estimatedExposedPopulation: loc.estimatedExposedPopulation,
      fieldConfirmedRescued: loc.fieldConfirmedRescued,
      accessibilityStatus: loc.accessibilityStatus,
      isSimulated: loc.isSimulated,
    },
  }));

  const routeFeatures = state.routes
    .filter((r) => r.reachable && r.pathCoordinates.length >= 2)
    .map((r) => ({
      type: 'Feature' as const,
      id: `ROUTE-${r.locationId}`,
      geometry: {
        type: 'LineString' as const,
        coordinates: r.pathCoordinates.map(([lat, lng]) => [lng, lat]),
      },
      properties: {
        featureType: 'rescue_route',
        locationId: r.locationId,
        vehicleType: r.vehicleType,
        distanceKm: r.distanceKm,
        estimatedMinutes: r.estimatedMinutes,
      },
    }));

  return {
    type: 'FeatureCollection' as const,
    metadata: {
      generator: 'RESQ AI Geospatial Export Engine',
      incidentId: state.incidentId,
      incidentName: state.incidentName,
      operatingMode: state.operatingMode,
      exportedAt: new Date().toISOString(),
      crs: 'EPSG:4326 (WGS84)',
      meanPositionalErrorM: state.gcpAccuracy.meanErrorMeters,
    },
    features: [...locationFeatures, ...detectionFeatures, ...routeFeatures],
  };
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates an RFC 4180 CSV export of georeferenced detections & mission priorities.
 */
export function buildDetectionsCsvExport(state: IncidentStateSnapshot): string {
  const headers = [
    'detection_id',
    'incident_id',
    'location_id',
    'object_class',
    'label',
    'confidence',
    'verification_type',
    'latitude_wgs84',
    'longitude_wgs84',
    'positional_uncertainty_m',
    'source',
    'timestamp_utc',
    'is_simulated',
  ];

  const rows = state.detections.map((d) =>
    [
      d.id,
      d.incidentId,
      d.locationId,
      d.objectClass,
      d.label,
      d.confidence,
      d.verificationType,
      d.latitude,
      d.longitude,
      d.positionalUncertaintyM,
      d.sourceLabel,
      d.timestamp,
      d.isSimulated,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

export function buildMissionReportExport(state: IncidentStateSnapshot) {
  return {
    reportTitle: 'RESQ AI Operational Mission & Priority Report',
    generatedAt: new Date().toISOString(),
    incidentId: state.incidentId,
    incidentName: state.incidentName,
    operatingMode: state.operatingMode,
    rosDisclaimer:
      'Rescue Opportunity Score (ROS) is an operational decision-support metric and requires authorized human approval prior to emergency dispatch.',
    commanderSummary: state.commanderSummary,
    georeferencingEvaluation: {
      meanErrorMeters: state.gcpAccuracy.meanErrorMeters,
      rmseMeters: state.gcpAccuracy.rmseMeters,
      targetThresholdMeters: state.gcpAccuracy.targetThresholdMeters,
      withinTarget: state.gcpAccuracy.withinTarget,
    },
    missions: state.missions,
    allocations: state.allocations,
    auditTrailCount: state.auditEvents.length,
  };
}
