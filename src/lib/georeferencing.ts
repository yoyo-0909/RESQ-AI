import {
  CameraIntrinsics,
  GeoreferencingAccuracyReport,
  GroundControlPoint,
  UavOrientation,
} from '../types/resq';

const EARTH_RADIUS_M = 6371000;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export const DEFAULT_UAV_CAMERA: CameraIntrinsics = {
  focalLengthPx: 1420,
  principalPointX: 960,
  principalPointY: 540,
  imageWidth: 1920,
  imageHeight: 1080,
  sensorWidthMm: 13.2,
};

/**
 * Great-circle Haversine distance in meters between two WGS84 coordinates.
 */
export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLng = (lng2 - lng1) * DEG_TO_RAD;
  const rLat1 = lat1 * DEG_TO_RAD;
  const rLat2 = lat2 * DEG_TO_RAD;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(rLat1) * Math.cos(rLat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return EARTH_RADIUS_M * c;
}

/**
 * Converts local East-North meter offsets into WGS84 latitude/longitude delta.
 */
export function offsetMetersToWgs84(
  originLat: number,
  originLng: number,
  eastMeters: number,
  northMeters: number
): { latitude: number; longitude: number } {
  const dLat = (northMeters / EARTH_RADIUS_M) * RAD_TO_DEG;
  const cosLat = Math.max(0.01, Math.cos(originLat * DEG_TO_RAD));
  const dLng = (eastMeters / (EARTH_RADIUS_M * cosLat)) * RAD_TO_DEG;
  return {
    latitude: Number((originLat + dLat).toFixed(6)),
    longitude: Number((originLng + dLng).toFixed(6)),
  };
}

export interface PixelProjectionInput {
  pixelU: number;
  pixelV: number;
  uavLat: number;
  uavLng: number;
  uavAltitudeM: number;
  terrainElevationM: number;
  orientation: UavOrientation;
  camera?: CameraIntrinsics;
  gnssHorizontalAccuracyM: number;
  gcpBiasEastM?: number;
  gcpBiasNorthM?: number;
}

export interface PixelProjectionResult {
  latitude: number;
  longitude: number;
  eastOffsetM: number;
  northOffsetM: number;
  slantRangeM: number;
  positionalUncertaintyM: number;
}

/**
 * Projects an image pixel (u, v) onto the local ground plane using pinhole camera geometry,
 * UAV Euler orientation (yaw, pitch, roll), above-ground altitude, and optional GCP bias correction.
 */
export function projectPixelToWgs84(input: PixelProjectionInput): PixelProjectionResult {
  const cam = input.camera ?? DEFAULT_UAV_CAMERA;
  const agl = Math.max(12, input.uavAltitudeM - input.terrainElevationM);

  // Normalized camera-frame ray (x right, y down, z forward along optical axis)
  const xn = (input.pixelU - cam.principalPointX) / cam.focalLengthPx;
  const yn = (input.pixelV - cam.principalPointY) / cam.focalLengthPx;
  const zn = 1.0;

  // Pitch is measured from horizon (-90 = pure nadir looking straight down)
  // Convert nadir offset angle: tiltFromNadir = pitchDeg + 90
  const tiltRad = (input.orientation.pitchDeg + 90) * DEG_TO_RAD;
  const rollRad = input.orientation.rollDeg * DEG_TO_RAD;
  const yawRad = input.orientation.yawDeg * DEG_TO_RAD;

  // Apply roll around optical axis z
  const xr = xn * Math.cos(rollRad) - yn * Math.sin(rollRad);
  const yr = xn * Math.sin(rollRad) + yn * Math.cos(rollRad);

  // Rotate from nadir camera frame to body horizontal-down frame
  // In nadir camera frame: x = right (body east when yaw=0), -y = forward (body north when yaw=0), z = down
  const bodyRight = xr;
  const bodyForward = -yr * Math.cos(tiltRad) + zn * Math.sin(tiltRad);
  const bodyDown = yr * Math.sin(tiltRad) + zn * Math.cos(tiltRad);

  const safeDown = Math.max(0.18, bodyDown);
  const scale = agl / safeDown;

  const localRightM = bodyRight * scale;
  const localForwardM = bodyForward * scale;

  // Rotate body (forward, right) by UAV heading (yaw clockwise from North)
  const eastM =
    localForwardM * Math.sin(yawRad) +
    localRightM * Math.cos(yawRad) +
    (input.gcpBiasEastM ?? 0);
  const northM =
    localForwardM * Math.cos(yawRad) -
    localRightM * Math.sin(yawRad) +
    (input.gcpBiasNorthM ?? 0);

  const slantRangeM = Math.sqrt(eastM * eastM + northM * northM + agl * agl);
  const coords = offsetMetersToWgs84(input.uavLat, input.uavLng, eastM, northM);

  // Propagate GNSS horizontal uncertainty + attitude angular error (~0.45 deg IMU noise) + DEM uncertainty
  const imuAngularErrorRad = 0.45 * DEG_TO_RAD;
  const attitudeGroundErrorM = slantRangeM * Math.tan(imuAngularErrorRad);
  const demUncertaintyM = 0.8 * Math.tan(Math.abs(tiltRad));
  const positionalUncertaintyM = Number(
    Math.sqrt(
      input.gnssHorizontalAccuracyM ** 2 +
        attitudeGroundErrorM ** 2 +
        demUncertaintyM ** 2
    ).toFixed(2)
  );

  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    eastOffsetM: Number(eastM.toFixed(2)),
    northOffsetM: Number(northM.toFixed(2)),
    slantRangeM: Number(slantRangeM.toFixed(2)),
    positionalUncertaintyM,
  };
}

