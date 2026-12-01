import {
  GraphEdge,
  GraphNode,
  RouteRecommendation,
  VehicleCapability,
} from '../types/resq';

interface PathResult {
  reachable: boolean;
  costMinutes: number;
  distanceKm: number;
  pathNodeIds: string[];
  usedEdges: GraphEdge[];
}

function getVehicleSpeedKmh(vehicle: VehicleCapability, edge: GraphEdge): number {
  if (vehicle === 'boat') {
    return edge.isWaterway ? 18 : 12;
  }
  if (vehicle === 'amphibious') {
    return edge.floodDepthM > 0.4 || edge.isWaterway ? 16 : 28;
  }
  if (vehicle === 'truck_4x4') {
    return edge.floodDepthM > 0.25 ? 18 : 34;
  }
  if (vehicle === 'ambulance') {
    return edge.floodDepthM > 0.15 ? 20 : 42;
  }
  return 4.5;
}

function isEdgePassable(edge: GraphEdge, vehicle: VehicleCapability): boolean {
  if (edge.status === 'Blocked' || edge.status === 'Unsafe') {
    // Waterways remain navigable for boats unless explicitly blocked by debris
    if (vehicle === 'boat' && edge.isWaterway && edge.status !== 'Blocked') {
      return true;
    }
    return false;
  }

  if (!edge.allowedVehicles.includes(vehicle)) {
    // Motor boats can traverse flooded roads > 0.55m deep
    if (vehicle === 'boat' && edge.floodDepthM >= 0.55) {
      return true;
    }
    return false;
  }

  if (vehicle === 'ambulance' && edge.floodDepthM > 0.28) return false;
  if (vehicle === 'truck_4x4' && edge.floodDepthM > 0.65) return false;
  if (vehicle === 'foot' && edge.floodDepthM > 0.45) return false;

  return true;
}

/**
 * Deterministic Dijkstra shortest/safest path calculator for rescue vehicles.
 */
export function computeShortestPath(
  nodes: GraphNode[],
  edges: GraphEdge[],
  originNodeId: string,
  targetNodeId: string,
  vehicle: VehicleCapability,
  excludedEdgeIds: Set<string> = new Set()
): PathResult {
  if (originNodeId === targetNodeId) {
    return {
      reachable: true,
      costMinutes: 0,
      distanceKm: 0,
      pathNodeIds: [originNodeId],
      usedEdges: [],
    };
  }

  const adj = new Map<string, { neighbor: string; edge: GraphEdge }[]>();
  for (const node of nodes) {
    adj.set(node.id, []);
  }

  for (const edge of edges) {
    if (excludedEdgeIds.has(edge.id)) continue;
    if (!isEdgePassable(edge, vehicle)) continue;
    adj.get(edge.from)?.push({ neighbor: edge.to, edge });
    adj.get(edge.to)?.push({ neighbor: edge.from, edge });
  }

  const dist = new Map<string, number>();
  const prevNode = new Map<string, string>();
  const prevEdge = new Map<string, GraphEdge>();
  const visited = new Set<string>();

  for (const node of nodes) {
    dist.set(node.id, Infinity);
  }
  dist.set(originNodeId, 0);

  while (visited.size < nodes.length) {
    let current: string | null = null;
    let best = Infinity;
    for (const [id, d] of dist.entries()) {
      if (!visited.has(id) && d < best) {
        best = d;
        current = id;
      }
    }

    if (!current || best === Infinity) break;
    if (current === targetNodeId) break;
    visited.add(current);

    const neighbors = adj.get(current) ?? [];
    for (const { neighbor, edge } of neighbors) {
      if (visited.has(neighbor)) continue;
      const speedKmh = getVehicleSpeedKmh(vehicle, edge);
      const floodPenalty = edge.status === 'Flooded' && vehicle !== 'boat' ? 1.45 : 1.0;
      const edgeMinutes = (edge.distanceKm / speedKmh) * 60 * floodPenalty;
      const candidate = best + edgeMinutes;
      if (candidate < (dist.get(neighbor) ?? Infinity)) {
        dist.set(neighbor, candidate);
        prevNode.set(neighbor, current);
        prevEdge.set(neighbor, edge);
      }
    }
  }

  const finalCost = dist.get(targetNodeId) ?? Infinity;
  if (!Number.isFinite(finalCost)) {
    return {
      reachable: false,
      costMinutes: Infinity,
      distanceKm: Infinity,
      pathNodeIds: [],
      usedEdges: [],
    };
  }

  const pathNodeIds: string[] = [];
  const usedEdges: GraphEdge[] = [];
  let cursor: string | undefined = targetNodeId;
  while (cursor) {
    pathNodeIds.unshift(cursor);
    const e = prevEdge.get(cursor);
    if (e) usedEdges.unshift(e);
    cursor = prevNode.get(cursor);
  }

  const distanceKm = Number(
    usedEdges.reduce((sum, e) => sum + e.distanceKm, 0).toFixed(2)
  );

  return {
    reachable: true,
    costMinutes: Number(finalCost.toFixed(1)),
    distanceKm,
    pathNodeIds,
    usedEdges,
  };
}

