import { ServiceNowIncident, ActivityItem } from '../types';
import { saveTicketToIDB } from './idbDatabase';

/**
 * Priority Matrix:
 * Impact + Urgency determines Priority automatically.
 * 
 * Impact 1 + Urgency 1 -> P1 - Critical (2 hours SLA)
 * Impact 1 + Urgency 2 or Impact 2 + Urgency 1 -> P2 - High (4 hours SLA)
 * Impact 1 + Urgency 3 or Impact 2 + Urgency 2 or Impact 3 + Urgency 1 -> P3 - Medium (8 hours SLA)
 * Impact 2 + Urgency 3 or Impact 3 + Urgency 2 or Impact 3 + Urgency 3 -> P4 - Low (24 hours SLA)
 */
export function calculatePriorityFromImpactAndUrgency(impact: string, urgency: string): string {
  const impDigit = parseInt(impact?.charAt(0), 10) || 3;
  const urgDigit = parseInt(urgency?.charAt(0), 10) || 3;

  if (impDigit === 1 && urgDigit === 1) return '1 - Critical';
  if ((impDigit === 1 && urgDigit === 2) || (impDigit === 2 && urgDigit === 1)) return '2 - High';
  if ((impDigit === 1 && urgDigit === 3) || (impDigit === 2 && urgDigit === 2) || (impDigit === 3 && urgDigit === 1)) return '3 - Medium';
  return '4 - Low';
}

/**
 * SLA Target duration in hours according to Priority:
 * P1 - Critical: 2 hours (1-2 hours)
 * P2 - High: 4 hours (2-4 hours)
 * P3 - Medium: 8 hours (4-8 hours)
 * P4 - Low: 24 hours (1 day)
 */
export function getSlaDurationHours(priority: string): number {
  if (priority?.startsWith('1') || priority?.includes('Critical')) return 2;
  if (priority?.startsWith('2') || priority?.includes('High')) return 4;
  if (priority?.startsWith('3') || priority?.includes('Medium')) return 8;
  return 24; // P4 Low
}

/**
 * Formatted SLA duration string (e.g., "2 hours", "4 hours", "8 hours", "24 hours")
 */
export function getSlaDurationString(priority: string): string {
  const hours = getSlaDurationHours(priority);
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    return `${days} day${days > 1 ? 's' : ''} (${hours} hours)`;
  }
  return `${hours} hour${hours > 1 ? 's' : ''}`;
}

export interface CalculatedSla {
  priority: string;
  slaDurationHours: number;
  slaDurationStr: string;
  createdAtISO: string;
  slaStartAtISO: string;
  slaTargetAtISO: string;
  msRemaining: number;
  formattedCountdown: string; // HH:MM:SS format e.g. 03:59:42 or -00:15:20
  slaStatus: 'Within SLA' | 'Approaching SLA' | 'Breached';
  isBreached: boolean;
  slaBreachedAt?: string;
  targetLabel: string;
}

/**
 * Formats milliseconds remaining to HH:MM:SS format (or DDd HH:MM:SS if over 24h)
 */
