import React, { useState } from 'react';
import {
  authenticateSession,
  bootstrapAdminPasscode,
  updateModeOrReset,
} from '../services/api';
import {
  IncidentStateSnapshot,
  LanguageCode,
  OperatingMode,
  UserRole,
} from '../types/resq';

interface SettingsModuleProps {
  state: IncidentStateSnapshot;
  theme: 'dark' | 'light';
  onSetTheme: (t: 'dark' | 'light') => void;
  language: LanguageCode;
  onSetLanguage: (l: LanguageCode) => void;
  onStateUpdated: (next: IncidentStateSnapshot) => void;
  onRoleChanged: (role: UserRole, actor: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export function SettingsModule({
  state,
  theme,
  onSetTheme,
  language,
  onSetLanguage,
  onStateUpdated,
  onRoleChanged,
  onNotify,
}: SettingsModuleProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole>(state.authState.activeRole);
  const [actorName, setActorName] = useState('Commander Arjun V.');
  const [passcode, setPasscode] = useState('');
  const [claimPasscode, setClaimPasscode] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSwitchOperatingMode(mode: OperatingMode) {
    setBusy(true);
    try {
      const updated = await updateModeOrReset({ operatingMode: mode });
      onStateUpdated(updated);
      onNotify(`Operating mode set to ${mode === 'SIMULATED_DISASTER' ? 'Simulated Disaster' : 'Real Data'}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Mode update failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleRoleSwitch(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await authenticateSession(selectedRole, actorName, passcode || undefined);
      onRoleChanged(res.role, res.actor);
      const refreshed = await updateModeOrReset({});
      onStateUpdated(refreshed);
      setPasscode('');
      onNotify(`Authenticated session as ${res.actor} (${res.role}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Role authentication failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleClaimCommanderPasscode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await bootstrapAdminPasscode(claimPasscode);
      onRoleChanged(res.role, res.actor);
      const refreshed = await updateModeOrReset({});
      onStateUpdated(refreshed);
      setClaimPasscode('');
      onNotify('Commander authorization passcode set and hashed on server.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not set passcode.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="p-5 lg:p-6 space-y-6 max-w-[1200px]">
      <div className="pb-4 border-b border-[#171916]/15 dark:border-[#D4D0C5]/15">
        <div className="text-xs font-mono text-[#B37806] dark:text-[#E9A923]">
          SYSTEM CONFIGURATION · RBAC · DUAL OPERATING MODES
        </div>
        <h1 className="font-display text-2xl font-bold mt-1">Settings & Access Control</h1>
      </div>

      <div className="grid md:grid-cols-2 gap-6 text-xs">
        {/* Appearance & Language */}
        <section className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/50 dark:bg-[#22251F] p-5 space-y-4">
          <h2 className="font-display text-sm font-bold">Interface & Accessibility</h2>

          <div>
            <div className="font-mono text-[11px] mb-2">Command Centre Theme</div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onSetTheme('dark')}
                className={`flex-1 py-2 border font-mono ${
                  theme === 'dark'
                    ? 'bg-[#E9A923] text-[#171916] border-[#E9A923] font-semibold'
                    : 'border-[#171916]/25 dark:border-[#D4D0C5]/25'
                }`}
              >
                Graphite Dark (#171916)
              </button>
              <button
                type="button"
                onClick={() => onSetTheme('light')}
                className={`flex-1 py-2 border font-mono ${
                  theme === 'light'
                    ? 'bg-[#E9A923] text-[#171916] border-[#E9A923] font-semibold'
                    : 'border-[#171916]/25 dark:border-[#D4D0C5]/25'
                }`}
              >
                Warm Ivory (#F3EFE5)
              </button>
            </div>
          </div>

          <div>
            <div className="font-mono text-[11px] mb-2">Operational Language (Accessibility)</div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onSetLanguage('en')}
                className={`flex-1 py-2 border font-mono ${
                  language === 'en'
                    ? 'bg-[#E9A923] text-[#171916] border-[#E9A923] font-semibold'
                    : 'border-[#171916]/25 dark:border-[#D4D0C5]/25'
                }`}
              >
                English (EN)
              </button>
              <button
                type="button"
                onClick={() => onSetLanguage('ta')}
                className={`flex-1 py-2 border font-mono ${
                  language === 'ta'
                    ? 'bg-[#E9A923] text-[#171916] border-[#E9A923] font-semibold'
                    : 'border-[#171916]/25 dark:border-[#D4D0C5]/25'
                }`}
              >
                தமிழ் (Tamil)
              </button>
            </div>
          </div>

          <div>
            <div className="font-mono text-[11px] mb-2">Operating Data Mode</div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSwitchOperatingMode('SIMULATED_DISASTER')}
                className={`flex-1 py-2 border font-mono ${
                  state.operatingMode === 'SIMULATED_DISASTER'
                    ? 'bg-[#E9A923] text-[#171916] border-[#E9A923] font-semibold'
                    : 'border-[#171916]/25 dark:border-[#D4D0C5]/25'
                }`}
              >
                Mode 2: Simulated Disaster
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSwitchOperatingMode('REAL_DATA')}
                className={`flex-1 py-2 border font-mono ${
                  state.operatingMode === 'REAL_DATA'
                    ? 'bg-[#87977C] text-[#171916] border-[#87977C] font-semibold'
                    : 'border-[#171916]/25 dark:border-[#D4D0C5]/25'
                }`}
              >
                Mode 1: Real Data Ingestion
              </button>
            </div>
          </div>
        </section>

        {/* RBAC Role Switcher & Passcode Security */}
        <section className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/50 dark:bg-[#22251F] p-5 space-y-4">
          <h2 className="font-display text-sm font-bold">
            Role-Based Access Control (Session Token in Memory)
          </h2>
          <p className="text-[#171916]/75 dark:text-[#D4D0C5]/75">
            Only the Commander role can approve or dispatch missions. Switching to Field Operator or Analyst lets you test server-side 403 RBAC enforcement in Mission Control.
          </p>

          <form onSubmit={handleRoleSwitch} className="space-y-3">
            <div>
              <label htmlFor="auth-actor" className="block font-mono text-[11px] mb-1">
                Operator Callsign / Name
              </label>
              <input
                id="auth-actor"
                type="text"
                value={actorName}
                onChange={(e) => setActorName(e.target.value)}
                className="w-full px-3 py-2 bg-[#F3EFE5] dark:bg-[#171916] border border-[#171916]/25 dark:border-[#D4D0C5]/25"
              />
            </div>

            <div>
              <label htmlFor="auth-role" className="block font-mono text-[11px] mb-1">
                Session Role
              </label>
              <select
                id="auth-role"
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 bg-[#F3EFE5] dark:bg-[#171916] border border-[#171916]/25 dark:border-[#D4D0C5]/25"
              >
                <option value="Commander">Commander (Full Dispatch Authorization)</option>
                <option value="Analyst">Analyst (Read, Upload, ROS & Simulation)</option>
                <option value="Field Operator">Field Operator (Ground Truth Reporting Only)</option>
              </select>
            </div>

            {selectedRole === 'Commander' && state.authState.adminPasscodeConfigured && (
              <div>
                <label htmlFor="auth-pass" className="block font-mono text-[11px] mb-1">
                  Commander Passcode
                </label>
                <input
                  id="auth-pass"
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter configured Commander passcode"
                  className="w-full px-3 py-2 bg-[#F3EFE5] dark:bg-[#171916] border border-[#171916]/25 dark:border-[#D4D0C5]/25"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 bg-[#E9A923] text-[#171916] font-semibold hover:bg-[#d89a1c]"
            >
              Activate Session Role
            </button>
          </form>

          {!state.authState.adminPasscodeConfigured && (
            <form
              onSubmit={handleClaimCommanderPasscode}
              className="pt-4 border-t border-[#171916]/15 dark:border-[#D4D0C5]/15 space-y-2.5"
            >
              <div className="font-mono text-[11px] text-[#B37806] dark:text-[#E9A923] font-semibold">
                OPTIONAL FIRST-RUN COMMANDER LOCK
              </div>
              <p className="text-[11px] text-[#171916]/75 dark:text-[#D4D0C5]/75">
                Set a server-hashed Commander passcode (or configure RESQ_ADMIN_PASSCODE in Secrets) to gate Commander role elevation.
              </p>
              <div className="flex gap-2">
                <input
                  type="password"
                  minLength={6}
                  required
                  value={claimPasscode}
                  onChange={(e) => setClaimPasscode(e.target.value)}
                  placeholder="Min 6 characters"
                  aria-label="Set initial Commander passcode"
                  className="flex-1 px-3 py-2 bg-[#F3EFE5] dark:bg-[#171916] border border-[#171916]/25 dark:border-[#D4D0C5]/25"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-3.5 py-2 border border-[#171916]/25 dark:border-[#D4D0C5]/25 font-semibold hover:border-[#E9A923]"
                >
                  Set Passcode
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
