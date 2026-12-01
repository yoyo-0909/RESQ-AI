import { GnssConstellation, GnssTelemetry } from '../types/resq';

export interface GnssProvider {
  readonly id: string;
  readonly isSimulated: boolean;
  getLatestTelemetry(): GnssTelemetry;
}

/**
 * Parses an NMEA-0183 GGA sentence ($GIGGA for NavIC/IRNSS, $GNGGA for Multi-GNSS,
 * $GPGGA for GPS, $GAGGA for Galileo, $GLGGA for GLONASS).
 * Strictly identifies constellation from talker ID — never mislabels GPS-only ($GP) as NavIC.
 */
export function parseNmeaGgaSentence(sentence: string): Partial<GnssTelemetry> | null {
  const trimmed = sentence.trim();
  if (!trimmed.startsWith('$') || trimmed.length < 20) return null;

  const body = trimmed.split('*')[0];
  const parts = body.split(',');
  if (parts.length < 10) return null;

  const header = parts[0].toUpperCase();
  if (!header.endsWith('GGA')) return null;

  const talker = header.slice(1, 3);
  let activeConstellations: GnssConstellation[] = [];
  if (talker === 'GI') {
    activeConstellations = ['NavIC'];
  } else if (talker === 'GN') {
    activeConstellations = ['NavIC', 'GPS', 'Galileo', 'GLONASS'];
  } else if (talker === 'GP') {
    activeConstellations = ['GPS'];
  } else if (talker === 'GA') {
    activeConstellations = ['Galileo'];
  } else if (talker === 'GL') {
    activeConstellations = ['GLONASS'];
  } else {
    activeConstellations = ['GPS'];
  }

  const latRaw = parts[2];
  const latDir = parts[3];
  const lngRaw = parts[4];
  const lngDir = parts[5];
  const fixQuality = Number(parts[6]);
  const hdop = Number(parts[8]) || 1.4;
  const altM = Number(parts[9]) || 0;

  if (!latRaw || !lngRaw || Number.isNaN(fixQuality)) return null;

  const convertCoord = (raw: string, dir: string, isLng: boolean): number | null => {
    const degLen = isLng ? 3 : 2;
    if (raw.length < degLen + 2) return null;
    const deg = Number(raw.slice(0, degLen));
    const min = Number(raw.slice(degLen));
    if (Number.isNaN(deg) || Number.isNaN(min)) return null;
    let dec = deg + min / 60;
    if (dir === 'S' || dir === 'W') dec = -dec;
    return Number(dec.toFixed(6));
  };

  const latitude = convertCoord(latRaw, latDir, false);
  const longitude = convertCoord(lngRaw, lngDir, true);
  if (latitude === null || longitude === null) return null;

  const receiverStatus: GnssTelemetry['receiverStatus'] =
    fixQuality === 0
      ? 'No Fix'
      : fixQuality === 2 || fixQuality === 4 || fixQuality === 5
      ? 'DGPS / NavIC Aided'
      : hdop > 3.5
      ? 'Degraded'
      : '3D Fix';

  const horizontalAccuracyM = Number((hdop * (fixQuality >= 2 ? 1.8 : 3.2)).toFixed(2));

  return {
    latitude,
    longitude,
    altitudeM: altM,
    hdop,
    receiverStatus,
    activeConstellations,
    horizontalAccuracyM,
    verticalAccuracyM: Number((horizontalAccuracyM * 1.45).toFixed(2)),
    positioningSource: 'LIVE HARDWARE RECEIVER (NMEA/JSON)',
    isSimulated: false,
    rawSentence: trimmed,
  };
}

/**
 * Generates realistic, visibly labelled SIMULATED GNSS / NAVIC TELEMETRY along a UAV survey loop
 * over the Kaveripattinam River Basin fictional village scenario.
 */
export function generateSimulatedNavicTelemetry(
  stepIndex: number,
  timestampIso = new Date().toISOString()
): GnssTelemetry {
  // Deterministic elliptical survey orbit around Kaveripattinam village (12.4252°N, 78.2210°E)
  const angle = (stepIndex * 0.28) % (Math.PI * 2);
  const centerLat = 12.4252;
  const centerLng = 78.2210;
  const latRadius = 0.0038;
  const lngRadius = 0.0056;

  const latitude = Number((centerLat + Math.sin(angle) * latRadius).toFixed(6));
  const longitude = Number((centerLng + Math.cos(angle) * lngRadius).toFixed(6));
  const nextAngle = ((stepIndex + 1) * 0.28) % (Math.PI * 2);
  const dLat = Math.sin(nextAngle) * latRadius - Math.sin(angle) * latRadius;
  const dLng = Math.cos(nextAngle) * lngRadius - Math.cos(angle) * lngRadius;
  const headingDeg = Math.round(((Math.atan2(dLng, dLat) * 180) / Math.PI + 360) % 360);

  const altitudeM = Number((462.5 + Math.sin(angle * 2) * 3.2).toFixed(1));
  const terrainElevationM = 378.0;
  const hdop = Number((1.08 + Math.abs(Math.cos(angle)) * 0.22).toFixed(2));
  const horizontalAccuracyM = Number((2.4 + Math.abs(Math.sin(angle)) * 0.9).toFixed(2));

  return {
    id: `GNSS-SIM-${stepIndex}`,
    timestamp: timestampIso,
    latitude,
    longitude,
    altitudeM,
    terrainElevationM,
    speedMs: Number((11.4 + Math.cos(angle) * 1.1).toFixed(1)),
    headingDeg,
    horizontalAccuracyM,
    verticalAccuracyM: Number((horizontalAccuracyM * 1.4).toFixed(2)),
    receiverStatus: 'DGPS / NavIC Aided',
    supportedConstellations: ['NavIC', 'GPS', 'Galileo', 'GLONASS'],
    activeConstellations: ['NavIC', 'GPS', 'Galileo'],
    positioningSource: 'SIMULATED GNSS / NAVIC TELEMETRY',
    isSimulated: true,
    freshnessMs: 120,
    hdop,
  };
}
