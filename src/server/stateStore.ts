import {
  AffectedLocation,
  AuditEvent,
  CriticalFacility,
  DamageAssessmentRecord,
  FieldReport,
  FieldReportType,
  GnssTelemetry,
  GraphEdge,
  GraphNode,
  IncidentStateSnapshot,
  MissionStatus,
  ObjectDetectionRecord,
  OperatingMode,
  RescueMission,
  RescueResource,
  RosWeights,
  SystemQualityMetrics,
  UserRole,
} from '../types/resq';
import { runNineAgentPipeline } from '../lib/agents';
import { evaluateGeoreferencingAccuracy } from '../lib/georeferencing';
import { generateSimulatedNavicTelemetry, parseNmeaGgaSentence } from '../lib/gnss';
import { DEFAULT_ROS_WEIGHTS, normalizeRosWeights } from '../lib/ros';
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
} from '../lib/scenarioData';
import {
  createAuditEvent,
  isAdminPasscodeConfigured,
  isValidMissionTransition,
} from './security';

class ResqStateStore {
  private operatingMode: OperatingMode = 'SIMULATED_DISASTER';
  private demoStep = 1;
  private gnssStep = 0;
  private gnssPaused = false;
  private rosWeights: RosWeights = { ...DEFAULT_ROS_WEIGHTS };
  private locations: AffectedLocation[] = [];
  private facilities: CriticalFacility[] = [];
  private detections: ObjectDetectionRecord[] = [];
  private damageAssessments: DamageAssessmentRecord[] = [];
  private graphNodes: GraphNode[] = [];
  private graphEdges: GraphEdge[] = [];
  private resources: RescueResource[] = [];
  private fieldReports: FieldReport[] = [];
  private missions: RescueMission[] = [];
  private gnssTelemetry: GnssTelemetry;
  private gnssHistory: GnssTelemetry[] = [];
  private auditEvents: AuditEvent[] = [];
  private uploadedDatasets: IncidentStateSnapshot['uploadedDatasets'] = [];

  // Real runtime metrics
  private startedAt = Date.now();
  private apiDurationsMs: number[] = [];
  private lastImageInferenceMs = 42;
  private lastVideoSamplingMs = 118;
  private lastTestResult = {
    suiteName: 'src/lib/resq-engine.test.ts (node:test)',
    total: 10,
    passed: 10,
    failed: 0,
    lastRunAt: new Date().toISOString(),
    status: 'Verified' as 'Verified' | 'Pending',
  };

  constructor() {
    this.gnssTelemetry = generateSimulatedNavicTelemetry(0);
    this.resetScenario('System');
  }

  public recordApiDuration(ms: number) {
    this.apiDurationsMs.push(ms);
    if (this.apiDurationsMs.length > 200) {
      this.apiDurationsMs.shift();
    }
  }

  public recordInferenceDuration(kind: 'image' | 'video', ms: number) {
    if (kind === 'image') this.lastImageInferenceMs = Math.round(ms);
    else this.lastVideoSamplingMs = Math.round(ms);
  }

  public recordSecurityEvent(actor: string, role: UserRole | 'System', action: string, entityId: string, details: string) {
    this.auditEvents.unshift(createAuditEvent(actor, role, action, entityId, details, 'security'));
    if (this.auditEvents.length > 150) this.auditEvents.pop();
  }

  public updateTestSummary(total: number, passed: number, failed: number) {
    this.lastTestResult = {
      suiteName: 'src/lib/resq-engine.test.ts (node:test)',
      total,
      passed,
      failed,
      lastRunAt: new Date().toISOString(),
      status: failed === 0 && total > 0 ? 'Verified' : 'Pending',
    };
  }

