import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DEFAULT_ROS_WEIGHTS, riskSymbol } from '../lib/ros';
import { updateRosWeights } from '../services/api';
import { IncidentStateSnapshot, RiskCategory, RosWeights } from '../types/resq';

interface RescuePriorityModuleProps {
  state: IncidentStateSnapshot;
  onStateUpdated: (next: IncidentStateSnapshot) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export function RescuePriorityModule({
  state,
  onStateUpdated,
  onNotify,
}: RescuePriorityModuleProps) {
  const [weights, setWeights] = useState<RosWeights>(state.rosWeights);
  const [riskFilter, setRiskFilter] = useState<'All' | RiskCategory>('All');
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.locations.filter((l) => {
      if (riskFilter !== 'All' && l.riskCategory !== riskFilter) return false;
      if (q && !l.name.toLowerCase().includes(q) && !l.ward.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [state.locations, riskFilter, search]);

  const chartData = state.locations.map((l) => ({
    code: l.code,
    ROS: l.rosScore,
    Human: l.rosFactors.humanImpact,
    Urgency: l.rosFactors.urgency,
    Danger: l.rosFactors.dangerSeverity,
  }));

  async function handleApplyWeights() {
    setSaving(true);
    try {
      const updated = await updateRosWeights(weights);
      setWeights(updated.rosWeights);
      onStateUpdated(updated);
      onNotify('Recalculated Rescue Opportunity Scores and re-ranked missions.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update ROS weights.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleResetWeights() {
    setWeights(DEFAULT_ROS_WEIGHTS);
    setSaving(true);
    try {
      const updated = await updateRosWeights(DEFAULT_ROS_WEIGHTS);
      onStateUpdated(updated);
      onNotify('Restored default ROS weights (0.30H + 0.20U + 0.15D + 0.15T + 0.10I + 0.10C).');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Reset failed.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="p-5 lg:p-6 space-y-6 max-w-[1440px]">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#171916]/15 dark:border-[#D4D0C5]/15">
        <div>
          <div className="text-xs font-mono text-[#B37806] dark:text-[#E9A923]">
            RISK ASSESSMENT AGENT · DYNAMIC PRIORITY FORMULA
          </div>
          <h1 className="font-display text-2xl font-bold mt-1">
            Rescue Opportunity Score (ROS)
          </h1>
          <p className="text-xs text-[#171916]/75 dark:text-[#D4D0C5]/75 mt-1">
            ROS = 0.30H + 0.20U + 0.15D + 0.15T + 0.10I + 0.10C (normalized 0–100). Operational decision-support metric — not a universal emergency-response standard; requires human judgment.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter location or ward..."
            aria-label="Filter locations by name or ward"
            className="px-3 py-1.5 text-xs bg-[#F3EFE5] dark:bg-[#22251F] border border-[#171916]/25 dark:border-[#D4D0C5]/25 w-48"
          />
          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value as 'All' | RiskCategory)}
            aria-label="Filter by risk category"
            className="px-3 py-1.5 text-xs bg-[#F3EFE5] dark:bg-[#22251F] border border-[#171916]/25 dark:border-[#D4D0C5]/25"
          >
            <option value="All">All Risk Tiers</option>
            <option value="Critical">Critical (&gt;=80)</option>
            <option value="High">High (65–79)</option>
            <option value="Elevated">Elevated (50–64)</option>
            <option value="Moderate">Moderate (35–49)</option>
          </select>
        </div>
      </div>

      <div className="grid xl:grid-cols-12 gap-6">
        {/* Ranked Priority List */}
        <div className="xl:col-span-8 space-y-4">
          {filtered.map((loc, idx) => (
            <article
              key={loc.id}
              className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/40 dark:bg-[#22251F] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-[11px] text-[#171916]/65 dark:text-[#D4D0C5]/65">
                    Rank #{idx + 1} · {loc.code} · {loc.ward} · {loc.accessibilityStatus}
                  </div>
                  <h2 className="font-display text-base font-bold mt-0.5">{loc.name}</h2>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div
                    className={`text-2xl font-bold ${
                      loc.riskCategory === 'Critical'
                        ? 'text-[#D84B3E]'
                        : loc.riskCategory === 'High'
                        ? 'text-[#B37806] dark:text-[#E9A923]'
                        : 'text-[#4C6442] dark:text-[#87977C]'
                    }`}
                  >
                    {loc.rosScore}
                    <span className="text-xs font-normal text-[#171916]/55 dark:text-[#D4D0C5]/55">
                      /100
                    </span>
                  </div>
                  <div className="text-[11px]">
                    {riskSymbol(loc.riskCategory)} {loc.riskCategory}
                  </div>
                </div>
              </div>

              {/* Factor Bars */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-[11px] font-mono tabular-nums pt-2 border-t border-[#171916]/10 dark:border-[#D4D0C5]/10">
                {(
                  [
                    ['H · Human', loc.rosFactors.humanImpact],
                    ['U · Urgency', loc.rosFactors.urgency],
                    ['D · Danger', loc.rosFactors.dangerSeverity],
                    ['T · Time', loc.rosFactors.timeSensitivity],
                    ['I · Infra', loc.rosFactors.infrastructureImpact],
                    ['C · Conf.', loc.rosFactors.evidenceConfidence],
                  ] as const
                ).map(([label, val]) => (
                  <div key={label}>
                    <div className="text-[10px] text-[#171916]/60 dark:text-[#D4D0C5]/60">{label}</div>
                    <div className="font-semibold mt-0.5">{val}</div>
                    <div className="h-1 bg-[#171916]/15 dark:bg-[#171916] mt-1">
                      <div className="h-full bg-[#E9A923]" style={{ width: `${val}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              {/* Explanation & Evidence */}
              <div className="text-xs text-[#171916]/80 dark:text-[#D4D0C5]/80 space-y-1">
                <div>
                  <span className="font-semibold">Top Score Drivers:</span>{' '}
                  {loc.scoreReasons.join(' · ')}
                </div>
                <div className="font-mono text-[11px] text-[#171916]/65 dark:text-[#D4D0C5]/65">
                  Evidence: {loc.evidenceIds.join(', ')} · Visual: {loc.visualDetectedPeople} · Est. Exposed: ~{loc.estimatedExposedPopulation} · Field Rescued: {loc.fieldConfirmedRescued}
                </div>
              </div>
            </article>
          ))}
        </div>

        {/* Right: Configurable ROS Weight Sliders + Comparative Bar Chart */}
        <div className="xl:col-span-4 space-y-5">
          <div className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/50 dark:bg-[#22251F] p-4 space-y-3 text-xs">
            <h2 className="font-display text-sm font-bold">Configure ROS Factor Weights</h2>
            <p className="text-[#171916]/75 dark:text-[#D4D0C5]/75">
              Weights normalize automatically to 1.00 when recalculated across all 9 agents.
            </p>

            {(
              [
                ['humanImpact', 'H · Estimated Human Impact'],
                ['urgency', 'U · Operational Urgency'],
                ['dangerSeverity', 'D · Danger Severity'],
                ['timeSensitivity', 'T · Time Sensitivity'],
                ['infrastructureImpact', 'I · Infrastructure Impact'],
                ['evidenceConfidence', 'C · Evidence Confidence'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <div className="flex justify-between font-mono text-[11px]">
                  <label htmlFor={`ros-w-${key}`}>{label}</label>
                  <span className="tabular-nums text-[#B37806] dark:text-[#E9A923]">
                    {(weights[key] * 100).toFixed(0)}%
                  </span>
                </div>
                <input
                  id={`ros-w-${key}`}
                  type="range"
                  min={0.05}
                  max={0.6}
                  step={0.05}
                  value={weights[key]}
                  onChange={(e) =>
                    setWeights((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                  }
                  className="w-full accent-[#E9A923]"
                />
              </div>
            ))}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleApplyWeights}
                className="flex-1 py-2 bg-[#E9A923] text-[#171916] font-semibold text-xs hover:bg-[#d89a1c] disabled:opacity-50"
              >
                {saving ? 'Recalculating...' : 'Recalculate ROS'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleResetWeights}
                className="px-3 py-2 border border-[#171916]/25 dark:border-[#D4D0C5]/25 text-xs"
              >
                Default
              </button>
            </div>
          </div>

          <div className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/50 dark:bg-[#22251F] p-4">
            <h2 className="font-display text-sm font-bold mb-3">ROS Comparison by Zone</h2>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(212,208,197,0.15)" />
                  <XAxis dataKey="code" tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#171916',
                      border: '1px solid rgba(233,169,35,0.45)',
                      fontSize: '11px',
                      color: '#F3EFE5',
                    }}
                  />
                  <Bar dataKey="ROS" fill="#E9A923" />
                  <Bar dataKey="Danger" fill="#D84B3E" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