export function formatSlaCountdownHHMMSS(msRemaining: number): string {
  const isNegative = msRemaining < 0;
  const absMs = Math.abs(msRemaining);
  const totalSec = Math.floor(absMs / 1000);
  const days = Math.floor(totalSec / (3600 * 24));
  const hours = Math.floor((totalSec % (3600 * 24)) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const pad = (n: number) => n.toString().padStart(2, '0');
  
  let timeStr = '';
  if (days > 0) {
    timeStr = `${days}d ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  } else {
    timeStr = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }

  return isNegative ? `- ${timeStr}` : timeStr;
}

// Session cache for frozen SLA countdown of escalated issues
const escalatedFreezeTimeMap = new Map<string, number>();

/**
 * Calculates authoritative, real-time SLA parameters based on stored timestamps
 * SLA Target Timestamp - Current System Timestamp
 * For Resolved/Closed tickets, the timer stops at the resolution/close time.
 * For Escalated tickets, the timer stops at the escalation time.
 */
export function calculateIncidentSla(
  incident: Partial<ServiceNowIncident>,
  nowMs: number = Date.now()
): CalculatedSla {
  const priority = incident.priority || calculatePriorityFromImpactAndUrgency(incident.impact || '3 - Medium', incident.urgency || '3 - Medium');
  const slaDurationHours = getSlaDurationHours(priority);
  const slaDurationStr = getSlaDurationString(priority);
  const durationMs = slaDurationHours * 60 * 60 * 1000;

  // Creation & Start Timestamps
  const createdAtISO = incident.createdAt || (incident.openedAt ? new Date(incident.openedAt).toISOString() : new Date(nowMs).toISOString());
  const slaStartAtISO = incident.slaStartAt || createdAtISO;

  const startDate = new Date(slaStartAtISO);
  const startMs = !isNaN(startDate.getTime()) ? startDate.getTime() : nowMs;

  let targetMs: number;
  if (incident.slaTargetAt) {
    const tDate = new Date(incident.slaTargetAt);
    targetMs = !isNaN(tDate.getTime()) ? tDate.getTime() : startMs + durationMs;
  } else if (incident.slaDueAt) {
    const dDate = new Date(incident.slaDueAt);
    targetMs = !isNaN(dDate.getTime()) ? dDate.getTime() : startMs + durationMs;
  } else {
    targetMs = startMs + durationMs;
  }
  const slaTargetAtISO = new Date(targetMs).toISOString();

  // Compare timestamp
  let compareMs = nowMs;
  if (incident.state === 'Resolved' || incident.state === 'Closed') {
    const endStr = incident.resolvedAt || incident.closedAt;
    if (endStr) {
      const endDate = new Date(endStr);
      if (!isNaN(endDate.getTime())) compareMs = endDate.getTime();
    }
  } else if (
    incident.state === 'Escalated' || Boolean(incident.isEscalated) || Boolean((incident as any).is_escalated)
  ) {
    // Escalate SLA timer freeze: when an issue is escalated, stop the time
    let freezeMs: number | undefined;

    if (incident.escalatedAt) {
      const escDate = new Date(incident.escalatedAt);
      if (!isNaN(escDate.getTime())) {
        freezeMs = escDate.getTime();
      }
    }

    const ticketKey = incident.id || incident.number || '';
    if (!freezeMs && ticketKey) {
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          const stored = localStorage.getItem(`sla_freeze_esc_${ticketKey}`);
          if (stored) {
            const parsed = Number(stored);
            if (!isNaN(parsed) && parsed > 0) freezeMs = parsed;
          }
        } catch {}
      }

      if (!freezeMs && escalatedFreezeTimeMap.has(ticketKey)) {
        freezeMs = escalatedFreezeTimeMap.get(ticketKey);
      }
    }

    if (!freezeMs) {
      const fallbackStr = (incident as any).statusChangedAt || incident.updatedAt;
      if (fallbackStr) {
        const fDate = new Date(fallbackStr);
        if (!isNaN(fDate.getTime())) freezeMs = fDate.getTime();
      }
    }

    if (!freezeMs) {
      freezeMs = nowMs;
      if (ticketKey) {
        escalatedFreezeTimeMap.set(ticketKey, freezeMs);
        if (typeof window !== 'undefined' && window.localStorage) {
          try {
            localStorage.setItem(`sla_freeze_esc_${ticketKey}`, String(freezeMs));
          } catch {}
        }
      }
    }

    if (freezeMs) {
      compareMs = freezeMs;
    }
  }

  const msRemaining = targetMs - compareMs;
  const isBreached = msRemaining <= 0;

  let slaStatus: 'Within SLA' | 'Approaching SLA' | 'Breached';
  if (isBreached) {
    slaStatus = 'Breached';
  } else {
    // Approaching SLA if <= 15% or <= 30 minutes remaining
    const warningThresholdMs = Math.min(30 * 60 * 1000, durationMs * 0.15);
    if (msRemaining <= warningThresholdMs) {
      slaStatus = 'Approaching SLA';
    } else {
      slaStatus = 'Within SLA';
    }
  }

  const formattedCountdown = formatSlaCountdownHHMMSS(msRemaining);
  const slaBreachedAt = isBreached 
    ? (incident.slaBreachedAt || new Date(targetMs).toISOString()) 
    : undefined;

  const targetLabel = priority.startsWith('1') ? 'P1 Critical SLA (2h)' : priority.startsWith('2') ? 'P2 High SLA (4h)' : priority.startsWith('3') ? 'P3 Medium SLA (8h)' : 'P4 Low SLA (24h)';

  return {
    priority,
    slaDurationHours,
    slaDurationStr,
    createdAtISO,
    slaStartAtISO,
    slaTargetAtISO,
    msRemaining,
    formattedCountdown,
    slaStatus,
    isBreached,
    slaBreachedAt,
    targetLabel
  };
}

/**
 * Auto-checks for SLA breach and persists the breach status to IndexedDB if breached
 */
export async function autoCheckAndPersistSlaBreach(
  incident: ServiceNowIncident,
  actor: string = 'System SLA Monitor'
): Promise<ServiceNowIncident> {
  if (incident.category && incident.category !== 'Incident' && incident.category !== 'EM Incident') {
    return incident;
  }

  const nowMs = Date.now();
  const sla = calculateIncidentSla(incident, nowMs);

  if (sla.isBreached && incident.state !== 'Resolved' && incident.state !== 'Closed' && incident.slaStatus !== 'Breached') {
    const breachedTimestamp = new Date(nowMs).toISOString();
    const formattedTimestamp = breachedTimestamp.replace('T', ' ').substring(0, 19);

    const breachActivity: ActivityItem = {
      id: `act-sla-breach-${nowMs}`,
      timestamp: formattedTimestamp,
      user: actor,
      actionSummary: 'SLA Breached',
      comments: `Target SLA deadline (${sla.slaTargetAtISO}) exceeded.`
    };

    const updatedIncident: ServiceNowIncident = {
      ...incident,
      slaStatus: 'Breached',
      slaBreachedAt: incident.slaBreachedAt || breachedTimestamp,
      slaTargetAt: sla.slaTargetAtISO,
      slaDuration: sla.slaDurationStr,
      updatedAt: breachedTimestamp,
      activityHistory: [breachActivity, ...(incident.activityHistory || [])]
    };

    try {
      await saveTicketToIDB(updatedIncident);
    } catch (err) {
      console.warn('Failed to persist SLA breach in IDB:', err);
    }

    return updatedIncident;
  }

  return incident;
}