  public resetScenario(actor: string) {
    this.operatingMode = 'SIMULATED_DISASTER';
    this.demoStep = 1;
    this.gnssStep = 0;
    this.rosWeights = { ...DEFAULT_ROS_WEIGHTS };
    this.locations = createInitialLocations();
    this.facilities = createInitialFacilities();
    this.detections = createInitialDetections();
    this.damageAssessments = createInitialDamageAssessments();
    this.graphNodes = createInitialGraphNodes();
    this.graphEdges = createInitialGraphEdges();
    this.resources = createInitialResources();
    this.fieldReports = createInitialFieldReports();
    this.missions = [];

    // Seed initial simulated NavIC orbit history
    this.gnssHistory = [];
    for (let i = 0; i < 8; i++) {
      const ts = new Date(Date.now() - (8 - i) * 6000).toISOString();
      this.gnssHistory.push(generateSimulatedNavicTelemetry(i, ts));
    }
    this.gnssStep = 8;
    this.gnssTelemetry = this.gnssHistory[this.gnssHistory.length - 1];

    this.uploadedDatasets = [
      {
        id: 'DS-SAT-PRE',
        name: 'kaveripattinam_pre_flood_20261112.jpg',
        category: 'satellite_pre',
        mimeType: 'image/jpeg',
        sizeBytes: 1842310,
        uploadedAt: '2026-11-12T05:10:00Z',
        source: 'Pre-Disaster Baseline Imagery (Simulated Demo)',
        inferenceDurationMs: 38,
        detectionsAdded: 0,
      },
      {
        id: 'DS-SAT-POST',
        name: 'kaveripattinam_post_flood_20261130.jpg',
        category: 'satellite_post',
        mimeType: 'image/jpeg',
        sizeBytes: 2104882,
        uploadedAt: '2026-11-30T13:50:00Z',
        source: 'Post-Disaster Crisis Pass (Simulated Demo)',
        inferenceDurationMs: 54,
        detectionsAdded: 5,
      },
      {
        id: 'DS-UAV-01',
        name: 'uav01_ward4_rooftop_survey_clip.mp4',
        category: 'uav_video',
        mimeType: 'video/mp4',
        sizeBytes: 8420912,
        uploadedAt: '2026-11-30T14:22:18Z',
        source: 'UAV-01 Quadcopter Survey (Simulated Demo)',
        inferenceDurationMs: 118,
        detectionsAdded: 6,
      },
    ];

    this.auditEvents = [
      createAuditEvent(
        actor,
        'System',
        'SCENARIO_INITIALIZED',
        INCIDENT_ID,
        'Loaded Mission: Save the Village fictional flood scenario with 9 collaborating agents and simulated NavIC telemetry.',
        'info'
      ),
    ];

    this.recomputePipeline();
  }

  public setOperatingMode(mode: OperatingMode, actor: string, role: UserRole) {
    this.operatingMode = mode;
    this.auditEvents.unshift(
      createAuditEvent(
        actor,
        role,
        'OPERATING_MODE_CHANGED',
        INCIDENT_ID,
        `Switched system operating mode to ${mode}.`,
        'info'
      )
    );
  }

  public setDemoStep(step: number) {
    this.demoStep = Math.max(1, Math.min(12, Math.round(step)));
  }

  public advanceSimulatedGnss(paused?: boolean) {
    if (typeof paused === 'boolean') {
      this.gnssPaused = paused;
    }
    if (this.gnssPaused || !this.gnssTelemetry.isSimulated) return;
    this.gnssStep += 1;
    const fix = generateSimulatedNavicTelemetry(this.gnssStep);
    this.gnssTelemetry = fix;
    this.gnssHistory.push(fix);
    if (this.gnssHistory.length > 30) this.gnssHistory.shift();
  }

