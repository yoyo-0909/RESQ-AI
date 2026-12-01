import React, { useState } from 'react';
import { Upload } from 'lucide-react';
import { MEDIA_ASSETS } from '../lib/assets';
import { uploadAndAnalyzeMedia } from '../services/api';
import { IncidentStateSnapshot } from '../types/resq';

interface SatelliteModuleProps {
  state: IncidentStateSnapshot;
  onStateUpdated: (next: IncidentStateSnapshot) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export function SatelliteModule({
  state,
  onStateUpdated,
  onNotify,
}: SatelliteModuleProps) {
  const [sliderPct, setSliderPct] = useState(52);
  const [comparePhase, setComparePhase] = useState<'during' | 'after'>('after');
  const [showChangeOverlay, setShowChangeOverlay] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadCategory, setUploadCategory] = useState<'satellite_pre' | 'satellite_post'>('satellite_post');
  const [useGemini, setUseGemini] = useState(false);
  const [lastUploadNote, setLastUploadNote] = useState<string | null>(null);

  const postImage = comparePhase === 'during' ? MEDIA_ASSETS.satDuring : MEDIA_ASSETS.satAfter;
  const postTimestamp =
    comparePhase === 'during' ? '2026-11-30 11:20 UTC (Peak Inundation)' : '2026-11-30 13:50 UTC (Embankment Failure)';

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setLastUploadNote(null);
    try {
      const res = await uploadAndAnalyzeMedia(file, uploadCategory, useGemini, 'LOC-BRIDGE');
      onStateUpdated(res.state);
      setLastUploadNote(`${res.summary} (${res.durationMs}ms · ${res.modelUsed})`);
      onNotify(`Satellite file "${file.name}" validated & ingested.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Satellite upload failed validation.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  return (
    <div className="p-5 lg:p-6 space-y-6 max-w-[1440px]">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#171916]/15 dark:border-[#D4D0C5]/15">
        <div>
          <div className="text-xs font-mono text-[#B37806] dark:text-[#E9A923]">
            DYNAMIC DISASTER TIME MACHINE · MULTI-TEMPORAL ANALYSIS
          </div>
          <h1 className="font-display text-2xl font-bold mt-1">Satellite Intelligence</h1>
          <p className="text-xs text-[#171916]/75 dark:text-[#D4D0C5]/75 mt-1">
            Compare pre-disaster, peak flood, and post-collapse satellite passes with change-detection overlays and GeoTIFF/JPEG/PNG ingestion.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setComparePhase('during')}
            className={`px-3 py-1.5 text-xs font-mono border ${
              comparePhase === 'during'
                ? 'bg-[#E9A923] text-[#171916] border-[#E9A923] font-semibold'
                : 'border-[#171916]/25 dark:border-[#D4D0C5]/25'
            }`}
          >
            Before vs During Flood
          </button>
          <button
            type="button"
            onClick={() => setComparePhase('after')}
            className={`px-3 py-1.5 text-xs font-mono border ${
              comparePhase === 'after'
                ? 'bg-[#E9A923] text-[#171916] border-[#E9A923] font-semibold'
                : 'border-[#171916]/25 dark:border-[#D4D0C5]/25'
            }`}
          >
            Before vs Post-Collapse
          </button>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono border border-[#171916]/25 dark:border-[#D4D0C5]/25 cursor-pointer">
            <input
              type="checkbox"
              checked={showChangeOverlay}
              onChange={(e) => setShowChangeOverlay(e.target.checked)}
              className="accent-[#E9A923]"
            />
            <span>Change Overlay</span>
          </label>
        </div>
      </div>

      {/* Interactive Before/After Comparison Slider */}
      <div className="grid xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 space-y-3">
          <div className="relative w-full aspect-video overflow-hidden border border-[#171916]/20 dark:border-[#D4D0C5]/20 bg-[#171916] select-none">
            {/* Post-disaster full layer */}
            <img
              src={postImage}
              alt="Post-disaster flooded village satellite pass"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />

            {/* Pre-disaster clipped layer */}
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
            >
              <img
                src={MEDIA_ASSETS.satBefore}
                alt="Pre-disaster baseline village satellite pass"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            {/* Optional Change Detection Vector Overlay */}
            {showChangeOverlay && (
              <svg
                viewBox="0 0 1600 900"
                className="pointer-events-none absolute inset-0 w-full h-full"
                aria-hidden="true"
              >
                <polygon
                  points="930,310 1320,270 1440,560 980,620"
                  fill="rgba(216,75,62,0.22)"
                  stroke="#D84B3E"
                  strokeWidth="3"
                  strokeDasharray="10 6"
                />
                <rect x="930" y="255" width="540" height="36" fill="rgba(23,25,22,0.88)" stroke="#D84B3E" strokeWidth="1.5" />
                <text x="944" y="280" fill="#F3EFE5" fontSize="20" fontFamily="IBM Plex Mono, monospace">
                  ▲ EMBANKMENT BREACH / ROAD SEVERANCE (+0.68 NDWI)
                </text>
                <rect
                  x="290"
                  y="420"
                  width="380"
                  height="280"
                  fill="rgba(233,169,35,0.18)"
                  stroke="#E9A923"
                  strokeWidth="2.5"
                />
                <rect x="290" y="380" width="415" height="34" fill="rgba(23,25,22,0.88)" stroke="#E9A923" strokeWidth="1.5" />
                <text x="302" y="403" fill="#E9A923" fontSize="19" fontFamily="IBM Plex Mono, monospace">
                  ◆ WARD 4/6 FLOOD EXPANSION (+38.4 ha)
                </text>
              </svg>
            )}

            {/* Vertical Divider Handle */}
            <div
              className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#E9A923]"
              style={{ left: `${sliderPct}%` }}
            />

            {/* Timestamp Scrim Labels */}
            <div className="pointer-events-none absolute top-3 left-3 bg-[#171916]/85 px-2.5 py-1 text-[11px] font-mono text-[#87977C]">
              BEFORE · 2026-11-12 05:10 UTC (Simulated Demo)
            </div>
            <div className="pointer-events-none absolute top-3 right-3 bg-[#171916]/85 px-2.5 py-1 text-[11px] font-mono text-[#E9A923]">
              {postTimestamp}
            </div>
          </div>

          {/* Accessible Range Scrubber */}
          <div className="flex items-center gap-4">
            <label htmlFor="sat-compare-slider" className="text-xs font-mono whitespace-nowrap">
              Time Split ({sliderPct}%)
            </label>
            <input
              id="sat-compare-slider"
              type="range"
              min={5}
              max={95}
              value={sliderPct}
              onChange={(e) => setSliderPct(Number(e.target.value))}
              className="flex-1 accent-[#E9A923]"
            />
          </div>
        </div>

        {/* Right: Metadata, Flood Progression & Secure Upload */}
        <div className="xl:col-span-4 space-y-5">
          <div className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/50 dark:bg-[#22251F] p-4 space-y-3 text-xs">
            <h2 className="font-display text-sm font-bold">Multi-Temporal Flood Progression</h2>
            <div className="space-y-2 font-mono tabular-nums">
              <div className="flex justify-between py-1 border-b border-[#171916]/10 dark:border-[#D4D0C5]/10">
                <span>2026-11-12 (Pre-Disaster)</span>
                <span className="text-[#4C6442] dark:text-[#87977C]">3.2 ha river channel</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#171916]/10 dark:border-[#D4D0C5]/10">
                <span>2026-11-30 11:20 (During)</span>
                <span className="text-[#B37806] dark:text-[#E9A923]">29.6 ha (+825%)</span>
              </div>
              <div className="flex justify-between py-1">
                <span>2026-11-30 13:50 (Post-Breach)</span>
                <span className="text-[#D84B3E]">41.6 ha (+1200%)</span>
              </div>
            </div>
            <div className="text-[11px] text-[#171916]/70 dark:text-[#D4D0C5]/70">
              CRS: EPSG:4326 (WGS84) · GSD: 0.45 m/px · Bounds: 12.4180°N–12.4320°N, 78.2080°E–78.2340°E
            </div>
          </div>

          <div className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/50 dark:bg-[#22251F] p-4 space-y-3 text-xs">
            <h2 className="font-display text-sm font-bold">Upload Real Satellite Imagery</h2>
            <p className="text-[#171916]/75 dark:text-[#D4D0C5]/75">
              Accepted formats: GeoTIFF (.tif/.tiff), JPEG, PNG, WebP (max 25 MB). Verified via binary magic bytes in an isolated directory.
            </p>
            <div className="space-y-2">
              <label className="block">
                <span className="text-[11px] font-mono">Dataset Phase</span>
                <select
                  value={uploadCategory}
                  onChange={(e) => setUploadCategory(e.target.value as 'satellite_pre' | 'satellite_post')}
                  className="mt-1 w-full px-2.5 py-2 bg-[#F3EFE5] dark:bg-[#171916] border border-[#171916]/25 dark:border-[#D4D0C5]/25 text-xs"
                >
                  <option value="satellite_post">Post-Disaster Satellite Pass</option>
                  <option value="satellite_pre">Pre-Disaster Baseline Pass</option>
                </select>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useGemini}
                  onChange={(e) => setUseGemini(e.target.checked)}
                  className="accent-[#E9A923]"
                />
                <span>Run Live Gemini Vision Object/Damage Extraction</span>
              </label>

              <label className="flex items-center justify-center gap-2 w-full py-2.5 px-3 bg-[#E9A923] text-[#171916] font-semibold cursor-pointer hover:bg-[#d89a1c]">
                <Upload className="w-4 h-4" />
                <span>{uploading ? 'Validating & Analyzing...' : 'Select Satellite Image File'}</span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.tif,.tiff"
                  disabled={uploading}
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>
            </div>
            {lastUploadNote && (
              <div className="p-2.5 border border-[#87977C]/50 bg-[#87977C]/10 text-[11px]">
                {lastUploadNote}
              </div>
            )}
          </div>

          <div className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/50 dark:bg-[#22251F] p-4 text-xs">
            <h2 className="font-display text-sm font-bold mb-2">
              Ingested Datasets ({state.uploadedDatasets.length})
            </h2>
            <ul className="space-y-2">
              {state.uploadedDatasets.slice(0, 5).map((ds) => (
                <li
                  key={ds.id}
                  className="pb-2 border-b last:border-b-0 border-[#171916]/10 dark:border-[#D4D0C5]/10"
                >
                  <div className="font-mono text-[11px] font-medium truncate">{ds.name}</div>
                  <div className="text-[11px] text-[#171916]/65 dark:text-[#D4D0C5]/65">
                    {ds.source} · {Math.round(ds.sizeBytes / 1024)} KB · {ds.inferenceDurationMs}ms
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
