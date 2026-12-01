import React, { useState } from 'react';
import { t } from '../lib/i18n';
import { submitFieldReportApi } from '../services/api';
import {
  FieldReportType,
  IncidentStateSnapshot,
  LanguageCode,
} from '../types/resq';

interface FieldOpsModuleProps {
  state: IncidentStateSnapshot;
  language: LanguageCode;
  onStateUpdated: (next: IncidentStateSnapshot) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

const REPORT_TYPES: { value: FieldReportType; ta: string }[] = [
  { value: 'People rescued', ta: 'மக்கள் மீட்கப்பட்டனர்' },
  { value: 'Road blocked', ta: 'சாலை துண்டிக்கப்பட்டது' },
  { value: 'Road accessible', ta: 'சாலை திறக்கப்பட்டது' },
  { value: 'Medical assistance required', ta: 'மருத்துவ உதவி தேவை' },
  { value: 'Shelter full', ta: 'முகாம் நிரம்பியது' },
  { value: 'Water level increasing', ta: 'நீர்மட்டம் உயர்கிறது' },
  { value: 'Bridge unsafe', ta: 'பாலம் பாதுகாப்பற்றது' },
  { value: 'Equipment unavailable', ta: 'உபகரணம் கிடைக்கவில்லை' },
  { value: 'Other emergency', ta: 'பிற அவசர நிலை' },
];

interface QueuedReport {
  id: string;
  reporterName: string;
  locationId: string;
  reportType: FieldReportType;
  details: string;
  peopleCount?: number;
  queuedAt: string;
}

export function FieldOpsModule({
  state,
  language,
  onStateUpdated,
  onNotify,
}: FieldOpsModuleProps) {
  const [reporterName, setReporterName] = useState('Insp. Karthikeyan R. (NDRF)');
  const [locationId, setLocationId] = useState(state.locations[0]?.id ?? 'LOC-WARD4');
  const [reportType, setReportType] = useState<FieldReportType>('People rescued');
  const [peopleCount, setPeopleCount] = useState('7');
  const [details, setDetails] = useState(
    'Motor Boat Alpha-1 extracted 7 residents from Ward 4 rooftop safely to Govt Higher Secondary School Shelter.'
  );
  const [offlineMode, setOfflineMode] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<QueuedReport[]>([]);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reporterName.trim() || !details.trim()) {
      onNotify('Reporter name and observation details are required.', 'error');
      return;
    }