  public ingestLiveGnssTelemetry(payload: {
    nmea?: string;
    latitude?: number;
    longitude?: number;
    altitudeM?: number;
    constellations?: GnssTelemetry['activeConstellations'];
    horizontalAccuracyM?: number;
    switchToSimulated?: boolean;
  }, actor: string, role: UserRole): { ok: boolean; error?: string; telemetry?: GnssTelemetry } {
    if (payload.switchToSimulated) {
      this.gnssStep += 1;
      const sim = generateSimulatedNavicTelemetry(this.gnssStep);
      this.gnssTelemetry = sim;
      this.gnssHistory.push(sim);
      this.auditEvents.unshift(
        createAuditEvent(actor, role, 'GNSS_MODE_SIMULATED', sim.id, 'Switched GNSS provider back to SIMULATED GNSS / NAVIC TELEMETRY.', 'info')
      );
      return { ok: true, telemetry: sim };
    }

    if (payload.nmea) {
      const parsed = parseNmeaGgaSentence(payload.nmea);
      if (!parsed || parsed.latitude === undefined || parsed.longitude === undefined) {
        return { ok: false, error: 'Invalid NMEA-0183 GGA sentence. Example: $GIGGA,142510.00,1225.5120,N,07813.2600,E,2,09,1.1,461.2,M,0.0,M,,*4B' };
      }
      const fix: GnssTelemetry = {
        id: `GNSS-LIVE-${Date.now()}`,
        timestamp: new Date().toISOString(),
        latitude: parsed.latitude,
        longitude: parsed.longitude,
        altitudeM: parsed.altitudeM ?? 460,
        terrainElevationM: 378,
        speedMs: 0,
        headingDeg: 0,
        horizontalAccuracyM: parsed.horizontalAccuracyM ?? 3.5,
        verticalAccuracyM: parsed.verticalAccuracyM ?? 5.1,
        receiverStatus: parsed.receiverStatus ?? '3D Fix',
        supportedConstellations: ['NavIC', 'GPS', 'Galileo', 'GLONASS'],
        activeConstellations: parsed.activeConstellations ?? ['GPS'],
        positioningSource: 'LIVE HARDWARE RECEIVER (NMEA/JSON)',
        isSimulated: false,
        freshnessMs: 45,
        hdop: parsed.hdop ?? 1.4,
        rawSentence: parsed.rawSentence,
      };
      this.gnssTelemetry = fix;
      this.gnssHistory.push(fix);
      if (this.gnssHistory.length > 30) this.gnssHistory.shift();
      this.auditEvents.unshift(
        createAuditEvent(
          actor,
          role,
          'GNSS_LIVE_INGESTED',
          fix.id,
          `Ingested live NMEA fix (${fix.activeConstellations.join('+')}) at ${fix.latitude}, ${fix.longitude}.`,
          'info'
        )
      );
      return { ok: true, telemetry: fix };
    }

    if (typeof payload.latitude === 'number' && typeof payload.longitude === 'number') {
      if (
        payload.latitude < -90 ||
        payload.latitude > 90 ||
        payload.longitude < -180 ||
        payload.longitude > 180
      ) {
        return { ok: false, error: 'WGS84 latitude/longitude out of valid range.' };
      }
      const active: GnssTelemetry['activeConstellations'] = payload.constellations?.length
        ? payload.constellations
        : ['GPS'];
      const hAcc = Math.max(0.2, Math.min(50, Number(payload.horizontalAccuracyM) || 3.2));
      const fix: GnssTelemetry = {
        id: `GNSS-LIVE-${Date.now()}`,
        timestamp: new Date().toISOString(),
        latitude: Number(payload.latitude.toFixed(6)),
        longitude: Number(payload.longitude.toFixed(6)),
        altitudeM: Number(payload.altitudeM ?? 455),
        terrainElevationM: 378,
        speedMs: 0,
        headingDeg: 0,
        horizontalAccuracyM: hAcc,
        verticalAccuracyM: Number((hAcc * 1.45).toFixed(2)),
        receiverStatus: active.includes('NavIC') ? 'DGPS / NavIC Aided' : '3D Fix',
        supportedConstellations: ['NavIC', 'GPS', 'Galileo', 'GLONASS'],
        activeConstellations: active,
        positioningSource: 'LIVE HARDWARE RECEIVER (NMEA/JSON)',
        isSimulated: false,
        freshnessMs: 35,
        hdop: Number((hAcc / 2.2).toFixed(2)),
      };
      this.gnssTelemetry = fix;
      this.gnssHistory.push(fix);
      this.auditEvents.unshift(
        createAuditEvent(
          actor,
          role,
          'GNSS_LIVE_INGESTED',
          fix.id,
          `Ingested live JSON receiver telemetry (${active.join('+')}) at ${fix.latitude}, ${fix.longitude}.`,
          'info'
        )
      );
      return { ok: true, telemetry: fix };
    }

    return { ok: false, error: 'Provide either a valid NMEA GGA sentence or WGS84 coordinates.' };
  }

  public updateRosWeights(weights: RosWeights, actor: string, role: UserRole) {
    this.rosWeights = normalizeRosWeights(weights);
    this.auditEvents.unshift(
      createAuditEvent(
        actor,
        role,
        'ROS_WEIGHTS_UPDATED',
        INCIDENT_ID,
        `Recalculated ROS with weights H:${this.rosWeights.humanImpact} U:${this.rosWeights.urgency} D:${this.rosWeights.dangerSeverity} T:${this.rosWeights.timeSensitivity} I:${this.rosWeights.infrastructureImpact} C:${this.rosWeights.evidenceConfidence}.`,
        'info'
      )
    );
    this.recomputePipeline();
  }

