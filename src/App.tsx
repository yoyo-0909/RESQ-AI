import React, { useCallback, useEffect, useState } from 'react';
import { ConfirmModal } from './components/ConfirmModal';
import { Sidebar } from './components/Sidebar';
import { TopStatusBar } from './components/TopStatusBar';
import { AnalyticsReportsModule } from './modules/AnalyticsReportsModule';
import { CommandCentreModule } from './modules/CommandCentreModule';
import { DamageModule } from './modules/DamageModule';
import { DroneModule } from './modules/DroneModule';
import { FieldOpsModule } from './modules/FieldOpsModule';
import { MissionControlModule } from './modules/MissionControlModule';
import { NavicModule } from './modules/NavicModule';
import { OverviewModule } from './modules/OverviewModule';
import { QualityCentreModule } from './modules/QualityCentreModule';
import { RescuePriorityModule } from './modules/RescuePriorityModule';
import { SatelliteModule } from './modules/SatelliteModule';
import { SettingsModule } from './modules/SettingsModule';
import { WhatIfModule } from './modules/WhatIfModule';
import {
  authenticateSession,
  fetchIncidentState,
  updateModeOrReset,
} from './services/api';
import {
  IncidentStateSnapshot,
  LanguageCode,
  ModuleId,
  UserRole,
} from './types/resq';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'error';
}

export default function App() {
  const [activeModule, setActiveModule] = useState<ModuleId>('command-centre');
  const [state, setState] = useState<IncidentStateSnapshot | null>(null);
  const [backendConnected, setBackendConnected] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [activeRole, setActiveRole] = useState<UserRole>('Commander');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Initial session bootstrap + live state load
  useEffect(() => {
    let active = true;
    async function init() {
      try {
        try {
          const auth = await authenticateSession('Commander', 'Commander Arjun V.');
          if (active) setActiveRole(auth.role);
        } catch {
          // If a Commander passcode is already configured in env, fall back to Analyst read/simulate session until elevated in Settings
          const fallback = await authenticateSession('Analyst', 'Analyst Priya K.');
          if (active) setActiveRole(fallback.role);
        }
        const snap = await fetchIncidentState(false);
        if (active) {
          setState(snap);
          setBackendConnected(true);
          setLoadError(null);
        }
      } catch (err) {
        if (active) {
          setBackendConnected(false);
          setLoadError(err instanceof Error ? err.message : 'Unable to connect to RESQ AI API.');
        }
      }
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  // Periodic NavIC simulated UAV telemetry tick (every 5 seconds when in simulated mode)
  useEffect(() => {
    const id = window.setInterval(async () => {
      try {
        const snap = await fetchIncidentState(true);
        setState(snap);
        setBackendConnected(true);
      } catch {
        setBackendConnected(false);
      }
    }, 5000);
    return () => window.clearInterval(id);
  }, []);

  async function handleAdvanceDemoStep(step: number) {
    try {
      const updated = await updateModeOrReset({ demoStep: step });
      setState(updated);
    } catch {
      // Non-blocking
    }
  }

  async function handleConfirmReset() {
    setResetModalOpen(false);
    try {
      const updated = await updateModeOrReset({ reset: true });
      setState(updated);
      notify('Mission: Save the Village scenario reset to initial state.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Scenario reset failed.', 'error');
    }
  }

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#171916] text-[#F3EFE5] p-6">
        <div className="max-w-md border border-[#D84B3E] bg-[#22251F] p-6 space-y-3">
          <h1 className="font-display text-lg font-bold text-[#D84B3E]">
            RESQ AI Backend Unavailable
          </h1>
          <p className="text-xs text-[#D4D0C5]">{loadError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-[#E9A923] text-[#171916] text-xs font-semibold"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#171916] text-[#F3EFE5] font-mono text-xs">
        Initializing RESQ AI 9-Agent Disaster Intelligence Engine...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F3EFE5] text-[#171916] dark:bg-[#171916] dark:text-[#F3EFE5]">
      <Sidebar
        activeModule={activeModule}
        onSelectModule={setActiveModule}
        language={language}
        operatingMode={state.operatingMode}
        activeRole={activeRole}
        mobileOpen={mobileMenuOpen}
        onToggleMobile={() => setMobileMenuOpen((v) => !v)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopStatusBar
          state={state}
          backendConnected={backendConnected}
          language={language}
          onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'ta' : 'en'))}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        />

        <main className="flex-1 min-w-0">
          {activeModule === 'overview' && (
            <OverviewModule
              state={state}
              onNavigate={setActiveModule}
              onAdvanceDemoStep={handleAdvanceDemoStep}
              onRequestReset={() => setResetModalOpen(true)}
              onNotify={notify}
            />
          )}
          {activeModule === 'command-centre' && (
            <CommandCentreModule state={state} onNavigateModule={setActiveModule} />
          )}
          {activeModule === 'satellite' && (
            <SatelliteModule
              state={state}
              onStateUpdated={setState}
              onNotify={notify}
            />
          )}
          {activeModule === 'drone' && (
            <DroneModule
              state={state}
              onStateUpdated={setState}
              onNotify={notify}
            />
          )}
          {activeModule === 'navic' && (
            <NavicModule
              state={state}
              onStateUpdated={setState}
              onNotify={notify}
            />
          )}
          {activeModule === 'damage' && <DamageModule state={state} />}
          {activeModule === 'priority' && (
            <RescuePriorityModule
              state={state}
              onStateUpdated={setState}
              onNotify={notify}
            />
          )}
          {activeModule === 'missions' && (
            <MissionControlModule
              state={state}
              onStateUpdated={setState}
              onNotify={notify}
            />
          )}
          {activeModule === 'what-if' && (
            <WhatIfModule state={state} onNotify={notify} />
          )}
          {activeModule === 'field-ops' && (
            <FieldOpsModule
              state={state}
              language={language}
              onStateUpdated={setState}
              onNotify={notify}
            />
          )}
          {activeModule === 'analytics' && (
            <AnalyticsReportsModule state={state} onNotify={notify} />
          )}
          {activeModule === 'quality' && <QualityCentreModule />}
          {activeModule === 'settings' && (
            <SettingsModule
              state={state}
              theme={theme}
              onSetTheme={setTheme}
              language={language}
              onSetLanguage={setLanguage}
              onStateUpdated={setState}
              onRoleChanged={(role) => setActiveRole(role)}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Screen-Reader Accessible Toast Notifications */}
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[1400] flex flex-col gap-2 w-[92vw] max-w-md pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto px-4 py-2.5 text-xs font-mono border shadow-lg ${
              toast.tone === 'error'
                ? 'bg-[#22251F] border-[#D84B3E] text-[#F3EFE5]'
                : 'bg-[#171916] border-[#E9A923] text-[#F3EFE5]'
            }`}
          >
            {toast.tone === 'error' ? '▲ ' : '● '}
            {toast.text}
          </div>
        ))}
      </div>

      <ConfirmModal
        open={resetModalOpen}
        title="Reset Demonstration Scenario?"
        description="This restores Mission: Save the Village to its initial state, clearing submitted field reports and mission status changes."
        confirmLabel="Reset Scenario"
        danger
        onConfirm={handleConfirmReset}
        onCancel={() => setResetModalOpen(false)}
      />
    </div>
  );
}
