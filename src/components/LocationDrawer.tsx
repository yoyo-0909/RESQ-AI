import React from 'react';
import { ArrowRight, X } from 'lucide-react';
import { riskSymbol } from '../lib/ros';
import {
  AffectedLocation,
  IncidentStateSnapshot,
  ModuleId,
} from '../types/resq';

interface LocationDrawerProps {
  location: AffectedLocation;
  state: IncidentStateSnapshot;
  onClose: () => void;
  onNavigateModule: (id: ModuleId) => void;
}

export function LocationDrawer({
  location,
  state,
  onClose,
  onNavigateModule,
}: LocationDrawerProps) {
  const detections = state.detections.filter((d) => d.locationId === location.id);
  const route = state.routes.find((r) => r.locationId === location.id);
  const mission = state.missions.find((m) => m.locationId === location.id);
  const allocation = state.allocations.find((a) => a.locationId === location.id);
  const nearestHosp = state.facilities.find((f) => f.type === 'Hospital');
  const nearestShelter = state.facilities.find((f) => f.type === 'Emergency Shelter');

  return (
    <aside
      aria-label={`Location Intelligence: ${location.name}`}
      className="w-full xl:w-[390px] shrink-0 bg-[#F3EFE5] dark:bg-[#22251F] border-t xl:border-t-0 xl:border-l border-[#171916]/15 dark:border-[#D4D0C5]/15 flex flex-col max-h-[680px] xl:max-h-none overflow-y-auto"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 px-4 py-3.5 border-b border-[#171916]/15 dark:border-[#D4D0C5]/15">
        <div className="min-w-0">
          <div className="text-[11px] font-mono text-[#171916]/65 dark:text-[#D4D0C5]/65">
            {location.code} · {location.ward} · {location.latitude.toFixed(5)}°N, {location.longitude.toFixed(5)}°E
          </div>
          <h2 className="font-display text-base font-bold text-[#171916] dark:text-[#F3EFE5] mt-0.5">
            {location.name}
          </h2>
          <div className="text-xs text-[#171916]/70 dark:text-[#D4D0C5]/70">
            {location.tamilName}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close location intelligence panel"
          className="p-1.5 text-[#171916]/70 dark:text-[#D4D0C5]/70 hover:text-[#E9A923]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 space-y-4 text-xs">
        {/* ROS Score & Damage Summary */}
        <div className="grid grid-cols-2 gap-3 pb-3 border-b border-[#171916]/10 dark:border-[#D4D0C5]/10">
          <div>
            <div className="text-[11px] text-[#171916]/65 dark:text-[#D4D0C5]/65">
              Rescue Opportunity Score
            </div>
            <div className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-[#D84B3E] dark:text-[#E9A923]">
              {location.rosScore}
              <span className="text-xs font-normal text-[#171916]/55 dark:text-[#D4D0C5]/55">
                /100
              </span>
            </div>
            <div className="font-mono text-[11px] mt-0.5">
              {riskSymbol(location.riskCategory)} {location.riskCategory} Priority
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#171916]/65 dark:text-[#D4D0C5]/65">
              Damage & Flood Depth
            </div>
            <div className="mt-1 font-semibold text-[#171916] dark:text-[#F3EFE5]">
              {location.damageLevel}
            </div>
            <div className="font-mono tabular-nums text-[#171916]/75 dark:text-[#D4D0C5]/75 mt-0.5">
              Depth: {location.floodDepthM.toFixed(2)} m · Conf: {location.rosFactors.evidenceConfidence}%
            </div>
          </div>
        </div>

        {/* Population Distinction (Visual vs Estimated vs Field Confirmed) */}
        <div className="pb-3 border-b border-[#171916]/10 dark:border-[#D4D0C5]/10">
          <div className="font-semibold text-[#171916] dark:text-[#F3EFE5] mb-1.5">
            Human Presence Assessment (Distinguished by Source)
          </div>
          <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
            <div>
              <div className="text-[10px] text-[#171916]/60 dark:text-[#D4D0C5]/60">UAV Visual</div>
              <div className="text-sm font-semibold">{location.visualDetectedPeople}</div>
            </div>
            <div>
              <div className="text-[10px] text-[#171916]/60 dark:text-[#D4D0C5]/60">Est. Exposed</div>
              <div className="text-sm font-semibold text-[#B37806] dark:text-[#E9A923]">
                ~{location.estimatedExposedPopulation}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#171916]/60 dark:text-[#D4D0C5]/60">Field Rescued</div>
              <div className="text-sm font-semibold text-[#4C6442] dark:text-[#87977C]">
                {location.fieldConfirmedRescued}
              </div>
            </div>
          </div>
          {location.hasConflictingReports && (
            <div className="mt-2 p-2 bg-[#D84B3E]/10 border border-[#D84B3E]/40 text-[#D84B3E] font-medium">
              ▲ Conflicting visual vs field count detected — UAV verification prioritized.
            </div>
          )}
        </div>

        {/* Route & Nearby Facilities */}
        <div className="pb-3 border-b border-[#171916]/10 dark:border-[#D4D0C5]/10 space-y-1.5">
          <div className="font-semibold text-[#171916] dark:text-[#F3EFE5]">
            Route Accessibility & Critical Facilities
          </div>
          <div className="font-mono text-[11px]">
            Access: <span className="font-semibold">{location.accessibilityStatus}</span>
          </div>
          {route && (
            <div className="text-[#171916]/80 dark:text-[#D4D0C5]/80">
              Primary Corridor: <span className="font-mono uppercase">{route.vehicleType.replace('_', ' ')}</span> ·{' '}
              <span className="font-mono tabular-nums">{route.distanceKm} km (~{route.estimatedMinutes} min)</span>
            </div>
          )}
          <div className="text-[#171916]/75 dark:text-[#D4D0C5]/75">
            Hospital: {nearestHosp?.name} ({nearestHosp?.operationalStatus})
          </div>
          <div className="text-[#171916]/75 dark:text-[#D4D0C5]/75">
            Shelter: {nearestShelter?.name} ({nearestShelter?.occupancy}/{nearestShelter?.capacity})
          </div>
        </div>

        {/* Evidence Detections */}
        <div className="pb-3 border-b border-[#171916]/10 dark:border-[#D4D0C5]/10">
          <div className="font-semibold text-[#171916] dark:text-[#F3EFE5] mb-1.5">
            Georeferenced Evidence ({detections.length} records)
          </div>
          <ul className="space-y-1.5">
            {detections.map((d) => (
              <li
                key={d.id}
                className="p-2 bg-[#171916]/5 dark:bg-[#171916]/60 border border-[#171916]/10 dark:border-[#D4D0C5]/10"
              >
                <div className="flex items-center justify-between font-mono text-[10px] text-[#171916]/65 dark:text-[#D4D0C5]/65">
                  <span>{d.id} · {d.objectClass}</span>
                  <span>{(d.confidence * 100).toFixed(0)}% · ±{d.positionalUncertaintyM}m</span>
                </div>
                <div className="mt-0.5 text-[#171916] dark:text-[#F3EFE5]">{d.label}</div>
              </li>
            ))}
          </ul>
        </div>

        {/* Recommended Response & Mission Status */}
        <div className="space-y-2">
          <div className="font-semibold text-[#171916] dark:text-[#F3EFE5]">
            Recommended Response
          </div>
          <p className="text-[#171916]/85 dark:text-[#D4D0C5]/85 leading-relaxed">
            {location.recommendedAction}
          </p>
          {allocation && (
            <div className="font-mono text-[11px] text-[#171916]/75 dark:text-[#D4D0C5]/75">
              Staged Units: {allocation.assignedResourceNames.join(' + ') || 'Awaiting turnaround'}
            </div>
          )}
          {mission && (
            <div className="font-mono text-[11px]">
              Mission {mission.id}: <span className="text-[#B37806] dark:text-[#E9A923] font-semibold">{mission.status}</span>
            </div>
          )}
          <div className="pt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigateModule('missions')}
              className="flex items-center gap-1.5 px-3 py-2 bg-[#E9A923] text-[#171916] font-semibold text-xs hover:bg-[#d89a1c] transition-colors"
            >
              <span>Open in Mission Control</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateModule('what-if')}
              className="px-3 py-2 border border-[#171916]/25 dark:border-[#D4D0C5]/25 text-xs font-medium hover:border-[#E9A923]"
            >
              Test in What-If Lab
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
