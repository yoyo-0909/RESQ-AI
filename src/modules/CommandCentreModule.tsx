import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { CommandMap, MapLayerVisibility } from '../components/CommandMap';
import { LocationDrawer } from '../components/LocationDrawer';
import { riskSymbol } from '../lib/ros';
import { AffectedLocation, IncidentStateSnapshot, ModuleId } from '../types/resq';

interface CommandCentreModuleProps {
  state: IncidentStateSnapshot;
  onNavigateModule: (id: ModuleId) => void;
}

export function CommandCentreModule({
  state,
  onNavigateModule,
}: CommandCentreModuleProps) {
  const [selectedLocId, setSelectedLocId] = useState<string | null>(
    state.locations[0]?.id ?? null
  );
  const [agentsExpanded, setAgentsExpanded] = useState(true);
  const [layers, setLayers] = useState<MapLayerVisibility>({
    satelliteBase: 'during',
    roadsAndBridges: true,
    floodExtent: true,
    detections: true,
    facilities: true,
    priorityZones: true,
    rescueRoutes: true,
    uavAndTeams: true,
  });

  const selectedLocation: AffectedLocation | null =
    state.locations.find((l) => l.id === selectedLocId) ?? null;

  const toggleLayer = (key: Exclude<keyof MapLayerVisibility, 'satelliteBase'>) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="flex flex-col h-[calc(100vh-45px)] min-h-[700px]">
      {/* Compact Map Layer Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#EAE5D8] dark:bg-[#22251F] border-b border-[#171916]/15 dark:border-[#D4D0C5]/15 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[11px] text-[#171916]/65 dark:text-[#D4D0C5]/65 mr-1">
            Basemap:
          </span>
          {(['before', 'during', 'after', 'terrain'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setLayers((p) => ({ ...p, satelliteBase: mode }))}
              className={`px-2.5 py-1 text-[11px] font-mono border whitespace-nowrap ${
                layers.satelliteBase === mode
                  ? 'bg-[#171916] text-[#E9A923] border-[#E9A923] dark:bg-[#E9A923] dark:text-[#171916]'
                  : 'border-[#171916]/20 dark:border-[#D4D0C5]/20 hover:border-[#E9A923]'
              }`}
            >
              {mode === 'before'
                ? 'Sat Pre-Flood'
                : mode === 'during'
                ? 'Sat Flood Peak'
                : mode === 'after'
                ? 'Sat Aftermath'
                : 'WGS84 Grid'}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px]">
          {(
            [
              ['floodExtent', 'Flood'],
              ['roadsAndBridges', 'Roads/Bridges'],
              ['priorityZones', 'ROS Priority'],
              ['detections', 'Detections'],
              ['facilities', 'Facilities'],
              ['rescueRoutes', 'Routes'],
              ['uavAndTeams', 'NavIC UAV'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={layers[key]}
                onChange={() => toggleLayer(key)}
                className="accent-[#E9A923]"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Hero Map + Location Intelligence Drawer */}
      <div className="flex-1 flex flex-col xl:flex-row min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col min-h-[440px]">
          <div className="flex-1 relative min-h-[380px]">
            <CommandMap
              state={state}
              layers={layers}
              selectedLocationId={selectedLocId}
              onSelectLocation={(loc) => setSelectedLocId(loc.id)}
            />
          </div>

          {/* Expandable 9-Agent Collaboration & Affected Zone Strip */}
          <div className="border-t border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#F3EFE5] dark:bg-[#171916]">
            <div className="flex items-center justify-between px-4 py-2 border-b border-[#171916]/10 dark:border-[#D4D0C5]/10">
              <div className="flex items-center gap-4 text-xs">
                <span className="font-display font-semibold">
                  9-Agent Intelligence Brain & Active Zones
                </span>
                <span className="hidden md:inline font-mono text-[11px] text-[#171916]/65 dark:text-[#D4D0C5]/65">
                  {state.detections.length} detections · {state.missions.length} missions ·{' '}
                  {state.fieldReports.length} field reports
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAgentsExpanded((v) => !v)}
                aria-expanded={agentsExpanded}
                className="flex items-center gap-1 text-xs font-mono text-[#B37806] dark:text-[#E9A923]"
              >
                <span>{agentsExpanded ? 'Collapse Feed' : 'Expand Feed'}</span>
                {agentsExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
              </button>
            </div>

            {agentsExpanded && (
              <div className="grid lg:grid-cols-12 gap-0 max-h-48 overflow-y-auto">
                {/* Quick Zone Selector */}
                <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-[#171916]/10 dark:border-[#D4D0C5]/10 divide-y divide-[#171916]/10 dark:divide-[#D4D0C5]/10">
                  {state.locations.map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => setSelectedLocId(loc.id)}
                      className={`w-full px-4 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                        selectedLocId === loc.id
                          ? 'bg-[#E9A923]/15 font-semibold'
                          : 'hover:bg-[#171916]/5 dark:hover:bg-[#22251F]'
                      }`}
                    >
                      <span className="truncate">
                        <span className="font-mono text-[#171916]/60 dark:text-[#D4D0C5]/60 mr-2">
                          {loc.code}
                        </span>
                        {loc.name}
                      </span>
                      <span className="font-mono tabular-nums shrink-0 text-[#D84B3E] dark:text-[#E9A923]">
                        {riskSymbol(loc.riskCategory)} {loc.rosScore}
                      </span>
                    </button>
                  ))}
                </div>

                {/* Structured Agent Outputs */}
                <div className="lg:col-span-7 divide-y divide-[#171916]/10 dark:divide-[#D4D0C5]/10">
                  {state.agentExecutions.map((ag) => (
                    <div key={ag.id} className="px-4 py-2 text-xs flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 font-mono text-[11px]">
                          <span className="font-semibold text-[#B37806] dark:text-[#E9A923]">
                            0{ag.agentNumber} {ag.agentName}
                          </span>
                          <span className="text-[#171916]/55 dark:text-[#D4D0C5]/55">
                            · {ag.executionMethod}
                          </span>
                        </div>
                        <p className="text-[#171916]/85 dark:text-[#D4D0C5]/85 mt-0.5 leading-snug">
                          {ag.summary}
                        </p>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums shrink-0 text-[#171916]/65 dark:text-[#D4D0C5]/65">
                        {Math.round(ag.confidence * 100)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Location Intelligence Panel */}
        {selectedLocation && (
          <LocationDrawer
            location={selectedLocation}
            state={state}
            onClose={() => setSelectedLocId(null)}
            onNavigateModule={onNavigateModule}
          />
        )}
      </div>
    </div>
  );
}
