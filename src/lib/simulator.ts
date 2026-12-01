import {
  IncidentStateSnapshot,
  WhatIfComparisonResult,
  WhatIfScenarioInput,
} from '../types/resq';
import { runNineAgentPipeline } from './agents';

/**
 * Isolated What-If Disaster Simulator.
 * Deep-clones the live incident state so simulated perturbations NEVER mutate genuine incident records.
 */
export function runWhatIfSimulation(
  liveState: IncidentStateSnapshot,
  scenario: WhatIfScenarioInput
): WhatIfComparisonResult {
  // Deep clone inputs for strict isolation
  const simLocations = structuredClone(liveState.locations);
  const simEdges = structuredClone(liveState.graphEdges);
  const simFacilities = structuredClone(liveState.facilities);
  const simResources = structuredClone(liveState.resources);
  const simFieldReports = structuredClone(liveState.fieldReports);

  const commanderNotes: string[] = [];

  // 1. Water level delta
  if (scenario.waterLevelDeltaM > 0) {
    for (const loc of simLocations) {
      loc.floodDepthM = Number((loc.floodDepthM + scenario.waterLevelDeltaM).toFixed(2));
      loc.rosFactors.dangerSeverity = Math.min(
        100,
        Math.round(loc.rosFactors.dangerSeverity + scenario.waterLevelDeltaM * 12)
      );
      loc.rosFactors.urgency = Math.min(
        100,
        Math.round(loc.rosFactors.urgency + scenario.waterLevelDeltaM * 10)
      );
      loc.rosFactors.timeSensitivity = Math.min(
        100,
        Math.round(loc.rosFactors.timeSensitivity + scenario.waterLevelDeltaM * 9)
      );
    }
    for (const edge of simEdges) {
      edge.floodDepthM = Number((edge.floodDepthM + scenario.waterLevelDeltaM).toFixed(2));
      if (!edge.isWaterway && edge.floodDepthM > 0.35 && edge.status === 'Open') {
        edge.status = 'Flooded';
      }
      if (!edge.isWaterway && edge.floodDepthM > 1.2) {
        edge.allowedVehicles = edge.allowedVehicles.filter(
          (v) => v === 'boat' || v === 'amphibious'
        );
        if (!edge.allowedVehicles.includes('boat')) edge.allowedVehicles.push('boat');
      }
    }
    commanderNotes.push(
      `Water rise (+${scenario.waterLevelDeltaM.toFixed(1)}m) deepens inundation across low-lying wards and forces additional corridors into boat-only access.`
    );
  }

  // 2. Kaveri Central Bridge blocked
  if (scenario.kaveriBridgeBlocked) {
    const bridgeEdge = simEdges.find((e) => e.id === 'E-KAVERI-BRIDGE');
    if (bridgeEdge) {
      bridgeEdge.status = 'Blocked';
      bridgeEdge.allowedVehicles = [];
    }
    const bridgeLoc = simLocations.find((l) => l.id === 'LOC-BRIDGE');
    if (bridgeLoc) {
      bridgeLoc.rosFactors.infrastructureImpact = 100;
      bridgeLoc.rosFactors.urgency = Math.min(100, bridgeLoc.rosFactors.urgency + 14);
      bridgeLoc.rosFactors.timeSensitivity = Math.min(
        100,
        bridgeLoc.rosFactors.timeSensitivity + 12
      );
    }
    for (const eastId of ['LOC-WARD4', 'LOC-LOWLAND', 'LOC-MARKET']) {
      const l = simLocations.find((x) => x.id === eastId);
      if (l) {
        l.rosFactors.urgency = Math.min(100, l.rosFactors.urgency + 8);
      }
    }
    commanderNotes.push(
      'Kaveri Central Bridge blocked: eastern village wards are severed from direct SH-44 road access — Route Agent automatically reroutes ambulances/4x4s via North Ridge Bypass and shifts priority rescues to waterway boat corridors.'
    );
  }

  // 3. Hospital power outage
  if (scenario.hospitalPowerOutage) {
    const hosp = simFacilities.find((f) => f.id === 'FAC-HOSP-01');
    if (hosp) hosp.operationalStatus = 'Power Outage';
    const subLoc = simLocations.find((l) => l.id === 'LOC-PUMP');
    if (subLoc) {
      subLoc.rosFactors.urgency = Math.min(100, subLoc.rosFactors.urgency + 20);
      subLoc.rosFactors.infrastructureImpact = 100;
      subLoc.rosFactors.timeSensitivity = Math.min(100, subLoc.rosFactors.timeSensitivity + 18);
      if (!subLoc.cascadingRisks.some((r) => r.includes('Hospital power'))) {
        subLoc.cascadingRisks.push('Hospital power outage requires immediate 65kVA generator deployment');
      }
    }
    commanderNotes.push(
      'District Hospital power outage elevates Substation/Generator priority and triggers mobile 65kVA generator allocation.'
    );
  }

  // 4. Boat Alpha-1 unavailable
  if (scenario.boatOneUnavailable) {
    const boat1 = simResources.find((r) => r.id === 'RES-BOAT-1');
    if (boat1) boat1.status = 'Unavailable';
    commanderNotes.push(
      'Motor Boat Alpha-1 marked unavailable: Resource Optimizer shifts Boat Bravo-2 and Amphibious Carrier to cover critical rooftop extractions.'
    );
  }

  // 5. New stranded group reported
  if (scenario.newStrandedGroupCount > 0) {
    const market = simLocations.find((l) => l.id === 'LOC-MARKET');
    if (market) {
      market.estimatedExposedPopulation += scenario.newStrandedGroupCount;
      market.visualDetectedPeople += Math.round(scenario.newStrandedGroupCount * 0.6);
      market.rosFactors.humanImpact = Math.min(
        100,
        market.rosFactors.humanImpact + Math.min(38, scenario.newStrandedGroupCount * 2)
      );
      market.rosFactors.urgency = Math.min(100, market.rosFactors.urgency + 24);
      market.rosFactors.timeSensitivity = Math.min(100, market.rosFactors.timeSensitivity + 20);
    }
    commanderNotes.push(
      `New group of ${scenario.newStrandedGroupCount} stranded residents reported at Old Bazaar & Panchayat Hall — ROS surges and reorders extraction sequence.`
    );
  }

  // 6. Northern road cleared
  if (scenario.northernRoadCleared) {
    const northEdge = simEdges.find((e) => e.id === 'E-HOSP-NORTH');
    if (northEdge) {
      northEdge.status = 'Open';
      northEdge.floodDepthM = 0.08;
      northEdge.allowedVehicles = ['ambulance', 'truck_4x4', 'amphibious', 'foot'];
    }
    commanderNotes.push(
      'North Ridge Bypass cleared: ALS Ambulance-04 gains fast road access to eastern school shelter.'
    );
  }

  // 7. Main shelter full
  if (scenario.mainShelterFull) {
    const shelter = simFacilities.find((f) => f.id === 'FAC-SHELTER-01');
    if (shelter) {
      shelter.operationalStatus = 'At Capacity';
      shelter.occupancy = shelter.capacity;
    }
    commanderNotes.push(
      'Govt School Shelter reached 100% capacity: evacuee staging redirected to District Relief Overflow.'
    );
  }

  if (commanderNotes.length === 0) {
    commanderNotes.push(
      'No scenario changes toggled yet. Modify one or more disaster conditions to compare recalculated priorities, routes, and allocations.'
    );
  }

  // Execute isolated 9-agent recalculation
  const simResult = runNineAgentPipeline({
    incidentId: liveState.incidentId,
    locations: simLocations,
    facilities: simFacilities,
    detections: liveState.detections,
    damageAssessments: liveState.damageAssessments,
    graphNodes: liveState.graphNodes,
    graphEdges: simEdges,
    resources: simResources,
    fieldReports: simFieldReports,
    gnssTelemetry: liveState.gnssTelemetry,
    gcpAccuracy: liveState.gcpAccuracy,
    rosWeights: liveState.rosWeights,
  });

  const baseRouteByLoc = new Map(liveState.routes.map((r) => [r.locationId, r]));
  const simRouteByLoc = new Map(simResult.routes.map((r) => [r.locationId, r]));
  const baseLocById = new Map(liveState.locations.map((l) => [l.id, l]));

  const locationDiffs = simResult.locations.map((simLoc) => {
    const baseLoc = baseLocById.get(simLoc.id)!;
    const baseRoute = baseRouteByLoc.get(simLoc.id);
    const simRoute = simRouteByLoc.get(simLoc.id);
    const deltaRos = Number((simLoc.rosScore - baseLoc.rosScore).toFixed(1));
    const baseMin = baseRoute?.estimatedMinutes ?? 0;
    const simMin = simRoute?.estimatedMinutes ?? 0;
    const baseVeh = baseRoute?.vehicleType ?? 'boat';
    const simVeh = simRoute?.vehicleType ?? 'boat';

    return {
      locationId: simLoc.id,
      name: simLoc.name,
      baselineRos: baseLoc.rosScore,
      simulatedRos: simLoc.rosScore,
      deltaRos,
      baselineAccess: baseLoc.accessibilityStatus,
      simulatedAccess: simLoc.accessibilityStatus,
      baselineRouteMin: baseMin,
      simulatedRouteMin: simMin,
      baselineVehicle: baseVeh,
      simulatedVehicle: simVeh,
      changed:
        Math.abs(deltaRos) >= 0.5 ||
        baseLoc.accessibilityStatus !== simLoc.accessibilityStatus ||
        baseVeh !== simVeh ||
        Math.abs(simMin - baseMin) >= 0.5,
    };
  });

  const avg = (vals: number[]) =>
    vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)) : 0;

  return {
    isSimulation: true,
    simulatedAt: new Date().toISOString(),
    scenario,
    baselineSummary: {
      topLocationId: liveState.locations[0]?.id ?? '',
      topLocationName: liveState.locations[0]?.name ?? '',
      topRos: liveState.locations[0]?.rosScore ?? 0,
      reachableRoadCount: liveState.routes.filter(
        (r) => r.reachable && (r.vehicleType === 'ambulance' || r.vehicleType === 'truck_4x4')
      ).length,
      availableBoats: liveState.resources.filter(
        (r) => r.type === 'Motor Boat' && r.status !== 'Unavailable'
      ).length,
      avgRos: avg(liveState.locations.map((l) => l.rosScore)),
    },
    simulatedSummary: {
      topLocationId: simResult.locations[0]?.id ?? '',
      topLocationName: simResult.locations[0]?.name ?? '',
      topRos: simResult.locations[0]?.rosScore ?? 0,
      reachableRoadCount: simResult.routes.filter(
        (r) => r.reachable && (r.vehicleType === 'ambulance' || r.vehicleType === 'truck_4x4')
      ).length,
      availableBoats: simResources.filter(
        (r) => r.type === 'Motor Boat' && r.status !== 'Unavailable'
      ).length,
      avgRos: avg(simResult.locations.map((l) => l.rosScore)),
    },
    locationDiffs,
    allocationDiffs: simResult.allocations,
    commanderNotes,
  };
}