/**
 * Computes primary and alternative rescue routes for a target location across vehicle modalities.
 */
export function planRouteForLocation(
  nodes: GraphNode[],
  edges: GraphEdge[],
  locationId: string,
  originNodeId: string,
  targetNodeId: string,
  preferredVehicles: VehicleCapability[] = ['ambulance', 'truck_4x4', 'amphibious', 'boat']
): RouteRecommendation {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const toCoords = (ids: string[]): [number, number][] =>
    ids
      .map((id) => nodeMap.get(id))
      .filter((n): n is GraphNode => Boolean(n))
      .map((n) => [n.latitude, n.longitude]);

  const candidates: { vehicle: VehicleCapability; result: PathResult }[] = [];
  for (const vehicle of preferredVehicles) {
    const result = computeShortestPath(nodes, edges, originNodeId, targetNodeId, vehicle);
    if (result.reachable) {
      candidates.push({ vehicle, result });
    }
  }

  const warnings: string[] = [];
  const blockedBridges = edges.filter((e) => e.isBridge && (e.status === 'Blocked' || e.status === 'Unsafe'));
  for (const b of blockedBridges) {
    warnings.push(`${b.name} is ${b.status.toLowerCase()} — road vehicles rerouted.`);
  }

  if (candidates.length === 0) {
    return {
      locationId,
      originNodeId,
      targetNodeId,
      vehicleType: 'boat',
      reachable: false,
      distanceKm: 0,
      estimatedMinutes: 0,
      pathNodeIds: [],
      pathCoordinates: [],
      edgeStatuses: [],
      warnings: [
        ...warnings,
        'No surface or waterway route currently passable; helicopter hoist or embankment clearance required.',
      ],
    };
  }

  // Prefer fastest safe modality
  candidates.sort((a, b) => a.result.costMinutes - b.result.costMinutes);
  const primary = candidates[0];

  // Try to compute an alternative route (either another modality or excluding the first non-trivial primary edge)
  let alternativeRoute: RouteRecommendation['alternativeRoute'];
  if (candidates.length > 1) {
    const alt = candidates[1];
    alternativeRoute = {
      vehicleType: alt.vehicle,
      distanceKm: alt.result.distanceKm,
      estimatedMinutes: alt.result.costMinutes,
      pathNodeIds: alt.result.pathNodeIds,
      pathCoordinates: toCoords(alt.result.pathNodeIds),
      note: `Alternative ${alt.vehicle.replace('_', ' ')} corridor if primary access degrades.`,
    };
  } else if (primary.result.usedEdges.length > 1) {
    const excluded = new Set([primary.result.usedEdges[0].id]);
    const detour = computeShortestPath(
      nodes,
      edges,
      originNodeId,
      targetNodeId,
      primary.vehicle,
      excluded
    );
    if (detour.reachable) {
      alternativeRoute = {
        vehicleType: primary.vehicle,
        distanceKm: detour.distanceKm,
        estimatedMinutes: detour.costMinutes,
        pathNodeIds: detour.pathNodeIds,
        pathCoordinates: toCoords(detour.pathNodeIds),
        note: `Detour bypassing ${primary.result.usedEdges[0].name}.`,
      };
    }
  }

  if (primary.vehicle === 'boat') {
    warnings.push('Road approaches inundated — motor boat / waterway dispatch required.');
  }

  return {
    locationId,
    originNodeId,
    targetNodeId,
    vehicleType: primary.vehicle,
    reachable: true,
    distanceKm: primary.result.distanceKm,
    estimatedMinutes: primary.result.costMinutes,
    pathNodeIds: primary.result.pathNodeIds,
    pathCoordinates: toCoords(primary.result.pathNodeIds),
    edgeStatuses: primary.result.usedEdges.map((e) => ({
      edgeId: e.id,
      name: e.name,
      status: e.status,
    })),
    alternativeRoute,
    warnings,
  };
}