export interface GcpValidationSample {
  id: string;
  name: string;
  trueLat: number;
  trueLng: number;
  pixelU: number;
  pixelV: number;
  uavLat: number;
  uavLng: number;
  uavAltitudeM: number;
  terrainElevationM: number;
  orientation: UavOrientation;
  gnssHorizontalAccuracyM: number;
  source: string;
}

/**
 * Evaluates actual positional error against independent Ground Control Points (GCPs)
 * and tests whether mean positional error satisfies the official <= 10.0m competition target.
 */
export function evaluateGeoreferencingAccuracy(
  samples: GcpValidationSample[],
  positioningSource: string,
  targetThresholdMeters = 10.0
): GeoreferencingAccuracyReport {
  const gcpResults: GroundControlPoint[] = samples.map((s) => {
    const projected = projectPixelToWgs84({
      pixelU: s.pixelU,
      pixelV: s.pixelV,
      uavLat: s.uavLat,
      uavLng: s.uavLng,
      uavAltitudeM: s.uavAltitudeM,
      terrainElevationM: s.terrainElevationM,
      orientation: s.orientation,
      gnssHorizontalAccuracyM: s.gnssHorizontalAccuracyM,
    });
    const errorMeters = Number(
      haversineDistanceMeters(
        s.trueLat,
        s.trueLng,
        projected.latitude,
        projected.longitude
      ).toFixed(2)
    );
    return {
      id: s.id,
      name: s.name,
      trueLat: s.trueLat,
      trueLng: s.trueLng,
      estimatedLat: projected.latitude,
      estimatedLng: projected.longitude,
      pixelU: s.pixelU,
      pixelV: s.pixelV,
      uavLat: s.uavLat,
      uavLng: s.uavLng,
      uavAltitudeM: s.uavAltitudeM,
      terrainElevationM: s.terrainElevationM,
      errorMeters,
      source: s.source,
    };
  });

  const errors = gcpResults.map((g) => g.errorMeters).sort((a, b) => a - b);
  const count = errors.length;
  const meanErrorMeters =
    count > 0
      ? Number((errors.reduce((acc, v) => acc + v, 0) / count).toFixed(2))
      : 0;
  const rmseMeters =
    count > 0
      ? Number(
          Math.sqrt(
            errors.reduce((acc, v) => acc + v * v, 0) / count
          ).toFixed(2)
        )
      : 0;
  const maxErrorMeters = count > 0 ? errors[count - 1] : 0;
  const p95Index = count > 0 ? Math.min(count - 1, Math.floor(count * 0.95)) : 0;
  const p95ErrorMeters = count > 0 ? errors[p95Index] : 0;

  return {
    evaluatedAt: new Date().toISOString(),
    targetThresholdMeters,
    sampleCount: count,
    meanErrorMeters,
    rmseMeters,
    maxErrorMeters,
    p95ErrorMeters,
    withinTarget: count > 0 && meanErrorMeters <= targetThresholdMeters,
    positioningSource,
    gcpResults,
    methodologyNote:
      'Independent WGS84 Haversine residual computed between pinhole-projected UAV detections and surveyed Ground Control Points (GCPs). NavIC/GNSS fixes alone do not guarantee sub-10m object accuracy without camera calibration, attitude compensation, and DEM/GCP validation.',
  };
}
