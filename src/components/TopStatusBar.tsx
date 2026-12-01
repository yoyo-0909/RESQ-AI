import React, { useEffect, useState } from 'react';
import { IncidentStateSnapshot, LanguageCode } from '../types/resq';

interface TopStatusBarProps {
  state: IncidentStateSnapshot;
  backendConnected: boolean;
  language: LanguageCode;
  onToggleLanguage: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

export function TopStatusBar({
  state,
  backendConnected,
  language,
  onToggleLanguage,
  theme,
  onToggleTheme,
}: TopStatusBarProps) {
  const [clock, setClock] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const utcStr = clock.toISOString().slice(11, 19) + ' UTC';
  const istDate = new Date(clock.getTime() + 330 * 60 * 1000);
  const istStr = istDate.toISOString().slice(11, 19) + ' IST';

  const navicLabel = state.gnssTelemetry.isSimulated
    ? 'NavIC Sim'
    : `NavIC Live (${state.gnssTelemetry.activeConstellations.join('+')})`;

  return (
    <header className="sticky top-0 z-20 bg-[#F3EFE5] dark:bg-[#171916] border-b border-[#171916]/15 dark:border-[#D4D0C5]/15 px-4 py-2">
      <div className="flex items-center justify-between gap-4">
        {/* Left: Incident Identity */}
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-display text-sm font-semibold text-[#171916] dark:text-[#F3EFE5] truncate max-w-[240px] 2xl:max-w-none">
            {state.incidentName}
          </span>
          <span aria-hidden="true" className="text-[#171916]/30 dark:text-[#D4D0C5]/30 hidden md:inline">
            /
          </span>
          <span className="text-xs font-mono text-[#D84B3E] font-medium whitespace-nowrap hidden md:inline">
            ▲ {state.disasterType}
          </span>
        </div>

        {/* Right: Operational Telemetry Readouts & Controls */}
        <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-[#171916]/80 dark:text-[#D4D0C5]/80 shrink-0">
          <div className="hidden xl:flex items-center gap-2 whitespace-nowrap">
            <span>Sat: Synced</span>
            <span aria-hidden="true">·</span>
            <span>UAV: Active</span>
            <span aria-hidden="true">·</span>
            <span className={state.gnssTelemetry.isSimulated ? 'text-[#B37806] dark:text-[#E9A923]' : 'text-[#4C6442] dark:text-[#87977C]'}>
              {navicLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span>Agents: {state.agentExecutions.length}/9</span>
            <span aria-hidden="true">·</span>
            <span className={backendConnected ? 'text-[#4C6442] dark:text-[#87977C]' : 'text-[#D84B3E]'}>
              {backendConnected ? '● API' : '✖ Offline'}
            </span>
          </div>

          <div className="whitespace-nowrap text-[#171916] dark:text-[#F3EFE5]">
            <span>{istStr}</span>
            <span className="hidden sm:inline text-[#171916]/55 dark:text-[#D4D0C5]/55 ml-2">
              ({utcStr})
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleLanguage}
              aria-label="Toggle language between English and Tamil"
              className="px-2 py-1 text-[11px] font-mono border border-[#171916]/25 dark:border-[#D4D0C5]/25 hover:border-[#E9A923] text-[#171916] dark:text-[#F3EFE5] whitespace-nowrap"
            >
              {language === 'en' ? 'தமிழ்' : 'EN'}
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle dark and light theme"
              className="px-2 py-1 text-[11px] font-mono border border-[#171916]/25 dark:border-[#D4D0C5]/25 hover:border-[#E9A923] text-[#171916] dark:text-[#F3EFE5] whitespace-nowrap"
            >
              {theme === 'dark' ? 'Ivory' : 'Graphite'}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
