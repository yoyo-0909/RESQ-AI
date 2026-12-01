import React, { useState } from 'react';
import { ingestGnssTelemetryApi, updateModeOrReset } from '../services/api';
import { GnssConstellation, IncidentStateSnapshot } from '../types/resq';

interface NavicModuleProps {
  state: IncidentStateSnapshot;
  onStateUpdated: (next: IncidentStateSnapshot) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export function NavicModule({ state, onStateUpdated, onNotify }: NavicModuleProps) {
  const [nmeaInput, setNmeaInput] = useState(
    '$GIGGA,143210.00,1225.4920,N,07813.3800,E,2,09,1.1,461.4,M,0.0,M,,*4B'
  );
  const [paused, setPaused] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const gnss = state.gnssTelemetry;
  const gcp = state.gcpAccuracy;

  async function handleIngestNmea(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await ingestGnssTelemetryApi({ nmea: nmeaInput });
      onStateUpdated(res.state);
      onNotify(
        `Ingested live receiver fix (${res.state.gnssTelemetry.activeConstellations.join('+')}).`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invalid NMEA sentence.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSwitchSimulated() {
    setSubmitting(true);
    try {
      const res = await ingestGnssTelemetryApi({ switchToSimulated: true });
      onStateUpdated(res.state);
      onNotify('Switched back to SIMULATED GNSS / NAVIC TELEMETRY.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to switch mode.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleOrbitPause() {
    const next = !paused;
    setPaused(next);
    try {
      const updated = await updateModeOrReset({ gnssPaused: next });
      onStateUpdated(updated);
    } catch {
      // Non-blocking
    }
  }

  const allConstellations: GnssConstellation[] = ['NavIC', 'GPS', 'Galileo', 'GLONASS'];

  return (
    <div className="p-5 lg:p-6 space-y-6 max-w-[1440px]">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#171916]/15 dark:border-[#D4D0C5]/15">
        <div>
          <div className="text-xs font-mono text-[#B37806] dark:text-[#E9A923]">
            NAVIGATION WITH INDIAN CONSTELLATION (IRNSS) · MULTI-GNSS ARCHITECTURE
          </div>
          <h1 className="font-display text-2xl font-bold mt-1">
            NavIC Tracking & Georeferencing Accuracy
          </h1>
          <p className="text-xs text-[#171916]/75 dark:text-[#D4D0C5]/75 mt-1">
            Modular receiver interface distinguishing live hardware NMEA telemetry from simulated NavIC feeds, coupled with independent GCP positional accuracy validation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {gnss.isSimulated ? (
            <button
              type="button"
              onClick={handleToggleOrbitPause}
              className="px-3.5 py-2 border border-[#171916]/25 dark:border-[#D4D0C5]/25 text-xs font-mono hover:border-[#E9A923]"
            >
              {paused ? 'Resume UAV Orbit' : 'Pause UAV Orbit'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSwitchSimulated}
              disabled={submitting}
              className="px-3.5 py-2 bg-[#E9A923] text-[#171916] text-xs font-semibold"
            >
              Return to Simulated NavIC Feed
            </button>
          )}
        </div>
      </div>

      {/* Explicit Real vs Simulated Telemetry Banner */}
      <div
        className={`p-3.5 border font-mono text-xs flex flex-wrap items-center justify-between gap-2 ${
          gnss.isSimulated
            ? 'border-[#E9A923] bg-[#E9A923]/12 text-[#171916] dark:text-[#E9A923]'
            : 'border-[#87977C] bg-[#87977C]/15 text-[#171916] dark:text-[#87977C]'
        }`}
      >
        <span className="font-semibold">
          {gnss.isSimulated
            ? '▲ SIMULATED GNSS / NAVIC TELEMETRY — Hardware receiver not attached; demonstration orbit active'
            : `● LIVE HARDWARE RECEIVER TELEMETRY — Active constellations: ${gnss.activeConstellations.join(' + ')}`}
        </span>
        <span>Freshness: {gnss.freshnessMs} ms · Status: {gnss.receiverStatus}</span>
      </div>

      {/* NavIC Telemetry Readout Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-6 border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/50 dark:bg-[#22251F] font-mono tabular-nums">
        <div className="p-3.5 border-b lg:border-b-0 border-r border-[#171916]/15 dark:border-[#D4D0C5]/15">
          <div className="text-[10px] text-[#171916]/60 dark:text-[#D4D0C5]/60">Latitude (WGS84)</div>
          <div className="text-base font-bold mt-1">{gnss.latitude.toFixed(6)}°N</div>
        </div>
        <div className="p-3.5 border-b lg:border-b-0 lg:border-r border-[#171916]/15 dark:border-[#D4D0C5]/15">
          <div className="text-[10px] text-[#171916]/60 dark:text-[#D4D0C5]/60">Longitude (WGS84)</div>
          <div className="text-base font-bold mt-1">{gnss.longitude.toFixed(6)}°E</div>
        </div>
        <div className="p-3.5 border-b lg:border-b-0 border-r border-[#171916]/15 dark:border-[#D4D0C5]/15">
          <div className="text-[10px] text-[#171916]/60 dark:text-[#D4D0C5]/60">Altitude / AGL</div>
          <div className="text-base font-bold mt-1">
            {gnss.altitudeM}m / {(gnss.altitudeM - gnss.terrainElevationM).toFixed(0)}m
          </div>
        </div>
        <div className="p-3.5 border-b lg:border-b-0 lg:border-r border-[#171916]/15 dark:border-[#D4D0C5]/15">
          <div className="text-[10px] text-[#171916]/60 dark:text-[#D4D0C5]/60">Speed & Heading</div>
          <div className="text-base font-bold mt-1">
            {gnss.speedMs} m/s · {gnss.headingDeg}°
          </div>
        </div>
        <div className="p-3.5 border-r border-[#171916]/15 dark:border-[#D4D0C5]/15">
          <div className="text-[10px] text-[#171916]/60 dark:text-[#D4D0C5]/60">Horiz. Uncertainty</div>
          <div className="text-base font-bold mt-1">±{gnss.horizontalAccuracyM} m</div>
        </div>
        <div className="p-3.5">
          <div className="text-[10px] text-[#171916]/60 dark:text-[#D4D0C5]/60">HDOP / Fix</div>
          <div className="text-base font-bold mt-1">{gnss.hdop}</div>
        </div>
      </div>

      <div className="grid xl:grid-cols-12 gap-6">
        {/* Left: Independent GCP Positional Accuracy Evaluation (<= 10m Competition Target) */}
        <section className="xl:col-span-7 border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/40 dark:bg-[#22251F] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#171916]/10 dark:border-[#D4D0C5]/10">
            <div>
              <h2 className="font-display text-sm font-bold">
                Independent Georeferencing Evaluation (Target &lt;= {gcp.targetThresholdMeters}m)
              </h2>
              <p className="text-xs text-[#171916]/70 dark:text-[#D4D0C5]/70 mt-0.5">
                Computed via WGS84 Haversine distance between pinhole-projected UAV pixels and surveyed Ground Control Points.
              </p>
            </div>
            <div
              className={`font-mono text-xs font-bold ${
                gcp.withinTarget ? 'text-[#4C6442] dark:text-[#87977C]' : 'text-[#D84B3E]'
              }`}
            >
              {gcp.withinTarget ? '● TARGET MET' : '▲ EXCEEDS 10M'} · Mean {gcp.meanErrorMeters}m · RMSE {gcp.rmseMeters}m
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead className="border-b border-[#171916]/15 dark:border-[#D4D0C5]/15 text-[11px] text-[#171916]/65 dark:text-[#D4D0C5]/65">
                <tr>
                  <th className="py-2 pr-3">GCP ID</th>
                  <th className="py-2 pr-3">Survey Benchmark</th>
                  <th className="py-2 pr-3 text-right">True Lat/Lng</th>
                  <th className="py-2 pr-3 text-right">Projected Lat/Lng</th>
                  <th className="py-2 text-right">Error (m)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171916]/10 dark:divide-[#D4D0C5]/10">
                {gcp.gcpResults.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2 pr-3 font-semibold">{row.id}</td>
                    <td className="py-2 pr-3 font-sans">{row.name}</td>
                    <td className="py-2 pr-3 text-right">
                      {row.trueLat.toFixed(5)}, {row.trueLng.toFixed(5)}
                    </td>
                    <td className="py-2 pr-3 text-right">
                      {row.estimatedLat.toFixed(5)}, {row.estimatedLng.toFixed(5)}
                    </td>
                    <td
                      className={`py-2 text-right font-semibold ${
                        row.errorMeters <= 10 ? 'text-[#4C6442] dark:text-[#87977C]' : 'text-[#D84B3E]'
                      }`}
                    >
                      {row.errorMeters.toFixed(2)} m
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-[11px] text-[#171916]/70 dark:text-[#D4D0C5]/70 leading-relaxed">
            {gcp.methodologyNote}
          </p>
        </section>

        {/* Right: Multi-GNSS Constellation Matrix + Live NMEA Receiver Ingestion */}
        <section className="xl:col-span-5 space-y-5 text-xs">
          <div className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/40 dark:bg-[#22251F] p-4 space-y-3">
            <h2 className="font-display text-sm font-bold">Multi-GNSS Constellation Identification</h2>
            <p className="text-[#171916]/75 dark:text-[#D4D0C5]/75">
              Talker IDs are parsed strictly ($GI = NavIC/IRNSS, $GP = GPS, $GA = Galileo, $GL = GLONASS, $GN = Multi-GNSS). GPS-only fixes are never mislabeled as NavIC.
            </p>
            <div className="grid grid-cols-2 gap-2 font-mono">
              {allConstellations.map((c) => {
                const active = gnss.activeConstellations.includes(c);
                return (
                  <div
                    key={c}
                    className={`p-2.5 border ${
                      active
                        ? 'border-[#87977C] bg-[#87977C]/12'
                        : 'border-[#171916]/15 dark:border-[#D4D0C5]/15 opacity-60'
                    }`}
                  >
                    <div className="font-semibold">{c}</div>
                    <div className="text-[10px] mt-0.5">
                      {active ? '● Active in current fix' : '○ Supported / Standby'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={handleIngestNmea}
            className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/40 dark:bg-[#22251F] p-4 space-y-3"
          >
            <h2 className="font-display text-sm font-bold">
              Hardware Receiver Adapter (NMEA-0183 GGA Ingestion)
            </h2>
            <p className="text-[#171916]/75 dark:text-[#D4D0C5]/75">
              Test a NavIC ($GIGGA) or GPS-only ($GPGGA) receiver sentence to verify strict live constellation identification.
            </p>
            <div>
              <label htmlFor="nmea-input" className="block font-mono text-[11px] mb-1">
                NMEA-0183 Sentence
              </label>
              <textarea
                id="nmea-input"
                rows={2}
                value={nmeaInput}
                onChange={(e) => setNmeaInput(e.target.value)}
                className="w-full p-2 font-mono text-[11px] bg-[#F3EFE5] dark:bg-[#171916] border border-[#171916]/25 dark:border-[#D4D0C5]/25"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="px-3.5 py-2 bg-[#E9A923] text-[#171916] font-semibold text-xs hover:bg-[#d89a1c]"
              >
                Ingest Live NMEA Fix
              </button>
              <button
                type="button"
                onClick={() =>
                  setNmeaInput('$GPGGA,143305.00,1225.4920,N,07813.3800,E,1,07,1.6,461.0,M,0.0,M,,*42')
                }
                className="px-3 py-2 border border-[#171916]/25 dark:border-[#D4D0C5]/25 font-mono text-[11px]"
              >
                Load GPS-Only Sample ($GP)
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
