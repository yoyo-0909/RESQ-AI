import React, { useState } from 'react';
import { ArrowRight, Play, RotateCcw, Sparkles } from 'lucide-react';
import { riskSymbol } from '../lib/ros';
import { requestCommanderBriefApi } from '../services/api';
import { IncidentStateSnapshot, ModuleId } from '../types/resq';

interface OverviewModuleProps {
  state: IncidentStateSnapshot;
  onNavigate: (id: ModuleId) => void;
  onAdvanceDemoStep: (step: number) => void;
  onRequestReset: () => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

const DEMO_STEPS: { step: number; title: string; agent: string; target: ModuleId; summary: string }[] = [
  { step: 1, title: 'Ingest Satellite & UAV Imagery', agent: 'Multisource Ingestion', target: 'satellite', summary: 'Compare pre-, during-, and post-flood satellite passes or upload new raster/UAV media.' },
  { step: 2, title: 'Vision Detection & Confidence', agent: 'Vision Agent', target: 'drone', summary: 'Inspect annotated UAV frames distinguishing visual human signatures from field-confirmed counts.' },
  { step: 3, title: 'Multi-Temporal Damage Grading', agent: 'Damage Assessment Agent', target: 'damage', summary: 'Classify building, bridge, road, and substation damage across pre/post imagery.' },
  { step: 4, title: 'NavIC / GNSS Georeferencing', agent: 'Geospatial Agent', target: 'navic', summary: 'Project image coordinates to WGS84 and verify actual GCP mean error <= 10m.' },
  { step: 5, title: 'Exposure & Dynamic ROS Ranking', agent: 'Population & Risk Agents', target: 'priority', summary: 'Tune Rescue Opportunity Score weights and inspect ranked emergency locations.' },
  { step: 6, title: 'Bridge Failure & Route Graph', agent: 'Route Intelligence Agent', target: 'command-centre', summary: 'Examine Kaveri Bridge constraints and multi-modal boat vs road corridors on the map.' },
  { step: 7, title: 'Resource Scarcity Optimization', agent: 'Resource Allocation Agent', target: 'missions', summary: 'Review non-duplicate assignments of boats, ambulances, medical kits, and generators.' },
  { step: 8, title: 'Commander Rescue Plan', agent: 'Commander Agent', target: 'missions', summary: 'Inspect explainable evidence-to-action missions and authorize dispatch with human sign-off.' },
  { step: 9, title: 'Block Kaveri Bridge in What-If Lab', agent: 'What-If Simulator', target: 'what-if', summary: 'Simulate bridge collapse and +1.5m water rise without mutating live incident records.' },
  { step: 10, title: 'Compare Recalculated Plans', agent: '9-Agent Recalculation', target: 'what-if', summary: 'Inspect side-by-side Baseline vs Simulated ROS shifts, detour timings, and boat swaps.' },
  { step: 11, title: 'Submit Field Rescue Report', agent: 'Field Operations', target: 'field-ops', summary: 'Report people rescued in English or Tamil (with offline queue support) to update live state.' },
  { step: 12, title: 'Verify Timeline & Export Reports', agent: 'Verification & Exports', target: 'analytics', summary: 'Confirm updated mission timeline and export GeoJSON, CSV, and GCP Accuracy reports.' },
];

export function OverviewModule({
  state,
  onNavigate,
  onAdvanceDemoStep,
  onRequestReset,
  onNotify,
}: OverviewModuleProps) {
  const [aiBrief, setAiBrief] = useState<{
    executiveBrief: string;
    topActionItems: string[];
    uncertaintyCaveats: string[];
    modelUsed: string;
    durationMs: number;
  } | null>(null);
  const [loadingBrief, setLoadingBrief] = useState(false);

  const totalEstimatedExposed = state.locations.reduce((s, l) => s + l.estimatedExposedPopulation, 0);
  const totalVisualPeople = state.locations.reduce((s, l) => s + l.visualDetectedPeople, 0);
  const totalRescued = state.locations.reduce((s, l) => s + l.fieldConfirmedRescued, 0);
  const availableUnits = state.resources.filter((r) => r.status === 'Available').length;

  async function handleGenerateGeminiBrief() {
    setLoadingBrief(true);
    try {
      const res = await requestCommanderBriefApi();
      setAiBrief(res);
      onNotify(`Commander briefing synthesized by ${res.modelUsed} in ${res.durationMs}ms.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to reach Gemini Commander endpoint.', 'error');
    } finally {
      setLoadingBrief(false);
    }
  }

  return (
    <div className="p-5 lg:p-6 space-y-6 max-w-[1440px]">
      {/* Operational Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[#171916]/15 dark:border-[#D4D0C5]/15">
        <div className="max-w-3xl">
          <div className="text-xs font-mono text-[#B37806] dark:text-[#E9A923]">
            RESQ AI · THE INTELLIGENCE BEHIND EVERY RESCUE
          </div>
          <h1 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-[#171916] dark:text-[#F3EFE5] mt-1">
            {state.incidentName}
          </h1>
          <p className="mt-2 text-sm text-[#171916]/75 dark:text-[#D4D0C5]/75 leading-relaxed">
            {state.commanderSummary}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('command-centre')}
            className="flex items-center gap-2 px-4 py-2.5 bg-[#E9A923] text-[#171916] text-xs font-semibold hover:bg-[#d89a1c] transition-colors whitespace-nowrap"
          >
            <span>Open Command Map</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleGenerateGeminiBrief}
            disabled={loadingBrief}
            className="flex items-center gap-2 px-4 py-2.5 border border-[#171916]/25 dark:border-[#D4D0C5]/25 text-xs font-medium hover:border-[#E9A923] disabled:opacity-50 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#E9A923]" />
            <span>{loadingBrief ? 'Synthesizing Brief...' : 'Gemini Commander Synthesis'}</span>
          </button>
          <button
            type="button"
            onClick={onRequestReset}
            className="flex items-center gap-1.5 px-3 py-2.5 border border-[#171916]/25 dark:border-[#D4D0C5]/25 text-xs font-medium hover:border-[#D84B3E] hover:text-[#D84B3E] whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Scenario</span>
          </button>
        </div>
      </div>

      {/* Live Operational Metrics Strip (Single Elevation, Hairline Grid) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/60 dark:bg-[#22251F]">
        <div className="p-4 border-b lg:border-b-0 border-r border-[#171916]/15 dark:border-[#D4D0C5]/15">
          <div className="text-[11px] font-mono text-[#171916]/65 dark:text-[#D4D0C5]/65">Top Priority Zone</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#D84B3E]">
            {state.locations[0]?.rosScore ?? 0}
            <span className="text-xs font-normal text-[#171916]/60 dark:text-[#D4D0C5]/60 ml-1">ROS</span>
          </div>
          <div className="text-xs truncate mt-0.5">{state.locations[0]?.name}</div>
        </div>

        <div className="p-4 border-b lg:border-b-0 lg:border-r border-[#171916]/15 dark:border-[#D4D0C5]/15">
          <div className="text-[11px] font-mono text-[#171916]/65 dark:text-[#D4D0C5]/65">Human Impact (Distinguished)</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
            ~{totalEstimatedExposed}
            <span className="text-xs font-normal text-[#171916]/60 dark:text-[#D4D0C5]/60 ml-1">est.</span>
          </div>
          <div className="text-xs font-mono text-[#171916]/70 dark:text-[#D4D0C5]/70 mt-0.5">
            {totalVisualPeople} UAV visual · {totalRescued} rescued
          </div>
        </div>

        <div className="p-4 border-b lg:border-b-0 border-r border-[#171916]/15 dark:border-[#D4D0C5]/15">
          <div className="text-[11px] font-mono text-[#171916]/65 dark:text-[#D4D0C5]/65">Georeferencing Error</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#4C6442] dark:text-[#87977C]">
            {state.gcpAccuracy.meanErrorMeters}
            <span className="text-xs font-normal ml-1">m</span>
          </div>
          <div className="text-xs font-mono mt-0.5">
            {state.gcpAccuracy.withinTarget ? '● Within <=10m target' : '▲ Above 10m target'}
          </div>
        </div>

        <div className="p-4 border-r border-[#171916]/15 dark:border-[#D4D0C5]/15">
          <div className="text-[11px] font-mono text-[#171916]/65 dark:text-[#D4D0C5]/65">Rescue Fleet Ready</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {availableUnits}
            <span className="text-xs font-normal text-[#171916]/60 dark:text-[#D4D0C5]/60 ml-1">
              / {state.resources.length}
            </span>
          </div>
          <div className="text-xs text-[#171916]/70 dark:text-[#D4D0C5]/70 mt-0.5">
            Human approval required
          </div>
        </div>

        <div className="p-4 col-span-2 lg:col-span-1">
          <div className="text-[11px] font-mono text-[#171916]/65 dark:text-[#D4D0C5]/65">Next Best Drone Target</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#B37806] dark:text-[#E9A923]">
            {state.droneRecommendations[0]?.informationBenefitScore ?? 0}
            <span className="text-xs font-normal ml-1">VoI</span>
          </div>
          <div className="text-xs truncate mt-0.5">
            {state.droneRecommendations[0]?.locationName}
          </div>
        </div>
      </div>

      {/* Optional Real Gemini Commander Synthesis Output */}
      {aiBrief && (
        <section className="p-4 border border-[#E9A923]/50 bg-[#EAE5D8]/80 dark:bg-[#22251F] space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs font-mono">
            <span className="text-[#B37806] dark:text-[#E9A923] font-semibold">
              LIVE GEMINI COMMANDER BRIEF ({aiBrief.modelUsed})
            </span>
            <span className="text-[#171916]/60 dark:text-[#D4D0C5]/60">
              Grounded in deterministic telemetry · {aiBrief.durationMs}ms
            </span>
          </div>
          <p className="text-sm leading-relaxed">{aiBrief.executiveBrief}</p>
          <div className="grid md:grid-cols-2 gap-4 pt-2 border-t border-[#171916]/10 dark:border-[#D4D0C5]/10 text-xs">
            <div>
              <div className="font-semibold mb-1.5">Prioritized Actions</div>
              <ul className="space-y-1 list-disc list-inside text-[#171916]/85 dark:text-[#D4D0C5]/85">
                {aiBrief.topActionItems.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="font-semibold mb-1.5">Evidence & Uncertainty Caveats</div>
              <ul className="space-y-1 list-disc list-inside text-[#171916]/80 dark:text-[#D4D0C5]/80">
                {aiBrief.uncertaintyCaveats.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Main Split: 12-Step Interactive Demonstration Console + Active Priority Queue */}
      <div className="grid xl:grid-cols-12 gap-6">
        <section className="xl:col-span-8 border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/40 dark:bg-[#22251F]/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#171916]/10 dark:border-[#D4D0C5]/10">
            <div>
              <h2 className="font-display text-base font-bold">
                Interactive Demonstration Workflow: Mission Save the Village
              </h2>
              <p className="text-xs text-[#171916]/70 dark:text-[#D4D0C5]/70 mt-0.5">
                Step through all 12 competition requirements live — every stage executes real backend state transitions.
              </p>
            </div>
            <div className="font-mono text-xs tabular-nums text-[#B37806] dark:text-[#E9A923]">
              Active Step: {state.demoStep} / 12
            </div>
          </div>

          <div className="mt-4 grid sm:grid-cols-2 gap-2.5">
            {DEMO_STEPS.map((s) => {
              const isCurrent = state.demoStep === s.step;
              return (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => {
                    onAdvanceDemoStep(s.step);
                    onNavigate(s.target);
                  }}
                  className={`text-left p-3 border transition-colors ${
                    isCurrent
                      ? 'border-[#E9A923] bg-[#E9A923]/12'
                      : 'border-[#171916]/12 dark:border-[#D4D0C5]/12 hover:border-[#E9A923]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="text-[#B37806] dark:text-[#E9A923] font-semibold">
                      Step {String(s.step).padStart(2, '0')}
                    </span>
                    <span className="text-[#171916]/60 dark:text-[#D4D0C5]/60 truncate">
                      {s.agent}
                    </span>
                  </div>
                  <div className="mt-1 text-sm font-semibold text-[#171916] dark:text-[#F3EFE5] flex items-center justify-between gap-2">
                    <span>{s.title}</span>
                    <Play className="w-3 h-3 shrink-0 text-[#E9A923]" />
                  </div>
                  <p className="mt-1 text-xs text-[#171916]/70 dark:text-[#D4D0C5]/70 leading-snug">
                    {s.summary}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Priority Ranked Locations + 9-Agent Pipeline Health */}
        <section className="xl:col-span-4 space-y-5">
          <div className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/40 dark:bg-[#22251F]/70 p-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#171916]/10 dark:border-[#D4D0C5]/10">
              <h2 className="font-display text-sm font-bold">Priority Rescue Queue (ROS)</h2>
              <button
                type="button"
                onClick={() => onNavigate('priority')}
                className="text-xs font-mono text-[#B37806] dark:text-[#E9A923] hover:underline"
              >
                Configure ROS
              </button>
            </div>
            <div className="divide-y divide-[#171916]/10 dark:divide-[#D4D0C5]/10">
              {state.locations.map((loc) => (
                <div key={loc.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{loc.name}</div>
                    <div className="text-[11px] font-mono text-[#171916]/65 dark:text-[#D4D0C5]/65">
                      {loc.accessibilityStatus} · {loc.damageLevel}
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div
                      className={`text-sm font-bold ${
                        loc.riskCategory === 'Critical'
                          ? 'text-[#D84B3E]'
                          : loc.riskCategory === 'High'
                          ? 'text-[#B37806] dark:text-[#E9A923]'
                          : 'text-[#4C6442] dark:text-[#87977C]'
                      }`}
                    >
                      {riskSymbol(loc.riskCategory)} {loc.rosScore}
                    </div>
                    <div className="text-[10px] text-[#171916]/60 dark:text-[#D4D0C5]/60">
                      ~{loc.estimatedExposedPopulation} est.
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/40 dark:bg-[#22251F]/70 p-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#171916]/10 dark:border-[#D4D0C5]/10">
              <h2 className="font-display text-sm font-bold">9-Agent Intelligence Brain</h2>
              <span className="font-mono text-[11px] text-[#4C6442] dark:text-[#87977C]">
                9/9 Structured
              </span>
            </div>
            <ul className="mt-2 space-y-1.5 text-xs">
              {state.agentExecutions.map((ag) => (
                <li key={ag.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    <span className="font-mono text-[#171916]/55 dark:text-[#D4D0C5]/55 mr-1.5">
                      0{ag.agentNumber}.
                    </span>
                    {ag.agentName}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-[#171916]/70 dark:text-[#D4D0C5]/70 shrink-0">
                    {Math.round(ag.confidence * 100)}% · {ag.durationMs}ms
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