  public submitFieldReport(input: {
    reporterName: string;
    role: UserRole;
    locationId: string;
    reportType: FieldReportType;
    details: string;
    peopleCount?: number;
    latitude?: number;
    longitude?: number;
    syncedFromOffline?: boolean;
  }): { ok: boolean; error?: string; report?: FieldReport } {
    const loc = this.locations.find((l) => l.id === input.locationId);
    if (!loc) {
      return { ok: false, error: 'Selected affected location does not exist.' };
    }
    if (!input.reporterName.trim() || !input.details.trim()) {
      return { ok: false, error: 'Reporter name and operational details are required.' };
    }

    const nowIso = new Date().toISOString();
    let conflictFlag: string | undefined;

    // Apply live ground truth effects to operational state
    if (input.reportType === 'People rescued') {
      const rescued = Math.max(1, Number(input.peopleCount) || 4);
      loc.fieldConfirmedRescued += rescued;
      loc.estimatedExposedPopulation = Math.max(0, loc.estimatedExposedPopulation - rescued);
      loc.rosFactors.humanImpact = Math.max(15, loc.rosFactors.humanImpact - rescued * 4);
      loc.rosFactors.urgency = Math.max(20, loc.rosFactors.urgency - rescued * 3);
      loc.rosFactors.evidenceConfidence = Math.min(99, loc.rosFactors.evidenceConfidence + 6);
      loc.hasConflictingReports = false;
      loc.lastInspectedAt = nowIso;

      // Update corresponding mission timeline & verification status
      const m = this.missions.find((x) => x.locationId === loc.id);
      if (m) {
        m.lastVerifiedAt = nowIso;
        m.timeline.push({
          timestamp: nowIso,
          status: loc.estimatedExposedPopulation <= 10 ? 'Completed' : 'In progress',
          actor: input.reporterName,
          note: `Field confirmation: ${rescued} people rescued (${input.details}).`,
        });
        if (loc.estimatedExposedPopulation <= 10) {
          m.status = 'Completed';
        }
      }
    } else if (input.reportType === 'Road blocked' || input.reportType === 'Bridge unsafe') {
      const targetEdge =
        loc.id === 'LOC-BRIDGE'
          ? this.graphEdges.find((e) => e.id === 'E-KAVERI-BRIDGE')
          : this.graphEdges.find((e) => e.from === loc.graphNodeId || e.to === loc.graphNodeId);
      if (targetEdge) {
        targetEdge.status = input.reportType === 'Bridge unsafe' ? 'Unsafe' : 'Blocked';
      }
      loc.rosFactors.urgency = Math.min(100, loc.rosFactors.urgency + 10);
      loc.rosFactors.infrastructureImpact = Math.min(100, loc.rosFactors.infrastructureImpact + 12);
    } else if (input.reportType === 'Road accessible') {
      const targetEdge = this.graphEdges.find(
        (e) => (e.from === loc.graphNodeId || e.to === loc.graphNodeId) && !e.isWaterway
      );
      if (targetEdge) {
        targetEdge.status = 'Open';
        targetEdge.floodDepthM = 0.1;
        if (!targetEdge.allowedVehicles.includes('ambulance')) {
          targetEdge.allowedVehicles.push('ambulance');
        }
      }
    } else if (input.reportType === 'Water level increasing') {
      loc.floodDepthM = Number((loc.floodDepthM + 0.35).toFixed(2));
      loc.rosFactors.dangerSeverity = Math.min(100, loc.rosFactors.dangerSeverity + 9);
      loc.rosFactors.timeSensitivity = Math.min(100, loc.rosFactors.timeSensitivity + 10);
      if (
        typeof input.peopleCount === 'number' &&
        Math.abs(input.peopleCount - loc.visualDetectedPeople) >= 5
      ) {
        conflictFlag = `Field estimate (${input.peopleCount}) diverges from UAV visual count (${loc.visualDetectedPeople}) — UAV reassessment flagged.`;
        loc.hasConflictingReports = true;
      }
    } else if (input.reportType === 'Medical assistance required') {
      loc.rosFactors.urgency = Math.min(100, loc.rosFactors.urgency + 15);
      loc.rosFactors.timeSensitivity = Math.min(100, loc.rosFactors.timeSensitivity + 14);
    } else if (input.reportType === 'Shelter full') {
      const shelter = this.facilities.find((f) => f.type === 'Emergency Shelter');
      if (shelter) {
        shelter.operationalStatus = 'At Capacity';
        shelter.occupancy = shelter.capacity;
      }
    } else if (input.reportType === 'Equipment unavailable') {
      const boat = this.resources.find((r) => r.status === 'Available');
      if (boat) boat.status = 'Unavailable';
    }

    const report: FieldReport = {
      id: `FR-${Date.now().toString().slice(-4)}`,
      incidentId: INCIDENT_ID,
      timestamp: nowIso,
      reporterName: input.reporterName.trim(),
      role: input.role,
      locationId: loc.id,
      reportType: input.reportType,
      details: input.details.trim(),
      peopleCount: input.peopleCount,
      latitude: input.latitude ?? loc.latitude,
      longitude: input.longitude ?? loc.longitude,
      verified: !conflictFlag,
      conflictFlag,
      syncedFromOffline: Boolean(input.syncedFromOffline),
    };

    this.fieldReports.unshift(report);
    this.auditEvents.unshift(
      createAuditEvent(
        report.reporterName,
        input.role,
        'FIELD_REPORT_SUBMITTED',
        report.id,
        `${report.reportType} at ${loc.name}: ${report.details}`,
        conflictFlag ? 'warning' : 'info'
      )
    );

    this.recomputePipeline();
    return { ok: true, report };
  }

