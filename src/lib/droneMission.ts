import {
  AffectedLocation,
  DroneMissionRecommendation,
  GnssTelemetry,
  GraphEdge,
} from '../types/resq';
import { haversineDistanceMeters } from './georeferencing';

/**
 * Next Best Drone Mission recommender (advisory — not an autonomous flight controller).
 * Scores candidate zones by Value of Information (VoI):
 * priority importance, low evidence confidence, conflicting field reports,
 * nearby uninspected/blocked bridges, distance from UAV, and battery margin.
 */
export function recommendNextDroneMissions(
  locations: AffectedLocation[],
  edges: GraphEdge[],
  uavTelemetry: GnssTelemetry,
  availableBatteryPct = 78
): DroneMissionRecommendation[] {
  const blockedBridgeCount = edges.filter(
    (e) => e.isBridge && (e.status === 'Blocked' || e.status === 'Unsafe')
  ).length;

  const recs: DroneMissionRecommendation[] = locations.map((loc) => {
    const distMeters = haversineDistanceMeters(
      uavTelemetry.latitude,
      uavTelemetry.longitude,
      loc.latitude,
      loc.longitude
    );
    const distanceKm = Number((distMeters / 1000).toFixed(2));
    // Round-trip cruise + 4 min hover orbit
    const flightDurationMin = Number((distanceKm * 3.8 + 4.5).toFixed(1));
    const estimatedBatteryPct = Math.min(95, Math.round(flightDurationMin * 2.6 + 6));

    const uncertaintyGap = Math.max(0, 100 - loc.rosFactors.evidenceConfidence);
    const conflictBonus = loc.hasConflictingReports ? 22 : 0;
    const bridgeBonus =
      loc.accessibilityStatus.includes('Bridge') && blockedBridgeCount > 0 ? 12 : 0;
    const batteryPenalty = estimatedBatteryPct > availableBatteryPct - 15 ? 30 : 0;
    const distancePenalty = Math.min(18, distanceKm * 3.2);

    const informationBenefitScore = Math.max(
      12,
      Math.min(
        99,
        Math.round(
          loc.rosScore * 0.42 +
            uncertaintyGap * 0.48 +
            conflictBonus +
            bridgeBonus -
            distancePenalty -
            batteryPenalty
        )
      )
    );

    const targetGaps: string[] = [];
    if (uncertaintyGap >= 25) {
      targetGaps.push(
        `Low evidence confidence (${loc.rosFactors.evidenceConfidence}/100) — high value from nadir + oblique verification`
      );
    }
    if (loc.hasConflictingReports) {
      targetGaps.push('Conflicting field report vs prior satellite classification requires visual resolution');
    }
    if (loc.accessibilityStatus.includes('Bridge') || loc.accessibilityStatus.includes('Boat')) {
      targetGaps.push('Verify approach embankment stability and boat launch clearance');
    }
    if (loc.visualDetectedPeople > 0 && loc.fieldConfirmedStranded === null) {
      targetGaps.push('Visual detections not yet field-confirmed — confirm rooftop occupancy');
    }
    if (targetGaps.length === 0) {
      targetGaps.push('Periodic water-level trend monitoring and post-rescue sweep');
    }

    return {
      id: `UAV-REC-${loc.code}`,
      locationId: loc.id,
      locationName: loc.name,
      latitude: loc.latitude,
      longitude: loc.longitude,
      informationBenefitScore,
      distanceKm,
      estimatedBatteryPct,
      flightDurationMin,
      reason: targetGaps[0],
      targetGaps,
      status: 'Recommended',
    };
  });

  return recs.sort((a, b) => b.informationBenefitScore - a.informationBenefitScore);
}