    if (offlineMode) {
      const queued: QueuedReport = {
        id: `OFF-${Date.now().toString().slice(-4)}`,
        reporterName: reporterName.trim(),
        locationId,
        reportType,
        details: details.trim(),
        peopleCount: peopleCount ? Number(peopleCount) : undefined,
        queuedAt: new Date().toISOString(),
      };
      setOfflineQueue((prev) => [queued, ...prev]);
      onNotify(`Report "${reportType}" queued locally for offline synchronization.`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitFieldReportApi({
        reporterName: reporterName.trim(),
        locationId,
        reportType,
        details: details.trim(),
        peopleCount: peopleCount ? Number(peopleCount) : undefined,
      });
      onStateUpdated(res.state);
      onNotify(`Live ground truth recorded (${reportType}); affected missions & ROS recalculated.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to submit field report.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSyncOfflineQueue() {
    if (offlineQueue.length === 0) return;
    setSubmitting(true);
    try {
      let latestState = state;
      for (const item of [...offlineQueue].reverse()) {
        const res = await submitFieldReportApi({
          reporterName: item.reporterName,
          locationId: item.locationId,
          reportType: item.reportType,
          details: item.details,
          peopleCount: item.peopleCount,
          syncedFromOffline: true,
        });
        latestState = res.state;
      }
      setOfflineQueue([]);
      setOfflineMode(false);
      onStateUpdated(latestState);
      onNotify('Synchronized all queued offline field reports and recalculated live missions.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Offline sync failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="p-5 lg:p-6 space-y-6 max-w-[1440px]">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#171916]/15 dark:border-[#D4D0C5]/15">
        <div>
          <div className="text-xs font-mono text-[#B37806] dark:text-[#E9A923]">
            LIVE GROUND TRUTH FEEDBACK · ENGLISH / தமிழ்
          </div>
          <h1 className="font-display text-2xl font-bold mt-1">
            {t(language, 'fieldReportTitle')}
          </h1>
          <p className="text-xs text-[#171916]/75 dark:text-[#D4D0C5]/75 mt-1">
            {t(language, 'fieldReportSubtitle')}
          </p>
        </div>

        <label className="inline-flex items-center gap-2 px-3 py-2 border border-[#171916]/25 dark:border-[#D4D0C5]/25 text-xs font-mono cursor-pointer">
          <input
            type="checkbox"
            checked={offlineMode}
            onChange={(e) => setOfflineMode(e.target.checked)}
            className="accent-[#E9A923]"
          />
          <span>{t(language, 'offlineModeLabel')}</span>
        </label>
      </div>

      <div className="grid xl:grid-cols-12 gap-6">
        {/* Field Report Submission Form */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-6 border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/50 dark:bg-[#22251F] p-5 space-y-4 text-xs"
        >
          <div>
            <label htmlFor="fr-reporter" className="block font-mono text-[11px] mb-1">
              {t(language, 'reporterName')}
            </label>
            <input
              id="fr-reporter"
              type="text"
              required
              value={reporterName}
              onChange={(e) => setReporterName(e.target.value)}
              className="w-full px-3 py-2 bg-[#F3EFE5] dark:bg-[#171916] border border-[#171916]/25 dark:border-[#D4D0C5]/25"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="fr-location" className="block font-mono text-[11px] mb-1">
                {t(language, 'locationLabel')}
              </label>
              <select
                id="fr-location"
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="w-full px-3 py-2 bg-[#F3EFE5] dark:bg-[#171916] border border-[#171916]/25 dark:border-[#D4D0C5]/25"
              >
                {state.locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {language === 'ta' ? `${loc.tamilName} (${loc.code})` : `${loc.name} (${loc.code})`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="fr-type" className="block font-mono text-[11px] mb-1">
                {t(language, 'reportTypeLabel')}
              </label>
              <select
                id="fr-type"
                value={reportType}
                onChange={(e) => setReportType(e.target.value as FieldReportType)}
                className="w-full px-3 py-2 bg-[#F3EFE5] dark:bg-[#171916] border border-[#171916]/25 dark:border-[#D4D0C5]/25"
              >
                {REPORT_TYPES.map((rt) => (
                  <option key={rt.value} value={rt.value}>
                    {language === 'ta' ? `${rt.ta} (${rt.value})` : rt.value}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="fr-people" className="block font-mono text-[11px] mb-1">
              {t(language, 'peopleCountLabel')}
            </label>
            <input
              id="fr-people"
              type="number"
              min={0}
              max={500}
              value={peopleCount}
              onChange={(e) => setPeopleCount(e.target.value)}
              className="w-full px-3 py-2 bg-[#F3EFE5] dark:bg-[#171916] border border-[#171916]/25 dark:border-[#D4D0C5]/25 font-mono"
            />
          </div>

          <div>
            <label htmlFor="fr-details" className="block font-mono text-[11px] mb-1">
              {t(language, 'detailsLabel')}
            </label>
            <textarea
              id="fr-details"
              rows={3}
              required
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              className="w-full px-3 py-2 bg-[#F3EFE5] dark:bg-[#171916] border border-[#171916]/25 dark:border-[#D4D0C5]/25"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2.5 bg-[#E9A923] text-[#171916] font-semibold text-xs hover:bg-[#d89a1c] disabled:opacity-50"
            >
              {offlineMode
                ? t(language, 'queueOffline')
                : submitting
                ? 'Updating Situation...'
                : t(language, 'submitReport')}
            </button>

            {offlineQueue.length > 0 && (
              <button
                type="button"
                disabled={submitting}
                onClick={handleSyncOfflineQueue}
                className="px-4 py-2.5 border border-[#87977C] text-[#4C6442] dark:text-[#87977C] font-semibold text-xs"
              >
                {t(language, 'syncQueued')} ({offlineQueue.length})
              </button>
            )}
          </div>
        </form>

        {/* Incoming Ground Truth & Offline Queue */}
        <div className="xl:col-span-6 space-y-5 text-xs">
          {offlineQueue.length > 0 && (
            <div className="border border-[#E9A923] bg-[#E9A923]/10 p-4 space-y-2">
              <div className="font-mono font-semibold text-[#B37806] dark:text-[#E9A923]">
                OFFLINE QUEUE ({offlineQueue.length} pending sync)
              </div>
              {offlineQueue.map((q) => (
                <div key={q.id} className="font-mono text-[11px]">
                  {q.id} · {q.reportType} · {q.details}
                </div>
              ))}
            </div>
          )}

          <div className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/40 dark:bg-[#22251F] p-4 space-y-3">
            <h2 className="font-display text-sm font-bold">
              Verified & Flagged Field Reports ({state.fieldReports.length})
            </h2>
            <div className="divide-y divide-[#171916]/10 dark:divide-[#D4D0C5]/10">
              {state.fieldReports.map((rep) => {
                const loc = state.locations.find((l) => l.id === rep.locationId);
                return (
                  <div key={rep.id} className="py-3 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="font-semibold text-[#B37806] dark:text-[#E9A923]">
                        {rep.id} · {rep.reportType}
                        {rep.syncedFromOffline ? ' (Synced Offline)' : ''}
                      </span>
                      <span className="text-[#171916]/60 dark:text-[#D4D0C5]/60">
                        {rep.timestamp.slice(11, 19)} UTC
                      </span>
                    </div>
                    <div className="font-medium">
                      {loc?.name ?? rep.locationId} — {rep.reporterName}
                    </div>
                    <p className="text-[#171916]/80 dark:text-[#D4D0C5]/80">{rep.details}</p>
                    {rep.conflictFlag && (
                      <div className="p-2 bg-[#D84B3E]/10 border border-[#D84B3E]/40 text-[#D84B3E] text-[11px]">
                        ▲ Verification Agent Flag: {rep.conflictFlag}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