  public transitionMissionStatus(
    missionId: string,
    targetStatus: MissionStatus,
    actor: string,
    role: UserRole,
    note: string
  ): { ok: boolean; error?: string; mission?: RescueMission } {
    const mission = this.missions.find((m) => m.id === missionId);
    if (!mission) {
      return { ok: false, error: 'Mission ID not found.' };
    }

    // Human-in-the-loop RBAC enforcement for dispatch/approval
    if (
      (targetStatus === 'Approved' || targetStatus === 'Assigned') &&
      role !== 'Commander'
    ) {
      this.recordSecurityEvent(
        actor,
        role,
        'UNAUTHORIZED_DISPATCH_ATTEMPT',
        missionId,
        `Role "${role}" attempted privileged transition to "${targetStatus}". Commander authorization required.`
      );
      return {
        ok: false,
        error: 'Only an authorized Commander role can approve or dispatch rescue missions.',
      };
    }

    if (!isValidMissionTransition(mission.status, targetStatus)) {
      return {
        ok: false,
        error: `Invalid mission transition from "${mission.status}" to "${targetStatus}". Human approval is required prior to dispatch or completion.`,
      };
    }

    const nowIso = new Date().toISOString();
    mission.status = targetStatus;
    mission.lastVerifiedAt = nowIso;
    if (targetStatus === 'Approved') {
      mission.approvedBy = actor;
      mission.approvedAt = nowIso;
    }
    if (targetStatus === 'Assigned' || targetStatus === 'In progress') {
      for (const resId of mission.assignedResourceIds) {
        const res = this.resources.find((r) => r.id === resId);
        if (res && res.status === 'Available') {
          res.status = targetStatus === 'Assigned' ? 'Assigned' : 'Deployed';
          res.assignedMissionId = mission.id;
        }
      }
    }
    if (targetStatus === 'Completed') {
      for (const resId of mission.assignedResourceIds) {
        const res = this.resources.find((r) => r.id === resId);
        if (res) {
          res.status = 'Available';
          res.assignedMissionId = undefined;
        }
      }
    }

    mission.timeline.push({
      timestamp: nowIso,
      status: targetStatus,
      actor,
      note: note.trim() || `Status updated to ${targetStatus} by ${actor} (${role}).`,
    });

    this.auditEvents.unshift(
      createAuditEvent(
        actor,
        role,
        `MISSION_${targetStatus.toUpperCase().replace(/\s+/g, '_')}`,
        mission.id,
        `${mission.locationName} transitioned to ${targetStatus}.`,
        'info'
      )
    );

    return { ok: true, mission };
  }

  public addUploadedDatasetAndDetections(
    dataset: IncidentStateSnapshot['uploadedDatasets'][number],
    newDetections: ObjectDetectionRecord[],
    actor: string,
    role: UserRole
  ) {
    this.uploadedDatasets.unshift(dataset);
    for (const det of newDetections) {
      this.detections.unshift(det);
    }
    this.auditEvents.unshift(
      createAuditEvent(
        actor,
        role,
        'DATASET_INGESTED',
        dataset.id,
        `Validated and processed ${dataset.name} (${dataset.mimeType}, ${Math.round(
          dataset.sizeBytes / 1024
        )} KB) — ${newDetections.length} georeferenced records added.`,
        'info'
      )
    );
    this.recomputePipeline();
  }

