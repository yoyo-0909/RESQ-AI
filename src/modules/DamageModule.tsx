import React, { useMemo, useState } from 'react';
import { DamageSeverity, IncidentStateSnapshot } from '../types/resq';

interface DamageModuleProps {
  state: IncidentStateSnapshot;
}

const SEVERITIES: ('All' | DamageSeverity)[] = [
  'All',
  'Destroyed',
  'Severe damage',
  'Moderate damage',
  'Possible damage',
  'No apparent damage',
  'Unknown / insufficient evidence',
];

function severityGlyph(sev: DamageSeverity): { glyph: string; color: string } {
  switch (sev) {
    case 'Destroyed':
    case 'Severe damage':
      return { glyph: '▲', color: 'text-[#D84B3E]' };
    case 'Moderate damage':
    case 'Possible damage':
      return { glyph: '◆', color: 'text-[#B37806] dark:text-[#E9A923]' };
    case 'No apparent damage':
      return { glyph: '●', color: 'text-[#4C6442] dark:text-[#87977C]' };
    default:
      return { glyph: '■', color: 'text-[#171916]/70 dark:text-[#D4D0C5]/70' };
  }
}

export function DamageModule({ state }: DamageModuleProps) {
  const [filterSeverity, setFilterSeverity] = useState<'All' | DamageSeverity>('All');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(state.damageAssessments[0]?.id ?? '');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.damageAssessments.filter((d) => {
      if (filterSeverity !== 'All' && d.severity !== filterSeverity) return false;
      if (
        q &&
        !d.assetName.toLowerCase().includes(q) &&
        !d.assetType.toLowerCase().includes(q) &&
        !d.evidenceSummary.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [state.damageAssessments, filterSeverity, search]);

  const selected =
    filtered.find((d) => d.id === selectedId) ?? filtered[0] ?? null;

  return (
    <div className="p-5 lg:p-6 space-y-6 max-w-[1440px]">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#171916]/15 dark:border-[#D4D0C5]/15">
        <div>
          <div className="text-xs font-mono text-[#B37806] dark:text-[#E9A923]">
            DAMAGE ASSESSMENT AGENT · MULTI-TEMPORAL CLASSIFICATION
          </div>
          <h1 className="font-display text-2xl font-bold mt-1">Infrastructure Damage Assessment</h1>
          <p className="text-xs text-[#171916]/75 dark:text-[#D4D0C5]/75 mt-1">
            Six-tier severity grading across buildings, roads, bridges, and utilities comparing pre-disaster baseline vs post-disaster crisis passes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search asset or evidence..."
            aria-label="Search damage assessments"
            className="px-3 py-1.5 text-xs bg-[#F3EFE5] dark:bg-[#22251F] border border-[#171916]/25 dark:border-[#D4D0C5]/25 w-56"
          />
          <select
            value={filterSeverity}
            onChange={(e) => setFilterSeverity(e.target.value as 'All' | DamageSeverity)}
            aria-label="Filter by damage severity"
            className="px-3 py-1.5 text-xs bg-[#F3EFE5] dark:bg-[#22251F] border border-[#171916]/25 dark:border-[#D4D0C5]/25"
          >
            {SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/40 dark:bg-[#22251F] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#171916]/15 dark:border-[#D4D0C5]/15 font-mono text-[11px] text-[#171916]/65 dark:text-[#D4D0C5]/65">
              <tr>
                <th className="px-3 py-2.5">Asset</th>
                <th className="px-3 py-2.5">Type</th>
                <th className="px-3 py-2.5">Severity Class</th>
                <th className="px-3 py-2.5 text-right">Flood Depth</th>
                <th className="px-3 py-2.5 text-right">Change Score</th>
                <th className="px-3 py-2.5 text-right">Confidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#171916]/10 dark:divide-[#D4D0C5]/10">
              {filtered.map((item) => {
                const { glyph, color } = severityGlyph(item.severity);
                const active = selected?.id === item.id;
                return (
                  <tr
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    className={`cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#E9A923]/15'
                        : 'hover:bg-[#171916]/5 dark:hover:bg-[#171916]/50'
                    }`}
                  >
                    <td className="px-3 py-3 font-medium">
                      <div>{item.assetName}</div>
                      <div className="font-mono text-[10px] text-[#171916]/60 dark:text-[#D4D0C5]/60">
                        {item.id}
                      </div>
                    </td>
                    <td className="px-3 py-3 font-mono">{item.assetType}</td>
                    <td className={`px-3 py-3 font-mono font-semibold whitespace-nowrap ${color}`}>
                      {glyph} {item.severity}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      {item.floodDepthM.toFixed(2)} m
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      {item.changeScore}/100
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      {Math.round(item.confidence * 100)}%
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#171916]/60 dark:text-[#D4D0C5]/60">
                    No damage assessments match the active filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Evidence Inspector */}
        <div className="xl:col-span-4 border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/50 dark:bg-[#22251F] p-4 space-y-4 text-xs">
          {selected ? (
            <>
              <div>
                <div className="font-mono text-[11px] text-[#B37806] dark:text-[#E9A923]">
                  {selected.id} · {selected.assetType}
                </div>
                <h2 className="font-display text-base font-bold mt-0.5">{selected.assetName}</h2>
              </div>

              <div className="grid grid-cols-2 gap-3 font-mono tabular-nums pb-3 border-b border-[#171916]/10 dark:border-[#D4D0C5]/10">
                <div>
                  <div className="text-[10px] text-[#171916]/60 dark:text-[#D4D0C5]/60">Severity</div>
                  <div className="font-semibold mt-0.5">{selected.severity}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#171916]/60 dark:text-[#D4D0C5]/60">Confidence</div>
                  <div className="font-semibold mt-0.5">{Math.round(selected.confidence * 100)}%</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#171916]/60 dark:text-[#D4D0C5]/60">Pre-Disaster</div>
                  <div className="mt-0.5">{selected.preTimestamp.slice(0, 10)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#171916]/60 dark:text-[#D4D0C5]/60">Post-Disaster</div>
                  <div className="mt-0.5">{selected.postTimestamp.slice(0, 16).replace('T', ' ')}</div>
                </div>
              </div>

              <div>
                <div className="font-semibold mb-1">Supporting Visual & Sensor Evidence</div>
                <p className="text-[#171916]/85 dark:text-[#D4D0C5]/85 leading-relaxed">
                  {selected.evidenceSummary}
                </p>
              </div>

              <div>
                <div className="font-semibold mb-1">Linked Georeferenced Detections</div>
                <div className="font-mono text-[11px] text-[#171916]/75 dark:text-[#D4D0C5]/75">
                  {selected.detectionIds.join(' · ')}
                </div>
                <div className="font-mono text-[11px] text-[#171916]/60 dark:text-[#D4D0C5]/60 mt-1">
                  Coords: {selected.latitude.toFixed(5)}°N, {selected.longitude.toFixed(5)}°E
                </div>
              </div>
            </>
          ) : (
            <div className="text-[#171916]/65 dark:text-[#D4D0C5]/65">
              Select an assessment row to inspect evidence.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
