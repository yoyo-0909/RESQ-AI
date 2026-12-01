import React, { useEffect, useRef, useState } from 'react';
import { Download, Play, Square, Upload } from 'lucide-react';
import { MEDIA_ASSETS } from '../lib/assets';
import { uploadAndAnalyzeMedia } from '../services/api';
import { IncidentStateSnapshot } from '../types/resq';

interface DroneModuleProps {
  state: IncidentStateSnapshot;
  onStateUpdated: (next: IncidentStateSnapshot) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export function DroneModule({ state, onStateUpdated, onNotify }: DroneModuleProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [sampleFps, setSampleFps] = useState(2);
  const [confidenceFloor, setConfidenceFloor] = useState(0.65);
  const [processing, setProcessing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [activeFrameIdx, setActiveFrameIdx] = useState(0);
  const [isPlayingDemo, setIsPlayingDemo] = useState(false);
  const [useGemini, setUseGemini] = useState(false);
  const [uploadSummary, setUploadSummary] = useState<string | null>(null);

  const uavDetections = state.detections.filter(
    (d) => (d.source === 'UAV_VIDEO' || d.source === 'UAV_IMAGE') && d.confidence >= confidenceFloor
  );

  // Render live annotated UAV frame onto <canvas> with bounding boxes, class labels, confidence & NavIC coords
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = MEDIA_ASSETS.uavFloodRescue;
    img.onload = () => {
      canvas.width = 1280;
      canvas.height = 720;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      // Subtle dark telemetry top bar scrim
      ctx.fillStyle = 'rgba(23, 25, 22, 0.78)';
      ctx.fillRect(0, 0, canvas.width, 36);
      ctx.fillStyle = '#F3EFE5';
      ctx.font = '13px "IBM Plex Mono", monospace';
      ctx.fillText(
        `UAV-01 · FRAME #${412 + activeFrameIdx * sampleFps} · ${state.gnssTelemetry.latitude.toFixed(
          5
        )}°N ${state.gnssTelemetry.longitude.toFixed(5)}°E · ALT ${state.gnssTelemetry.altitudeM}m · ${
          state.gnssTelemetry.isSimulated ? 'SIMULATED NAVIC' : 'LIVE NAVIC'
        }`,
        14,
        23
      );

      // Draw Ward 4 UAV frame detections with crisp aerospace bounding brackets
      const frameDets = uavDetections.filter((d) => d.locationId === 'LOC-WARD4' || d.source === 'UAV_VIDEO');
      for (const det of frameDets) {
        const jitter = isPlayingDemo ? Math.sin(activeFrameIdx + det.confidence * 10) * 3 : 0;
        const x = det.bbox.x * canvas.width + jitter;
        const y = det.bbox.y * canvas.height;
        const w = det.bbox.width * canvas.width;
        const h = det.bbox.height * canvas.height;

        const color =
          det.objectClass === 'person_visual'
            ? '#D84B3E'
            : det.objectClass === 'vehicle'
            ? '#E9A923'
            : det.objectClass === 'flood_area'
            ? '#87977C'
            : '#F3EFE5';

        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x, y, w, h);

        const tag = `${det.objectClass.toUpperCase()} ${(det.confidence * 100).toFixed(0)}% · ±${
          det.positionalUncertaintyM
        }m`;
        ctx.font = '600 12px "IBM Plex Mono", monospace';
        const tw = ctx.measureText(tag).width + 12;
        ctx.fillStyle = 'rgba(23, 25, 22, 0.88)';
        ctx.fillRect(x, Math.max(38, y - 22), tw, 20);
        ctx.fillStyle = color;
        ctx.fillText(tag, x + 6, Math.max(52, y - 8));
      }

      // Bottom disclaimer bar distinguishing visual detections from confirmed survivors
      ctx.fillStyle = 'rgba(23, 25, 22, 0.82)';
      ctx.fillRect(0, canvas.height - 28, canvas.width, 28);
      ctx.fillStyle = '#D4D0C5';
      ctx.font = '11px "IBM Plex Mono", monospace';
      ctx.fillText(
        `RESQ AI ANNOTATED UAV OUTPUT · VISUAL DETECTIONS REQUIRE FIELD CONFIRMATION · SAMPLING ${sampleFps} FPS`,
        14,
        canvas.height - 10
      );
    };
  }, [uavDetections, activeFrameIdx, isPlayingDemo, sampleFps, state.gnssTelemetry]);

  // Simulated frame-stepping playback
  useEffect(() => {
    if (!isPlayingDemo) return;
    const id = window.setInterval(() => {
      setActiveFrameIdx((n) => (n + 1) % 24);
    }, Math.max(250, Math.round(1000 / sampleFps)));
    return () => window.clearInterval(id);
  }, [isPlayingDemo, sampleFps]);

  function handleDownloadAnnotatedPng() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `resq-ai-uav-annotated-frame-${412 + activeFrameIdx}.png`;
    a.click();
    onNotify('Downloaded annotated UAV frame PNG.');
  }

  async function handleUploadUavMedia(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessing(true);
    setProgressPct(18);
    setUploadSummary(null);

    const controller = new AbortController();
    abortRef.current = controller;

    const tick = window.setInterval(() => {
      setProgressPct((p) => (p < 88 ? p + 14 : p));
    }, 220);

    try {
      const cat = file.type.startsWith('video/') ? 'uav_video' : 'uav_image';
      const res = await uploadAndAnalyzeMedia(
        file,
        cat,
        useGemini,
        'LOC-WARD4',
        controller.signal
      );
      setProgressPct(100);
      onStateUpdated(res.state);
      setUploadSummary(`${res.summary} (${res.durationMs}ms · ${res.detectionsAdded} detections added)`);
      onNotify(`UAV media "${file.name}" processed.`);
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        onNotify('UAV processing job cancelled by operator.');
      } else {
        onNotify(err instanceof Error ? err.message : 'UAV upload rejected.', 'error');
      }
    } finally {
      window.clearInterval(tick);
      setProcessing(false);
      abortRef.current = null;
      e.target.value = '';
    }
  }

  function handleCancelJob() {
    abortRef.current?.abort();
    setProcessing(false);
    setProgressPct(0);
  }

  return (
    <div className="p-5 lg:p-6 space-y-6 max-w-[1440px]">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#171916]/15 dark:border-[#D4D0C5]/15">
        <div>
          <div className="text-xs font-mono text-[#B37806] dark:text-[#E9A923]">
            VISION AGENT · UAV VIDEO & IMAGE ANNOTATION
          </div>
          <h1 className="font-display text-2xl font-bold mt-1">Drone Operations</h1>
          <p className="text-xs text-[#171916]/75 dark:text-[#D4D0C5]/75 mt-1">
            Process UAV images and video with configurable frame sampling, bounding-box annotation, NavIC georeferencing, and job cancellation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPlayingDemo((v) => !v)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-[#E9A923] text-[#171916] text-xs font-semibold hover:bg-[#d89a1c]"
          >
            {isPlayingDemo ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlayingDemo ? 'Pause Sample Feed' : 'Play Annotated Feed'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadAnnotatedPng}
            className="flex items-center gap-1.5 px-3.5 py-2 border border-[#171916]/25 dark:border-[#D4D0C5]/25 text-xs font-medium hover:border-[#E9A923]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Annotated Frame</span>
          </button>
        </div>
      </div>

      <div className="grid xl:grid-cols-12 gap-6">
        {/* Annotated UAV Canvas Stage */}
        <div className="xl:col-span-8 space-y-4">
          <div className="border border-[#171916]/20 dark:border-[#D4D0C5]/20 bg-[#171916]">
            <canvas
              ref={canvasRef}
              data-testid="uav-annotated-canvas"
              className="w-full h-auto block"
              aria-label="Annotated UAV flood rescue frame with detected rooftop group, submerged van, and flood channel"
            />
          </div>

          {/* Frame Sampling & Confidence Controls */}
          <div className="grid sm:grid-cols-2 gap-4 p-4 border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/50 dark:bg-[#22251F] text-xs">
            <div>
              <label htmlFor="uav-fps-slider" className="flex justify-between font-mono">
                <span>Video Frame Sampling Rate</span>
                <span className="text-[#B37806] dark:text-[#E9A923]">{sampleFps} FPS (saves GPU/CPU)</span>
              </label>
              <input
                id="uav-fps-slider"
                type="range"
                min={1}
                max={6}
                step={1}
                value={sampleFps}
                onChange={(e) => setSampleFps(Number(e.target.value))}
                className="w-full mt-2 accent-[#E9A923]"
              />
            </div>

            <div>
              <label htmlFor="uav-conf-slider" className="flex justify-between font-mono">
                <span>Detection Confidence Threshold</span>
                <span className="text-[#B37806] dark:text-[#E9A923]">{Math.round(confidenceFloor * 100)}%</span>
              </label>
              <input
                id="uav-conf-slider"
                type="range"
                min={0.4}
                max={0.95}
                step={0.05}
                value={confidenceFloor}
                onChange={(e) => setConfidenceFloor(Number(e.target.value))}
                className="w-full mt-2 accent-[#E9A923]"
              />
            </div>
          </div>

          {/* Georeferenced UAV Detections Table */}
          <div className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/40 dark:bg-[#22251F] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#171916]/15 dark:border-[#D4D0C5]/15 font-mono text-[11px] text-[#171916]/65 dark:text-[#D4D0C5]/65">
                <tr>
                  <th className="px-3 py-2.5">ID</th>
                  <th className="px-3 py-2.5">Class & Evidence Type</th>
                  <th className="px-3 py-2.5">Observation</th>
                  <th className="px-3 py-2.5 text-right">Conf.</th>
                  <th className="px-3 py-2.5 text-right">WGS84 & Uncertainty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171916]/10 dark:divide-[#D4D0C5]/10">
                {uavDetections.map((d) => (
                  <tr key={d.id}>
                    <td className="px-3 py-2.5 font-mono whitespace-nowrap">{d.id}</td>
                    <td className="px-3 py-2.5 font-mono whitespace-nowrap">
                      <div>{d.objectClass}</div>
                      <div className="text-[10px] text-[#171916]/60 dark:text-[#D4D0C5]/60">
                        {d.verificationType}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium">{d.label}</div>
                      <div className="text-[11px] text-[#171916]/65 dark:text-[#D4D0C5]/65">{d.notes}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {(d.confidence * 100).toFixed(0)}%
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                      {d.latitude.toFixed(5)}, {d.longitude.toFixed(5)} (±{d.positionalUncertaintyM}m)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: UAV Media Upload & Next Best Drone Mission */}
        <div className="xl:col-span-4 space-y-5 text-xs">
          <div className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/50 dark:bg-[#22251F] p-4 space-y-3">
            <h2 className="font-display text-sm font-bold">Upload UAV Image or Video</h2>
            <p className="text-[#171916]/75 dark:text-[#D4D0C5]/75">
              Supports JPG, PNG, WebP, MP4, WebM up to 25 MB. Non-media and spoofed files are rejected by server magic-byte inspection.
            </p>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={useGemini}
                onChange={(e) => setUseGemini(e.target.checked)}
                className="accent-[#E9A923]"
              />
              <span>Run Live Gemini Vision Detection (images)</span>
            </label>

            <label className="flex items-center justify-center gap-2 w-full py-2.5 px-3 bg-[#E9A923] text-[#171916] font-semibold cursor-pointer hover:bg-[#d89a1c]">
              <Upload className="w-4 h-4" />
              <span>{processing ? 'Processing UAV Media...' : 'Upload UAV Image / Video'}</span>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.mp4,.webm"
                disabled={processing}
                onChange={handleUploadUavMedia}
                className="sr-only"
              />
            </label>

            {processing && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span>Sampling & Georeferencing...</span>
                  <span>{progressPct}%</span>
                </div>
                <div className="h-1.5 bg-[#171916]/15 dark:bg-[#171916] overflow-hidden">
                  <div className="h-full bg-[#E9A923]" style={{ width: `${progressPct}%` }} />
                </div>
                <button
                  type="button"
                  onClick={handleCancelJob}
                  className="text-[11px] font-mono text-[#D84B3E] hover:underline"
                >
                  Cancel Processing Job
                </button>
              </div>
            )}

            {uploadSummary && (
              <div className="p-2.5 border border-[#87977C]/50 bg-[#87977C]/10 text-[11px]">
                {uploadSummary}
              </div>
            )}
          </div>

          {/* Innovation 3: Next Best Drone Mission */}
          <div className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/50 dark:bg-[#22251F] p-4 space-y-3">
            <div>
              <div className="text-[10px] font-mono text-[#B37806] dark:text-[#E9A923]">
                ADVISORY ONLY — NOT AN AUTONOMOUS FLIGHT CONTROLLER
              </div>
              <h2 className="font-display text-sm font-bold mt-0.5">
                Next Best Drone Mission Recommendations
              </h2>
            </div>

            <div className="space-y-2.5">
              {state.droneRecommendations.slice(0, 3).map((rec, idx) => (
                <div
                  key={rec.id}
                  className="p-3 border border-[#171916]/12 dark:border-[#D4D0C5]/12 bg-[#F3EFE5]/60 dark:bg-[#171916]/60"
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                    <span className="font-semibold text-[#B37806] dark:text-[#E9A923]">
                      #{idx + 1} · VoI {rec.informationBenefitScore}/100
                    </span>
                    <span className="tabular-nums text-[#171916]/65 dark:text-[#D4D0C5]/65">
                      {rec.distanceKm} km · ~{rec.flightDurationMin}m · {rec.estimatedBatteryPct}% bat
                    </span>
                  </div>
                  <div className="font-semibold mt-1">{rec.locationName}</div>
                  <p className="text-[11px] text-[#171916]/75 dark:text-[#D4D0C5]/75 mt-1">
                    {rec.reason}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
