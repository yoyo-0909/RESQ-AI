import React from 'react';
import {
  Activity,
  BarChart3,
  Compass,
  Cpu,
  Flame,
  Layers,
  Map as MapIcon,
  Menu,
  Radio,
  Satellite,
  Settings,
  ShieldAlert,
  Sliders,
  Video,
  X,
} from 'lucide-react';
import { t } from '../lib/i18n';
import { LanguageCode, ModuleId, OperatingMode, UserRole } from '../types/resq';

interface SidebarProps {
  activeModule: ModuleId;
  onSelectModule: (id: ModuleId) => void;
  language: LanguageCode;
  operatingMode: OperatingMode;
  activeRole: UserRole;
  mobileOpen: boolean;
  onToggleMobile: () => void;
}

const NAV_ITEMS: { id: ModuleId; labelKey: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', labelKey: 'navOverview', icon: Compass },
  { id: 'command-centre', labelKey: 'navCommandCentre', icon: MapIcon },
  { id: 'satellite', labelKey: 'navSatellite', icon: Satellite },
  { id: 'drone', labelKey: 'navDrone', icon: Video },
  { id: 'navic', labelKey: 'navNavic', icon: Radio },
  { id: 'damage', labelKey: 'navDamage', icon: Flame },
  { id: 'priority', labelKey: 'navPriority', icon: ShieldAlert },
  { id: 'missions', labelKey: 'navMissions', icon: Layers },
  { id: 'what-if', labelKey: 'navWhatIf', icon: Sliders },
  { id: 'field-ops', labelKey: 'navFieldOps', icon: Activity },
  { id: 'analytics', labelKey: 'navAnalytics', icon: BarChart3 },
  { id: 'quality', labelKey: 'navQuality', icon: Cpu },
  { id: 'settings', labelKey: 'navSettings', icon: Settings },
];

export function Sidebar({
  activeModule,
  onSelectModule,
  language,
  operatingMode,
  activeRole,
  mobileOpen,
  onToggleMobile,
}: SidebarProps) {
  const navContent = (
    <div className="flex h-full flex-col bg-[#EAE5D8] text-[#171916] dark:bg-[#171916] dark:text-[#F3EFE5] border-r border-[#171916]/15 dark:border-[#D4D0C5]/15">
      {/* Brand Lockup */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-[#171916]/15 dark:border-[#D4D0C5]/15">
        <div className="flex items-center gap-2.5 min-w-0">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect x="2" y="2" width="20" height="20" stroke="#E9A923" strokeWidth="1.75" />
            <path d="M12 5V19M5 12H19" stroke="#E9A923" strokeWidth="1.5" />
            <circle cx="12" cy="12" r="2.75" fill="#D84B3E" />
          </svg>
          <span className="font-display text-base font-bold tracking-tight whitespace-nowrap">
            RESQ AI
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-[#171916] dark:text-[#F3EFE5] hover:text-[#E9A923]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Mode & Role Readout */}
      <div className="px-4 py-2.5 border-b border-[#171916]/10 dark:border-[#D4D0C5]/10 text-[11px] font-mono">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#171916]/65 dark:text-[#D4D0C5]/65">Mode</span>
          <span
            className={
              operatingMode === 'SIMULATED_DISASTER'
                ? 'text-[#B37806] dark:text-[#E9A923] font-medium'
                : 'text-[#4C6442] dark:text-[#87977C] font-medium'
            }
          >
            {operatingMode === 'SIMULATED_DISASTER' ? 'SIMULATED DEMO' : 'REAL DATA'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 mt-1">
          <span className="text-[#171916]/65 dark:text-[#D4D0C5]/65">Role</span>
          <span className="font-medium truncate">{activeRole}</span>
        </div>
      </div>

      {/* Primary Navigation */}
      <nav aria-label="RESQ AI Modules" className="flex-1 overflow-y-auto py-2 px-2 space-y-0.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectModule(item.id);
                if (mobileOpen) onToggleMobile();
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-left text-[13px] font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#171916] text-[#E9A923] dark:bg-[#22251F] dark:text-[#E9A923] border border-[#E9A923]/40'
                  : 'text-[#171916]/80 dark:text-[#D4D0C5]/80 hover:bg-[#171916]/5 dark:hover:bg-[#22251F]/70 hover:text-[#171916] dark:hover:text-[#F3EFE5] border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{t(language, item.labelKey)}</span>
            </button>
          );
        })}
      </nav>

      <div className="px-4 py-3 border-t border-[#171916]/10 dark:border-[#D4D0C5]/10 text-[11px] text-[#171916]/60 dark:text-[#D4D0C5]/55">
        <div>PromptWars x TechSpark</div>
        <div className="font-mono mt-0.5">NavIC · WGS84 · 9 Agents</div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Drawer Trigger */}
      <button
        type="button"
        onClick={onToggleMobile}
        aria-label="Open navigation menu"
        className="lg:hidden fixed bottom-4 right-4 z-[1200] flex items-center gap-2 px-4 py-2.5 bg-[#E9A923] text-[#171916] font-semibold text-xs shadow-lg border border-[#171916]"
      >
        <Menu className="w-4 h-4" />
        <span>Modules</span>
      </button>

      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 h-screen sticky top-0 z-30">
        {navContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-[1300] flex">
          <div className="w-64 max-w-[82vw] h-full">{navContent}</div>
          <button
            type="button"
            aria-label="Close menu backdrop"
            onClick={onToggleMobile}
            className="flex-1 bg-black/60"
          />
        </div>
      )}
    </>
  );
}