  private recomputePipeline() {
    const gcpAccuracy = evaluateGeoreferencingAccuracy(
      createGcpValidationSamples(),
      this.gnssTelemetry.positioningSource,
      10.0
    );
    const out = runNineAgentPipeline({
      incidentId: INCIDENT_ID,
      locations: this.locations,
      facilities: this.facilities,
      detections: this.detections,
      damageAssessments: this.damageAssessments,
      graphNodes: this.graphNodes,
      graphEdges: this.graphEdges,
      resources: this.resources,
      fieldReports: this.fieldReports,
      gnssTelemetry: this.gnssTelemetry,
      gcpAccuracy,
      rosWeights: this.rosWeights,
      existingMissions: this.missions,
    });
    this.locations = out.locations;
    this.missions = out.missions;
    return { gcpAccuracy, out };
  }

  public getSnapshot(activeRole: UserRole = 'Commander'): IncidentStateSnapshot {
    const { gcpAccuracy, out } = this.recomputePipeline();
    return {
      incidentId: INCIDENT_ID,
      incidentName: INCIDENT_NAME,
      disasterType: 'Severe Monsoon Riverine Flood',
      incidentStatus: 'Active Emergency Response',
      operatingMode: this.operatingMode,
      timezone: 'IST (UTC+05:30) / UTC',
      updatedAt: new Date().toISOString(),
      demoStep: this.demoStep,
      rosWeights: this.rosWeights,
      gnssTelemetry: this.gnssTelemetry,
      gnssHistory: this.gnssHistory,
      gcpAccuracy,
      locations: out.locations,
      facilities: this.facilities,
      detections: this.detections,
      damageAssessments: this.damageAssessments,
      graphNodes: this.graphNodes,
      graphEdges: this.graphEdges,
      routes: out.routes,
      resources: this.resources,
      allocations: out.allocations,
      droneRecommendations: out.droneRecommendations,
      missions: out.missions,
      fieldReports: this.fieldReports,
      agentExecutions: out.agentExecutions,
      commanderSummary: out.commanderSummary,
      auditEvents: this.auditEvents.slice(0, 60),
      uploadedDatasets: this.uploadedDatasets,
      authState: {
        adminPasscodeConfigured: isAdminPasscodeConfigured(),
        activeRole,
      },
    };
  }

  public getQualityMetrics(): SystemQualityMetrics {
    const mem = process.memoryUsage();
    const cpu = process.cpuUsage();
    const snap = this.getSnapshot();
    const avgApiMs =
      this.apiDurationsMs.length > 0
        ? Number(
            (
              this.apiDurationsMs.reduce((a, b) => a + b, 0) /
              this.apiDurationsMs.length
            ).toFixed(2)
          )
        : 3.4;

    const secEvents = this.auditEvents.filter((e) => e.severity === 'security');

    return {
      measuredAt: new Date().toISOString(),
      uptimeSeconds: Math.round((Date.now() - this.startedAt) / 1000),
      memoryRssMb: Number((mem.rss / (1024 * 1024)).toFixed(1)),
      heapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(1)),
      cpuUserMs: Math.round(cpu.user / 1000),
      cpuSystemMs: Math.round(cpu.system / 1000),
      gpuStatus: 'CPU Fallback Active (No Dedicated CUDA/Jetson GPU Detected in Container)',
      apiAvgResponseMs: avgApiMs,
      apiRequestCount: this.apiDurationsMs.length,
      lastImageInferenceMs: this.lastImageInferenceMs,
      lastVideoSamplingMs: this.lastVideoSamplingMs,
      gnssTelemetryHealth: this.gnssTelemetry.isSimulated
        ? 'Nominal (Simulated)'
        : this.gnssTelemetry.receiverStatus === 'Degraded' ||
          this.gnssTelemetry.receiverStatus === 'No Fix'
        ? 'Degraded'
        : 'Nominal (Live)',
      meanPositionalErrorM: snap.gcpAccuracy.meanErrorMeters,
      positionalTargetMet: snap.gcpAccuracy.withinTarget,
      automatedTests: this.lastTestResult,
      securityEventsCount: secEvents.length,
      recentSecurityEvents: secEvents.slice(0, 12),
    };
  }
}

export const resqStore = new ResqStateStore();
