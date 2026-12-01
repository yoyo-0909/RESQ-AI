import React, { useEffect, useState } from 'react';
import { runWhatIfApi } from '../services/api';
import {
  IncidentStateSnapshot,
  WhatIfComparisonResult,
  WhatIfScenarioInput,
} from '../types/resq';

interface WhatIfModuleProps {
  state: IncidentStateSnapshot;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

const DEFAULT_SCENARIO: WhatIfScenarioInput = {
  waterLevelDeltaM: 0,
  kaveriBridgeBlocked: false,
  hospitalPowerOutage: false,
  boatOneUnavailable: false,
  newStrandedGroupCount: 0,
  northernRoadCleared: false,
  mainShelterFull: false,
};

export function WhatIfModule({ state, onNotify }: WhatIfModuleProps) {
  const [scenario, setScenario] = useState<WhatIfScenarioInput>({
    ...DEFAULT_SCENARIO,
    kaveriBridgeBlocked: true,
    waterLevelDeltaM: 1.0,
  });
  const [result, setResult] = useState<WhatIfComparisonResult | null>(null);
  const [running, setRunning] = useState(false);

  async function executeSimulation(input: WhatIfScenarioInput) {
    setRunning(true);
    try {
      const comp = await runWhatIfApi(input);
      setResult(comp);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Simulation failed.', 'error');
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => {
    executeSimulation(scenario);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="p-5 lg:p-6 space-y-6 max-w-[1440px]">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#171916]/15 dark:border-[#D4D0C5]/15">
        <div>
          <div className="text-xs font-mono text-[#B37806] dark:text-[#E9A923]">
            ISOLATED SCENARIO SANDBOX · ZERO MUTATION OF LIVE RECORDS
          </div>
          <h1 className="font-display text-2xl font-bold mt-1">What-If Disaster Simulator</h1>
          <p className="text-xs text-[#171916]/75 dark:text-[#D4D0C5]/75 mt-1">
            Perturb bridge status, flood depth, hospital power, fleet availability, or new stranded reports to compare recalculated routes and priorities side by side.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setScenario(DEFAULT_SCENARIO);
            executeSimulation(DEFAULT_SCENARIO);
          }}
          className="px-3.5 py-2 border border-[#171916]/25 dark:border-[#D4D0C5]/25 text-xs font-mono hover:border-[#E9A923]"
        >
          Reset Simulation Inputs
        </button>
      </div>

      {/* Explicit Isolation Banner */}
      <div className="p-3 border border-[#E9A923] bg-[#E9A923]/12 font-mono text-xs text-[#171916] dark:text-[#E9A923]">
        ▲ SIMULATION SANDBOX ACTIVE — All outcomes below are isolated what-if projections and never alter genuine incident records or live mission dispatch states.
      </div>

      <div className="grid xl:grid-cols-12 gap-6">
        {/* Scenario Controls */}
        <section className="xl:col-span-4 border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/50 dark:bg-[#22251F] p-4 space-y-4 text-xs">
          <h2 className="font-display text-sm font-bold">Perturbation Controls</h2>

          <div>
            <label htmlFor="sim-water" className="flex justify-between font-mono text-[11px]">
              <span>Water Level Increase</span>
              <span className="text-[#D84B3E] font-semibold">+{scenario.waterLevelDeltaM.toFixed(1)} m</span>
            </label>
            <input
              id="sim-water"
              type="range"
              min={0}
              max={2.5}
              step={0.5}
              value={scenario.waterLevelDeltaM}
              onChange={(e) =>
                setScenario((p) => ({ ...p, waterLevelDeltaM: Number(e.target.value) }))
              }
              className="w-full mt-1.5 accent-[#E9A923]"
            />
          </div>

          <div>
            <label htmlFor="sim-stranded" className="flex justify-between font-mono text-[11px]">
              <span>New Stranded Group Reported (Old Bazaar)</span>
              <span className="text-[#B37806] dark:text-[#E9A923] font-semibold">
                +{scenario.newStrandedGroupCount} people
              </span>
            </label>
            <input
              id="sim-stranded"
              type="range"
              min={0}
              max={40}
              step={5}
              value={scenario.newStrandedGroupCount}
              onChange={(e) =>
                setScenario((p) => ({ ...p, newStrandedGroupCount: Number(e.target.value) }))
              }
              className="w-full mt-1.5 accent-[#E9A923]"
            />
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[#171916]/10 dark:border-[#D4D0C5]/10">
            {(
              [
                ['kaveriBridgeBlocked', 'Block Kaveri Central Bridge (SH-44)'],
                ['hospitalPowerOutage', 'District Hospital Power Outage'],
                ['boatOneUnavailable', 'Motor Boat Alpha-1 Unavailable'],
                ['northernRoadCleared', 'North Ridge Bypass Road Cleared'],
                ['mainShelterFull', 'Govt School Shelter Reaches 100% Capacity'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={scenario[key]}
                  onChange={(e) => setScenario((p) => ({ ...p, [key]: e.target.checked }))}
                  className="accent-[#E9A923] w-4 h-4"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <button
            type="button"
            disabled={running}
            onClick={() => executeSimulation(scenario)}
            className="w-full py-2.5 bg-[#E9A923] text-[#171916] font-semibold text-xs hover:bg-[#d89a1c] disabled:opacity-50"
          >
            {running ? 'Recalculating 9-Agent Plan...' : 'Run Isolated Simulation'}
          </button>
        </section>

        {/* Side-by-Side Comparison */}
        <section className="xl:col-span-8 space-y-5">
          {result && (
            <>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/40 dark:bg-[#22251F] p-4 space-y-2 text-xs">
                  <div className="font-mono text-[11px] text-[#171916]/65 dark:text-[#D4D0C5]/65">
                    BASELINE LIVE PLAN (UNMODIFIED)
                  </div>
                  <div className="font-display text-base font-bold">
                    #1 {result.baselineSummary.topLocationName}
                  </div>
                  <div className="font-mono tabular-nums space-y-1">
                    <div>Top ROS: {result.baselineSummary.topRos}/100 · Avg ROS: {result.baselineSummary.avgRos}</div>
                    <div>Road-Reachable Zones: {result.baselineSummary.reachableRoadCount} · Available Boats: {result.baselineSummary.availableBoats}</div>
                  </div>
                </div>

                <div className="border border-[#E9A923] bg-[#E9A923]/8 dark:bg-[#22251F] p-4 space-y-2 text-xs">
                  <div className="font-mono text-[11px] text-[#B37806] dark:text-[#E9A923] font-semibold">
                    SIMULATED RECALCULATED PLAN
                  </div>
                  <div className="font-display text-base font-bold">
                    #1 {result.simulatedSummary.topLocationName}
                  </div>
                  <div className="font-mono tabular-nums space-y-1">
                    <div>Top ROS: {result.simulatedSummary.topRos}/100 · Avg ROS: {result.simulatedSummary.avgRos}</div>
                    <div>Road-Reachable Zones: {result.simulatedSummary.reachableRoadCount} · Available Boats: {result.simulatedSummary.availableBoats}</div>
                  </div>
                </div>
              </div>

              {/* Commander Impact Analysis */}
              <div className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/40 dark:bg-[#22251F] p-4 text-xs space-y-1.5">
                <div className="font-display font-bold text-sm">Simulated Commander Impact Notes</div>
                <ul className="list-disc list-inside space-y-1 text-[#171916]/85 dark:text-[#D4D0C5]/85">
                  {result.commanderNotes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>

              {/* Side-by-Side Location & Route Delta Table */}
              <div className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/40 dark:bg-[#22251F] overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#171916]/15 dark:border-[#D4D0C5]/15 font-mono text-[11px] text-[#171916]/65 dark:text-[#D4D0C5]/65">
                    <tr>
                      <th className="px-3 py-2.5">Affected Zone</th>
                      <th className="px-3 py-2.5 text-right">Base ROS</th>
                      <th className="px-3 py-2.5 text-right">Sim ROS</th>
                      <th className="px-3 py-2.5">Route Modality Shift</th>
                      <th className="px-3 py-2.5">Simulated Allocation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#171916]/10 dark:divide-[#D4D0C5]/10">
                    {result.locationDiffs.map((diff) => {
                      const simAlloc = result.allocationDiffs.find(
                        (a) => a.locationId === diff.locationId
                      );
                      return (
                        <tr
                          key={diff.locationId}
                          className={diff.changed ? 'bg-[#E9A923]/8' : undefined}
                        >
                          <td className="px-3 py-2.5 font-medium">{diff.name}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            {diff.baselineRos}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums font-bold">
                            {diff.simulatedRos}{' '}
                            {diff.deltaRos !== 0 && (
                              <span
                                className={
                                  diff.deltaRos > 0 ? 'text-[#D84B3E]' : 'text-[#4C6442] dark:text-[#87977C]'
                                }
                              >
                                ({diff.deltaRos > 0 ? '+' : ''}
                                {diff.deltaRos})
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[11px]">
                            {diff.baselineVehicle} ({diff.baselineRouteMin}m) -&gt;{' '}
                            <span className="font-semibold text-[#B37806] dark:text-[#E9A923]">
                              {diff.simulatedVehicle} ({diff.simulatedRouteMin}m)
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-[11px]">
                            {simAlloc?.assignedResourceNames.join(' + ') || 'Turnaround queue'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <div className="text-[11px] font-mono text-[#171916]/60 dark:text-[#D4D0C5]/60">
            Live Kaveri Bridge Status Verified Unchanged:{' '}
            {state.graphEdges.find((e) => e.id === 'E-KAVERI-BRIDGE')?.status}
          </div>
        </section>
      </div>
    </div>
  );
}
