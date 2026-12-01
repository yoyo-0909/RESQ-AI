import React, { useState } from 'react';
import { ConfirmModal } from '../components/ConfirmModal';
import { riskSymbol } from '../lib/ros';
import { transitionMissionApi } from '../services/api';
import {
  IncidentStateSnapshot,
  MissionStatus,
  RescueMission,
} from '../types/resq';

interface MissionControlModuleProps {
  state: IncidentStateSnapshot;
  onStateUpdated: (next: IncidentStateSnapshot) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

function nextActionsFor(status: MissionStatus): { label: string; target: MissionStatus; confirm: boolean }[] {
  switch (status) {
    case 'Identified':
    case 'Awaiting verification':
    case 'Prioritized':
    case 'Reassessment required':
      return [
        { label: 'Approve Mission (Human Sign-Off)', target: 'Approved', confirm: true },
        { label: 'Flag Reassessment', target: 'Reassessment required', confirm: false },
      ];
    case 'Approved':
      return [
        { label: 'Assign & Dispatch Units', target: 'Assigned', confirm: true },
        { label: 'Flag Reassessment', target: 'Reassessment required', confirm: false },
      ];
    case 'Assigned':
      return [
        { label: 'Mark In Progress', target: 'In progress', confirm: false },
        { label: 'Confirm Completed', target: 'Completed', confirm: true },
      ];
    case 'In progress':
      return [
        { label: 'Confirm Completed', target: 'Completed', confirm: true },
        { label: 'Flag Reassessment', target: 'Reassessment required', confirm: false },
      ];
    case 'Completed':
      return [{ label: 'Reopen for Reassessment', target: 'Reassessment required', confirm: false }];
  }
}

export function MissionControlModule({
  state,
  onStateUpdated,
  onNotify,
}: MissionControlModuleProps) {
  const [pendingAction, setPendingAction] = useState<{
    mission: RescueMission;
    target: MissionStatus;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function executeTransition(mission: RescueMission, target: MissionStatus) {
    setBusyId(mission.id);
    try {
      const res = await transitionMissionApi(
        mission.id,
        target,
        `Authorized human status update to ${target} via Mission Control.`
      );
      onStateUpdated(res.state);
      onNotify(`Mission ${mission.id} (${mission.locationName}) updated to "${target}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Mission transition blocked.', 'error');
    } finally {
      setBusyId(null);
      setPendingAction(null);
    }
  }

  return (
    <div className="p-5 lg:p-6 space-y-6 max-w-[1440px]">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#171916]/15 dark:border-[#D4D0C5]/15">
        <div>
          <div className="text-xs font-mono text-[#B37806] dark:text-[#E9A923]">
            EVIDENCE-TO-ACTION TRACKING · RESOURCE SCARCITY OPTIMIZER
          </div>
          <h1 className="font-display text-2xl font-bold mt-1">Mission Control & Dispatch</h1>
          <p className="text-xs text-[#171916]/75 dark:text-[#D4D0C5]/75 mt-1">
            Every recommendation maintains full agent provenance and requires explicit authorized Commander approval before dispatch.
          </p>
        </div>
        <div className="font-mono text-xs text-[#171916]/70 dark:text-[#D4D0C5]/70">
          Active Role: <span className="font-semibold text-[#B37806] dark:text-[#E9A923]">{state.authState.activeRole}</span>
        </div>
      </div>

      {/* Mission Cards with Evidence-to-Action Traceability */}
      <div className="grid lg:grid-cols-2 gap-5">
        {state.missions.map((mission) => {
          const actions = nextActionsFor(mission.status);
          const alloc = state.allocations.find((a) => a.locationId === mission.locationId);
          return (
            <article
              key={mission.id}
              className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/40 dark:bg-[#22251F] p-4 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-mono text-[11px] text-[#171916]/65 dark:text-[#D4D0C5]/65">
                      {mission.id} · {mission.incidentId} · {mission.latitude.toFixed(4)}°N, {mission.longitude.toFixed(4)}°E
                    </div>
                    <h2 className="font-display text-base font-bold mt-0.5">{mission.locationName}</h2>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-sm font-bold text-[#D84B3E] dark:text-[#E9A923]">
                      {riskSymbol(mission.riskCategory)} ROS {mission.priorityScore}
                    </div>
                    <div
                      className={`text-[11px] font-semibold mt-0.5 ${
                        mission.status === 'Completed' || mission.status === 'Approved'
                          ? 'text-[#4C6442] dark:text-[#87977C]'
                          : mission.status === 'Awaiting verification' || mission.status === 'Reassessment required'
                          ? 'text-[#D84B3E]'
                          : 'text-[#B37806] dark:text-[#E9A923]'
                      }`}
                    >
                      {mission.status}
                    </div>
                  </div>
                </div>

                <div className="text-xs space-y-1.5 border-y border-[#171916]/10 dark:border-[#D4D0C5]/10 py-2.5">
                  <div>
                    <span className="font-semibold">Recommended Action:</span> {mission.recommendedAction}
                  </div>
                  <div>
                    <span className="font-semibold">Assigned Fleet & Team:</span>{' '}
                    <span className="font-mono">{mission.assignedTeam}</span>
                  </div>
                  <div>
                    <span className="font-semibold">Route Plan:</span>{' '}
                    <span className="font-mono text-[11px]">{mission.recommendedRouteSummary}</span>
                  </div>
                  <div>
                    <span className="font-semibold">Evacuation Shelter:</span> {mission.shelterTarget}
                  </div>
                  <div className="text-[#171916]/75 dark:text-[#D4D0C5]/75">
                    <span className="font-semibold">Evidence Chain:</span> {mission.evidenceSummary} ({mission.detectionIds.join(', ')})
                  </div>
                  {alloc && alloc.alternativesConsidered.length > 0 && (
                    <div className="text-[11px] text-[#171916]/65 dark:text-[#D4D0C5]/65">
                      <span className="font-semibold">Alternatives Considered:</span>{' '}
                      {alloc.alternativesConsidered.join(' · ')}
                    </div>
                  )}
                </div>

                {/* Auditable Activity Timeline */}
                <div className="space-y-1">
                  <div className="font-mono text-[10px] text-[#171916]/60 dark:text-[#D4D0C5]/60">
                    AUDITABLE MISSION TIMELINE ({mission.timeline.length} entries)
                  </div>
                  <ul className="space-y-1 text-[11px]">
                    {mission.timeline.slice(-3).map((ev, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="font-mono text-[#171916]/55 dark:text-[#D4D0C5]/55 shrink-0">
                          {ev.timestamp.slice(11, 19)}
                        </span>
                        <span>
                          <span className="font-semibold">{ev.status}</span> ({ev.actor}): {ev.note}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Human-in-the-loop Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#171916]/10 dark:border-[#D4D0C5]/10">
                <span className="font-mono text-[10px] text-[#171916]/60 dark:text-[#D4D0C5]/60">
                  Confidence {Math.round(mission.confidence * 100)}% · {mission.contributingAgents.length} Agents
                </span>
                <div className="flex flex-wrap gap-2">
                  {actions.map((act) => (
                    <button
                      key={act.target}
                      type="button"
                      disabled={busyId === mission.id}
                      onClick={() =>
                        act.confirm
                          ? setPendingAction({ mission, target: act.target })
                          : executeTransition(mission, act.target)
                      }
                      className={`px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                        act.target === 'Approved' || act.target === 'Assigned'
                          ? 'bg-[#E9A923] text-[#171916] hover:bg-[#d89a1c]'
                          : 'border border-[#171916]/25 dark:border-[#D4D0C5]/25 hover:border-[#E9A923]'
                      }`}
                    >
                      {act.label}
                    </button>
                  ))}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Resource Fleet Inventory Table */}
      <section className="border border-[#171916]/15 dark:border-[#D4D0C5]/15 bg-[#EAE5D8]/40 dark:bg-[#22251F] p-4">
        <h2 className="font-display text-sm font-bold mb-3">
          Rescue Resources & Equipment Inventory ({state.resources.length} units)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#171916]/15 dark:border-[#D4D0C5]/15 font-mono text-[11px] text-[#171916]/65 dark:text-[#D4D0C5]/65">
              <tr>
                <th className="py-2 pr-3">Unit ID</th>
                <th className="py-2 pr-3">Resource Name</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Modality</th>
                <th className="py-2 pr-3 text-right">Capacity</th>
                <th className="py-2 text-right">Operational Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#171916]/10 dark:divide-[#D4D0C5]/10">
              {state.resources.map((r) => (
                <tr key={r.id}>
                  <td className="py-2 pr-3 font-mono">{r.id}</td>
                  <td className="py-2 pr-3 font-medium">{r.name}</td>
                  <td className="py-2 pr-3">{r.type}</td>
                  <td className="py-2 pr-3 font-mono">{r.vehicleCapability}</td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">{r.capacityPeople}</td>
                  <td
                    className={`py-2 text-right font-mono font-semibold ${
                      r.status === 'Available'
                        ? 'text-[#4C6442] dark:text-[#87977C]'
                        : r.status === 'Unavailable'
                        ? 'text-[#D84B3E]'
                        : 'text-[#B37806] dark:text-[#E9A923]'
                    }`}
                  >
                    {r.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmModal
        open={Boolean(pendingAction)}
        title={`Authorize Mission Transition -> ${pendingAction?.target ?? ''}`}
        description={
          pendingAction
            ? `Confirm human authorization for ${pendingAction.mission.id} (${pendingAction.mission.locationName}) using ${pendingAction.mission.assignedTeam}. This action will be recorded permanently in the incident audit log.`
            : ''
        }
        confirmLabel={`Confirm ${pendingAction?.target ?? ''}`}
        onConfirm={() =>
          pendingAction && executeTransition(pendingAction.mission, pendingAction.target)
        }
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}
