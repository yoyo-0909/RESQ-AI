import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { MEDIA_ASSETS } from '../lib/assets';
import { riskSymbol } from '../lib/ros';
import { VILLAGE_CENTER, VILLAGE_MAP_BOUNDS } from '../lib/scenarioData';
import { AffectedLocation, IncidentStateSnapshot } from '../types/resq';

export interface MapLayerVisibility {
  satelliteBase: 'during' | 'before' | 'after' | 'terrain';
  roadsAndBridges: boolean;
  floodExtent: boolean;
  detections: boolean;
  facilities: boolean;
  priorityZones: boolean;
  rescueRoutes: boolean;
  uavAndTeams: boolean;
}

interface CommandMapProps {
  state: IncidentStateSnapshot;
  layers: MapLayerVisibility;
  selectedLocationId: string | null;
  onSelectLocation: (loc: AffectedLocation) => void;
}

function getRiskColor(cat: AffectedLocation['riskCategory']): string {
  switch (cat) {
    case 'Critical':
      return '#D84B3E';
    case 'High':
      return '#E9A923';
    case 'Elevated':
      return '#C78E20';
    default:
      return '#87977C';
  }
}

export function CommandMap({
  state,
  layers,
  selectedLocationId,
  onSelectLocation,
}: CommandMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);
  const baseImageRef = useRef<L.ImageOverlay | null>(null);
  const onSelectRef = useRef(onSelectLocation);
  onSelectRef.current = onSelectLocation;

  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number }>({
    lat: VILLAGE_CENTER[0],
    lng: VILLAGE_CENTER[1],
  });

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: VILLAGE_CENTER,
      zoom: 15.75,
      zoomSnap: 0.25,
      minZoom: 14.5,
      maxZoom: 18,
      zoomControl: true,
      attributionControl: false,
      maxBounds: [
        [12.415, 78.204],
        [12.435, 78.238],
      ],
    });

    // Crisp WGS84 coordinate graticule layer (works 100% offline with zero broken tiles)
    const graticule = L.layerGroup().addTo(map);
    for (let lat = 12.418; lat <= 12.4321; lat += 0.002) {
      L.polyline(
        [
          [lat, 78.208],
          [lat, 78.234],
        ],
        { color: '#D4D0C5', weight: 0.5, opacity: 0.22, interactive: false }
      ).addTo(graticule);
    }
    for (let lng = 78.208; lng <= 78.2341; lng += 0.004) {
      L.polyline(
        [
          [12.418, lng],
          [12.432, lng],
        ],
        { color: '#D4D0C5', weight: 0.5, opacity: 0.22, interactive: false }
      ).addTo(graticule);
    }

    overlayGroupRef.current = L.layerGroup().addTo(map);
    map.setView(VILLAGE_CENTER, 15.75);

    map.on('mousemove', (ev: L.LeafletMouseEvent) => {
      setCursorCoords({
        lat: Number(ev.latlng.lat.toFixed(5)),
        lng: Number(ev.latlng.lng.toFixed(5)),
      });
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update satellite orthophoto base layer when toggled
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (baseImageRef.current) {
      map.removeLayer(baseImageRef.current);
      baseImageRef.current = null;
    }

    if (layers.satelliteBase !== 'terrain') {
      const url =
        layers.satelliteBase === 'before'
          ? MEDIA_ASSETS.satBefore
          : layers.satelliteBase === 'after'
          ? MEDIA_ASSETS.satAfter
          : MEDIA_ASSETS.satDuring;

      baseImageRef.current = L.imageOverlay(url, VILLAGE_MAP_BOUNDS, {
        opacity: 0.78,
        interactive: false,
      }).addTo(map);
      baseImageRef.current.bringToBack();
    }
  }, [layers.satelliteBase]);

  // Synchronize interactive geospatial vector overlays
  useEffect(() => {
    const group = overlayGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // 1. Flood Extent Polygons
    if (layers.floodExtent) {
      const mainFloodPoly: [number, number][] = [
        [12.4188, 78.2148],
        [12.4235, 78.2156],
        [12.4268, 78.2174],
        [12.4258, 78.2256],
        [12.4212, 78.2272],
        [12.4186, 78.2215],
      ];
      L.polygon(mainFloodPoly, {
        color: '#E9A923',
        weight: 1.2,
        dashArray: '4 4',
        fillColor: '#6D4C2D',
        fillOpacity: 0.34,
        interactive: false,
      }).addTo(group);

      const riverChannel: [number, number][] = [
        [12.4316, 78.2135],
        [12.4282, 78.2154],
        [12.4250, 78.2176],
        [12.4214, 78.2188],
        [12.4184, 78.2202],
      ];
      L.polyline(riverChannel, {
        color: '#9A744B',
        weight: 14,
        opacity: 0.42,
        interactive: false,
      }).addTo(group);
    }

    // 2. Road Network & Bridges
    if (layers.roadsAndBridges) {
      const nodeMap = new Map(state.graphNodes.map((n) => [n.id, n]));
      for (const edge of state.graphEdges) {
        const a = nodeMap.get(edge.from);
        const b = nodeMap.get(edge.to);
        if (!a || !b) continue;

        const color =
          edge.status === 'Blocked' || edge.status === 'Unsafe'
            ? '#D84B3E'
            : edge.isWaterway
            ? '#E9A923'
            : edge.status === 'Flooded'
            ? '#D9822B'
            : '#87977C';

        const line = L.polyline(
          [
            [a.latitude, a.longitude],
            [b.latitude, b.longitude],
          ],
          {
            color,
            weight: edge.isBridge ? 5 : edge.isWaterway ? 2.5 : 3,
            dashArray: edge.isWaterway ? '6 6' : edge.status === 'Blocked' ? '3 6' : undefined,
            opacity: 0.88,
          }
        );
        line.bindTooltip(
          `${edge.name} · ${edge.status} · Depth ${edge.floodDepthM}m`,
          { sticky: true }
        );
        line.addTo(group);
      }
    }

    // 3. Planned Rescue Routes
    if (layers.rescueRoutes) {
      for (const route of state.routes.slice(0, 3)) {
        if (!route.reachable || route.pathCoordinates.length < 2) continue;
        const isSelected = route.locationId === selectedLocationId;
        const line = L.polyline(route.pathCoordinates, {
          color: isSelected ? '#F3EFE5' : '#E9A923',
          weight: isSelected ? 4.5 : 2.8,
          opacity: isSelected ? 0.98 : 0.72,
          dashArray: route.vehicleType === 'boat' ? '8 5' : undefined,
        });
        line.bindTooltip(
          `Route (${route.vehicleType.toUpperCase()}) · ${route.distanceKm} km · ~${route.estimatedMinutes} min`,
          { sticky: true }
        );
        line.addTo(group);
      }
    }

    // 4. Georeferenced Object Detections
    if (layers.detections) {
      for (const det of state.detections) {
        const isPerson = det.objectClass === 'person_visual';
        const marker = L.circleMarker([det.latitude, det.longitude], {
          radius: isPerson ? 5.5 : 4,
          color: '#171916',
          weight: 1.2,
          fillColor: isPerson ? '#D84B3E' : '#F3EFE5',
          fillOpacity: 0.9,
        });
        marker.bindTooltip(
          `${det.id} [${det.objectClass}] · ${(det.confidence * 100).toFixed(0)}% · ±${det.positionalUncertaintyM}m`,
          { direction: 'top' }
        );
        marker.addTo(group);
      }
    }

    // 5. Critical Facilities (Hospital, Shelter, Substation, Staging Base)
    if (layers.facilities) {
      for (const fac of state.facilities) {
        const symbol =
          fac.type === 'Hospital'
            ? '✚'
            : fac.type === 'Emergency Shelter'
            ? '⌂'
            : fac.type === 'Staging Base'
            ? '★'
            : '⚡';
        const bg =
          fac.operationalStatus === 'Flooded' || fac.operationalStatus === 'Power Outage'
            ? '#D84B3E'
            : fac.operationalStatus === 'At Capacity'
            ? '#E9A923'
            : '#87977C';

        const icon = L.divIcon({
          className: 'resq-facility-icon',
          html: `<div style="width:24px;height:24px;background:#171916;border:1.5px solid ${bg};color:${bg};display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;">${symbol}</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });

        L.marker([fac.latitude, fac.longitude], { icon })
          .bindTooltip(`${fac.name} (${fac.operationalStatus})`, { direction: 'top' })
          .addTo(group);
      }
    }

    // 6. Priority Affected Location Markers (Clickable Hero Elements)
    if (layers.priorityZones) {
      for (const loc of state.locations) {
        const color = getRiskColor(loc.riskCategory);
        const sym = riskSymbol(loc.riskCategory);
        const isSelected = loc.id === selectedLocationId;

        // Radius ring reflecting flood extent & urgency
        L.circle([loc.latitude, loc.longitude], {
          radius: 90 + loc.floodDepthM * 38,
          color,
          weight: isSelected ? 2 : 1,
          fillColor: color,
          fillOpacity: isSelected ? 0.25 : 0.12,
          interactive: false,
        }).addTo(group);

        const icon = L.divIcon({
          className: 'resq-loc-marker',
          html: `<button type="button" aria-label="Inspect ${loc.name} ROS ${loc.rosScore}" style="cursor:pointer;display:flex;align-items:center;gap:4px;padding:3px 6px;background:${
            isSelected ? '#E9A923' : '#171916'
          };color:${
            isSelected ? '#171916' : '#F3EFE5'
          };border:1.5px solid ${color};font-family:'IBM Plex Mono',monospace;font-size:11px;font-weight:600;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,0.45);"><span style="color:${
            isSelected ? '#171916' : color
          }">${sym}</span><span>${loc.code}</span><span style="opacity:0.85">${loc.rosScore}</span></button>`,
          iconSize: [86, 26],
          iconAnchor: [43, 13],
        });

        const marker = L.marker([loc.latitude, loc.longitude], { icon });
        marker.on('click', () => onSelectRef.current(loc));
        marker.bindTooltip(
          `${loc.name} · ROS ${loc.rosScore}/100 (${loc.riskCategory}) · Click to inspect`,
          { direction: 'top', offset: [0, -12] }
        );
        marker.addTo(group);
      }
    }

    // 7. Live NavIC UAV Position & Orbit Track + Rescue Resources
    if (layers.uavAndTeams) {
      if (state.gnssHistory.length >= 2) {
        L.polyline(
          state.gnssHistory.map((h) => [h.latitude, h.longitude] as [number, number]),
          {
            color: '#E9A923',
            weight: 1.6,
            dashArray: '3 5',
            opacity: 0.7,
            interactive: false,
          }
        ).addTo(group);
      }

      const uavIcon = L.divIcon({
        className: 'resq-uav-marker',
        html: `<div style="padding:2px 6px;background:#E9A923;color:#171916;border:1px solid #171916;font-family:'IBM Plex Mono',monospace;font-size:10px;font-weight:700;white-space:nowrap;">UAV-01 · ${state.gnssTelemetry.isSimulated ? 'NAVIC SIM' : 'NAVIC LIVE'}</div>`,
        iconSize: [112, 20],
        iconAnchor: [56, 10],
      });

      L.marker([state.gnssTelemetry.latitude, state.gnssTelemetry.longitude], {
        icon: uavIcon,
      })
        .bindTooltip(
          `UAV-01 · Alt ${state.gnssTelemetry.altitudeM}m · Acc ±${state.gnssTelemetry.horizontalAccuracyM}m · ${state.gnssTelemetry.activeConstellations.join('+')}`
        )
        .addTo(group);
    }
  }, [state, layers, selectedLocationId]);

  return (
    <div className="relative w-full h-full min-h-[460px] bg-[#171916]" data-testid="command-map-stage">
      <div ref={containerRef} className="w-full h-full z-0" />

      {/* Bottom-left WGS84 Crosshair Coordinate & Legend HUD */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-[500] bg-[#171916]/90 border border-[#D4D0C5]/20 px-3 py-2 text-[11px] font-mono tabular-nums text-[#F3EFE5]">
        <div className="flex items-center gap-3">
          <span>
            WGS84 {cursorCoords.lat.toFixed(5)}°N, {cursorCoords.lng.toFixed(5)}°E
          </span>
          <span aria-hidden="true" className="text-[#D4D0C5]/40">
            |
          </span>
          <span>GCP Mean Err: {state.gcpAccuracy.meanErrorMeters}m</span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-[#D4D0C5]/80">
          <span className="text-[#D84B3E]">▲ Critical</span>
          <span className="text-[#E9A923]">◆ High</span>
          <span className="text-[#87977C]">✚ Hospital · ⌂ Shelter</span>
          <span>— Road / - - Boat Corridor</span>
        </div>
      </div>

      {/* Top-right Mode Watermark Guard */}
      {state.operatingMode === 'SIMULATED_DISASTER' && (
        <div className="pointer-events-none absolute top-3 right-3 z-[500] bg-[#171916]/90 border border-[#E9A923]/60 px-2.5 py-1 text-[10px] font-mono text-[#E9A923]">
          SIMULATED DISASTER SCENARIO · KAVERIPATTINAM BASIN
        </div>
      )}
    </div>
  );
}
