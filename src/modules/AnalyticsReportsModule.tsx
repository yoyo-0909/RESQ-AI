import React from 'react';
import { Download, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { IncidentStateSnapshot } from '../types/resq';

interface AnalyticsReportsModuleProps {
  state: IncidentStateSnapshot;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export function AnalyticsReportsModule({ state, onNotify }: AnalyticsReportsModuleProps) {
  const gcpChartData = state.gcpAccuracy.gcpResults.map((g) => ({
    id: g.id,
    ErrorM: g.errorMeters,
  }));

  const damageCounts = Object.entries(
    state.damageAssessments.reduce<Record<string, number>>((acc, d) => {
      acc[d.severity] = (acc[d.severity] ?? 0) + 1;
      return acc;
    }, {})
  ).map(([severity, count]) => ({ severity, count }));

  function triggerDownload(format: 'geojson' | 'csv' | 'accuracy' | 'mission-report', label: string) {
    const a = document.createElement('a');
    a.href = `/api/exports/${format}`;
    a.download = '';
    document.body.appendChild(a);
    a.click();
    a.remove();
    onNotify(`Exported ${label} from live operational store.`);
  }

  return (
    <div className="p-5 lg:p-6 space-y-6 max-w-[1440px]">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#171916]/15 dark:border-[#D4D0C5]/15">
        <div>
          <div className="text-xs font-mono text-[#B37806] dark:text-[#E9A923]">
            COMPETITION DELIVERABLES · EXPORTS & EVALUATION REPORTS
          </div>
          <h1 className="font-display text-2xl font-bold mt-1">Analytics & Reports</h1>
          <p className="text-xs text-[#171916]/75 dark:text-[#D4D0C5]/75 mt-1">
            Download genuine RFC 7946 GeoJSON, RFC 4180 CSV detection records, Mission Plans, and GCP Georeferencing Accuracy Reports.
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="flex items-center gap-1.5 px-3.5 py-2 border border-[#171916]/25 dark:border-[#D4D0C5]/25 text-xs font-medium hover:border-[#E9A923]"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print / Save PDF Report</span>
        </button>
      </div>

      {/* Export Action Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {(
          [
            ['geojson', 'Export GeoJSON (.geojson)', 'All WGS84 detections, affected zones & rescue routes'],
            ['csv', 'Export Detections CSV (.csv)', 'Tabular georeferenced records with confidence & uncertainty'],
            ['mission-report', 'Mission Summary (.json)', 'ROS rankings, resource allocations & audit provenance'],
            ['accuracy', 'GCP Accuracy Report (.json)', `Measured mean error ${state.gcpAccuracy.meanErrorMeters}m vs <=10m target`],
          ] as const
        ).map(([fmt, title, desc]) => (
          <button
            key={fmt}
            type="button"
            onClick={() => triggerDownload(fmt, title)}
            className="text-left p-4 border border-[#171916]/20 dark:border-[#D4D0C5]/20 bg-[#EAE5D8]/50 dark:bg-[#22251F] hover:border-[#E9A923] transition-colors"
          >
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#B37806] dark:text-[#E9A923]">
              <span>{title}</span>
              <Download className="w-4 h-4 shrink-0" />
            </div>
            <p className="mt-1.5 text-[11px] text-[#171916]/75 dark:text-[#D4D0C5]/75">{desc}</p>
          </button>
        ))}
      </div>

      {/* Interactive Recharts Analytics */}
      <div className="grid lg:grid-cols-2 gap-6">
        <section className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/40 dark:bg-[#22251F] p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-sm font-bold">
              Georeferencing GCP Residual Error vs 10m Target
            </h2>
            <span className="font-mono text-xs text-[#4C6442] dark:text-[#87977C]">
              Mean {state.gcpAccuracy.meanErrorMeters}m
            </span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={gcpChartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(212,208,197,0.15)" />
                <XAxis dataKey="id" tick={{ fontSize: 11, fill: '#9CA3AF' }} />
                <YAxis domain={[0, 12]} unit="m" tick={{ fontSize: 11, fill: '#9CA3AF' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#171916',
                    border: '1px solid rgba(233,169,35,0.45)',
                    fontSize: '11px',
                    color: '#F3EFE5',
                  }}
                />
                <ReferenceLine y={10} stroke="#D84B3E" strokeDasharray="4 4" label={{ value: '10m Target', fill: '#D84B3E', fontSize: 10 }} />
                <Bar dataKey="ErrorM" name="Measured Error (m)" fill="#87977C" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/40 dark:bg-[#22251F] p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-sm font-bold">Damage Severity Distribution</h2>
            <span className="font-mono text-xs text-[#171916]/65 dark:text-[#D4D0C5]/65">
              {state.damageAssessments.length} Assets
            </span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={damageCounts} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(212,208,197,0.15)" />
                <XAxis dataKey="severity" tick={{ fontSize: 10, fill: '#9CA3AF' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#9CA3AF' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#171916',
                    border: '1px solid rgba(233,169,35,0.45)',
                    fontSize: '11px',
                    color: '#F3EFE5',
                  }}
                />
                <Bar dataKey="count" name="Assets" fill="#E9A923" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}
