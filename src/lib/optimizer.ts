import {
  AffectedLocation,
  RescueResource,
  ResourceAllocationDecision,
  RouteRecommendation,
} from '../types/resq';

/**
 * Deterministic Resource Scarcity Optimizer.
 * Assigns limited rescue teams, boats, ambulances, and relief supplies across competing
 * affected locations without duplicate allocation, respecting route vehicle feasibility.
 * Never auto-dispatches; every output carries requiresHumanApproval = true.
 */
export function optimizeResourceAllocation(
  locations: AffectedLocation[],
  routes: RouteRecommendation[],
  resources: RescueResource[]
): ResourceAllocationDecision[] {
  const routeByLoc = new Map(routes.map((r) => [r.locationId, r]));
  const sortedLocations = [...locations].sort((a, b) => b.rosScore - a.rosScore);

  // Track already-allocated resource IDs in this planning pass to avoid duplicates
  const claimedIds = new Set<string>();
  const availablePool = resources.filter((r) => r.status !== 'Unavailable');

  const decisions: ResourceAllocationDecision[] = [];

  for (const loc of sortedLocations) {
    const route = routeByLoc.get(loc.id);
    const neededVehicle = route?.reachable ? route.vehicleType : 'boat';
    const assigned: RescueResource[] = [];
    const alternatives: string[] = [];

    // 1. Primary transport/extraction asset compatible with route modality
    const compatibleTransport = availablePool.filter(
      (r) =>
        !claimedIds.has(r.id) &&
        (r.type === 'Motor Boat' || r.type === 'Ambulance' || r.type === 'Rescue Team') &&
        (neededVehicle === 'boat'
          ? r.vehicleCapability === 'boat' || r.vehicleCapability === 'amphibious'
          : r.vehicleCapability === neededVehicle ||
            r.vehicleCapability === 'amphibious' ||
            r.vehicleCapability === 'truck_4x4')
    );

    if (compatibleTransport.length > 0) {
      // Pick highest capacity match suited to estimated people
      compatibleTransport.sort((a, b) => b.capacityPeople - a.capacityPeople);
      const chosen = compatibleTransport[0];
      assigned.push(chosen);
      claimedIds.add(chosen.id);

      for (const alt of compatibleTransport.slice(1, 3)) {
        alternatives.push(
          `${alt.name} (${alt.type}, cap ${alt.capacityPeople}) held in reserve for secondary zones`
        );
      }
    } else {
      alternatives.push(
        `No idle ${neededVehicle.replace('_', ' ')} units remaining; staged turnaround from prior mission required`
      );
    }

    // 2. Pair a Rescue Team or Medical Kit / Supplies for Critical/High priority zones
    if (loc.rosScore >= 65) {
      const supportMatch = availablePool.find(
        (r) =>
          !claimedIds.has(r.id) &&
          (r.type === 'Rescue Team' || r.type === 'Medical Kit' || r.type === 'Food & Water')
      );
      if (supportMatch) {
        assigned.push(supportMatch);
        claimedIds.add(supportMatch.id);
      }
    }

    // 3. Assign generator if cascading power risk is present and generator is available
    if (loc.cascadingRisks.some((c) => c.toLowerCase().includes('power'))) {
      const gen = availablePool.find((r) => !claimedIds.has(r.id) && r.type === 'Generator');
      if (gen) {
        assigned.push(gen);
        claimedIds.add(gen.id);
      }
    }

    const estMin = route?.reachable ? route.estimatedMinutes : 0;
    const rationale =
      assigned.length > 0
        ? `Ranked ROS ${loc.rosScore}/100 (${loc.riskCategory}). Assigned ${assigned
            .map((r) => r.name)
            .join(' + ')} matching ${neededVehicle.replace('_', ' ')} route feasibility (~${estMin} min ETA) for ~${loc.estimatedExposedPopulation} estimated exposed residents.`
        : `Ranked ROS ${loc.rosScore}/100 (${loc.riskCategory}), but all compatible ${neededVehicle.replace(
            '_',
            ' '
          )} units are already committed to higher-priority missions. Queued for immediate next-cycle redeployment.`;

    decisions.push({
      locationId: loc.id,
      locationName: loc.name,
      priorityScore: loc.rosScore,
      assignedResourceIds: assigned.map((r) => r.id),
      assignedResourceNames: assigned.map((r) => r.name),
      recommendedVehicle: neededVehicle,
      estimatedTravelMin: estMin,
      rationale,
      alternativesConsidered: alternatives,
      requiresHumanApproval: true,
    });
  }

  return decisions;
}
