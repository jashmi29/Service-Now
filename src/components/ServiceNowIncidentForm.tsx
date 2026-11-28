import React, { useState } from 'react';
import { 
  Paperclip, 
  Search, 
  Info, 
  HelpCircle, 
  Mail, 
  Activity, 
  Settings, 
  Lock, 
  Users,
  Lightbulb, 
  Calendar, 
  Plus, 
  Check, 
  Trash2, 
  ChevronRight, 
  ChevronDown, 
  Menu, 
  ChevronLeft,
  Pin,
  Sparkles,
  MoreHorizontal,
  Database,
  Copy,
  ExternalLink,
  X,
  Upload,
  Download,
  FileText,
  File,
  Image as ImageIcon,
  Clock,
  AlertTriangle,
  CheckCircle,
  CheckCircle2,
  ShieldAlert,
  ArrowUpRight,
  AlertCircle,
  RotateCcw,
  Edit3,
  Save,
  PlayCircle,
  CheckSquare,
  Eye
} from 'lucide-react';
import { ServiceNowIncident, User, TicketCategory, getTicketModuleCategory, TicketAttachment } from '../types';
import { supabase, SUPABASE_PROJECT_ID } from '../lib/supabase';
import { AttachmentViewerModal } from './AttachmentViewerModal';

import { 
  saveTicketToIDB, 
  deleteTicketFromIDB,
  getAllTicketsFromIDB, 
  getTicketByIdFromIDB,
  getNextSequentialIncidentNumberSync,
  getNextSequentialNumberSync,
  getCachedTicketsFromIDB,
  resetSequenceCounter,
  getFirstTicketNumber,
  deduplicateTicketsList,
  saveAttachmentToStorage,
  getAttachmentsForTicketFromStorage
} from '../lib/idbDatabase';
import { ServiceNowRequestWorkflow } from './ServiceNowRequestWorkflow';
import { ServiceNowProblemWorkflow } from './ServiceNowProblemWorkflow';

interface ServiceNowIncidentFormProps {
  user: User;
  onBackToPortal?: () => void;
  initialCategory?: TicketCategory;
  initialIncidentId?: string | null;
  initialIncidentData?: any | null;
}

import { 
  calculatePriorityFromImpactAndUrgency, 
  getSlaDurationHours, 
  getSlaDurationString, 
  calculateIncidentSla, 
  autoCheckAndPersistSlaBreach 
} from '../lib/slaEngine';

export { calculatePriorityFromImpactAndUrgency };

export function getSlaTargetMinutes(priority: string): number {
  return getSlaDurationHours(priority) * 60;
}

export interface SlaInfo {
  slaTargetMinutes: number;
  slaDueAt: string;
  msRemaining: number;
  remainingMinutes: number;
  status: 'Within SLA' | 'Approaching SLA' | 'Breached';
  isBreached: boolean;
  formattedRemaining: string;
  timeRemainingStr: string;
  targetLabel: string;
}

export function computeSlaInfo(
  openedAtStr: string, 
  priority: string, 
  state: string, 
  resolvedAtStr?: string, 
  closedAtStr?: string,
  incidentObj?: Partial<ServiceNowIncident>
): SlaInfo {
  const inc: Partial<ServiceNowIncident> = {
    openedAt: openedAtStr,
    priority,
    state: state as ServiceNowIncident['state'],
    resolvedAt: resolvedAtStr,
    closedAt: closedAtStr,
    ...incidentObj
  };

  const sla = calculateIncidentSla(inc);
  return {
    slaTargetMinutes: sla.slaDurationHours * 60,
    slaDueAt: sla.slaTargetAtISO,
    msRemaining: sla.msRemaining,
    remainingMinutes: Math.floor(sla.msRemaining / (1000 * 60)),
    status: sla.slaStatus,
    isBreached: sla.isBreached,
    formattedRemaining: sla.formattedCountdown,
    timeRemainingStr: sla.formattedCountdown,
    targetLabel: sla.targetLabel
  };
}

// Check 7-day reopening rule
export function checkReopenEligibility(resolvedAtStr?: string): { allowed: boolean; reason?: string } {
  if (!resolvedAtStr) return { allowed: true };
  const resolvedDate = new Date(resolvedAtStr);
  if (isNaN(resolvedDate.getTime())) return { allowed: true };

  const ageMs = Date.now() - resolvedDate.getTime();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  if (ageMs > sevenDaysMs) {
    return {
      allowed: false,
      reason: 'Incident was resolved over 7 days ago and has been automatically closed. Reopening closed incidents is prohibited.'
    };
  }
  return { allowed: true };
}

const INCIDENT_0000001: ServiceNowIncident = {
  id: 'inc-0000001',
  number: 'INC0000001',
  caller: 'Jashmi KS',
  callerEmployeeId: 'EMP-668',
  altContactNumber: '+1 555-0668',
  location: 'Grand Rapids HQ',
  category: 'Incident',
  subcategory: 'Hardware',
  cmdbCi: 'k8s-ingress-gateway',
  impact: '2 - High',
  urgency: '2 - High',
  priority: '2 - High',
  shortDescription: 'VPN Gateway authentication failures for remote engineering staff.',
  description: 'Multiple users in remote branches reporting timeout errors during SAML authentication handshakes on the secondary ingress gateway.',
  openedAt: new Date(Date.now() - 25 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19),
  openedBy: 'Jashmi KS',
  contactType: 'Phone',
  state: 'Open',
  assignmentGroup: 'Network Engineering',
  assignedTo: 'Alex Mercer',
  watchList: [],
  workNotesList: [],
  additionalComments: 'Investigating gateway certificate expiration.',
  workNotes: 'Gateway logs show intermittent packet drops on port 443.',
  activityHistory: [
    {
      id: 'act-inc-0000001-1',
      timestamp: new Date(Date.now() - 25 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19),
      user: 'Jashmi KS',
      actionSummary: 'Created Incident INC0000001',
      comments: 'Assigned to: Alex Mercer',
      workNotes: 'Gateway logs show intermittent packet drops on port 443.'
    }
  ],
  workLocation: 'Office',
  issueType: 'New Issue',
  previousIncidentNumber: '',
  onHoldReason: '',
  resolutionNotes: '',
  resolvedBy: '',
  resolvedAt: '',
  closedBy: '',
  closedAt: '',
  slaDuration: '4 hours',
  slaStartAt: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
  slaTargetAt: new Date(Date.now() + 215 * 60 * 1000).toISOString(),
  slaTargetMinutes: 240,
  slaDueAt: new Date(Date.now() + 215 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19),
  slaStatus: 'Within SLA',
  isEscalated: false,
  escalatedAt: '',
  escalationReason: '',
  escalationLevel: 'Level 1 - Lead Engineer',
  createdAt: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
  updatedAt: new Date(Date.now() - 25 * 60 * 1000).toISOString()
};

const DEFAULT_INCIDENT: ServiceNowIncident = INCIDENT_0000001;

export function buildDefaultIncident(user: User, customNumber?: string): ServiceNowIncident {
  const nowMs = Date.now();
  const createdAtISO = new Date(nowMs).toISOString();
  const formattedTimestamp = createdAtISO.replace('T', ' ').substring(0, 19);

  const defaultImpact = '2 - High';
  const defaultUrgency = '2 - High';
  const defaultPriority = calculatePriorityFromImpactAndUrgency(defaultImpact, defaultUrgency);
  const durationHours = getSlaDurationHours(defaultPriority);
  const durationStr = getSlaDurationString(defaultPriority);
  const targetMs = nowMs + durationHours * 60 * 60 * 1000;
  const targetISO = new Date(targetMs).toISOString();

  return {
    id: `draft-${nowMs}`,
    number: customNumber || 'INC0000001',
    caller: user?.name || 'Jashmi KS',
    callerEmployeeId: user?.employeeId || 'EMP-668',
    altContactNumber: user?.phone || '+1 555-0668',
    location: 'Grand Rapids HQ',
    category: 'Incident',
    subcategory: '-- None --',
    cmdbCi: '',
    impact: defaultImpact,
    urgency: defaultUrgency,
    priority: defaultPriority,
    shortDescription: '',
    description: '',
    openedAt: formattedTimestamp,
    openedBy: user?.name || 'Jashmi KS',
    contactType: 'Self-service',
    state: 'Open',
    assignmentGroup: 'Service Desk L2',
    assignedTo: '',
    watchList: [],
    workNotesList: [],
    additionalComments: '',
    workNotes: '',
    activityHistory: [],
    workLocation: 'Office',
    issueType: 'New Issue',
    previousIncidentNumber: '',
    onHoldReason: '',
    resolutionNotes: '',
    resolvedBy: '',
    resolvedAt: '',
    closedBy: '',
    closedAt: '',
    slaDuration: durationStr,
    slaStartAt: createdAtISO,
    slaTargetAt: targetISO,
    slaTargetMinutes: durationHours * 60,
    slaDueAt: targetISO.replace('T', ' ').substring(0, 19),
    slaStatus: 'Within SLA',
    isEscalated: false,
    escalatedAt: '',
    escalationReason: '',
    escalationLevel: 'Level 1 - Lead Engineer',
    attachments: [],
    createdAt: createdAtISO,
    updatedAt: createdAtISO
  };
}

export function normalizeIncidentData(raw: any, user?: User): ServiceNowIncident {
  if (!raw) {
    return buildDefaultIncident(
      user || {
        id: 'usr-default',
        name: 'Enterprise Employee',
        email: 'employee@servicenow.com',
        role: 'Enterprise Employee',
        employeeId: 'EMP-7719',
        department: 'IT Operations'
      }
    );
  }

  const nowMs = Date.now();
  const openedAt = raw.openedAt || raw.opened_at || raw.createdAt || raw.created_at || new Date(nowMs).toISOString().replace('T', ' ').substring(0, 19);
  const impact = raw.impact || '2 - High';
  const urgency = raw.urgency || '2 - High';
  const priority = raw.priority || calculatePriorityFromImpactAndUrgency(impact, urgency);
  const durationHours = getSlaDurationHours(priority);
  const durationStr = raw.slaDuration || raw.sla_duration || getSlaDurationString(priority);
  const targetISO = raw.slaTargetAt || raw.sla_target_at || new Date(nowMs + durationHours * 60 * 60 * 1000).toISOString();

  return {
    id: raw.id || `inc-${(raw.number || Date.now()).toString().toLowerCase()}`,
    number: raw.number || 'INC0000001',
    caller: (raw.caller === 'David L. Miller' || raw.caller === 'Enterprise Employee') ? (user?.name || 'Jashmi KS') : (raw.caller || raw.caller_name || raw.opened_by || raw.openedBy || user?.name || 'Jashmi KS'),
    callerEmployeeId: raw.callerEmployeeId || raw.caller_employee_id || raw.employee_id || raw.employeeId || user?.employeeId || 'EMP-668',
    altContactNumber: raw.altContactNumber || raw.alt_contact_number || raw.phone || user?.phone || '+1 555-0668',
    location: raw.location || 'Grand Rapids HQ',
    category: raw.category || 'Incident',
    subcategory: raw.subcategory || '-- None --',
    cmdbCi: raw.cmdbCi ?? raw.cmdb_ci ?? '',
    impact,
    urgency,
    priority,
    shortDescription: raw.shortDescription ?? raw.short_description ?? '',
    description: raw.description ?? '',
    openedAt,
    openedBy: (raw.openedBy === 'David L. Miller' || raw.openedBy === 'Enterprise Employee' || raw.opened_by === 'David L. Miller') ? (user?.name || 'Jashmi KS') : (raw.openedBy || raw.opened_by || raw.caller || user?.name || 'Jashmi KS'),
    contactType: raw.contactType || raw.contact_type || 'Self-service',
    state: (raw.state === 'Escalated' || raw.isEscalated || raw.is_escalated) && raw.state !== 'Resolved' && raw.state !== 'Closed' ? 'Escalated' : (raw.state || 'Open'),
    assignmentGroup: raw.assignmentGroup || raw.assignment_group || 'Service Desk L2',
    assignedTo: raw.assignedTo ?? raw.assigned_to ?? '',
    watchList: Array.isArray(raw.watchList) ? raw.watchList : Array.isArray(raw.watch_list) ? raw.watch_list : [],
    workNotesList: Array.isArray(raw.workNotesList) ? raw.workNotesList : Array.isArray(raw.work_notes_list) ? raw.work_notes_list : [],
    additionalComments: raw.additionalComments ?? raw.additional_comments ?? '',
    workNotes: raw.workNotes ?? raw.work_notes ?? '',
    activityHistory: Array.isArray(raw.activityHistory) ? raw.activityHistory : Array.isArray(raw.activity_history) ? raw.activity_history : [],
    workLocation: raw.workLocation || raw.work_location || 'Office',
    issueType: raw.issueType || raw.issue_type || 'New Issue',
    previousIncidentNumber: raw.previousIncidentNumber || raw.previous_incident_number || '',
    onHoldReason: raw.onHoldReason || raw.on_hold_reason || '',
    resolutionCode: raw.resolutionCode || raw.resolution_code || '',
    resolutionNotes: raw.resolutionNotes || raw.resolution_notes || '',
    resolvedBy: raw.resolvedBy || raw.resolved_by || '',
    resolvedAt: raw.resolvedAt || raw.resolved_at || '',
    closedBy: raw.closedBy || raw.closed_by || '',
    closedAt: raw.closedAt || raw.closed_at || '',
    reopenReason: raw.reopenReason || raw.reopen_reason || '',
    reopenedBy: raw.reopenedBy || raw.reopened_by || '',
    reopenedAt: raw.reopenedAt || raw.reopened_at || '',
    assignedAt: raw.assignedAt || raw.assigned_at || '',
    statusChangedAt: raw.statusChangedAt || raw.status_changed_at || '',
    created_by_user_id: raw.created_by_user_id || raw.createdByUserId || null,
    created_by_employee_id: raw.created_by_employee_id || raw.createdByEmployeeId || null,
    slaDuration: durationStr,
    slaStartAt: raw.slaStartAt || raw.sla_start_at || openedAt,
    slaTargetAt: targetISO,
    slaTargetMinutes: raw.slaTargetMinutes || raw.sla_target_minutes || durationHours * 60,
    slaDueAt: raw.slaDueAt || raw.sla_due_at || targetISO.replace('T', ' ').substring(0, 19),
    slaStatus: raw.slaStatus || raw.sla_status || 'Within SLA',
    isEscalated: Boolean(raw.isEscalated ?? raw.is_escalated),
    escalatedAt: raw.escalatedAt || raw.escalated_at || '',
    escalationReason: raw.escalationReason || raw.escalation_reason || '',
    escalationLevel: raw.escalationLevel || raw.escalation_level || 'Level 1 - Lead Engineer',
    requestItem: raw.requestItem || raw.request_item,
    requestQty: raw.requestQty || raw.request_qty,
    requestJustification: raw.requestJustification || raw.request_justification,
    changeType: raw.changeType || raw.change_type,
    riskLevel: raw.riskLevel || raw.risk_level,
    problemCategory: raw.problemCategory || raw.problem_category,
    knownErrorStatus: raw.knownErrorStatus || raw.known_error_status,
    rcaSummary: raw.rcaSummary || raw.rca_summary,
    rootCause: raw.rootCause ?? raw.root_cause,
    problemStatement: raw.problemStatement ?? raw.problem_statement,
    rootCauseAnalysis: raw.rootCauseAnalysis ?? raw.root_cause_analysis,
    workaround: raw.workaround,
    permanentFix: raw.permanentFix ?? raw.permanent_fix,
    relatedIncidents: Array.isArray(raw.relatedIncidents) ? raw.relatedIncidents : Array.isArray(raw.related_incidents) ? raw.related_incidents : undefined,
    relatedChangeNumber: raw.relatedChangeNumber ?? raw.related_change_number,
    knownError: raw.knownError !== undefined ? Boolean(raw.knownError) : raw.known_error !== undefined ? Boolean(raw.known_error) : undefined,
    approvalStatus: raw.approvalStatus ?? raw.approval_status,
    approver: raw.approver,
    approvalDate: raw.approvalDate ?? raw.approval_date,
    approvalComments: raw.approvalComments ?? raw.approval_comments,
    attachments: (Array.isArray(raw.attachments) && raw.attachments.length > 0)
      ? raw.attachments
      : (Array.isArray(raw.attachment_list) && raw.attachment_list.length > 0)
        ? raw.attachment_list
        : getAttachmentsForTicketFromStorage(raw.id || raw.number || ''),
    createdAt: raw.createdAt || raw.created_at || openedAt,
    updatedAt: raw.updatedAt || raw.updated_at || new Date().toISOString()
  };
}

const getInitialIncidentsList = (user: User, initialData?: any): ServiceNowIncident[] => {
  const cached = getCachedTicketsFromIDB();
  const normalizedCached = cached.map((t: any) => normalizeIncidentData(t, user));
  if (initialData) {
    const norm = normalizeIncidentData(initialData, user);
    const filtered = normalizedCached.filter(t => t.id !== norm.id && t.number !== norm.number);
    return [norm, ...filtered];
  }
  return normalizedCached;
};

export const ServiceNowIncidentForm: React.FC<ServiceNowIncidentFormProps> = ({
  user,
  onBackToPortal,
  initialCategory = 'Incident',
  initialIncidentId = null,
  initialIncidentData = null
}) => {
  const [ticketCategory, setTicketCategory] = useState<TicketCategory>(() => {
    return getTicketModuleCategory(initialIncidentData || initialIncidentId || initialCategory);
  });

  React.useEffect(() => {
    if (initialIncidentData) {
      setTicketCategory(getTicketModuleCategory(initialIncidentData));
    } else if (initialIncidentId) {
      setTicketCategory(getTicketModuleCategory(initialIncidentId));
    } else if (initialCategory) {
      setTicketCategory(getTicketModuleCategory(initialCategory));
    }
  }, [initialCategory, initialIncidentId, initialIncidentData]);

  const [incidentsList, setIncidentsList] = useState<ServiceNowIncident[]>(() => {
    return getInitialIncidentsList(user, initialIncidentData);
  });

  const [currentIncident, setCurrentIncident] = useState<ServiceNowIncident>(() => {
    if (initialIncidentData) {
      return normalizeIncidentData(initialIncidentData, user);
    }
    const cached = getCachedTicketsFromIDB();
    if (initialIncidentId) {
      const cleanTarget = String(initialIncidentId).toLowerCase().trim();
      const match = cached.find(
        (i: any) => 
          (i.id && String(i.id).toLowerCase().trim() === cleanTarget) || 
          (i.number && String(i.number).toLowerCase().trim() === cleanTarget)
      );
      if (match) return normalizeIncidentData(match, user);
      return buildDefaultIncident(
        user,
        initialIncidentId.toUpperCase().startsWith('INC') ? initialIncidentId.toUpperCase() : `INC${initialIncidentId}`
      );
    }
    // CREATE MODE: return fresh blank draft
    const nextNum = getNextSequentialIncidentNumberSync(cached);
    return buildDefaultIncident(user, nextNum);
  });
  const [customCategory, setCustomCategory] = useState<string>(() => {
    const cat = currentIncident?.category || '';
    return cat.startsWith('Others: ') ? cat.replace('Others: ', '') : '';
  });
  const [customSubcategory, setCustomSubcategory] = useState<string>(() => {
    const sub = currentIncident?.subcategory || '';
    return sub.startsWith('Others: ') ? sub.replace('Others: ', '') : '';
  });

  const isEditMode = Boolean(
    initialIncidentId || 
    initialIncidentData ||
    (currentIncident && currentIncident.id && !currentIncident.id.startsWith('draft-') && currentIncident.id !== 'draft-new')
  );

  // Resolution Modal State
  const [showResolutionModal, setShowResolutionModal] = useState<boolean>(false);
  const [resolutionCodeInput, setResolutionCodeInput] = useState<string>('Solved (Permanently)');
  const [resolutionNotesInput, setResolutionNotesInput] = useState<string>('');

  // Reopen Modal State
  const [showReopenModal, setShowReopenModal] = useState<boolean>(false);
  const [reopenReasonInput, setReopenReasonInput] = useState<string>('');

  // Effect to load target incident by initialIncidentId or initialIncidentData
  React.useEffect(() => {
    const loadTargetIncident = async () => {
      const targetIdOrNum = initialIncidentId || initialIncidentData?.id || initialIncidentData?.number;
      if (!targetIdOrNum) return;

      // 1. Load directly from IndexedDB Single Source of Truth first
      try {
        const idbTicket = await getTicketByIdFromIDB(targetIdOrNum);
        if (idbTicket) {
          const normalized = normalizeIncidentData(idbTicket, user);
          setCurrentIncident(normalized);
          setTicketCategory(getTicketModuleCategory(normalized));
          setIncidentsList(prev => {
            const exists = prev.some(x => x.id === normalized.id || x.number === normalized.number);
            return exists
              ? prev.map(x => (x.id === normalized.id || x.number === normalized.number ? normalized : x))
              : [normalized, ...prev];
          });
          return;
        }
      } catch (err) {
        console.warn('Error fetching ticket by ID from IndexedDB:', err);
      }

      if (initialIncidentData) {
        const normalized = normalizeIncidentData(initialIncidentData, user);
        setCurrentIncident(normalized);
        setTicketCategory(getTicketModuleCategory(normalized));
        return;
      }

      // 2. Fallback to local state incidentsList
      const foundInList = incidentsList.find(
        inc => inc.id === targetIdOrNum || inc.number === targetIdOrNum
      );
      if (foundInList) {
        const normalized = normalizeIncidentData(foundInList, user);
        setCurrentIncident(normalized);
        setTicketCategory(getTicketModuleCategory(normalized));
      }
    };

    loadTargetIncident();
  }, [initialIncidentId, initialIncidentData, user]);

  React.useEffect(() => {
    if (currentIncident.category && currentIncident.category.startsWith('Others: ')) {
      setCustomCategory(currentIncident.category.replace('Others: ', ''));
    } else if (currentIncident.category === 'Others') {
      setCustomCategory('');
    }
    if (currentIncident.subcategory && currentIncident.subcategory.startsWith('Others: ')) {
      setCustomSubcategory(currentIncident.subcategory.replace('Others: ', ''));
    } else if (currentIncident.subcategory === 'Others') {
      setCustomSubcategory('');
    }
  }, [currentIncident.id, currentIncident.category, currentIncident.subcategory]);
  const [showIncidentListDrawer, setShowIncidentListDrawer] = useState<boolean>(false);
  const [showSqlModal, setShowSqlModal] = useState<boolean>(false);
  const [supabaseConnected, setSupabaseConnected] = useState<boolean>(false);
  const [supabaseSyncing, setSupabaseSyncing] = useState<boolean>(false);
  const [copiedSql, setCopiedSql] = useState<boolean>(false);
  const [notesExpanded, setNotesExpanded] = useState<boolean>(true);
  const [relatedSearchResults, setRelatedSearchResults] = useState<boolean>(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [showAttachmentsModal, setShowAttachmentsModal] = useState<boolean>(false);
  const [ticketAttachments, setTicketAttachments] = useState<TicketAttachment[]>([]);
  const [uploadingAttachment, setUploadingAttachment] = useState<boolean>(false);
  const [viewingAttachment, setViewingAttachment] = useState<TicketAttachment | null>(null);


  // New Interactive Modals & Escalation State
  const [lookupField, setLookupField] = useState<'caller' | 'location' | 'cmdbCi' | 'openedBy' | 'assignmentGroup' | 'assignedTo' | null>(null);
  const [lookupSearch, setLookupSearch] = useState<string>('');
  const [watchlistField, setWatchlistField] = useState<'watchList' | 'workNotesList' | null>(null);
  const [watchlistInput, setWatchlistInput] = useState<string>('');
  const [selectedKbArticle, setSelectedKbArticle] = useState<any | null>(null);
  const [showHelpModal, setShowHelpModal] = useState<boolean>(false);
  const [showEmailModal, setShowEmailModal] = useState<boolean>(false);
  const [emailRecipient, setEmailRecipient] = useState<string>('');
  const [emailSubject, setEmailSubject] = useState<string>('');
  const [emailBody, setEmailBody] = useState<string>('');
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [compactMode, setCompactMode] = useState<boolean>(false);
  const [drawerSearch, setDrawerSearch] = useState<string>('');
  const [drawerFilter, setDrawerFilter] = useState<string>('All');

  // Escalation Modal & SLA Popover state (SLA Popover closed by default)
  const [showSlaPopover, setShowSlaPopover] = useState<boolean>(false);
  const [showEscalationModal, setShowEscalationModal] = useState<boolean>(false);
  const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [escalationLevelInput, setEscalationLevelInput] = useState<string>('Level 1 - Lead Engineer');
  const [escalationGroupInput, setEscalationGroupInput] = useState<string>('Service Desk L2');
  const [escalationReasonInput, setEscalationReasonInput] = useState<string>('');

  // Lookups Data Dictionary
  const LOOKUP_DATA: Record<string, { label: string, items: string[] }> = {
    caller: {
      label: 'Caller Search (Users)',
      items: ['Jashmi KS', 'System Administrator', 'David L. Miller', 'Sarah Jenkins', 'Robert Chen', 'Emily Davis', 'Alex Mercer', 'Marcus Vance', 'Jessica Taylor', 'Michael Brown', 'Sophia Williams']
    },
    openedBy: {
      label: 'Opened By Search (Users)',
      items: ['Jashmi KS', 'System Administrator', 'David L. Miller', 'Sarah Jenkins', 'Robert Chen', 'Emily Davis', 'Alex Mercer', 'Marcus Vance']
    },
    location: {
      label: 'Location Search (Facilities / Data Centers)',
      items: ['Grand Rapids', 'New York Data Center', 'London Tech Hub', 'Tokyo Operations Center', 'Chicago HQ', 'Austin Cloud Lab', 'Remote / Home']
    },
    cmdbCi: {
      label: 'Configuration Item Search (CMDB CI)',
      items: ['em-agent-cluster-01', 'app-prod-db-master', 'gw-router-north-01', 'exchange-hybrid-connector', 'k8s-ingress-gateway', 'cisco-switch-floor3', 'aws-us-east-1-vpc', 'sfdc-integration-bus']
    },
    assignmentGroup: {
      label: 'Assignment Group Search',
      items: ['EMSampleGroup', 'Service Desk L2', 'Network Engineering', 'Cloud Infrastructure', 'Database Reliability', 'Application Security', 'ITSM Operations']
    },
    assignedTo: {
      label: 'Assigned To Search (Support Engineers)',
      items: ['Alex Mercer', 'Marcus Vance', 'Elena Rostova', 'Kenneth Wright', 'Chloe Bennett', 'Unassigned']
    }
  };

  const KB_ARTICLES = [
    {
      id: 'KB0019482',
      title: 'Resolving High CPU Utilization Alerts on EM Agent Connector',
      category: 'Monitoring & Infrastructure',
      views: 1240,
      content: `SUMMARY: High CPU utilization on EM Agent Connector nodes is typically caused by elevated telemetry polling frequency or orphaned thread locks.\n\nPROCEDURE:\n1. Log into the node console via SSH or Management Gateway.\n2. Run command: 'systemctl status em-agent' to verify process health.\n3. Check '/var/log/em-agent/runtime.log' for memory allocation overflow warnings.\n4. Restart the agent process: 'sudo systemctl restart em-agent'.\n5. Verify CPU utilization drops below 25% threshold in Monitoring Dashboard.`
    },
    {
      id: 'KB0018820',
      title: 'Threshold Configurations for Enterprise Monitoring Nodes',
      category: 'System Configuration',
      views: 890,
      content: `SUMMARY: Standard operational thresholds for Enterprise Monitoring (EM) Nodes.\n\nTHRESHOLDS:\n- Warning Level: 75% Memory / 80% CPU for > 5 consecutive minutes.\n- Critical Level: 90% Memory / 95% CPU for > 2 consecutive minutes.\n- Auto-remediation triggers automatically for Critical events after 120 seconds.`
    },
    {
      id: 'KB0012093',
      title: 'Clearing Cached Credentials for ServiceNow SSO Connections',
      category: 'Authentication',
      views: 2150,
      content: `SUMMARY: Fixes persistent SSO authentication loops when connecting ServiceNow to Azure AD / Okta.\n\nRESOLUTION:\n1. Clear browser cookies and local storage for your domain.\n2. Ensure clock synchronization on edge proxies is within 500ms of NTP source.\n3. Re-issue SAML token from Azure Portal / Okta Administrative console.`
    }
  ];

  // Post Work Note Action
  const handlePostWorkNote = () => {
    if (!currentIncident.workNotes || !currentIncident.workNotes.trim()) {
      showToast('Please type a Work Note before posting.');
      return;
    }
    const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const newActivity = {
      id: `act-${Date.now()}`,
      timestamp,
      user: user.name || 'System Administrator',
      actionSummary: 'Added Work Note',
      workNotes: currentIncident.workNotes.trim()
    };

    const updated = {
      ...currentIncident,
      workNotes: '',
      activityHistory: [newActivity, ...currentIncident.activityHistory]
    };

    setCurrentIncident(updated);
    setIncidentsList(prev => prev.map(inc => inc.id === updated.id ? updated : inc));
    syncToSupabase(updated);
    showToast('Work Note posted & logged to activity stream!');
  };

  // Post Customer Comment Action
  const handlePostComment = () => {
    if (!currentIncident.additionalComments || !currentIncident.additionalComments.trim()) {
      showToast('Please type an Additional Comment before posting.');
      return;
    }
    const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const newActivity = {
      id: `act-${Date.now()}`,
      timestamp,
      user: user.name || 'System Administrator',
      actionSummary: 'Added Customer Visible Comment',
      comments: currentIncident.additionalComments.trim()
    };

    const updated = {
      ...currentIncident,
      additionalComments: '',
      activityHistory: [newActivity, ...currentIncident.activityHistory]
    };

    setCurrentIncident(updated);
    setIncidentsList(prev => prev.map(inc => inc.id === updated.id ? updated : inc));
    syncToSupabase(updated);
    showToast('Customer Comment posted & logged to activity stream!');
  };

  // Fetch attachments for current ticket
  const fetchAttachmentsForTicket = async (ticketIdOrNumber: string) => {
    try {
      const map = new Map<string, TicketAttachment>();

      // 1. Initialise with any attachments attached to currentIncident locally
      if (currentIncident?.attachments && Array.isArray(currentIncident.attachments)) {
        currentIncident.attachments.forEach(item => {
          if (item && item.id) map.set(item.id, item);
        });
      }

      // 2. Check local backup storage for this ticket
      const backupAtts = getAttachmentsForTicketFromStorage(ticketIdOrNumber);
      backupAtts.forEach(item => {
        if (item && item.id && !map.has(item.id)) map.set(item.id, item);
      });

      // 3. Check Supabase by ticket_id and ticket_number
      try {
        const { data } = await supabase
          .from('attachments')
          .select('*')
          .or(`ticket_id.eq.${ticketIdOrNumber},ticket_number.eq.${ticketIdOrNumber}`);
        if (data && Array.isArray(data) && data.length > 0) {
          (data as TicketAttachment[]).forEach(item => {
            if (item && item.id) {
              const existing = map.get(item.id);
              map.set(item.id, {
                ...item,
                data_url: existing?.data_url || item.data_url,
                file_url: item.file_url || existing?.file_url
              });
            }
          });
        }
      } catch (sbErr) {
        // Supabase query error ignored
      }

      const merged = Array.from(map.values());
      if (merged.length > 0) {
        setTicketAttachments(merged);
      }
    } catch (err) {
      console.warn('Attachments fetch error:', err);
    }
  };

  React.useEffect(() => {
    if (currentIncident) {
      if (currentIncident.attachments && Array.isArray(currentIncident.attachments) && currentIncident.attachments.length > 0) {
        setTicketAttachments(currentIncident.attachments);
      }
      const targetKey = currentIncident.number || currentIncident.id;
      if (targetKey) {
        fetchAttachmentsForTicket(targetKey);
      }
    }
  }, [currentIncident?.id, currentIncident?.number, currentIncident?.attachments?.length]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingAttachment(true);
    try {
      const fileExt = file.name.split('.').pop()?.toLowerCase() || 'file';
      const fileName = `${Date.now()}_${Math.random().toString(36).substring(2, 6)}.${fileExt}`;
      const filePath = `${currentIncident.id}/${fileName}`;

      // Read as Data URL for instant local offline preview and reliable image rendering
      let dataUrl = '';
      try {
        dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => resolve('');
          reader.readAsDataURL(file);
        });
      } catch (err) {
        console.warn('Error reading file as data URL:', err);
      }

      // If text/log/code file, also read text content for code viewer
      let textContent: string | undefined = undefined;
      const isText = file.type.startsWith('text/') || ['txt', 'log', 'json', 'csv', 'xml', 'md', 'js', 'ts', 'sql', 'sh', 'env', 'yml'].includes(fileExt);
      if (isText) {
        try {
          textContent = await file.text();
        } catch {
          // ignore
        }
      }

      let publicUrl = '';
      
      let { data: uploadData, error: uploadError } = await supabase.storage
        .from('ticket-attachments')
        .upload(filePath, file, { upsert: true });

      if (uploadError && (uploadError.message?.includes('bucket') || uploadError.message?.includes('not found'))) {
        try {
          await supabase.storage.createBucket('ticket-attachments', { public: true });
          const retry = await supabase.storage
            .from('ticket-attachments')
            .upload(filePath, file, { upsert: true });
          uploadData = retry.data;
          uploadError = retry.error;
        } catch {
          // Ignored if client permissions forbid bucket creation
        }
      }

      if (!uploadError && uploadData) {
        const { data: urlResult } = supabase.storage
          .from('ticket-attachments')
          .getPublicUrl(filePath);
        publicUrl = urlResult.publicUrl;
      } else {
        publicUrl = dataUrl || '';
      }

      const newAtt: TicketAttachment = {
        id: `att-${Date.now()}`,
        ticket_id: currentIncident.id,
        ticket_number: currentIncident.number,
        file_name: file.name,
        file_type: file.type || fileExt,
        file_size: file.size,
        file_url: publicUrl,
        data_url: dataUrl,
        text_content: textContent,
        uploaded_by: user.name || 'System Administrator',
        created_at: new Date().toISOString()
      };

      // Save to localStorage backup store immediately
      saveAttachmentToStorage(newAtt);

      try {
        await supabase.from('attachments').insert([newAtt]);
      } catch {
        // Safe fallback
      }

      const updatedAttachments = [newAtt, ...ticketAttachments.filter(a => a.id !== newAtt.id)];
      setTicketAttachments(updatedAttachments);

      // Persist attachments with ticket into IndexedDB
      const updatedIncident: ServiceNowIncident = {
        ...currentIncident,
        attachments: updatedAttachments
      };
      setCurrentIncident(updatedIncident);
      setIncidentsList(prev => prev.map(inc => (inc.id === updatedIncident.id || inc.number === updatedIncident.number) ? updatedIncident : inc));
      try {
        await saveTicketToIDB(updatedIncident);
      } catch (err) {
        console.warn('IDB save error for attachment:', err);
      }

      showToast(`✅ Saved attachment '${file.name}' to ticket ${currentIncident.number || ''}!`);
    } catch (err) {
      console.error('File upload error:', err);
      showToast('Error uploading attachment.');
    } finally {
      setUploadingAttachment(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleDownloadAttachment = (att: TicketAttachment) => {
    const targetUrl = att.data_url || att.file_url;
    if (!targetUrl) {
      showToast('⚠️ No download source available for this file.');
      return;
    }

    try {
      const a = document.createElement('a');
      a.href = targetUrl;
      a.download = att.file_name || 'attachment';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast(`📥 Saved / downloaded '${att.file_name}'.`);
    } catch (err) {
      console.warn('Direct download error, opening in new tab:', err);
      window.open(targetUrl, '_blank');
    }
  };

  const handleDeleteAttachment = async (attId: string, fileName: string) => {
    try {
      try {
        await supabase.from('attachments').delete().eq('id', attId);
      } catch {}
      const filtered = ticketAttachments.filter(a => a.id !== attId);
      setTicketAttachments(filtered);
      
      const updatedIncident: ServiceNowIncident = {
        ...currentIncident,
        attachments: filtered
      };
      setCurrentIncident(updatedIncident);
      setIncidentsList(prev => prev.map(inc => (inc.id === updatedIncident.id || inc.number === updatedIncident.number) ? updatedIncident : inc));
      try {
        await saveTicketToIDB(updatedIncident);
      } catch (err) {
        console.warn('IDB save error on delete attachment:', err);
      }

      if (viewingAttachment?.id === attId) {
        setViewingAttachment(null);
      }
      showToast(`Removed attachment '${fileName}'.`);
    } catch (err) {
      setTicketAttachments(prev => prev.filter(a => a.id !== attId));
    }
  };


  // Load from Supabase on mount
  React.useEffect(() => {
    const fetchIncidentsFromSupabase = async () => {
      try {
        const isEmployeeOrAdmin = user.role === 'Service Desk Agent' || user.role === 'IT Administrator' || user.role === 'Manager' || user.role === 'Admin';
        
        let query = supabase.from('incidents').select('*');
        
        if (!isEmployeeOrAdmin && user.id) {
          query = query.or(`created_by_user_id.eq.${user.id},opened_by.ilike.${user.name},caller.ilike.${user.name}`);
        }

        const { data, error } = await query;
        if (!error && data && data.length > 0) {
          setSupabaseConnected(true);
          const formatted: ServiceNowIncident[] = data.map((item: any) => normalizeIncidentData(item, user));
          setIncidentsList(prev => {
            const map = new Map<string, ServiceNowIncident>();
            prev.forEach(item => map.set(item.id || item.number, item));
            formatted.forEach(item => map.set(item.id || item.number, item));
            return Array.from(map.values());
          });
        }
      } catch (err) {
        console.warn('Supabase fetch failed:', err);
      }
    };

    fetchIncidentsFromSupabase();
  }, [user.id, user.name, user.role]);

  // Load local tickets from IndexedDB on mount and sync events
  React.useEffect(() => {
    const loadIndexedDBIncidents = async () => {
      try {
        const idbTickets = await getAllTicketsFromIDB();
        if (idbTickets && idbTickets.length > 0) {
          const normList = idbTickets.map(item => normalizeIncidentData(item, user));
          setIncidentsList(deduplicateTicketsList(normList));
        }
      } catch (err) {
        console.warn('Error loading tickets from IndexedDB:', err);
      }
    };
    loadIndexedDBIncidents();

    if (typeof window !== 'undefined') {
      window.addEventListener('servicenow_tickets_updated', loadIndexedDBIncidents);
      return () => {
        window.removeEventListener('servicenow_tickets_updated', loadIndexedDBIncidents);
      };
    }
  }, [user]);

  const syncToSupabase = async (inc: ServiceNowIncident) => {
    setSupabaseSyncing(true);
    try {
      // Save locally to IndexedDB store
      await saveTicketToIDB(inc);

      const payload = {
        id: inc.id,
        number: inc.number,
        created_by_user_id: user.id || null,
        created_by_employee_id: inc.callerEmployeeId || user.employeeId || null,
        caller: inc.caller,
        caller_employee_id: inc.callerEmployeeId || null,
        alt_contact_number: inc.altContactNumber || null,
        location: inc.location || '',
        category: inc.category,
        subcategory: inc.subcategory,
        cmdb_ci: inc.cmdbCi,
        impact: inc.impact,
        urgency: inc.urgency,
        priority: inc.priority,
        short_description: inc.shortDescription,
        description: inc.description || '',
        opened_at: inc.openedAt,
        opened_by: inc.openedBy,
        contact_type: inc.contactType,
        state: inc.state,
        assignment_group: inc.assignmentGroup,
        assigned_to: inc.assignedTo,
        watch_list: inc.watchList || [],
        work_notes_list: inc.workNotesList || [],
        additional_comments: inc.additionalComments || '',
        work_notes: inc.workNotes || '',
        activity_history: inc.activityHistory || [],
        work_location: inc.workLocation || 'Office',
        issue_type: inc.issueType || 'New Issue',
        previous_incident_number: inc.previousIncidentNumber || null,
        on_hold_reason: inc.onHoldReason || null,
        resolution_notes: inc.resolutionNotes || null,
        resolved_by: inc.resolvedBy || null,
        resolved_at: inc.resolvedAt || null,
        closed_by: inc.closedBy || null,
        closed_at: inc.closedAt || null,
        sla_target_minutes: inc.slaTargetMinutes || getSlaTargetMinutes(inc.priority),
        sla_due_at: inc.slaDueAt || null,
        sla_status: inc.slaStatus || 'Within SLA',
        is_escalated: !!inc.isEscalated,
        escalated_at: inc.escalatedAt || null,
        escalation_reason: inc.escalationReason || null,
        escalation_level: inc.escalationLevel || null,
        updated_at: new Date().toISOString()
      };

      const { error } = await supabase.from('incidents').upsert([payload]);
      if (!error) {
        setSupabaseConnected(true);
      }
    } catch (err) {
      console.warn('Supabase sync error:', err);
    } finally {
      setSupabaseSyncing(false);
    }
  };

  // Periodic SLA Audit and Auto-Closure
  React.useEffect(() => {
    if (!currentIncident) return;

    const slaInfo = computeSlaInfo(
      currentIncident.openedAt,
      currentIncident.priority,
      currentIncident.state,
      currentIncident.resolvedAt,
      currentIncident.closedAt
    );

    // Auto-escalate if SLA is breached and ticket is open/in progress/on hold
    if (slaInfo.isBreached && currentIncident.state !== 'Resolved' && currentIncident.state !== 'Closed' && !currentIncident.isEscalated) {
      const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
      const autoEscalatedInc: ServiceNowIncident = {
        ...currentIncident,
        state: 'Escalated',
        slaStatus: 'Breached',
        isEscalated: true,
        escalatedAt: timestamp,
        escalationReason: 'Automated SLA Breach Escalation (Target Resolution Time Exceeded)',
        escalationLevel: 'Level 1 - Lead Engineer',
        activityHistory: [
          {
            id: `act-${Date.now()}`,
            timestamp,
            user: 'System Automation',
            actionSummary: 'SLA Breached: Ticket Escalated Automatically',
            workNotes: `Incident passed target resolution SLA window of ${slaInfo.slaTargetMinutes} minutes.`
          },
          ...(currentIncident.activityHistory || [])
        ]
      };
      setCurrentIncident(autoEscalatedInc);
      setIncidentsList(prev => prev.map(inc => inc.id === autoEscalatedInc.id ? autoEscalatedInc : inc));
      syncToSupabase(autoEscalatedInc);
      showToast(`⚠️ SLA Breached: Incident ${autoEscalatedInc.number} automatically marked for escalation.`);
    }

    // Auto-close if ticket has been resolved for over 7 days
    if (currentIncident.state === 'Resolved' && currentIncident.resolvedAt) {
      const ageMs = Date.now() - new Date(currentIncident.resolvedAt).getTime();
      if (ageMs > 7 * 24 * 60 * 60 * 1000) {
        const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
        const autoClosedInc: ServiceNowIncident = {
          ...currentIncident,
          state: 'Closed',
          closedBy: 'System Automation',
          closedAt: timestamp,
          activityHistory: [
            {
              id: `act-${Date.now()}`,
              timestamp,
              user: 'System Automation',
              actionSummary: 'Automatically Closed Incident (7 Days Post Resolution)',
              comments: 'Incident was resolved over 7 days ago without reopening.'
            },
            ...(currentIncident.activityHistory || [])
          ]
        };
        setCurrentIncident(autoClosedInc);
        setIncidentsList(prev => prev.map(inc => inc.id === autoClosedInc.id ? autoClosedInc : inc));
        syncToSupabase(autoClosedInc);
        showToast(`🔒 Incident ${autoClosedInc.number} automatically closed (7 days post resolution).`);
      }
    }
  }, [currentIncident.id, currentIncident.state, currentIncident.priority]);

  // Additional forms state (Dynamic and resettable for Change, Problem, and Request)
  const [requestItem, setRequestItem] = useState('');
  const [requestQty, setRequestQty] = useState(1);
  const [requestJustification, setRequestJustification] = useState('');
  const [requestNumber, setRequestNumber] = useState<string>(() => {
    if (initialIncidentData && initialIncidentData.category === 'Request' && initialIncidentData.number) {
      return initialIncidentData.number;
    }
    return getNextSequentialNumberSync('REQ');
  });

  const [changeType, setChangeType] = useState('Normal Change');
  const [riskLevel, setRiskLevel] = useState('2 - High Risk');
  const [changeDesc, setChangeDesc] = useState('');
  const [changeNumber, setChangeNumber] = useState<string>(() => {
    if (initialIncidentData && initialIncidentData.category === 'Change Management' && initialIncidentData.number) {
      return initialIncidentData.number;
    }
    return getNextSequentialNumberSync('CHG');
  });

  const [problemCategory, setProblemCategory] = useState('Recurring Infrastructure Outage');
  const [knownErrorStatus, setKnownErrorStatus] = useState('RCA In Progress');
  const [rcaSummary, setRcaSummary] = useState('');
  const [problemNumber, setProblemNumber] = useState<string>(() => {
    if (initialIncidentData && initialIncidentData.category === 'Problem Management' && initialIncidentData.number) {
      return initialIncidentData.number;
    }
    return getNextSequentialNumberSync('PRB');
  });

  const handleResetIncidentNumber = (toFirst: boolean = false) => {
    let nextNum: string;
    if (toFirst) {
      resetSequenceCounter('INC', 1);
      nextNum = 'INC0000001';
    } else {
      nextNum = getNextSequentialIncidentNumberSync();
    }
    setCurrentIncident(prev => ({
      ...prev,
      number: nextNum
    }));
    showToast(`🔄 Incident Number reset to ${nextNum}`);
  };

  const handleResetChangeNumber = (toFirst: boolean = false) => {
    let nextNum: string;
    if (toFirst) {
      resetSequenceCounter('CHG', 1);
      nextNum = 'CHG0000001';
    } else {
      nextNum = getNextSequentialNumberSync('CHG');
    }
    setChangeNumber(nextNum);
    showToast(`🔄 Change Request Number reset to ${nextNum}`);
  };

  const handleResetProblemNumber = (toFirst: boolean = false) => {
    let nextNum: string;
    if (toFirst) {
      resetSequenceCounter('PRB', 1);
      nextNum = 'PRB0000001';
    } else {
      nextNum = getNextSequentialNumberSync('PRB');
    }
    setProblemNumber(nextNum);
    showToast(`🔄 Problem Ticket Number reset to ${nextNum}`);
  };

  const handleResetFormFresh = () => {
    if (ticketCategory === 'Change Management') {
      const freshNum = 'CHG0000001';
      resetSequenceCounter('CHG', 1);
      setChangeNumber(freshNum);
      setChangeDesc('');
      setChangeType('Normal Change');
      setRiskLevel('2 - Moderate Risk');
      showToast(`✨ Change Request form and number reset fresh to ${freshNum}`);
      return;
    }

    if (ticketCategory === 'Problem Management') {
      const freshNum = 'PRB0000001';
      resetSequenceCounter('PRB', 1);
      setProblemNumber(freshNum);
      setRcaSummary('');
      setProblemCategory('Recurring Infrastructure Outage');
      setKnownErrorStatus('RCA In Progress');
      showToast(`✨ Problem ticket form and number reset fresh to ${freshNum}`);
      return;
    }

    // Incident Reset
    const nowMs = Date.now();
    const createdAtISO = new Date(nowMs).toISOString();
    const formattedTimestamp = createdAtISO.replace('T', ' ').substring(0, 19);
    resetSequenceCounter('INC', 1);
    const freshNum = 'INC0000001';
    
    const defaultImpact = '3 - Medium';
    const defaultUrgency = '3 - Medium';
    const defaultPriority = calculatePriorityFromImpactAndUrgency(defaultImpact, defaultUrgency);
    const durationHours = getSlaDurationHours(defaultPriority);
    const durationStr = getSlaDurationString(defaultPriority);
    const targetMs = nowMs + durationHours * 60 * 60 * 1000;
    const targetISO = new Date(targetMs).toISOString();

    const freshIncident: ServiceNowIncident = {
      id: `draft-${nowMs}`,
      number: freshNum,
      caller: user?.name || 'Jashmi KS',
      callerEmployeeId: user?.employeeId || 'EMP-668',
      altContactNumber: user?.phone || '+1 555-0668',
      location: 'Grand Rapids HQ',
      category: 'Hardware',
      subcategory: '-- None --',
      cmdbCi: '',
      impact: defaultImpact,
      urgency: defaultUrgency,
      priority: defaultPriority,
      shortDescription: '',
      description: '',
      openedAt: formattedTimestamp,
      openedBy: user?.name || 'Jashmi KS',
      contactType: 'Self-service',
      state: 'Open',
      assignmentGroup: 'Service Desk L2',
      assignedTo: '',
      watchList: [],
      workNotesList: [],
      additionalComments: '',
      workNotes: '',
      activityHistory: [],
      workLocation: 'Office',
      issueType: 'New Issue',
      previousIncidentNumber: '',
      onHoldReason: '',
      resolutionNotes: '',
      resolvedBy: '',
      resolvedAt: '',
      closedBy: '',
      closedAt: '',
      slaDuration: durationStr,
      slaStartAt: createdAtISO,
      slaTargetAt: targetISO,
      slaTargetMinutes: durationHours * 60,
      slaDueAt: targetISO.replace('T', ' ').substring(0, 19),
      slaStatus: 'Within SLA',
      isEscalated: false,
      escalatedAt: '',
      escalationReason: '',
      escalationLevel: 'Level 1 - Lead Engineer',
      createdAt: createdAtISO,
      updatedAt: createdAtISO
    };

    setCurrentIncident(freshIncident);
    setCustomCategory('');
    setCustomSubcategory('');
    showToast(`✨ Incident form and number reset fresh to ${freshNum}`);
  };

  const showToast = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3500);
  };

  const handleInputChange = (field: keyof ServiceNowIncident, value: any) => {
    setCurrentIncident(prev => {
      const updated = { ...prev, [field]: value };
      
      // Priority and SLA on Impact, Urgency or Priority change
      if (field === 'priority') {
        const newPriority = value as ServiceNowIncident['priority'];
        const oldPriority = prev.priority;
        updated.priority = newPriority;

        const durationHours = getSlaDurationHours(newPriority);
        const durationStr = getSlaDurationString(newPriority);
        const startISO = updated.slaStartAt || updated.createdAt || updated.openedAt || new Date().toISOString();
        const startMs = new Date(startISO).getTime();
        const validStartMs = isNaN(startMs) ? Date.now() : startMs;
        const newTargetMs = validStartMs + durationHours * 60 * 60 * 1000;
        const newTargetISO = new Date(newTargetMs).toISOString();

        updated.slaDuration = durationStr;
        updated.slaStartAt = new Date(validStartMs).toISOString();
        updated.slaTargetAt = newTargetISO;
        updated.slaTargetMinutes = durationHours * 60;
        updated.slaDueAt = newTargetISO.replace('T', ' ').substring(0, 19);

        const liveSla = calculateIncidentSla(updated);
        updated.slaStatus = liveSla.slaStatus;

        if (oldPriority !== newPriority) {
          const timestampStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
          const prioActivity = {
            id: `act-prio-${Date.now()}`,
            timestamp: timestampStr,
            user: user.name || 'System User',
            actionSummary: 'Priority Changed Manually',
            comments: `Priority manually set from ${oldPriority} to ${newPriority}. SLA Target set to ${durationStr}.`
          };
          updated.activityHistory = [prioActivity, ...(updated.activityHistory || [])];
          updated.updatedAt = new Date().toISOString();

          showToast(`Priority manually set to ${newPriority}. SLA updated to ${durationStr}.`);
        }
      }

      // Update Priority and SLA on Impact or Urgency change
      if (field === 'impact' || field === 'urgency') {
        const imp = field === 'impact' ? value : updated.impact;
        const urg = field === 'urgency' ? value : updated.urgency;
        const oldPriority = prev.priority;
        const newPriority = calculatePriorityFromImpactAndUrgency(imp, urg);
        updated.priority = newPriority;

        const durationHours = getSlaDurationHours(newPriority);
        const durationStr = getSlaDurationString(newPriority);
        const startISO = updated.slaStartAt || updated.createdAt || updated.openedAt || new Date().toISOString();
        const startMs = new Date(startISO).getTime();
        const validStartMs = isNaN(startMs) ? Date.now() : startMs;
        const newTargetMs = validStartMs + durationHours * 60 * 60 * 1000;
        const newTargetISO = new Date(newTargetMs).toISOString();

        updated.slaDuration = durationStr;
        updated.slaStartAt = new Date(validStartMs).toISOString();
        updated.slaTargetAt = newTargetISO;
        updated.slaTargetMinutes = durationHours * 60;
        updated.slaDueAt = newTargetISO.replace('T', ' ').substring(0, 19);

        const liveSla = calculateIncidentSla(updated);
        updated.slaStatus = liveSla.slaStatus;

        if (oldPriority !== newPriority) {
          const timestampStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
          const prioActivity = {
            id: `act-prio-${Date.now()}`,
            timestamp: timestampStr,
            user: user.name || 'System User',
            actionSummary: 'Priority & SLA Calculated',
            comments: `Priority calculated from ${oldPriority} to ${newPriority} based on Impact & Urgency. SLA Target set to ${durationStr} (${new Date(newTargetMs).toLocaleTimeString()}).`
          };
          updated.activityHistory = [prioActivity, ...(updated.activityHistory || [])];
          updated.updatedAt = new Date().toISOString();

          showToast(`Priority calculated as ${newPriority}. SLA updated to ${durationStr}.`);
        }
      }

      // State transition validations
      if (field === 'state') {
        const targetState = value as ServiceNowIncident['state'];

        if (prev.state === 'Closed' && targetState !== 'Closed') {
          showToast('❌ Closed incidents are locked and cannot be reopened.');
          return prev;
        }

        if (prev.state === 'Resolved' && (targetState === 'Open' || targetState === 'In Progress')) {
          const check = checkReopenEligibility(prev.resolvedAt);
          if (!check.allowed) {
            showToast(`❌ ${check.reason}`);
            return prev;
          }
        }

        if (targetState === 'On Hold' && !updated.onHoldReason?.trim()) {
          showToast('⚠️ State "On Hold" requires a mandatory On Hold Reason.');
        }

        if (targetState === 'Escalated') {
          updated.isEscalated = true;
          if (!updated.escalationLevel) {
            updated.escalationLevel = 'Level 1 - Lead Engineer';
          }
        }

        if (targetState === 'Resolved') {
          const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
          updated.resolvedAt = updated.resolvedAt || timestamp;
          updated.resolvedBy = updated.resolvedBy || user.name || 'Service Desk Agent';
          if (!updated.resolutionNotes?.trim()) {
            showToast('⚠️ State "Resolved" requires mandatory Resolution Notes.');
          }
        }

        if (targetState === 'Closed') {
          const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
          updated.closedAt = updated.closedAt || timestamp;
          updated.closedBy = updated.closedBy || user.name || 'System Administrator';
        }
      }

      if (updated.id && !updated.id.startsWith('draft-')) {
        saveTicketToIDB(updated);
        setIncidentsList(prev => prev.map(inc => inc.id === updated.id || inc.number === updated.number ? updated : inc));
      }

      return updated;
    });
  };

  const handleUpdate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
    
    if (ticketCategory === 'Incident') {
      if (currentIncident.state === 'On Hold' && !currentIncident.onHoldReason?.trim()) {
        showToast('❌ Mandatory field missing: "On Hold" state requires an On Hold Reason.');
        return;
      }

      if (currentIncident.state === 'Resolved' && !currentIncident.resolutionNotes?.trim()) {
        showToast('❌ Mandatory field missing: "Resolved" state requires Resolution Notes.');
        return;
      }

      let finalState = currentIncident.state || 'Open';
      let closedBy = currentIncident.closedBy;
      let closedAt = currentIncident.closedAt;

      if (finalState === 'Resolved' && currentIncident.resolvedAt) {
        const ageMs = Date.now() - new Date(currentIncident.resolvedAt).getTime();
        if (ageMs > 7 * 24 * 60 * 60 * 1000) {
          finalState = 'Closed';
          closedAt = timestamp;
          closedBy = 'System Automation';
          showToast('ℹ️ Ticket resolved over 7 days ago — automatically set to Closed.');
        }
      }

      const slaInfo = computeSlaInfo(
        currentIncident.openedAt || timestamp,
        currentIncident.priority,
        finalState,
        currentIncident.resolvedAt,
        closedAt
      );

      let isEscalated = currentIncident.isEscalated || false;
      let escalatedAt = currentIncident.escalatedAt || '';
      let escalationReason = currentIncident.escalationReason || '';
      let escalationLevel = currentIncident.escalationLevel || '';

      if (slaInfo.isBreached && finalState !== 'Resolved' && finalState !== 'Closed' && !isEscalated) {
        isEscalated = true;
        finalState = 'Escalated';
        escalatedAt = timestamp;
        escalationReason = 'Automated SLA Breach Escalation (Target Resolution Time Exceeded)';
        escalationLevel = 'Level 1 - Lead Engineer';
      }

      const isNewDraft = !currentIncident.id || currentIncident.id.startsWith('draft-');
      const stableId = !isNewDraft
        ? currentIncident.id
        : `inc-${currentIncident.number.toLowerCase()}`;

      const newActivity: ServiceNowIncident['activityHistory'][0] = {
        id: `act-${Date.now()}`,
        timestamp,
        user: user.name || 'System Administrator',
        actionSummary: isNewDraft
          ? `Created & Saved Incident (${currentIncident.number})`
          : `Updated Incident (State: ${finalState}, Priority: ${currentIncident.priority})`,
        comments: currentIncident.additionalComments || currentIncident.shortDescription || undefined,
        workNotes: currentIncident.workNotes || undefined
      };

      const updated: ServiceNowIncident = {
        ...currentIncident,
        id: stableId,
        state: finalState,
        openedBy: currentIncident.openedBy || user.name || 'Jashmi KS',
        caller: currentIncident.caller || user.name || 'Jashmi KS',
        callerEmployeeId: currentIncident.callerEmployeeId || user.employeeId || 'EMP-668',
        attachments: (ticketAttachments && ticketAttachments.length > 0) ? ticketAttachments : (currentIncident.attachments || []),
        closedBy,
        closedAt,
        slaTargetMinutes: slaInfo.slaTargetMinutes,
        slaDueAt: slaInfo.slaDueAt,
        slaStatus: slaInfo.status,
        isEscalated,
        escalatedAt,
        escalationReason,
        escalationLevel,
        additionalComments: '',
        workNotes: '',
        activityHistory: [newActivity, ...(currentIncident.activityHistory || [])],
        updatedAt: new Date().toISOString()
      };

      setCurrentIncident(updated);
      setIncidentsList(prev => {
        const exists = prev.some(inc => inc.id === updated.id || inc.number === updated.number);
        return exists ? prev.map(inc => (inc.id === updated.id || inc.number === updated.number) ? updated : inc) : [updated, ...prev];
      });

      await saveTicketToIDB(updated);
      syncToSupabase(updated);
      showToast(`✅ Incident ${updated.number} updated successfully.`);
    } else if (ticketCategory === 'Request') {
      const nextReqNum = currentIncident.category === 'Request' && currentIncident.number 
        ? currentIncident.number 
        : getNextSequentialNumberSync('REQ', incidentsList);
      const reqTicket: ServiceNowIncident = {
        id: currentIncident.id && !currentIncident.id.startsWith('draft-') ? currentIncident.id : `req-${Date.now()}`,
        number: nextReqNum,
        caller: currentIncident.caller || user?.name || 'Jashmi KS',
        callerEmployeeId: currentIncident.callerEmployeeId || user?.employeeId || 'EMP-668',
        location: currentIncident.location || 'Grand Rapids HQ',
        category: 'Request',
        subcategory: 'Software License',
        cmdbCi: 'Service-Catalog',
        impact: '3 - Medium',
        urgency: '3 - Medium',
        priority: '3 - Medium',
        shortDescription: `${requestItem} (Qty: ${requestQty})`,
        description: requestJustification || 'Service Request',
        openedAt: timestamp,
        openedBy: user?.name || 'Jashmi KS',
        contactType: 'Self-service',
        state: 'Open',
        assignmentGroup: 'IT Procurement',
        assignedTo: 'Unassigned',
        watchList: [],
        workNotesList: [],
        additionalComments: '',
        workNotes: `Justification: ${requestJustification}`,
        activityHistory: [
          {
            id: `act-${Date.now()}`,
            timestamp,
            user: user?.name || 'Jashmi KS',
            actionSummary: `Updated / Submitted Service Request ${nextReqNum}`
          },
          ...(currentIncident.activityHistory || [])
        ],
        requestItem,
        requestQty,
        requestJustification,
        updatedAt: new Date().toISOString()
      };
      await saveTicketToIDB(reqTicket);
      setIncidentsList(prev => {
        const exists = prev.some(t => t.id === reqTicket.id || t.number === reqTicket.number);
        return exists ? prev.map(t => (t.id === reqTicket.id || t.number === reqTicket.number) ? reqTicket : t) : [reqTicket, ...prev];
      });
      setCurrentIncident(reqTicket);
      showToast(`✅ Service Request ${nextReqNum} updated & saved!`);
    } else if (ticketCategory === 'Change Management') {
      const nextChgNum = currentIncident.category === 'Change Management' && currentIncident.number 
        ? currentIncident.number 
        : getNextSequentialNumberSync('CHG', incidentsList);
      const chgTicket: ServiceNowIncident = {
        id: currentIncident.id && !currentIncident.id.startsWith('draft-') ? currentIncident.id : `chg-${Date.now()}`,
        number: nextChgNum,
        caller: currentIncident.caller || user?.name || 'Jashmi KS',
        callerEmployeeId: currentIncident.callerEmployeeId || user?.employeeId || 'EMP-668',
        location: currentIncident.location || 'Grand Rapids HQ',
        category: 'Change Management',
        subcategory: changeType,
        cmdbCi: 'GW-ROUTER-NORTH-01',
        impact: '2 - High',
        urgency: '2 - High',
        priority: '2 - High',
        shortDescription: changeDesc || 'Infrastructure Change Request',
        description: `Maintenance Plan: ${changeDesc}`,
        openedAt: timestamp,
        openedBy: user?.name || 'Jashmi KS',
        contactType: 'Phone',
        state: 'Open',
        assignmentGroup: 'CAB Approval',
        assignedTo: 'Unassigned',
        watchList: [],
        workNotesList: [],
        additionalComments: '',
        workNotes: `Risk: ${riskLevel} | Type: ${changeType}`,
        activityHistory: [
          {
            id: `act-${Date.now()}`,
            timestamp,
            user: user?.name || 'Jashmi KS',
            actionSummary: `Updated / Submitted Change Request ${nextChgNum}`
          },
          ...(currentIncident.activityHistory || [])
        ],
        changeType,
        riskLevel,
        updatedAt: new Date().toISOString()
      };
      await saveTicketToIDB(chgTicket);
      setIncidentsList(prev => {
        const exists = prev.some(t => t.id === chgTicket.id || t.number === chgTicket.number);
        return exists ? prev.map(t => (t.id === chgTicket.id || t.number === chgTicket.number) ? chgTicket : t) : [chgTicket, ...prev];
      });
      setCurrentIncident(chgTicket);
      showToast(`✅ Change Request ${nextChgNum} updated & saved!`);
    } else if (ticketCategory === 'Problem Management') {
      const nextPrbNum = currentIncident.category === 'Problem Management' && currentIncident.number 
        ? currentIncident.number 
        : getNextSequentialNumberSync('PRB', incidentsList);
      const prbTicket: ServiceNowIncident = {
        id: currentIncident.id && !currentIncident.id.startsWith('draft-') ? currentIncident.id : `prb-${Date.now()}`,
        number: nextPrbNum,
        caller: currentIncident.caller || user?.name || 'Jashmi KS',
        callerEmployeeId: currentIncident.callerEmployeeId || user?.employeeId || 'EMP-668',
        location: currentIncident.location || 'Grand Rapids HQ',
        category: 'Problem Management',
        subcategory: problemCategory,
        cmdbCi: 'PRD-CLUSTER-01',
        impact: '1 - Extensive / Widespread',
        urgency: '1 - Critical',
        priority: '1 - Critical',
        shortDescription: rcaSummary || 'Recurring Outage Problem Record',
        description: `Root Cause: ${rcaSummary}`,
        openedAt: timestamp,
        openedBy: user?.name || 'Jashmi KS',
        contactType: 'Monitoring System',
        state: 'Open',
        assignmentGroup: 'Problem Investigation Board',
        assignedTo: 'Alex Mercer',
        watchList: [],
        workNotesList: [],
        additionalComments: '',
        workNotes: `Status: ${knownErrorStatus} | Category: ${problemCategory}`,
        activityHistory: [
          {
            id: `act-${Date.now()}`,
            timestamp,
            user: user?.name || 'Jashmi KS',
            actionSummary: `Updated / Logged Problem Ticket ${nextPrbNum}`
          },
          ...(currentIncident.activityHistory || [])
        ],
        problemCategory,
        knownErrorStatus,
        rcaSummary,
        updatedAt: new Date().toISOString()
      };
      await saveTicketToIDB(prbTicket);
      setIncidentsList(prev => {
        const exists = prev.some(t => t.id === prbTicket.id || t.number === prbTicket.number);
        return exists ? prev.map(t => (t.id === prbTicket.id || t.number === prbTicket.number) ? prbTicket : t) : [prbTicket, ...prev];
      });
      setCurrentIncident(prbTicket);
      showToast(`✅ Problem Ticket ${nextPrbNum} updated & saved!`);
    }
  };

  const handleResolve = async () => {
    if (!currentIncident.resolutionNotes?.trim()) {
      showToast('❌ Resolution Notes are mandatory before marking as Resolved.');
      return;
    }

    const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const stableId = !currentIncident.id || currentIncident.id.startsWith('draft-')
      ? `inc-${currentIncident.number.toLowerCase()}`
      : currentIncident.id;
    const resolvedInc: ServiceNowIncident = {
      ...currentIncident,
      id: stableId,
      state: 'Resolved',
      resolvedBy: user.name || 'Service Desk Agent',
      resolvedAt: timestamp,
      statusChangedAt: timestamp,
      additionalComments: '',
      workNotes: '',
      activityHistory: [
        {
          id: `act-${Date.now()}`,
          timestamp,
          user: user.name || 'System Administrator',
          actionSummary: 'Incident marked as Resolved',
          comments: `Resolution Notes: ${currentIncident.resolutionNotes}`
        },
        ...(currentIncident.activityHistory || [])
      ],
      updatedAt: new Date().toISOString()
    };

    setCurrentIncident(resolvedInc);
    setIncidentsList(prev => prev.map(inc => (inc.id === resolvedInc.id || inc.number === resolvedInc.number) ? resolvedInc : inc));
    await saveTicketToIDB(resolvedInc);
    syncToSupabase(resolvedInc);
    showToast(`✅ Incident ${resolvedInc.number} resolved successfully.`);
  };

  const handleEscalateTicket = async () => {
    if (!escalationReasonInput.trim()) {
      showToast('❌ Please provide an Escalation Reason before submitting.');
      return;
    }

    const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const stableId = !currentIncident.id || currentIncident.id.startsWith('draft-')
      ? `inc-${currentIncident.number.toLowerCase()}`
      : currentIncident.id;
    const escalatedInc: ServiceNowIncident = {
      ...currentIncident,
      id: stableId,
      state: 'Escalated',
      isEscalated: true,
      escalatedAt: timestamp,
      escalationLevel: escalationLevelInput,
      escalationReason: escalationReasonInput,
      assignmentGroup: escalationGroupInput || currentIncident.assignmentGroup,
      statusChangedAt: timestamp,
      activityHistory: [
        {
          id: `act-${Date.now()}`,
          timestamp,
          user: user.name || 'IT Administrator',
          actionSummary: `Escalated Ticket to ${escalationLevelInput} (${escalationGroupInput || currentIncident.assignmentGroup}) - State updated to Escalated`,
          workNotes: `Escalation Reason: ${escalationReasonInput}`
        },
        ...(currentIncident.activityHistory || [])
      ],
      updatedAt: new Date().toISOString()
    };

    setCurrentIncident(escalatedInc);
    setIncidentsList(prev => prev.map(inc => (inc.id === escalatedInc.id || inc.number === escalatedInc.number) ? escalatedInc : inc));
    await saveTicketToIDB(escalatedInc);
    syncToSupabase(escalatedInc);
    setShowEscalationModal(false);
    setEscalationReasonInput('');
    showToast(`✅ Incident ${escalatedInc.number} escalated to ${escalationLevelInput}.`);
  };

  const handleStartWork = async () => {
    const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const stableId = !currentIncident.id || currentIncident.id.startsWith('draft-')
      ? `inc-${currentIncident.number.toLowerCase()}`
      : currentIncident.id;
    const updated: ServiceNowIncident = {
      ...currentIncident,
      id: stableId,
      state: 'In Progress',
      assignedTo: currentIncident.assignedTo && currentIncident.assignedTo !== 'Unassigned'
        ? currentIncident.assignedTo
        : (user.name || 'Jashmi KS'),
      statusChangedAt: timestamp,
      activityHistory: [
        {
          id: `act-${Date.now()}`,
          timestamp,
          user: user.name || 'Service Desk Agent',
          actionSummary: 'Started Work: State changed to In Progress'
        },
        ...(currentIncident.activityHistory || [])
      ],
      updatedAt: new Date().toISOString()
    };
    setCurrentIncident(updated);
    setIncidentsList(prev => {
      const exists = prev.some(inc => inc.id === updated.id || inc.number === updated.number);
      return exists ? prev.map(inc => (inc.id === updated.id || inc.number === updated.number) ? updated : inc) : [updated, ...prev];
    });
    await saveTicketToIDB(updated);
    syncToSupabase(updated);
    showToast(`✅ Work started on ${updated.number}. State changed to In Progress.`);
  };

  const handleResumeWork = async () => {
    const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const updated: ServiceNowIncident = {
      ...currentIncident,
      state: 'In Progress',
      statusChangedAt: timestamp,
      activityHistory: [
        {
          id: `act-${Date.now()}`,
          timestamp,
          user: user.name || 'Service Desk Agent',
          actionSummary: 'Resumed Work: State changed from On Hold to In Progress'
        },
        ...(currentIncident.activityHistory || [])
      ],
      updatedAt: new Date().toISOString()
    };
    setCurrentIncident(updated);
    setIncidentsList(prev => prev.map(inc => (inc.id === updated.id || inc.number === updated.number) ? updated : inc));
    await saveTicketToIDB(updated);
    syncToSupabase(updated);
    showToast(`✅ Work resumed on ${updated.number}. State changed to In Progress.`);
  };

  const handleConfirmResolution = async () => {
    if (!resolutionNotesInput.trim()) {
      showToast('❌ Resolution Notes are mandatory to resolve the incident.');
      return;
    }
    const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const stableId = !currentIncident.id || currentIncident.id.startsWith('draft-')
      ? `inc-${currentIncident.number.toLowerCase()}`
      : currentIncident.id;
    const resolvedInc: ServiceNowIncident = {
      ...currentIncident,
      id: stableId,
      state: 'Resolved',
      resolutionCode: resolutionCodeInput,
      resolutionNotes: resolutionNotesInput,
      resolvedBy: user.name || 'Service Desk Agent',
      resolvedAt: timestamp,
      statusChangedAt: timestamp,
      additionalComments: '',
      workNotes: '',
      activityHistory: [
        {
          id: `act-${Date.now()}`,
          timestamp,
          user: user.name || 'Service Desk Agent',
          actionSummary: `Incident Marked Resolved (${resolutionCodeInput})`,
          comments: `Resolution Notes: ${resolutionNotesInput}`
        },
        ...(currentIncident.activityHistory || [])
      ],
      updatedAt: new Date().toISOString()
    };

    setCurrentIncident(resolvedInc);
    setIncidentsList(prev => prev.map(inc => (inc.id === resolvedInc.id || inc.number === resolvedInc.number) ? resolvedInc : inc));
    await saveTicketToIDB(resolvedInc);
    syncToSupabase(resolvedInc);
    setShowResolutionModal(false);
    setResolutionNotesInput('');
    showToast(`✅ Incident ${resolvedInc.number} marked as Resolved.`);
  };

  const handleConfirmReopen = async () => {
    if (!reopenReasonInput.trim()) {
      showToast('❌ Reopen Reason is mandatory to reopen the incident.');
      return;
    }
    const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const reopenedInc: ServiceNowIncident = {
      ...currentIncident,
      state: 'In Progress',
      reopenReason: reopenReasonInput,
      reopenedBy: user.name || 'Service Desk Agent',
      reopenedAt: timestamp,
      statusChangedAt: timestamp,
      activityHistory: [
        {
          id: `act-${Date.now()}`,
          timestamp,
          user: user.name || 'Service Desk Agent',
          actionSummary: 'Incident Reopened',
          workNotes: `Reopen Reason: ${reopenReasonInput}`
        },
        ...(currentIncident.activityHistory || [])
      ],
      updatedAt: new Date().toISOString()
    };

    setCurrentIncident(reopenedInc);
    setIncidentsList(prev => prev.map(inc => (inc.id === reopenedInc.id || inc.number === reopenedInc.number) ? reopenedInc : inc));
    await saveTicketToIDB(reopenedInc);
    syncToSupabase(reopenedInc);
    setShowReopenModal(false);
    setReopenReasonInput('');
    showToast(`✅ Incident ${reopenedInc.number} reopened and set to In Progress.`);
  };

  const handleCloseIncident = async () => {
    const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const closedInc: ServiceNowIncident = {
      ...currentIncident,
      state: 'Closed',
      closedBy: user.name || 'System Administrator',
      closedAt: timestamp,
      statusChangedAt: timestamp,
      activityHistory: [
        {
          id: `act-${Date.now()}`,
          timestamp,
          user: user.name || 'System Administrator',
          actionSummary: 'Incident Formally Closed'
        },
        ...(currentIncident.activityHistory || [])
      ],
      updatedAt: new Date().toISOString()
    };

    setCurrentIncident(closedInc);
    setIncidentsList(prev => prev.map(inc => (inc.id === closedInc.id || inc.number === closedInc.number) ? closedInc : inc));
    await saveTicketToIDB(closedInc);
    syncToSupabase(closedInc);
    showToast(`✅ Incident ${closedInc.number} closed successfully.`);
  };

  const handleDelete = () => {
    setShowDeleteModal(true);
  };

  const confirmDeleteIncident = async () => {
    setIsDeleting(true);
    const targetId = currentIncident.id ? String(currentIncident.id).trim().toLowerCase() : '';
    const targetNum = currentIncident.number ? String(currentIncident.number).trim().toLowerCase() : '';
    const displayNum = currentIncident.number || currentIncident.id || 'Ticket';

    const filtered = incidentsList.filter(inc => {
      if (!inc) return false;
      const incId = inc.id ? String(inc.id).trim().toLowerCase() : '';
      const incNum = inc.number ? String(inc.number).trim().toLowerCase() : '';
      const isMatch = (targetId && incId && incId === targetId) || (targetNum && incNum && incNum === targetNum);
      return !isMatch;
    });
    setIncidentsList(filtered);

    try {
      if (currentIncident.id) {
        await deleteTicketFromIDB(String(currentIncident.id).trim());
      } else if (currentIncident.number) {
        await deleteTicketFromIDB(String(currentIncident.number).trim());
      }
      try {
        if (currentIncident.id) await supabase.from('incidents').delete().eq('id', currentIncident.id);
        else if (currentIncident.number) await supabase.from('incidents').delete().eq('number', currentIncident.number);
      } catch (err) {
        console.warn('Supabase delete error:', err);
      }
      showToast(`✅ Ticket ${displayNum} permanently deleted.`);
    } catch (err) {
      console.warn('Delete error:', err);
    } finally {
      setIsDeleting(false);
      setShowDeleteModal(false);
      if (filtered.length > 0) {
        setCurrentIncident(filtered[0]);
      } else {
        handleCreateNew();
      }
    }
  };

  const handleCreateNew = () => {
    const nextNum = getNextSequentialIncidentNumberSync(incidentsList);
    const nowMs = Date.now();
    const createdAtISO = new Date(nowMs).toISOString();
    const formattedTimestamp = createdAtISO.replace('T', ' ').substring(0, 19);

    const defaultImpact = '3 - Medium';
    const defaultUrgency = '3 - Medium';
    const defaultPriority = calculatePriorityFromImpactAndUrgency(defaultImpact, defaultUrgency);
    const durationHours = getSlaDurationHours(defaultPriority);
    const durationStr = getSlaDurationString(defaultPriority);
    const targetMs = nowMs + durationHours * 60 * 60 * 1000;
    const targetISO = new Date(targetMs).toISOString();

    const newInc: ServiceNowIncident = {
      id: `inc-${nowMs}`,
      number: nextNum,
      caller: user?.name || 'Jashmi KS',
      callerEmployeeId: user?.employeeId || 'EMP-668',
      altContactNumber: user?.phone || '+1 555-0668',
      location: 'Grand Rapids HQ',
      category: 'Software',
      subcategory: 'Applications',
      cmdbCi: '',
      impact: defaultImpact,
      urgency: defaultUrgency,
      priority: defaultPriority,
      shortDescription: '',
      description: '',
      openedAt: formattedTimestamp,
      openedBy: user?.name || 'Jashmi KS',
      contactType: 'Phone',
      state: 'Open',
      assignmentGroup: 'Service Desk L2',
      assignedTo: '',
      watchList: [],
      workNotesList: [],
      additionalComments: '',
      workNotes: '',
      activityHistory: [
        {
          id: `act-${nowMs}`,
          timestamp: formattedTimestamp,
          user: user?.name || 'Jashmi KS',
          actionSummary: 'Created Incident',
          comments: `Incident ${nextNum} created with Priority ${defaultPriority} (${durationStr} SLA).`
        }
      ],
      workLocation: 'Office',
      issueType: 'New Issue',
      previousIncidentNumber: '',
      onHoldReason: '',
      resolutionNotes: '',
      resolvedBy: '',
      resolvedAt: '',
      closedBy: '',
      closedAt: '',
      slaDuration: durationStr,
      slaStartAt: createdAtISO,
      slaTargetAt: targetISO,
      slaTargetMinutes: durationHours * 60,
      slaDueAt: targetISO.replace('T', ' ').substring(0, 19),
      slaStatus: 'Within SLA',
      isEscalated: false,
      escalatedAt: '',
      escalationReason: '',
      escalationLevel: 'Level 1 - Lead Engineer',
      createdAt: createdAtISO,
      updatedAt: createdAtISO
    };

    const draftInc: ServiceNowIncident = {
      ...newInc,
      id: `draft-${nowMs}`
    };

    setTicketAttachments([]);
    setResolutionNotesInput('');
    setEscalationReasonInput('');
    setReopenReasonInput('');
    setCustomCategory('');
    setCustomSubcategory('');
    setTicketCategory('Incident');
    setCurrentIncident(draftInc);
    showToast(`New Incident draft ${nextNum} ready.`);
  };

  const handleSubmitTicket = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (ticketCategory === 'Incident') {
      if (!currentIncident.shortDescription?.trim()) {
        showToast('❌ Mandatory field missing: Please enter a Short Description before submitting/raising the ticket.');
        return;
      }

      const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
      const newActivity: ServiceNowIncident['activityHistory'][0] = {
        id: `act-${Date.now()}`,
        timestamp,
        user: user?.name || 'Jashmi KS',
        actionSummary: `Submitted / Raised Incident Ticket (${currentIncident.number})`,
        comments: currentIncident.shortDescription
      };

      const stableId = currentIncident.id && !currentIncident.id.startsWith('draft-')
        ? currentIncident.id
        : `inc-${currentIncident.number.toLowerCase()}`;

      const submittedInc: ServiceNowIncident = {
        ...currentIncident,
        id: stableId,
        state: currentIncident.state === 'New' || !currentIncident.state ? 'Open' : currentIncident.state,
        openedBy: currentIncident.openedBy || user?.name || 'Jashmi KS',
        caller: currentIncident.caller || user?.name || 'Jashmi KS',
        callerEmployeeId: currentIncident.callerEmployeeId || user?.employeeId || 'EMP-668',
        attachments: (ticketAttachments && ticketAttachments.length > 0) ? ticketAttachments : (currentIncident.attachments || []),
        activityHistory: [newActivity, ...(currentIncident.activityHistory || [])]
      };

      setCurrentIncident(submittedInc);
      setIncidentsList(prev => {
        const exists = prev.some(inc => inc.id === submittedInc.id || inc.number === submittedInc.number);
        return exists ? prev.map(inc => (inc.id === submittedInc.id || inc.number === submittedInc.number) ? submittedInc : inc) : [submittedInc, ...prev];
      });
      await saveTicketToIDB(submittedInc);
      syncToSupabase(submittedInc);
      showToast(`✅ Ticket ${submittedInc.number} raised and submitted successfully!`);
    } else {
      await handleUpdate();
    }
  };

  if (ticketCategory === 'Request') {
    return (
      <ServiceNowRequestWorkflow
        user={user}
        initialData={initialIncidentData || currentIncident}
        showToast={showToast}
        incidentsList={incidentsList}
        setIncidentsList={setIncidentsList}
        onBackToPortal={onBackToPortal}
      />
    );
  }

  if (ticketCategory === 'Problem Management') {
    return (
      <ServiceNowProblemWorkflow
        user={user}
        initialData={
          initialIncidentData && getTicketModuleCategory(initialIncidentData) === 'Problem Management'
            ? initialIncidentData
            : null
        }
        showToast={showToast}
        incidentsList={incidentsList}
        setIncidentsList={setIncidentsList}
        onBackToPortal={onBackToPortal}
        onSwitchCategory={(cat) => setTicketCategory(cat as TicketCategory)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-800 font-sans text-[12px] flex flex-col selection:bg-emerald-100 selection:text-emerald-900">
      
      {/* Toast Notification */}
      {notification && (
        <div className="fixed top-3 right-4 z-50 bg-slate-900 text-white px-4 py-2 rounded-lg shadow-lg text-xs font-semibold flex items-center gap-2 animate-in fade-in">
          <Sparkles className="w-4 h-4 text-emerald-400" />
          <span>{notification}</span>
        </div>
      )}

      {/* 1. TOP SERVICENOW HEADER BAR */}
      <header className="bg-white text-slate-800 border-b border-slate-200/80 px-4 py-2 flex flex-wrap items-center justify-between gap-2 shadow-2xs select-none">
        
        {/* Left Controls & Title */}
        <div className="flex items-center gap-2">
          <button 
            onClick={() => setShowIncidentListDrawer(!showIncidentListDrawer)}
            className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors text-slate-700 cursor-pointer"
            title="Toggle Menu / Queue"
          >
            <Menu className="w-4 h-4" />
          </button>

          {onBackToPortal && (
            <button
              onClick={onBackToPortal}
              className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors text-slate-700 cursor-pointer"
              title="Back to Portal"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}

          <div className="flex items-center gap-1.5 font-bold text-sm text-slate-900 ml-1">
            <span className="w-2 h-2 rounded-full bg-[#22995B]"></span>
            <span>
              {ticketCategory === 'Incident' && `Incident - ${currentIncident.number}`}
              {ticketCategory === 'Request' && `Service Request - ${requestNumber}`}
              {ticketCategory === 'Change Management' && `Change - ${changeNumber}`}
              {ticketCategory === 'Problem Management' && `Problem - ${problemNumber}`}
            </span>
            {ticketCategory === 'Incident' && (
              <span className={`px-2 py-0.5 font-bold text-[10px] rounded-full flex items-center gap-1 ml-1 ${
                (currentIncident.state === 'Escalated' || currentIncident.isEscalated) && currentIncident.state !== 'Resolved' && currentIncident.state !== 'Closed'
                  ? 'bg-amber-500 text-white shadow-2xs'
                  : currentIncident.state === 'In Progress'
                  ? 'bg-indigo-100 text-indigo-900 border border-indigo-300'
                  : currentIncident.state === 'On Hold'
                  ? 'bg-purple-100 text-purple-900 border border-purple-300'
                  : currentIncident.state === 'Resolved'
                  ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                  : currentIncident.state === 'Closed'
                  ? 'bg-slate-200 text-slate-800 border border-slate-300'
                  : 'bg-blue-100 text-blue-900 border border-blue-300'
              }`}>
                {(currentIncident.state === 'Escalated' || currentIncident.isEscalated) && currentIncident.state !== 'Resolved' && currentIncident.state !== 'Closed' ? (
                  <>
                    <ShieldAlert className="w-3 h-3 text-white" />
                    <span>ESCALATED</span>
                  </>
                ) : (
                  <span>{currentIncident.state || 'Open'}</span>
                )}
              </span>
            )}
            <button className="p-0.5 text-slate-400 hover:text-slate-800 cursor-pointer">
              <Pin className="w-3.5 h-3.5 rotate-45" />
            </button>
          </div>
        </div>

        {/* Right Action Icons & Primary Buttons */}
        <div className="flex items-center gap-1.5">
          {/* Action Icons */}
          <div className="hidden sm:flex items-center gap-1 pr-2 border-r border-[#B8C0CC]">
            {/* SLA Icon Button */}
            <div className="relative">
              <button 
                type="button"
                onClick={() => setShowSlaPopover(!showSlaPopover)}
                className={`p-1.5 rounded transition-all cursor-pointer relative flex items-center gap-1 ${
                  showSlaPopover 
                    ? 'bg-slate-800 text-white shadow-xs ring-1 ring-slate-400' 
                    : 'text-slate-700 hover:text-slate-900 hover:bg-[#C0C7D2]'
                }`} 
                title="SLA"
              >
                <Clock className="w-3.5 h-3.5 text-slate-700" />
                <span className="font-mono text-[10px] font-bold">SLA</span>
              </button>

              {/* DROPDOWN POPOVER DISPLAYED UNDER THE SLA ICON */}
              {showSlaPopover && (
                <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white border border-slate-300 rounded-lg shadow-xl z-50 p-3 space-y-2.5 text-slate-800 animate-in fade-in slide-in-from-top-2">
                  {(() => {
                    const slaInfo = computeSlaInfo(
                      currentIncident.openedAt,
                      currentIncident.priority,
                      currentIncident.state,
                      currentIncident.resolvedAt,
                      currentIncident.closedAt
                    );

                    return (
                      <>
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <div className="flex items-center gap-1.5">
                            <Clock className="w-4 h-4 text-slate-700" />
                            <span className="font-bold text-slate-800 text-[12px]">SLA</span>
                          </div>
                          <button 
                            type="button" 
                            onClick={() => setShowSlaPopover(false)} 
                            className="text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-700 font-mono text-[10px] rounded border border-slate-200">
                            Target: {slaInfo.targetLabel} ({slaInfo.slaTargetMinutes}m)
                          </span>

                          <div className="flex items-center gap-1.5">
                            {slaInfo.status === 'Within SLA' && (
                              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-[10px] rounded flex items-center gap-1">
                                <CheckCircle className="w-3 h-3 text-emerald-600" />
                                <span>On Track</span>
                              </span>
                            )}
                            {slaInfo.status === 'Approaching SLA' && (
                              <span className="px-2 py-0.5 bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[10px] rounded flex items-center gap-1 animate-pulse">
                                <AlertTriangle className="w-3 h-3 text-amber-600" />
                                <span>Approaching Target</span>
                              </span>
                            )}
                            {slaInfo.status === 'Breached' && (
                              <span className="px-2 py-0.5 bg-rose-100 text-rose-800 border border-rose-300 font-bold text-[10px] rounded flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3 text-rose-600" />
                                <span>Overdue</span>
                              </span>
                            )}

                            {currentIncident.isEscalated && (
                              <span className="px-2 py-0.5 bg-purple-100 text-purple-900 border border-purple-300 font-bold text-[10px] rounded flex items-center gap-1">
                                <ShieldAlert className="w-3 h-3 text-purple-700" />
                                <span>Escalated ({currentIncident.escalationLevel || 'Level 1'})</span>
                              </span>
                            )}
                          </div>
                        </div>

                        {/* SLA Details Stats Grid */}
                        <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 p-2 rounded border border-slate-200/60 font-mono">
                          <div>
                            <span className="text-slate-500 block text-[9px] uppercase">Opened At</span>
                            <span className="text-slate-800 font-medium">{currentIncident.openedAt.substring(0, 16)}</span>
                          </div>
                          <div>
                            <span className="text-slate-500 block text-[9px] uppercase">Target Due At</span>
                            <span className="text-slate-800 font-medium">{slaInfo.slaDueAt ? slaInfo.slaDueAt.substring(0, 16) : 'N/A'}</span>
                          </div>
                          <div>
                            <span className="text-slate-500 block text-[9px] uppercase">SLA Time</span>
                            <span className={`font-bold ${slaInfo.isBreached ? 'text-rose-600' : 'text-slate-800'}`}>
                              {slaInfo.timeRemainingStr}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block text-[9px] uppercase">SLA Status</span>
                            <span className="text-slate-800">
                              {currentIncident.state === 'Resolved' || currentIncident.state === 'Closed' ? 'Stopped (Resolved)' : currentIncident.state === 'On Hold' ? 'Paused (On Hold)' : 'Active Running'}
                            </span>
                          </div>
                        </div>

                        {/* SLA Progress Bar */}
                        <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                          <div 
                            className={`h-full transition-all duration-500 ${
                              slaInfo.isBreached ? 'bg-rose-600' : slaInfo.status === 'Approaching SLA' ? 'bg-amber-500' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(5, (1 - slaInfo.remainingMinutes / slaInfo.slaTargetMinutes) * 100))}%` }}
                          />
                        </div>

                        {/* Escalation Details if Escalated */}
                        {currentIncident.isEscalated && (
                          <div className="p-2 bg-purple-50 border border-purple-200 rounded text-purple-900 text-[11px] space-y-1">
                            <div className="font-bold flex justify-between items-center">
                              <span>Ticket Escalated: {currentIncident.escalationLevel}</span>
                              <span className="text-[10px] text-purple-700 font-mono">{currentIncident.escalatedAt}</span>
                            </div>
                            <div className="text-[10px] text-purple-700">Reason: {currentIncident.escalationReason}</div>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>

            <button 
              onClick={() => {
                if (currentIncident?.id) fetchAttachmentsForTicket(currentIncident.id);
                setShowAttachmentsModal(true);
              }}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-[#C0C7D2] rounded transition-colors cursor-pointer relative" 
              title="Manage Attachments"
            >
              <Paperclip className="w-3.5 h-3.5" />
              {ticketAttachments.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-emerald-600 text-white text-[9px] font-bold px-1 rounded-full flex items-center justify-center min-w-[14px]">
                  {ticketAttachments.length}
                </span>
              )}
            </button>
            <button 
              onClick={() => setShowHelpModal(true)}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-[#C0C7D2] rounded transition-colors cursor-pointer" 
              title="Help & User Guide"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>
            <button 
              onClick={() => {
                setEmailRecipient(currentIncident.caller ? `${currentIncident.caller.toLowerCase().replace(/\s+/g, '.')}@enterprise.com` : 'caller@enterprise.com');
                setEmailSubject(`[ServiceNow] Incident ${currentIncident.number}: ${currentIncident.shortDescription || 'Update'}`);
                setEmailBody(`Hello ${currentIncident.caller || 'User'},\n\nThis is an automated notification regarding Incident ${currentIncident.number}.\n\nState: ${currentIncident.state}\nAssigned To: ${currentIncident.assignedTo || 'Unassigned'}\n\nBest regards,\nService Desk Operations`);
                setShowEmailModal(true);
              }}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-[#C0C7D2] rounded transition-colors cursor-pointer" 
              title="Compose Email Notification"
            >
              <Mail className="w-3.5 h-3.5" />
            </button>
            <button 
              onClick={() => {
                setNotesExpanded(true);
                showToast('Jumped to Notes & Activity Log stream');
              }}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-[#C0C7D2] rounded transition-colors cursor-pointer" 
              title="Jump to Activity Stream"
            >
              <Activity className="w-3.5 h-3.5" />
            </button>
            <button 
              onClick={() => setShowSettingsModal(true)}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-[#C0C7D2] rounded transition-colors cursor-pointer" 
              title="Personalize Form View"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Primary Action Buttons (ServiceNow Theme Action Buttons) */}
          <button
            type="button"
            onClick={() => handleUpdate()}
            className="px-3.5 py-1.5 bg-[#22995B] hover:bg-[#1C824C] active:bg-[#166B3E] text-white font-bold text-xs rounded-lg transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
            title="Update / Save ticket"
          >
            <Save className="w-3.5 h-3.5 text-white" />
            <span>Update</span>
          </button>

          {!isEditMode && (
            <button
              type="button"
              onClick={handleSubmitTicket}
              className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white font-bold text-xs rounded-lg transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
              title="Submit / Raise this ticket"
            >
              <CheckCircle2 className="w-4 h-4 text-white" />
              <span>Submit</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCreateNew}
            className="px-3 py-1.5 bg-[#E6F4EA] text-[#137333] hover:bg-emerald-100 font-bold text-xs rounded-lg transition-colors cursor-pointer flex items-center gap-1"
            title="Create a new blank incident form"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Ticket</span>
          </button>

          <button
            type="button"
            onClick={handleResetFormFresh}
            className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
            title="Reset form fields and start fresh with sequence 0000001"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
            <span>Reset Form</span>
          </button>

          {ticketCategory === 'Incident' && (
            <>
              {(currentIncident.state === 'Open' || currentIncident.state === 'New') && (
                <button
                  type="button"
                  onClick={handleStartWork}
                  className="px-3.5 py-1.5 bg-blue-50 hover:bg-blue-100 active:bg-blue-200 border border-blue-300 text-blue-800 font-bold text-xs rounded-lg transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
                  title="Start Work on this incident"
                >
                  <PlayCircle className="w-3.5 h-3.5 text-blue-600" />
                  <span>Start Work</span>
                </button>
              )}

              {currentIncident.state === 'On Hold' && (
                <button
                  type="button"
                  onClick={handleResumeWork}
                  className="px-3.5 py-1.5 bg-blue-50 hover:bg-blue-100 active:bg-blue-200 border border-blue-300 text-blue-800 font-bold text-xs rounded-lg transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
                  title="Resume Work on this incident"
                >
                  <PlayCircle className="w-3.5 h-3.5 text-blue-600" />
                  <span>Resume Work</span>
                </button>
              )}

              {currentIncident.state === 'Resolved' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const reopenCheck = checkReopenEligibility(currentIncident.resolvedAt);
                      if (!reopenCheck.allowed) {
                        showToast(`❌ ${reopenCheck.reason}`);
                        return;
                      }
                      setShowReopenModal(true);
                    }}
                    className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold text-xs rounded-lg transition-colors shadow-2xs cursor-pointer flex items-center gap-1"
                    title="Reopen ticket"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-amber-700" />
                    <span>Reopen Ticket</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseIncident}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold text-xs rounded-lg transition-colors shadow-2xs cursor-pointer flex items-center gap-1"
                    title="Formally close ticket"
                  >
                    <CheckSquare className="w-3.5 h-3.5 text-slate-600" />
                    <span>Close Incident</span>
                  </button>
                </>
              )}

              {currentIncident.state !== 'Resolved' && currentIncident.state !== 'Closed' && (
                <button
                  type="button"
                  onClick={() => {
                    setResolutionNotesInput(currentIncident.resolutionNotes || '');
                    setShowResolutionModal(true);
                  }}
                  className="px-3.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 active:bg-indigo-200 border border-indigo-300 text-indigo-900 font-bold text-xs rounded-lg transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
                  title="Resolve this incident"
                >
                  <CheckSquare className="w-3.5 h-3.5 text-indigo-700" />
                  <span>Resolve Incident</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setEscalationGroupInput(currentIncident.assignmentGroup || 'Service Desk L2');
                  setShowEscalationModal(true);
                }}
                className="px-3.5 py-1.5 bg-amber-100 hover:bg-amber-200 border border-amber-400 text-amber-900 font-bold text-xs rounded-lg transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
                title="Escalate ticket manually"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                <span>Escalate</span>
              </button>

              <button
                type="button"
                onClick={handleDelete}
                className="px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-800 font-bold text-xs rounded-lg transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
                title="Delete this ticket"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                <span>Delete</span>
              </button>
            </>
          )}

          <button className="p-1 text-slate-600 hover:text-slate-900 cursor-pointer">
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>
      </header>



      {/* 2. MAIN FORM BODY */}
      <div className="flex-1 flex overflow-hidden">
        
        {/* Left Drawer / Sidebar */}
        {showIncidentListDrawer && (
          <aside className="w-60 bg-slate-900 text-slate-300 border-r border-slate-800 flex flex-col z-20 animate-in slide-in-from-left duration-200">
            <div className="p-2.5 border-b border-slate-800 flex items-center justify-between">
              <span className="font-bold text-xs text-white">Incidents List</span>
              <button onClick={handleCreateNew} className="text-[11px] text-blue-400 hover:underline font-semibold cursor-pointer">
                + New
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {incidentsList.map((inc) => {
                const isActive = inc.id === currentIncident.id;
                return (
                  <button
                    key={inc.id}
                    onClick={() => {
                      setCurrentIncident(inc);
                      setShowIncidentListDrawer(false);
                    }}
                    className={`w-full text-left p-2 rounded transition-all cursor-pointer ${
                      isActive 
                        ? 'bg-blue-600 text-white font-semibold' 
                        : 'hover:bg-slate-800 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono">{inc.number}</span>
                      <span className="text-[9px]">{inc.state}</span>
                    </div>
                    <div className="text-[11px] truncate opacity-90">
                      {inc.shortDescription || 'No description'}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        )}

        {/* Form Container */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#E5E9EE]">
          <div className="max-w-6xl mx-auto space-y-4">
            
            {/* INCIDENT MANAGEMENT FORM */}
            {ticketCategory === 'Incident' && (
              <form onSubmit={handleUpdate} className="space-y-4">
                
                {/* ATTACHMENTS STRIP (Click to View Attached Files / Images) */}
                {ticketAttachments.length > 0 && (
                  <div className="bg-white border border-slate-300 rounded-lg p-2.5 sm:p-3 shadow-2xs flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <div className="flex items-center gap-1.5 font-bold text-slate-700 text-xs shrink-0">
                        <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                        <span>Attachments ({ticketAttachments.length}):</span>
                      </div>
                      {ticketAttachments.map((att) => {
                        const fileExt = (att.file_name || '').split('.').pop()?.toLowerCase() || '';
                        const isImg = (att.file_type || '').startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(fileExt);
                        const previewSrc = att.data_url || att.file_url;

                        return (
                          <button
                            key={att.id}
                            type="button"
                            onClick={() => setViewingAttachment(att)}
                            className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 hover:bg-blue-50 border border-slate-300 hover:border-blue-400 rounded-md text-slate-800 hover:text-blue-700 transition-all cursor-pointer shadow-2xs group text-xs font-medium"
                            title={`Click to view '${att.file_name}'`}
                          >
                            {isImg && previewSrc ? (
                              <img 
                                src={previewSrc} 
                                alt="" 
                                referrerPolicy="no-referrer"
                                className="w-4 h-4 object-cover rounded shrink-0 border border-slate-200" 
                              />
                            ) : (
                              <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            )}
                            <span className="truncate max-w-[150px]">{att.file_name}</span>
                            <Eye className="w-3 h-3 text-blue-500 opacity-60 group-hover:opacity-100 shrink-0" />
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowAttachmentsModal(true)}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs shrink-0 ml-auto"
                      title="Add or manage attachments"
                    >
                      <Plus className="w-3 h-3 text-blue-600" />
                      <span>Add / Manage</span>
                    </button>
                  </div>
                )}

                {/* Main Two Column Form Card */}
                <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg shadow-xs p-5 space-y-4 overflow-hidden">

                  {/* TWO EQUAL COLUMNS */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-2.5 text-[12px]">
                    
                    {/* LEFT COLUMN */}
                    <div className="space-y-2.5">
                      
                      {/* Number */}
                      <div className="flex items-center">
                        <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                          Number
                        </label>
                        <div className="flex-1 flex items-center gap-1.5">
                          <input
                            type="text"
                            value={currentIncident.number}
                            onChange={(e) => handleInputChange('number', e.target.value.toUpperCase().trim())}
                            placeholder="e.g. INC0000001"
                            className="flex-1 px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-900 font-mono text-[12px] focus:outline-none focus:border-blue-500 font-bold shadow-2xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleResetIncidentNumber(true)}
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 border border-[#CBD5E1] rounded text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                            title="Reset incident number back to sequence 1 (INC0000001)"
                          >
                            <RotateCcw className="w-3 h-3 text-[#22995B]" />
                            <span>Reset #</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResetIncidentNumber(false)}
                            className="p-1 bg-slate-100 hover:bg-slate-200 border border-[#CBD5E1] rounded text-slate-600 cursor-pointer transition-colors"
                            title="Generate next sequential number"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                          </button>
                        </div>
                      </div>

                      {/* Caller */}
                      <div className="flex items-center">
                        <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                          Caller Name
                        </label>
                        <div className="flex-1 flex items-center gap-1">
                          <input
                            type="text"
                            value={currentIncident.caller}
                            onChange={(e) => handleInputChange('caller', e.target.value)}
                            className="flex-1 px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs"
                          />
                          <button 
                            type="button" 
                            onClick={() => { setLookupField('caller'); setLookupSearch(''); }}
                            className="p-1 bg-white hover:bg-slate-100 border border-[#CBD5E1] rounded text-slate-600 cursor-pointer hover:border-blue-500"
                            title="Lookup Caller"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Employee ID */}
                      <div className="flex items-center">
                        <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                          Employee ID
                        </label>
                        <div className="flex-1">
                          <input
                            type="text"
                            value={currentIncident.callerEmployeeId || ''}
                            onChange={(e) => handleInputChange('callerEmployeeId', e.target.value)}
                            placeholder="e.g. EMP-8842"
                            className="w-full px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs"
                          />
                        </div>
                      </div>

                      {/* Alt Contact Number */}
                      <div className="flex items-center">
                        <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                          Alt Contact Phone
                        </label>
                        <div className="flex-1">
                          <input
                            type="text"
                            value={currentIncident.altContactNumber || ''}
                            onChange={(e) => handleInputChange('altContactNumber', e.target.value)}
                            placeholder="e.g. +1 555-0192"
                            className="w-full px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs"
                          />
                        </div>
                      </div>

                      {/* Work Location (Home / Office) */}
                      <div className="flex items-center">
                        <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                          Work Location
                        </label>
                        <div className="flex-1">
                          <select
                            value={currentIncident.workLocation || 'Office'}
                            onChange={(e) => handleInputChange('workLocation', e.target.value)}
                            className="w-full px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs cursor-pointer"
                          >
                            <option value="Office">Office Location</option>
                            <option value="Home">Home / Remote Work</option>
                            <option value="Field">Field / Traveling</option>
                          </select>
                        </div>
                      </div>

                      {/* Location */}
                      <div className="flex items-center">
                        <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                          Facility / Site
                        </label>
                        <div className="flex-1 flex items-center gap-1">
                          <input
                            type="text"
                            value={currentIncident.location}
                            onChange={(e) => handleInputChange('location', e.target.value)}
                            className="flex-1 px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs"
                          />
                          <button 
                            type="button" 
                            onClick={() => { setLookupField('location'); setLookupSearch(''); }}
                            className="p-1 bg-white hover:bg-slate-100 border border-[#CBD5E1] rounded text-slate-600 cursor-pointer hover:border-blue-500"
                            title="Lookup Location"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Category */}
                      <div className="flex items-start">
                        <label className="w-32 text-right pr-3 pt-1 font-semibold text-slate-700 text-[11px]">
                          Category
                        </label>
                        <div className="flex-1 space-y-1.5">
                          <select
                            value={
                              ['EM Incident', 'Hardware', 'Software', 'Application', 'Microsoft 365', 'Network', 'Database', 'Inquiry / Help'].includes(currentIncident.category)
                                ? currentIncident.category
                                : 'Others'
                            }
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === 'Others') {
                                handleInputChange('category', customCategory ? `Others: ${customCategory}` : 'Others');
                              } else {
                                handleInputChange('category', val);
                              }
                            }}
                            className="w-full px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs cursor-pointer"
                          >
                            <option value="EM Incident">EM Incident</option>
                            <option value="Hardware">Hardware</option>
                            <option value="Software">Software</option>
                            <option value="Application">Application</option>
                            <option value="Microsoft 365">Microsoft 365</option>
                            <option value="Network">Network</option>
                            <option value="Database">Database</option>
                            <option value="Inquiry / Help">Inquiry / Help</option>
                            <option value="Others">Others</option>
                          </select>

                          {(currentIncident.category === 'Others' || currentIncident.category.startsWith('Others') || !['EM Incident', 'Hardware', 'Software', 'Application', 'Microsoft 365', 'Network', 'Database', 'Inquiry / Help'].includes(currentIncident.category)) && (
                            <input
                              type="text"
                              value={customCategory}
                              onChange={(e) => {
                                setCustomCategory(e.target.value);
                                handleInputChange('category', e.target.value ? `Others: ${e.target.value}` : 'Others');
                              }}
                              placeholder="Type custom category..."
                              className="w-full px-2.5 py-1 bg-white border border-blue-400 rounded text-slate-900 text-[12px] focus:outline-none focus:ring-1 focus:ring-blue-500 shadow-2xs"
                            />
                          )}
                        </div>
                      </div>

                      {/* Subcategory */}
                      <div className="flex items-start">
                        <label className="w-32 text-right pr-3 pt-1 font-semibold text-slate-700 text-[11px]">
                          Subcategory
                        </label>
                        <div className="flex-1 space-y-1.5">
                          <select
                            value={
                              ['-- None --', 'Applications', 'CPU / Performance', 'VPN Access', 'Server Storage'].includes(currentIncident.subcategory)
                                ? currentIncident.subcategory
                                : 'Others'
                            }
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === 'Others') {
                                handleInputChange('subcategory', customSubcategory ? `Others: ${customSubcategory}` : 'Others');
                              } else {
                                handleInputChange('subcategory', val);
                              }
                            }}
                            className="w-full px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs cursor-pointer"
                          >
                            <option value="-- None --">-- None --</option>
                            <option value="Applications">Applications</option>
                            <option value="CPU / Performance">CPU / Performance</option>
                            <option value="VPN Access">VPN Access</option>
                            <option value="Server Storage">Server Storage</option>
                            <option value="Others">Others</option>
                          </select>

                          {(currentIncident.subcategory === 'Others' || currentIncident.subcategory.startsWith('Others') || !['-- None --', 'Applications', 'CPU / Performance', 'VPN Access', 'Server Storage'].includes(currentIncident.subcategory)) && (
                            <input
                              type="text"
                              value={customSubcategory}
                              onChange={(e) => {
                                setCustomSubcategory(e.target.value);
                                handleInputChange('subcategory', e.target.value ? `Others: ${e.target.value}` : 'Others');
                              }}
                              placeholder="Type custom subcategory..."
                              className="w-full px-2.5 py-1 bg-white border border-blue-400 rounded text-slate-900 text-[12px] focus:outline-none focus:ring-1 focus:ring-blue-500 shadow-2xs"
                            />
                          )}
                        </div>
                      </div>

                      {/* Configuration item */}
                      <div className="flex items-center">
                        <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                          CMDB CI
                        </label>
                        <div className="flex-1 flex items-center gap-1">
                          <input
                            type="text"
                            value={currentIncident.cmdbCi}
                            onChange={(e) => handleInputChange('cmdbCi', e.target.value)}
                            className="flex-1 px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs"
                          />
                          <button 
                            type="button" 
                            onClick={() => { setLookupField('cmdbCi'); setLookupSearch(''); }}
                            className="p-1 bg-white hover:bg-slate-100 border border-[#CBD5E1] rounded text-slate-600 cursor-pointer hover:border-blue-500"
                            title="Lookup CMDB CI"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Impact */}
                      <div className="flex items-center">
                        <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                          Impact
                        </label>
                        <div className="flex-1">
                          <select
                            value={currentIncident.impact}
                            onChange={(e) => handleInputChange('impact', e.target.value)}
                            className="w-full px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs cursor-pointer"
                          >
                            <option value="1 - Critical">1 - Critical</option>
                            <option value="2 - High">2 - High</option>
                            <option value="3 - Medium">3 - Medium</option>
                            <option value="4 - Low">4 - Low</option>
                          </select>
                        </div>
                      </div>

                      {/* Urgency */}
                      <div className="flex items-center">
                        <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                          Urgency
                        </label>
                        <div className="flex-1">
                          <select
                            value={currentIncident.urgency}
                            onChange={(e) => handleInputChange('urgency', e.target.value)}
                            className="w-full px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs cursor-pointer"
                          >
                            <option value="1 - Critical">1 - Critical</option>
                            <option value="2 - High">2 - High</option>
                            <option value="3 - Medium">3 - Medium</option>
                            <option value="4 - Low">4 - Low</option>
                          </select>
                        </div>
                      </div>

                      {/* Priority (Manual Selection) */}
                      <div className="flex items-center">
                        <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                          Priority
                        </label>
                        <div className="flex-1 flex items-center gap-2">
                          <select
                            value={currentIncident.priority}
                            onChange={(e) => handleInputChange('priority', e.target.value)}
                            className="flex-1 px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-900 font-bold text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs cursor-pointer"
                            title="Select Priority manually"
                          >
                            <option value="1 - Critical">1 - Critical (2h SLA)</option>
                            <option value="2 - High">2 - High (4h SLA)</option>
                            <option value="3 - Medium">3 - Medium (8h SLA)</option>
                            <option value="4 - Low">4 - Low (24h SLA)</option>
                          </select>
                        </div>
                      </div>

                    </div>

                    {/* RIGHT COLUMN */}
                    <div className="space-y-2.5">
                      
                      {/* Opened */}
                      <div className="flex items-center">
                        <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                          Opened
                        </label>
                        <div className="flex-1 flex items-center gap-1">
                          <input
                            type="text"
                            readOnly
                            value={currentIncident.openedAt}
                            className="flex-1 px-2.5 py-1 bg-[#E2E8F0]/80 border border-[#CBD5E1] rounded text-slate-800 font-mono text-[12px] focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Opened by */}
                      <div className="flex items-center">
                        <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                          Opened by
                        </label>
                        <div className="flex-1 flex items-center gap-1">
                          <input
                            type="text"
                            value={currentIncident.openedBy}
                            onChange={(e) => handleInputChange('openedBy', e.target.value)}
                            className="flex-1 px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs"
                          />
                          <button 
                            type="button" 
                            onClick={() => { setLookupField('openedBy'); setLookupSearch(''); }}
                            className="p-1 bg-white hover:bg-slate-100 border border-[#CBD5E1] rounded text-slate-600 cursor-pointer hover:border-blue-500"
                            title="Lookup Opened By User"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Issue Type (New / Existing) */}
                      <div className="flex items-center">
                        <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                          Issue Type
                        </label>
                        <div className="flex-1">
                          <select
                            value={currentIncident.issueType || 'New Issue'}
                            onChange={(e) => handleInputChange('issueType', e.target.value)}
                            className="w-full px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs cursor-pointer"
                          >
                            <option value="New Issue">New Issue</option>
                            <option value="Existing Issue">Existing / Recurring Issue</option>
                          </select>
                        </div>
                      </div>

                      {/* Previous Incident Number if Existing */}
                      {currentIncident.issueType === 'Existing Issue' && (
                        <div className="flex items-center animate-in fade-in">
                          <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                            Previous Incident #
                          </label>
                          <div className="flex-1">
                            <input
                              type="text"
                              value={currentIncident.previousIncidentNumber || ''}
                              onChange={(e) => handleInputChange('previousIncidentNumber', e.target.value)}
                              placeholder="e.g. INC0011210"
                              className="w-full px-2.5 py-1 bg-white border border-blue-400 rounded text-slate-900 text-[12px] focus:outline-none font-mono shadow-2xs"
                            />
                          </div>
                        </div>
                      )}

                      {/* Contact type */}
                      <div className="flex items-center">
                        <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                          Contact type
                        </label>
                        <div className="flex-1">
                          <select
                            value={currentIncident.contactType}
                            onChange={(e) => handleInputChange('contactType', e.target.value)}
                            className="w-full px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs cursor-pointer"
                          >
                            <option value="Phone">Phone</option>
                            <option value="Self-service">Self-service</option>
                            <option value="Email">Email</option>
                            <option value="Walk-in">Walk-in</option>
                            <option value="Virtual Agent">Virtual Agent</option>
                          </select>
                        </div>
                      </div>

                      {/* State (Open -> In Progress -> On Hold -> Resolved -> Closed) */}
                      <div className="flex items-center">
                        <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                          Lifecycle State
                        </label>
                        <div className="flex-1">
                          <select
                            value={currentIncident.state}
                            onChange={(e) => handleInputChange('state', e.target.value as ServiceNowIncident['state'])}
                            className="w-full px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-900 font-bold text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs cursor-pointer"
                          >
                            <option value="Open">Open</option>
                            <option value="In Progress">In Progress</option>
                            <option value="On Hold">On Hold</option>
                            <option value="Escalated">Escalated</option>
                            <option value="Resolved">Resolved</option>
                            <option value="Closed">Closed</option>
                          </select>
                        </div>
                      </div>

                      {/* MANDATORY ON HOLD REASON (if state === 'On Hold') */}
                      {currentIncident.state === 'On Hold' && (
                        <div className="flex items-start animate-in fade-in">
                          <label className="w-32 text-right pr-3 pt-1 font-bold text-amber-800 text-[11px]">
                            On Hold Reason *
                          </label>
                          <div className="flex-1">
                            <textarea
                              rows={2}
                              value={currentIncident.onHoldReason || ''}
                              onChange={(e) => handleInputChange('onHoldReason', e.target.value)}
                              placeholder="Mandatory reason for placing ticket on hold..."
                              className="w-full px-2.5 py-1 bg-amber-50 border border-amber-400 rounded text-slate-900 text-[12px] focus:outline-none focus:ring-1 focus:ring-amber-500 shadow-2xs"
                            />
                          </div>
                        </div>
                      )}

                      {/* MANDATORY RESOLUTION NOTES (if state === 'Resolved' or 'Closed') */}
                      {(currentIncident.state === 'Resolved' || currentIncident.state === 'Closed') && (
                        <div className="space-y-2 p-2.5 bg-emerald-50/80 border border-emerald-300 rounded animate-in fade-in">
                          <div className="text-[11px] font-bold text-emerald-900 flex items-center justify-between">
                            <span>Resolution & Closure Record</span>
                            <span className="text-[10px] text-emerald-700 font-mono">
                              {currentIncident.state === 'Resolved' ? 'Can reopen within 7 days' : 'Permanently Closed'}
                            </span>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-emerald-800 mb-0.5">Resolution Notes *</label>
                            <textarea
                              rows={2}
                              value={currentIncident.resolutionNotes || ''}
                              onChange={(e) => handleInputChange('resolutionNotes', e.target.value)}
                              placeholder="Document root cause and resolution steps..."
                              className="w-full px-2.5 py-1 bg-white border border-emerald-400 rounded text-slate-900 text-[12px] focus:outline-none shadow-2xs"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-700 font-mono pt-1 border-t border-emerald-200">
                            <div>
                              <span className="text-slate-500 block">Resolved By:</span>
                              <span className="font-bold">{currentIncident.resolvedBy || user.name || 'Service Desk'}</span>
                            </div>
                            <div>
                              <span className="text-slate-500 block">Resolved Timestamp:</span>
                              <span className="font-bold">{currentIncident.resolvedAt || 'Just now'}</span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Assignment group */}
                      <div className="flex items-center">
                        <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                          Assignment group
                        </label>
                        <div className="flex-1 flex items-center gap-1">
                          <input
                            type="text"
                            value={currentIncident.assignmentGroup}
                            onChange={(e) => handleInputChange('assignmentGroup', e.target.value)}
                            className="flex-1 px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs"
                          />
                          <button 
                            type="button" 
                            onClick={() => { setLookupField('assignmentGroup'); setLookupSearch(''); }}
                            className="p-1 bg-white hover:bg-slate-100 border border-[#CBD5E1] rounded text-slate-600 cursor-pointer hover:border-blue-500"
                            title="Lookup Assignment Group"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Assigned to */}
                      <div className="flex items-center">
                        <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                          Assigned to
                        </label>
                        <div className="flex-1 flex items-center gap-1">
                          <input
                            type="text"
                            value={currentIncident.assignedTo}
                            onChange={(e) => handleInputChange('assignedTo', e.target.value)}
                            className="flex-1 px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs"
                          />
                          <button 
                            type="button" 
                            onClick={() => { setLookupField('assignedTo'); setLookupSearch(''); }}
                            className="p-1 bg-white hover:bg-slate-100 border border-[#CBD5E1] rounded text-slate-600 cursor-pointer hover:border-blue-500"
                            title="Lookup Assigned Engineer"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                    </div>

                  </div>

                  {/* FULL WIDTH ROW: SHORT DESCRIPTION & DESCRIPTION */}
                  <div className="pt-2 border-t border-slate-200/80 space-y-2.5">
                    <div className="flex items-center">
                      <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                        Short description
                      </label>
                      <div className="flex-1 flex items-center gap-1">
                        <input
                          type="text"
                          value={currentIncident.shortDescription}
                          onChange={(e) => handleInputChange('shortDescription', e.target.value)}
                          className="flex-1 px-2.5 py-1.5 bg-white border border-[#CBD5E1] rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs"
                        />
                        <button type="button" className="p-1.5 bg-white hover:bg-slate-100 border border-[#CBD5E1] rounded text-slate-600 cursor-pointer" title="Search KB">
                          <Lightbulb className="w-4 h-4 text-amber-500" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-start">
                      <label className="w-32 text-right pr-3 pt-1.5 font-semibold text-slate-700 text-[11px]">
                        Description
                      </label>
                      <div className="flex-1">
                        <textarea
                          rows={3}
                          value={currentIncident.description || ''}
                          onChange={(e) => handleInputChange('description', e.target.value)}
                          placeholder="Provide detailed description or background notes for this incident..."
                          className="w-full px-2.5 py-1.5 bg-white border border-[#CBD5E1] rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs font-sans"
                        />
                      </div>
                    </div>
                  </div>

                  {/* CENTERED RELATED SEARCH RESULTS BUTTON */}
                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      onClick={() => setRelatedSearchResults(!relatedSearchResults)}
                      className="px-3 py-1 bg-[#E2E8F0] hover:bg-[#CBD5E1] border border-[#94A3B8] rounded text-slate-800 font-semibold text-[11px] transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                    >
                      <span>Related Search Results</span>
                      <ChevronRight className={`w-3.5 h-3.5 transition-transform ${relatedSearchResults ? 'rotate-90' : ''}`} />
                    </button>
                  </div>

                  {/* RELATED SEARCH RESULTS KB ACCORDION */}
                  {relatedSearchResults && (
                    <div className="p-3 bg-blue-50/80 border border-blue-200 rounded text-blue-900 space-y-1.5 animate-in fade-in text-[11px]">
                      <div className="font-bold flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                        <span>Matching Knowledge Articles</span>
                      </div>
                      <ul className="list-disc list-inside space-y-1 text-slate-700">
                        {KB_ARTICLES.map(article => (
                          <li 
                            key={article.id}
                            onClick={() => setSelectedKbArticle(article)}
                            className="hover:underline cursor-pointer text-blue-700 font-medium"
                          >
                            {article.id}: {article.title}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                </div>

                {/* NOTES SECTION CONTAINER */}
                <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded shadow-xs overflow-hidden">
                  
                  {/* Section Title */}
                  <div 
                    onClick={() => setNotesExpanded(!notesExpanded)}
                    className="w-full px-4 py-2 bg-[#F1F5F9] border-b border-[#CBD5E1] flex items-center justify-between font-bold text-slate-800 text-[13px] cursor-pointer hover:bg-[#E2E8F0] transition-colors"
                  >
                    <span>Notes</span>
                    <ChevronDown className={`w-4 h-4 transition-transform ${notesExpanded ? 'rotate-0' : '-rotate-90'}`} />
                  </div>

                  {notesExpanded && (
                    <div className="p-5 space-y-4">
                      
                      {/* Watch List & Work Notes List */}
                      <div className="space-y-2.5">
                        {/* Watch list */}
                        <div className="flex items-center">
                          <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                            Watch list
                          </label>
                          <div className="flex-1 flex items-center gap-1">
                            <button type="button" className="p-1 bg-white hover:bg-slate-100 border border-[#CBD5E1] rounded text-slate-600 cursor-pointer" title="Locked">
                              <Lock className="w-3.5 h-3.5" />
                            </button>
                            <button 
                              type="button" 
                              onClick={() => { setWatchlistField('watchList'); setWatchlistInput(''); }}
                              className="p-1 bg-white hover:bg-slate-100 border border-[#CBD5E1] rounded text-slate-600 cursor-pointer hover:border-blue-500" 
                              title="Edit Watch List"
                            >
                              <Users className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="text"
                              readOnly
                              value={currentIncident.watchList.join(', ')}
                              placeholder="Empty watch list"
                              className="flex-1 px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-800 text-[11px]"
                            />
                          </div>
                        </div>

                        {/* Work notes list */}
                        <div className="flex items-center">
                          <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">
                            Work notes list
                          </label>
                          <div className="flex-1 flex items-center gap-1">
                            <button type="button" className="p-1 bg-white hover:bg-slate-100 border border-[#CBD5E1] rounded text-slate-600 cursor-pointer" title="Locked">
                              <Lock className="w-3.5 h-3.5" />
                            </button>
                            <button 
                              type="button" 
                              onClick={() => { setWatchlistField('workNotesList'); setWatchlistInput(''); }}
                              className="p-1 bg-white hover:bg-slate-100 border border-[#CBD5E1] rounded text-slate-600 cursor-pointer hover:border-blue-500" 
                              title="Edit Work Notes List"
                            >
                              <Users className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="text"
                              readOnly
                              value={currentIncident.workNotesList.join(', ')}
                              placeholder="Empty work notes list"
                              className="flex-1 px-2.5 py-1 bg-white border border-[#CBD5E1] rounded text-slate-800 text-[11px]"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Additional Comments (Customer visible) */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="block font-semibold text-slate-700 text-[11px]">
                            Additional comments (Customer visible)
                          </label>
                          <button
                            type="button"
                            onClick={handlePostComment}
                            className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[11px] rounded shadow-xs cursor-pointer transition-colors"
                          >
                            Post Comment
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={currentIncident.additionalComments}
                          onChange={(e) => handleInputChange('additionalComments', e.target.value)}
                          placeholder="Type customer-facing updates here..."
                          className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs"
                        />
                      </div>

                      {/* Work Notes (ServiceNow Classic Yellowish Background) */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="block font-semibold text-slate-700 text-[11px]">
                            Work notes (Internal)
                          </label>
                          <button
                            type="button"
                            onClick={handlePostWorkNote}
                            className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-semibold text-[11px] rounded shadow-xs cursor-pointer transition-colors"
                          >
                            Post Work Note
                          </button>
                        </div>
                        <textarea
                          rows={3}
                          value={currentIncident.workNotes}
                          onChange={(e) => handleInputChange('workNotes', e.target.value)}
                          placeholder="Type internal diagnostic notes here..."
                          className="w-full px-3 py-2 bg-[#FFFDE7] border border-[#E2DC88] rounded text-slate-900 text-[12px] focus:outline-none focus:border-amber-500 shadow-2xs font-mono"
                        />
                      </div>

                      {/* Activity Log Stream */}
                      <div className="pt-2 border-t border-slate-200 space-y-2">
                        <div className="font-bold text-slate-800 text-[12px]">
                          Activity
                        </div>

                        <div className="space-y-3 font-sans text-[11px]">
                          {currentIncident.activityHistory.map((item) => (
                            <div key={item.id} className="p-3 bg-white border border-[#CBD5E1] rounded space-y-1 shadow-2xs">
                              <div className="flex items-center gap-1.5 text-slate-800 font-bold">
                                <span className="px-1 py-0.5 bg-slate-200 rounded text-[10px] font-mono">[-]</span>
                                <span className="font-mono text-slate-700">{item.timestamp}</span>
                                <span className="text-blue-900">{item.user}</span>
                                <span className="font-normal text-slate-600">{item.actionSummary}</span>
                              </div>

                              {item.comments && (
                                <div className="text-slate-800 pl-4 pt-0.5">
                                  <span className="font-semibold">Assigned to: </span>
                                  <span>{item.comments}</span>
                                </div>
                              )}

                              {item.workNotes && (
                                <div className="p-2 bg-[#FFFDE7] border border-[#E2DC88] rounded text-slate-900 font-semibold mt-1.5">
                                  {item.workNotes}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                    </div>
                  )}

                  {/* Bottom Action Bar inside Incident Form Card */}
                  <div className="mt-6 -mx-5 -mb-5 px-6 py-4 bg-slate-100/90 border-t border-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="text-[12px] text-slate-700 font-medium flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                      {isEditMode ? (
                        <span>Editing <strong className="font-bold text-slate-900">{currentIncident.number}</strong>. Saved changes update IndexedDB and sync to Active Work Queue.</span>
                      ) : (
                        <span>Ready to save changes? Click <strong className="font-bold text-slate-900">Raise Ticket</strong> to submit and log this incident.</span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0 flex-wrap">
                      {isEditMode && currentIncident.state === 'Resolved' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              const reopenCheck = checkReopenEligibility(currentIncident.resolvedAt);
                              if (!reopenCheck.allowed) {
                                showToast(`❌ ${reopenCheck.reason}`);
                                return;
                              }
                              setShowReopenModal(true);
                            }}
                            className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-[12px] rounded-md transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                          >
                            <RotateCcw className="w-4 h-4 text-amber-100" />
                            <span>Reopen Ticket</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleCloseIncident}
                            className="px-3.5 py-2 bg-slate-700 hover:bg-slate-800 text-white font-bold text-[12px] rounded-md transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                          >
                            <CheckSquare className="w-4 h-4 text-slate-200" />
                            <span>Close Incident</span>
                          </button>
                        </>
                      )}

                      {(currentIncident.state === 'Open' || currentIncident.state === 'New') && (
                        <button
                          type="button"
                          onClick={handleStartWork}
                          className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-[12px] rounded-md transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                          title="Start Work on this incident"
                        >
                          <PlayCircle className="w-4 h-4 text-blue-100" />
                          <span>Start Work</span>
                        </button>
                      )}

                      {currentIncident.state === 'On Hold' && (
                        <button
                          type="button"
                          onClick={handleResumeWork}
                          className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-[12px] rounded-md transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                          title="Resume Work on this incident"
                        >
                          <PlayCircle className="w-4 h-4 text-blue-100" />
                          <span>Resume Work</span>
                        </button>
                      )}

                      {currentIncident.state !== 'Resolved' && currentIncident.state !== 'Closed' && (
                        <button
                          type="button"
                          onClick={() => {
                            setResolutionNotesInput(currentIncident.resolutionNotes || '');
                            setShowResolutionModal(true);
                          }}
                          className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[12px] rounded-md transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                          title="Resolve this incident"
                        >
                          <CheckSquare className="w-4 h-4 text-indigo-100" />
                          <span>Resolve Incident</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setEscalationGroupInput(currentIncident.assignmentGroup || 'Service Desk L2');
                          setShowEscalationModal(true);
                        }}
                        className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-[12px] rounded-md transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                        title="Escalate ticket manually"
                      >
                        <AlertTriangle className="w-4 h-4 text-amber-100" />
                        <span>Escalate</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleDelete}
                        className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-[12px] rounded-md transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                        title="Delete this ticket"
                      >
                        <Trash2 className="w-4 h-4 text-rose-100" />
                        <span>Delete</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleCreateNew}
                        className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 font-bold text-[12px] rounded-md transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                        title="Create a new blank incident"
                      >
                        <Plus className="w-4 h-4 text-emerald-700" />
                        <span>New Ticket</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleUpdate()}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold text-[12px] rounded-md transition-all shadow-xs cursor-pointer flex items-center gap-2 ring-1 ring-emerald-500/40"
                        title="Save & persist ticket updates"
                      >
                        <Save className="w-4 h-4 text-emerald-100" />
                        <span>Update</span>
                      </button>

                      {!isEditMode && (
                        <button
                          type="button"
                          onClick={handleSubmitTicket}
                          className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white font-bold text-[12px] rounded-md transition-all shadow-xs cursor-pointer flex items-center gap-2 ring-1 ring-emerald-600/40"
                        >
                          <CheckCircle2 className="w-4 h-4 text-emerald-100" />
                          <span>Submit</span>
                        </button>
                      )}
                    </div>
                  </div>

                </div>

              </form>
            )}

            {/* SERVICE REQUEST FORM */}
            {ticketCategory === 'Request' && (
              <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded shadow-xs p-5 space-y-4">
                <div className="border-b border-slate-200 pb-2">
                  <h2 className="text-sm font-bold text-slate-900">Service Request Form — {requestNumber}</h2>
                  <p className="text-[11px] text-slate-500">Order software licenses, laptops, or hardware assets.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[12px]">
                  <div className="space-y-2">
                    <div className="flex items-center">
                      <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">Number</label>
                      <input type="text" readOnly value={requestNumber} className="flex-1 px-2.5 py-1 bg-slate-100 border border-slate-300 rounded text-slate-700 font-mono text-[12px]" />
                    </div>
                    <div className="flex items-center">
                      <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">Requested for</label>
                      <input type="text" readOnly value={user.name} className="flex-1 px-2.5 py-1 bg-slate-100 border border-slate-300 rounded text-slate-700 text-[12px]" />
                    </div>
                    <div className="flex items-center">
                      <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">Catalog Item</label>
                      <select
                        value={requestItem}
                        onChange={(e) => setRequestItem(e.target.value)}
                        className="flex-1 px-2.5 py-1 bg-white border border-slate-300 rounded text-slate-800 text-[12px]"
                      >
                        <option value="Software License - Adobe Creative Cloud">Software License - Adobe Creative Cloud</option>
                        <option value="Hardware Provisioning - MacBook Pro M3">Hardware Provisioning - MacBook Pro M3</option>
                        <option value="Cloud Resource Access - GCP Sandbox">Cloud Resource Access - GCP Sandbox</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center">
                      <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">Quantity</label>
                      <input
                        type="number"
                        value={requestQty}
                        onChange={(e) => setRequestQty(parseInt(e.target.value) || 1)}
                        className="flex-1 px-2.5 py-1 bg-white border border-slate-300 rounded text-slate-800 text-[12px]"
                      />
                    </div>
                    <div className="flex items-center">
                      <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">Approval State</label>
                      <span className="flex-1 font-bold text-emerald-700">Approved</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block font-semibold text-slate-700 text-[11px]">Business Justification</label>
                  <textarea
                    rows={2}
                    value={requestJustification}
                    onChange={(e) => setRequestJustification(e.target.value)}
                    className="w-full p-2 bg-white border border-slate-300 rounded text-slate-800 text-[12px]"
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    onClick={async () => {
                      const nextReqNum = getNextSequentialNumberSync('REQ', incidentsList);
                      const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
                      const reqTicket: ServiceNowIncident = {
                        id: `req-${Date.now()}`,
                        number: nextReqNum,
                        caller: user?.name || 'Jashmi KS',
                        callerEmployeeId: user?.employeeId || 'EMP-668',
                        location: 'Grand Rapids HQ',
                        category: 'Request',
                        subcategory: 'Software License',
                        cmdbCi: 'Service-Catalog',
                        impact: '3 - Medium',
                        urgency: '3 - Medium',
                        priority: '3 - Medium',
                        shortDescription: `${requestItem} (Qty: ${requestQty})`,
                        description: requestJustification,
                        openedAt: timestamp,
                        openedBy: user?.name || 'Jashmi KS',
                        contactType: 'Self-service',
                        state: 'Open',
                        assignmentGroup: 'IT Procurement',
                        assignedTo: 'Unassigned',
                        watchList: [],
                        workNotesList: [],
                        additionalComments: '',
                        workNotes: `Justification: ${requestJustification}`,
                        activityHistory: [
                          {
                            id: `act-${Date.now()}`,
                            timestamp,
                            user: user?.name || 'Jashmi KS',
                            actionSummary: `Submitted Service Request ${nextReqNum}`
                          }
                        ],
                        requestItem,
                        requestQty,
                        requestJustification
                      };

                      await saveTicketToIDB(reqTicket);
                      setIncidentsList(prev => deduplicateTicketsList([reqTicket, ...prev.filter(t => t.id !== reqTicket.id && t.number !== reqTicket.number)]));
                      setCurrentIncident(reqTicket);
                      showToast(`✅ Service Request ${nextReqNum} submitted successfully.`);
                    }}
                    className="px-4 py-1.5 bg-[#22995B] hover:bg-[#1C824C] text-white font-bold rounded text-xs cursor-pointer shadow-xs"
                  >
                    Submit Request
                  </button>
                </div>
              </div>
            )}

            {/* CHANGE MANAGEMENT FORM */}
            {ticketCategory === 'Change Management' && (
              <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded shadow-xs p-5 space-y-4">
                <div className="border-b border-slate-200 pb-2">
                  <h2 className="text-sm font-bold text-slate-900">Change Management Request</h2>
                  <p className="text-[11px] text-slate-500">Plan maintenance windows and system upgrades.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[12px]">
                  <div className="space-y-2">
                    <div className="flex items-center">
                      <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">Number</label>
                      <div className="flex-1 flex items-center gap-1.5">
                        <input 
                          type="text" 
                          value={currentIncident.category === 'Change Management' ? currentIncident.number : changeNumber} 
                          onChange={(e) => {
                            const val = e.target.value.toUpperCase().trim();
                            setChangeNumber(val);
                            if (currentIncident.category === 'Change Management') {
                              handleInputChange('number', val);
                            }
                          }}
                          placeholder="e.g. CHG0000001"
                          className="flex-1 px-2.5 py-1 bg-white border border-slate-300 rounded text-slate-900 font-mono font-bold text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs" 
                        />
                        <button
                          type="button"
                          onClick={() => handleResetChangeNumber(true)}
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                          title="Reset change number back to sequence 1 (CHG0000001)"
                        >
                          <RotateCcw className="w-3 h-3 text-[#22995B]" />
                          <span>Reset #</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResetChangeNumber(false)}
                          className="p-1 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded text-slate-600 cursor-pointer transition-colors"
                          title="Generate next sequential change number"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center">
                      <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">Change Type</label>
                      <select value={changeType} onChange={(e) => setChangeType(e.target.value)} className="flex-1 px-2.5 py-1 bg-white border border-slate-300 rounded text-slate-800 text-[12px]">
                        <option value="Normal Change">Normal Change</option>
                        <option value="Standard Change">Standard Change</option>
                        <option value="Emergency Change">Emergency Change</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center">
                      <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">Risk Level</label>
                      <select value={riskLevel} onChange={(e) => setRiskLevel(e.target.value)} className="flex-1 px-2.5 py-1 bg-white border border-slate-300 rounded text-slate-800 text-[12px]">
                        <option value="1 - High Risk">1 - High Risk</option>
                        <option value="2 - Moderate Risk">2 - Moderate Risk</option>
                        <option value="3 - Low Risk">3 - Low Risk</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block font-semibold text-slate-700 text-[11px]">Description & Maintenance Plan</label>
                  <textarea
                    rows={2}
                    value={changeDesc}
                    onChange={(e) => setChangeDesc(e.target.value)}
                    placeholder="Enter change scope, planned maintenance window, and rollback plan..."
                    className="w-full p-2 bg-white border border-slate-300 rounded text-slate-800 text-[12px] placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="pt-2 flex justify-between items-center">
                  <button
                    type="button"
                    onClick={handleResetFormFresh}
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-semibold text-xs rounded transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
                    title="Reset change request form and start fresh with CHG0000001"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                    <span>Reset Form</span>
                  </button>

                  <button
                    onClick={async () => {
                      const effectiveChgNum = changeNumber || getNextSequentialNumberSync('CHG', incidentsList);
                      const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
                      const chgTicket: ServiceNowIncident = {
                        id: `chg-${Date.now()}`,
                        number: effectiveChgNum,
                        caller: user?.name || 'Jashmi KS',
                        callerEmployeeId: user?.employeeId || 'EMP-668',
                        location: 'Grand Rapids HQ',
                        category: 'Change Management',
                        subcategory: changeType,
                        cmdbCi: 'GW-ROUTER-NORTH-01',
                        impact: '2 - High',
                        urgency: '2 - High',
                        priority: '2 - High',
                        shortDescription: changeDesc || 'Infrastructure Change Request',
                        description: `Maintenance Plan: ${changeDesc || 'Standard maintenance execution'}`,
                        openedAt: timestamp,
                        openedBy: user?.name || 'Jashmi KS',
                        contactType: 'Phone',
                        state: 'Open',
                        assignmentGroup: 'CAB Approval',
                        assignedTo: 'Unassigned',
                        watchList: [],
                        workNotesList: [],
                        additionalComments: '',
                        workNotes: `Change Type: ${changeType}, Risk Level: ${riskLevel}`,
                        activityHistory: [
                          {
                            id: `act-${Date.now()}`,
                            timestamp,
                            user: user?.name || 'Jashmi KS',
                            actionSummary: `Submitted Change Request ${effectiveChgNum}`
                          }
                        ],
                        changeType,
                        riskLevel
                      };

                      await saveTicketToIDB(chgTicket);
                      setIncidentsList(prev => deduplicateTicketsList([chgTicket, ...prev.filter(t => t.id !== chgTicket.id && t.number !== chgTicket.number)]));
                      setCurrentIncident(chgTicket);
                      showToast(`✅ Change Request ${effectiveChgNum} submitted successfully.`);
                    }}
                    className="px-4 py-1.5 bg-[#22995B] hover:bg-[#1C824C] text-white font-bold rounded text-xs cursor-pointer shadow-xs"
                  >
                    Submit Change Request
                  </button>
                </div>
              </div>
            )}

            {/* PROBLEM MANAGEMENT FORM */}
            {ticketCategory === 'Problem Management' && (
              <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded shadow-xs p-5 space-y-4">
                <div className="border-b border-slate-200 pb-2">
                  <h2 className="text-sm font-bold text-slate-900">Problem Management Investigation</h2>
                  <p className="text-[11px] text-slate-500">Document RCA and eliminate recurring incidents.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[12px]">
                  <div className="space-y-2">
                    <div className="flex items-center">
                      <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">Number</label>
                      <div className="flex-1 flex items-center gap-1.5">
                        <input 
                          type="text" 
                          value={currentIncident.category === 'Problem Management' ? currentIncident.number : problemNumber} 
                          onChange={(e) => {
                            const val = e.target.value.toUpperCase().trim();
                            setProblemNumber(val);
                            if (currentIncident.category === 'Problem Management') {
                              handleInputChange('number', val);
                            }
                          }}
                          placeholder="e.g. PRB0000001"
                          className="flex-1 px-2.5 py-1 bg-white border border-slate-300 rounded text-slate-900 font-mono font-bold text-[12px] focus:outline-none focus:border-blue-500 shadow-2xs" 
                        />
                        <button
                          type="button"
                          onClick={() => handleResetProblemNumber(true)}
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                          title="Reset problem number back to sequence 1 (PRB0000001)"
                        >
                          <RotateCcw className="w-3 h-3 text-[#22995B]" />
                          <span>Reset #</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResetProblemNumber(false)}
                          className="p-1 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded text-slate-600 cursor-pointer transition-colors"
                          title="Generate next sequential problem number"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center">
                      <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">Category</label>
                      <select value={problemCategory} onChange={(e) => setProblemCategory(e.target.value)} className="flex-1 px-2.5 py-1 bg-white border border-slate-300 rounded text-slate-800 text-[12px]">
                        <option value="Recurring Infrastructure Outage">Recurring Infrastructure Outage</option>
                        <option value="Application Crash / Leak">Application Crash / Leak</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center">
                      <label className="w-32 text-right pr-3 font-semibold text-slate-700 text-[11px]">Error Status</label>
                      <select value={knownErrorStatus} onChange={(e) => setKnownErrorStatus(e.target.value)} className="flex-1 px-2.5 py-1 bg-white border border-slate-300 rounded text-slate-800 text-[12px]">
                        <option value="RCA In Progress">RCA In Progress</option>
                        <option value="Workaround Available">Workaround Available</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block font-semibold text-slate-700 text-[11px]">Root Cause Summary</label>
                  <textarea
                    rows={2}
                    value={rcaSummary}
                    onChange={(e) => setRcaSummary(e.target.value)}
                    placeholder="Enter root cause analysis summary and identified workarounds..."
                    className="w-full p-2 bg-white border border-slate-300 rounded text-slate-800 text-[12px] placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="pt-2 flex justify-between items-center">
                  <button
                    type="button"
                    onClick={handleResetFormFresh}
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-semibold text-xs rounded transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
                    title="Reset problem form and start fresh with PRB0000001"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                    <span>Reset Form</span>
                  </button>

                  <button
                    onClick={async () => {
                      const effectivePrbNum = problemNumber || getNextSequentialNumberSync('PRB', incidentsList);
                      const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
                      const prbTicket: ServiceNowIncident = {
                        id: `prb-${Date.now()}`,
                        number: effectivePrbNum,
                        caller: user?.name || 'Jashmi KS',
                        callerEmployeeId: user?.employeeId || 'EMP-668',
                        location: 'Grand Rapids HQ',
                        category: 'Problem Management',
                        subcategory: problemCategory,
                        cmdbCi: 'Core Infrastructure',
                        impact: '1 - Critical',
                        urgency: '2 - High',
                        priority: '1 - Critical',
                        shortDescription: rcaSummary || problemCategory,
                        description: `RCA Summary: ${rcaSummary || 'Root cause investigation ongoing.'}`,
                        openedAt: timestamp,
                        openedBy: user?.name || 'Jashmi KS',
                        contactType: 'Phone',
                        state: 'In Progress',
                        assignmentGroup: 'Database Reliability',
                        assignedTo: 'Unassigned',
                        watchList: [],
                        workNotesList: [],
                        additionalComments: '',
                        workNotes: `Known Error Status: ${knownErrorStatus}`,
                        activityHistory: [
                          {
                            id: `act-${Date.now()}`,
                            timestamp,
                            user: user?.name || 'Jashmi KS',
                            actionSummary: `Logged Problem Ticket ${effectivePrbNum}`
                          }
                        ],
                        problemCategory,
                        knownErrorStatus,
                        rcaSummary
                      };

                      await saveTicketToIDB(prbTicket);
                      setIncidentsList(prev => deduplicateTicketsList([prbTicket, ...prev.filter(t => t.id !== prbTicket.id && t.number !== prbTicket.number)]));
                      setCurrentIncident(prbTicket);
                      showToast(`✅ Problem Ticket ${effectivePrbNum} logged successfully.`);
                    }}
                    className="px-4 py-1.5 bg-[#22995B] hover:bg-[#1C824C] text-white font-bold rounded text-xs cursor-pointer shadow-xs"
                  >
                    Submit Problem Ticket
                  </button>
                </div>
              </div>
            )}

          </div>
        </div>

      </div>

      {/* Attachments Modal */}
      {showAttachmentsModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-lg shadow-2xl border border-slate-300 max-w-lg w-full overflow-hidden text-slate-800">
            <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Paperclip className="w-4 h-4 text-blue-400" />
                <span>Ticket Attachments — {currentIncident.number}</span>
              </div>
              <button
                onClick={() => setShowAttachmentsModal(false)}
                className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 text-[12px]">
              {/* File Upload Zone */}
              <div className="border-2 border-dashed border-slate-300 rounded-lg p-4 bg-slate-50 text-center hover:bg-slate-100 transition-colors relative">
                <input
                  type="file"
                  onChange={handleFileUpload}
                  disabled={uploadingAttachment}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <div className="flex flex-col items-center justify-center space-y-1">
                  <Upload className="w-6 h-6 text-slate-500" />
                  <span className="font-semibold text-slate-700">
                    {uploadingAttachment ? 'Uploading file...' : 'Click or drop files here to attach'}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Supports logs, screenshots, PDFs, documents (Synced to Supabase)
                  </span>
                </div>
              </div>

              {/* Attachments List */}
              <div className="space-y-2">
                <div className="font-bold text-slate-700 text-[11px] flex items-center justify-between">
                  <span>Attached Files ({ticketAttachments.length})</span>
                </div>

                {ticketAttachments.length === 0 ? (
                  <div className="p-4 text-center text-slate-400 italic bg-slate-50 rounded border border-slate-200">
                    No files attached to this ticket yet.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                    {ticketAttachments.map((att) => {
                      const fileExt = (att.file_name || '').split('.').pop()?.toLowerCase() || '';
                      const isImg = (att.file_type || '').startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(fileExt);
                      const previewSrc = att.data_url || att.file_url;

                      return (
                        <div
                          key={att.id}
                          className="flex items-center justify-between p-2.5 bg-slate-50 hover:bg-blue-50/60 border border-slate-200 hover:border-blue-300 rounded-lg text-slate-800 transition-all group"
                        >
                          <div 
                            onClick={() => setViewingAttachment(att)}
                            className="flex items-center gap-2.5 overflow-hidden flex-1 cursor-pointer"
                            title={`Click to preview '${att.file_name}'`}
                          >
                            {isImg && previewSrc ? (
                              <div className="w-10 h-10 rounded border border-slate-300 overflow-hidden bg-slate-200 shrink-0 flex items-center justify-center relative">
                                <img 
                                  src={previewSrc} 
                                  alt="" 
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform" 
                                />
                                <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                                  <Eye className="w-3.5 h-3.5" />
                                </div>
                              </div>
                            ) : (
                              <div className="w-10 h-10 rounded border border-blue-200 bg-blue-50 text-blue-600 shrink-0 flex items-center justify-center group-hover:bg-blue-100 transition-colors">
                                <FileText className="w-5 h-5" />
                              </div>
                            )}

                            <div className="truncate flex-1">
                              <div className="font-semibold text-slate-900 group-hover:text-blue-700 truncate flex items-center gap-1.5">
                                <span>{att.file_name}</span>
                                <span className="text-[10px] text-blue-600 font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                                  • Click to View
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-500 flex items-center gap-2">
                                <span>{att.file_size ? `${Math.round(att.file_size / 1024)} KB` : 'Attachment'}</span>
                                <span>•</span>
                                <span>{att.uploaded_by || 'User'}</span>
                                {isImg && <span className="text-blue-600 font-medium">• Image</span>}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 ml-2">
                            <button
                              type="button"
                              onClick={() => setViewingAttachment(att)}
                              className="px-2.5 py-1 bg-white hover:bg-blue-600 text-slate-700 hover:text-white border border-slate-300 hover:border-blue-600 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                              title="Click to view file / image"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View</span>
                            </button>
                            {(att.data_url || att.file_url) && (
                              <button
                                type="button"
                                onClick={() => handleDownloadAttachment(att)}
                                className="px-2 py-1 bg-white hover:bg-emerald-600 text-slate-700 hover:text-white border border-slate-300 hover:border-emerald-600 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs group/save"
                                title={`Save / Download '${att.file_name}' to disk`}
                              >
                                <Download className="w-3.5 h-3.5 text-emerald-600 group-hover/save:text-white" />
                                <span>Save</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteAttachment(att.id, att.file_name)}
                              className="p-1.5 hover:bg-red-100 text-slate-500 hover:text-red-600 rounded cursor-pointer"
                              title="Delete Attachment"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
                <span className="text-[11px] text-emerald-700 font-medium flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Files are saved with {currentIncident.number || 'this ticket'}.
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    const updatedIncident = {
                      ...currentIncident,
                      attachments: ticketAttachments
                    };
                    setCurrentIncident(updatedIncident);
                    setIncidentsList(prev => prev.map(inc => (inc.id === updatedIncident.id || inc.number === updatedIncident.number) ? updatedIncident : inc));
                    await saveTicketToIDB(updatedIncident);
                    setShowAttachmentsModal(false);
                    showToast(`✅ Saved ${ticketAttachments.length} attachment(s) to ${currentIncident.number}!`);
                  }}
                  className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[11px] rounded cursor-pointer transition-colors flex items-center gap-1.5 shadow-2xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save & Close</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Attachment Viewer Modal (Lightbox / Document Preview) */}
      {viewingAttachment && (
        <AttachmentViewerModal
          attachment={viewingAttachment}
          attachmentsList={ticketAttachments}
          onClose={() => setViewingAttachment(null)}
          onSelectAttachment={(att) => setViewingAttachment(att)}
          onDeleteAttachment={handleDeleteAttachment}
        />
      )}


      {/* Supabase SQL Setup Modal */}
      {showSqlModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-lg shadow-2xl border border-slate-300 max-w-2xl w-full overflow-hidden text-slate-800">
            <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Database className="w-4 h-4 text-emerald-400" />
                <span>Supabase Database Schema & Storage Setup</span>
              </div>
              <button
                onClick={() => setShowSqlModal(false)}
                className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-[12px]">
              <div className="flex items-center justify-between p-2.5 bg-emerald-50 border border-emerald-200 rounded">
                <div>
                  <div className="font-semibold text-emerald-900">Project Credentials Attached</div>
                  <div className="text-emerald-700 text-[11px] font-mono">
                    Project ID: {SUPABASE_PROJECT_ID}
                  </div>
                </div>
                <span className="px-2 py-1 bg-emerald-600 text-white font-bold text-[10px] rounded uppercase tracking-wider">
                  Connected
                </span>
              </div>

              <p className="text-slate-600">
                Execute this SQL script in your Supabase SQL Editor to create all required database tables (Incidents, Requests, Changes, Problems, Attachments, Users) and configure public file attachment storage:
              </p>

              <div className="relative group">
                <pre className="bg-slate-950 text-slate-200 font-mono text-[10px] p-3 rounded overflow-x-auto max-h-64 border border-slate-800 leading-relaxed selection:bg-blue-600">
{`-- ========================================================
-- SERVICENOW ENTERPRISE PORTAL - COMPLETE PRODUCTION SCHEMA
-- ========================================================

-- 1. USER PROFILES TABLE
CREATE TABLE IF NOT EXISTS user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  username TEXT,
  full_name TEXT,
  phone TEXT,
  employee_id TEXT,
  role TEXT DEFAULT 'Enterprise Employee',
  department TEXT,
  account_type TEXT DEFAULT 'user',
  account_status TEXT DEFAULT 'active',
  avatar_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Case-insensitive unique indices for username and employee_id
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_profiles_username_lower ON user_profiles (LOWER(username)) WHERE username IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_profiles_employee_id_lower ON user_profiles (LOWER(employee_id)) WHERE employee_id IS NOT NULL;

-- 2. INCIDENTS TABLE
CREATE TABLE IF NOT EXISTS incidents (
  id TEXT PRIMARY KEY,
  number TEXT UNIQUE NOT NULL,
  created_by_user_id UUID REFERENCES auth.users(id),
  caller TEXT,
  location TEXT,
  category TEXT,
  subcategory TEXT,
  cmdb_ci TEXT,
  impact TEXT,
  urgency TEXT,
  priority TEXT,
  short_description TEXT,
  description TEXT,
  opened_at TEXT,
  opened_by TEXT,
  contact_type TEXT,
  state TEXT DEFAULT 'Open',
  assignment_group TEXT,
  assigned_to TEXT,
  watch_list JSONB,
  work_notes_list JSONB,
  additional_comments TEXT,
  work_notes TEXT,
  activity_history JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. SERVICE REQUESTS TABLE
CREATE TABLE IF NOT EXISTS service_requests (
  id TEXT PRIMARY KEY,
  number TEXT UNIQUE NOT NULL,
  created_by_user_id UUID REFERENCES auth.users(id),
  item_name TEXT,
  requested_for TEXT,
  quantity INT,
  shipping_address TEXT,
  business_justification TEXT,
  urgency TEXT,
  state TEXT DEFAULT 'Submitted',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. CHANGE REQUESTS TABLE
CREATE TABLE IF NOT EXISTS change_requests (
  id TEXT PRIMARY KEY,
  number TEXT UNIQUE NOT NULL,
  created_by_user_id UUID REFERENCES auth.users(id),
  type TEXT,
  risk TEXT,
  impact TEXT,
  assignment_group TEXT,
  assigned_to TEXT,
  short_description TEXT,
  implementation_plan TEXT,
  backout_plan TEXT,
  test_plan TEXT,
  state TEXT DEFAULT 'New',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. PROBLEM TICKETS TABLE
CREATE TABLE IF NOT EXISTS problem_tickets (
  id TEXT PRIMARY KEY,
  number TEXT UNIQUE NOT NULL,
  created_by_user_id UUID REFERENCES auth.users(id),
  category TEXT,
  cmdb_ci TEXT,
  impact TEXT,
  urgency TEXT,
  priority TEXT,
  short_description TEXT,
  description TEXT,
  known_error BOOLEAN DEFAULT false,
  workaround TEXT,
  root_cause TEXT,
  state TEXT DEFAULT 'Assess',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 6. ATTACHMENTS TABLE
CREATE TABLE IF NOT EXISTS attachments (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL,
  ticket_number TEXT,
  file_name TEXT NOT NULL,
  file_type TEXT,
  file_size INT,
  file_url TEXT,
  uploaded_by TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 7. ENABLE ROW LEVEL SECURITY (RLS)
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE change_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE problem_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE attachments ENABLE ROW LEVEL SECURITY;

-- Helper function to check user role from user_profiles
CREATE OR REPLACE FUNCTION public.get_user_role(user_id UUID)
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT role FROM public.user_profiles WHERE id = user_id;
$$;

-- RLS POLICIES FOR USER_PROFILES
DROP POLICY IF EXISTS "Users can read own profile or staff can read all" ON user_profiles;
CREATE POLICY "Users can read own profile or staff can read all" ON user_profiles
  FOR SELECT USING (
    auth.uid() = id OR public.get_user_role(auth.uid()) IN ('Service Desk Agent', 'Service Desk Manager', 'IT Administrator')
  );

DROP POLICY IF EXISTS "Users can insert own profile" ON user_profiles;
CREATE POLICY "Users can insert own profile" ON user_profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users update own editable profile fields" ON user_profiles;
CREATE POLICY "Users update own editable profile fields" ON user_profiles
  FOR UPDATE USING (auth.uid() = id OR public.get_user_role(auth.uid()) = 'IT Administrator');

-- RLS POLICIES FOR INCIDENTS
DROP POLICY IF EXISTS "Incident Read Access" ON incidents;
CREATE POLICY "Incident Read Access" ON incidents FOR SELECT USING (
  created_by_user_id = auth.uid() OR public.get_user_role(auth.uid()) IN ('Service Desk Agent', 'Service Desk Manager', 'IT Administrator')
);

DROP POLICY IF EXISTS "Incident Insert Access" ON incidents;
CREATE POLICY "Incident Insert Access" ON incidents FOR INSERT WITH CHECK (
  created_by_user_id = auth.uid() OR auth.uid() IS NOT NULL
);

DROP POLICY IF EXISTS "Incident Update Access" ON incidents;
CREATE POLICY "Incident Update Access" ON incidents FOR UPDATE USING (
  created_by_user_id = auth.uid() OR public.get_user_role(auth.uid()) IN ('Service Desk Agent', 'Service Desk Manager', 'IT Administrator')
);

-- 8. STORAGE BUCKET FOR FILE ATTACHMENTS
INSERT INTO storage.buckets (id, name, public)
VALUES ('ticket-attachments', 'ticket-attachments', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public Access Ticket Attachments" ON storage.objects;
CREATE POLICY "Public Access Ticket Attachments"
ON storage.objects FOR ALL
USING (bucket_id = 'ticket-attachments')
WITH CHECK (bucket_id = 'ticket-attachments');`}
                </pre>
                <button
                  onClick={() => {
                    const fullSql = `-- ========================================================\n-- SERVICENOW ENTERPRISE PORTAL - COMPLETE SUPABASE SCHEMA\n-- ========================================================\n\n-- 1. INCIDENTS TABLE\nCREATE TABLE IF NOT EXISTS incidents (\n  id TEXT PRIMARY KEY,\n  number TEXT NOT NULL,\n  caller TEXT,\n  location TEXT,\n  category TEXT,\n  subcategory TEXT,\n  cmdb_ci TEXT,\n  impact TEXT,\n  urgency TEXT,\n  priority TEXT,\n  short_description TEXT,\n  description TEXT,\n  opened_at TEXT,\n  opened_by TEXT,\n  contact_type TEXT,\n  state TEXT,\n  assignment_group TEXT,\n  assigned_to TEXT,\n  watch_list JSONB,\n  work_notes_list JSONB,\n  additional_comments TEXT,\n  work_notes TEXT,\n  activity_history JSONB,\n  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()\n);\n\n-- 2. SERVICE REQUESTS TABLE\nCREATE TABLE IF NOT EXISTS service_requests (\n  id TEXT PRIMARY KEY,\n  number TEXT NOT NULL,\n  item_name TEXT,\n  requested_for TEXT,\n  quantity INT,\n  shipping_address TEXT,\n  business_justification TEXT,\n  urgency TEXT,\n  state TEXT DEFAULT 'Submitted',\n  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()\n);\n\n-- 3. CHANGE REQUESTS TABLE\nCREATE TABLE IF NOT EXISTS change_requests (\n  id TEXT PRIMARY KEY,\n  number TEXT NOT NULL,\n  type TEXT,\n  risk TEXT,\n  impact TEXT,\n  assignment_group TEXT,\n  assigned_to TEXT,\n  short_description TEXT,\n  implementation_plan TEXT,\n  backout_plan TEXT,\n  test_plan TEXT,\n  state TEXT DEFAULT 'New',\n  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()\n);\n\n-- 4. PROBLEM TICKETS TABLE\nCREATE TABLE IF NOT EXISTS problem_tickets (\n  id TEXT PRIMARY KEY,\n  number TEXT NOT NULL,\n  category TEXT,\n  cmdb_ci TEXT,\n  impact TEXT,\n  urgency TEXT,\n  priority TEXT,\n  short_description TEXT,\n  description TEXT,\n  known_error BOOLEAN DEFAULT false,\n  workaround TEXT,\n  root_cause TEXT,\n  state TEXT DEFAULT 'Assess',\n  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()\n);\n\n-- 5. ATTACHMENTS TABLE\nCREATE TABLE IF NOT EXISTS attachments (\n  id TEXT PRIMARY KEY,\n  ticket_id TEXT NOT NULL,\n  ticket_number TEXT,\n  file_name TEXT NOT NULL,\n  file_type TEXT,\n  file_size INT,\n  file_url TEXT,\n  uploaded_by TEXT,\n  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()\n);\n\n-- 6. USER PROFILES TABLE\nCREATE TABLE IF NOT EXISTS user_profiles (\n  id TEXT PRIMARY KEY,\n  email TEXT UNIQUE NOT NULL,\n  full_name TEXT,\n  role TEXT,\n  department TEXT,\n  avatar_url TEXT,\n  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()\n);\n\n-- 7. ENABLE ROW LEVEL SECURITY (RLS) FOR ALL TABLES\nALTER TABLE incidents ENABLE ROW LEVEL SECURITY;\nALTER TABLE service_requests ENABLE ROW LEVEL SECURITY;\nALTER TABLE change_requests ENABLE ROW LEVEL SECURITY;\nALTER TABLE problem_tickets ENABLE ROW LEVEL SECURITY;\nALTER TABLE attachments ENABLE ROW LEVEL SECURITY;\nALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;\n\n-- 8. POLICIES (IDEMPOTENT SAFE)\nDROP POLICY IF EXISTS "Public Read/Write Incidents" ON incidents;\nCREATE POLICY "Public Read/Write Incidents" ON incidents FOR ALL USING (true) WITH CHECK (true);\n\nDROP POLICY IF EXISTS "Public Read/Write Requests" ON service_requests;\nCREATE POLICY "Public Read/Write Requests" ON service_requests FOR ALL USING (true) WITH CHECK (true);\n\nDROP POLICY IF EXISTS "Public Read/Write Changes" ON change_requests;\nCREATE POLICY "Public Read/Write Changes" ON change_requests FOR ALL USING (true) WITH CHECK (true);\n\nDROP POLICY IF EXISTS "Public Read/Write Problems" ON problem_tickets;\nCREATE POLICY "Public Read/Write Problems" ON problem_tickets FOR ALL USING (true) WITH CHECK (true);\n\nDROP POLICY IF EXISTS "Public Read/Write Attachments" ON attachments;\nCREATE POLICY "Public Read/Write Attachments" ON attachments FOR ALL USING (true) WITH CHECK (true);\n\nDROP POLICY IF EXISTS "Public Read/Write User Profiles" ON user_profiles;\nCREATE POLICY "Public Read/Write User Profiles" ON user_profiles FOR ALL USING (true) WITH CHECK (true);\n\n-- 9. STORAGE BUCKET FOR FILE ATTACHMENTS\nINSERT INTO storage.buckets (id, name, public)\nVALUES ('ticket-attachments', 'ticket-attachments', true)\nON CONFLICT (id) DO NOTHING;\n\nDROP POLICY IF EXISTS "Public Access Ticket Attachments" ON storage.objects;\nCREATE POLICY "Public Access Ticket Attachments"\nON storage.objects FOR ALL\nUSING (bucket_id = 'ticket-attachments')\nWITH CHECK (bucket_id = 'ticket-attachments');`;
                    navigator.clipboard.writeText(fullSql);
                    setCopiedSql(true);
                    setTimeout(() => setCopiedSql(false), 2500);
                  }}
                  className="absolute top-2 right-2 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-white rounded text-[10px] font-semibold flex items-center gap-1 border border-slate-700 cursor-pointer"
                >
                  {copiedSql ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedSql ? 'Copied Full SQL Script!' : 'Copy SQL Script'}</span>
                </button>
              </div>

              <div className="flex items-center justify-between pt-2">
                <a
                  href={`https://supabase.com/dashboard/project/${SUPABASE_PROJECT_ID}/sql/new`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] rounded transition-colors shadow-xs"
                >
                  <span>Open Supabase SQL Editor</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                <button
                  onClick={() => setShowSqlModal(false)}
                  className="px-3.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold text-[11px] rounded cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LOOKUP PICKER MODAL */}
      {lookupField && LOOKUP_DATA[lookupField] && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-lg shadow-xl border border-slate-300 w-full max-w-md overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-4 py-3 bg-[#1E293B] text-white flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-[13px]">
                <Search className="w-4 h-4 text-blue-400" />
                <span>{LOOKUP_DATA[lookupField].label}</span>
              </div>
              <button onClick={() => setLookupField(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            
            <div className="p-3 border-b border-slate-200 bg-slate-50">
              <input
                type="text"
                value={lookupSearch}
                onChange={(e) => setLookupSearch(e.target.value)}
                placeholder="Type to filter list..."
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500"
                autoFocus
              />
            </div>

            <div className="p-2 overflow-y-auto flex-1 divide-y divide-slate-100">
              {LOOKUP_DATA[lookupField].items
                .filter(item => item.toLowerCase().includes(lookupSearch.toLowerCase()))
                .map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      if (lookupField) {
                        handleInputChange(lookupField, item);
                        showToast(`Selected ${lookupField}: ${item}`);
                      }
                      setLookupField(null);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-blue-50 text-slate-800 font-medium text-[12px] flex items-center justify-between transition-colors rounded cursor-pointer group"
                  >
                    <span>{item}</span>
                    <span className="text-[10px] text-slate-400 group-hover:text-blue-600 font-sans">Select &rarr;</span>
                  </button>
                ))}
              {LOOKUP_DATA[lookupField].items.filter(item => item.toLowerCase().includes(lookupSearch.toLowerCase())).length === 0 && (
                <div className="p-4 text-center text-slate-500 text-[12px]">
                  No records match "{lookupSearch}".
                </div>
              )}
            </div>

            <div className="p-3 bg-slate-100 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setLookupField(null)}
                className="px-3.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 text-[11px] font-semibold rounded cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RESOLUTION MODAL */}
      {showResolutionModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-300 w-full max-w-lg overflow-hidden">
            <div className="px-5 py-3.5 bg-indigo-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <CheckSquare className="w-4 h-4 text-emerald-400" />
                <span>Resolve Incident — {currentIncident.number}</span>
              </div>
              <button 
                type="button" 
                onClick={() => setShowResolutionModal(false)} 
                className="text-white/80 hover:text-white p-1 rounded hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-700">
              <div className="p-3 bg-indigo-50/80 border border-indigo-200 rounded-lg space-y-1">
                <div className="font-semibold text-indigo-950 flex items-center justify-between">
                  <span>Incident: <strong className="font-mono">{currentIncident.number}</strong></span>
                  <span className="text-[11px] bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded font-mono font-bold">Priority: {currentIncident.priority}</span>
                </div>
                <div className="text-[11px] text-indigo-900 line-clamp-1">{currentIncident.shortDescription || 'No description provided'}</div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-800 mb-1.5">
                  Resolution Code <span className="text-red-500">*</span>
                </label>
                <select
                  value={resolutionCodeInput}
                  onChange={(e) => setResolutionCodeInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white cursor-pointer"
                >
                  <option value="Solved (Permanently)">Solved (Permanently)</option>
                  <option value="Solved (Workaround Provided)">Solved (Workaround Provided)</option>
                  <option value="Solved (Caller Error)">Solved (Caller Error)</option>
                  <option value="Solved (Vendor / 3rd Party Fix)">Solved (Vendor / 3rd Party Fix)</option>
                  <option value="Closed - Not Reproducible">Closed - Not Reproducible</option>
                  <option value="Duplicate Ticket">Duplicate Ticket</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-800 mb-1.5">
                  Resolution Notes <span className="text-red-500">* (Mandatory)</span>
                </label>
                <textarea
                  rows={4}
                  value={resolutionNotesInput}
                  onChange={(e) => setResolutionNotesInput(e.target.value)}
                  placeholder="Document resolution steps, root cause, and customer verification details..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 font-sans"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowResolutionModal(false)}
                className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-xs rounded-md transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmResolution}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-bold text-xs rounded-md transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <CheckSquare className="w-4 h-4" />
                <span>Confirm Resolution</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REOPEN INCIDENT MODAL */}
      {showReopenModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-300 w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-amber-800 text-white flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <RotateCcw className="w-4 h-4 text-amber-200" />
                <span>Reopen Incident — {currentIncident.number}</span>
              </div>
              <button 
                type="button" 
                onClick={() => setShowReopenModal(false)} 
                className="text-white/80 hover:text-white p-1 rounded hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-700">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 text-[11px]">
                Reopening resets state to <strong>In Progress</strong> and assigns it back to the triage queue.
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-800 mb-1.5">
                  Reopen Reason <span className="text-red-500">* (Mandatory)</span>
                </label>
                <textarea
                  rows={3}
                  value={reopenReasonInput}
                  onChange={(e) => setReopenReasonInput(e.target.value)}
                  placeholder="State why the issue has reoccurred or why resolution was incomplete..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 font-sans"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowReopenModal(false)}
                className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-xs rounded-md transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReopen}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white font-bold text-xs rounded-md transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Confirm Reopen</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ESCALATION MODAL */}
      {showEscalationModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-lg shadow-xl border border-slate-300 w-full max-w-md overflow-hidden">
            <div className="px-4 py-3 bg-[#1E293B] text-white flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-[13px]">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                <span>Escalate Incident {currentIncident.number}</span>
              </div>
              <button onClick={() => setShowEscalationModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-[12px]">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Escalation Tier / Level *</label>
                <select
                  value={escalationLevelInput}
                  onChange={(e) => setEscalationLevelInput(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="Level 1 - Lead Engineer">Level 1 - Lead Engineer</option>
                  <option value="Level 2 - Engineering Manager">Level 2 - Engineering Manager</option>
                  <option value="Level 3 - Director / VP Incident Management">Level 3 - Director / VP Incident Management</option>
                  <option value="Executive Taskforce">Executive Taskforce</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Reassign to Escalation Group</label>
                <select
                  value={escalationGroupInput}
                  onChange={(e) => setEscalationGroupInput(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="Service Desk L2">Service Desk L2</option>
                  <option value="Network Engineering">Network Engineering</option>
                  <option value="Cloud Infrastructure">Cloud Infrastructure</option>
                  <option value="Database Reliability">Database Reliability</option>
                  <option value="Application Security">Application Security</option>
                  <option value="ITSM Operations">ITSM Operations</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Escalation Reason & Notes *</label>
                <textarea
                  rows={3}
                  value={escalationReasonInput}
                  onChange={(e) => setEscalationReasonInput(e.target.value)}
                  placeholder="Explain why this ticket requires immediate escalation..."
                  className="w-full px-3 py-2 border border-slate-300 rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 font-sans"
                />
              </div>
            </div>

            <div className="p-3 bg-slate-100 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowEscalationModal(false)}
                className="px-3.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 text-[11px] font-semibold rounded cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleEscalateTicket}
                className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold rounded cursor-pointer flex items-center gap-1"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Confirm Escalation</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WATCHLIST MODAL */}
      {watchlistField && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-lg shadow-xl border border-slate-300 w-full max-w-md overflow-hidden">
            <div className="px-4 py-3 bg-[#1E293B] text-white flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-[13px]">
                <Users className="w-4 h-4 text-emerald-400" />
                <span>Edit {watchlistField === 'watchList' ? 'Watch List' : 'Work Notes List'}</span>
              </div>
              <button onClick={() => setWatchlistField(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <label className="block text-slate-700 font-semibold text-[11px]">
                Add Recipient Email or Name:
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={watchlistInput}
                  onChange={(e) => setWatchlistInput(e.target.value)}
                  placeholder="e.g., manager@enterprise.com"
                  className="flex-1 px-3 py-1.5 border border-slate-300 rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!watchlistInput.trim()) return;
                    const listKey = watchlistField;
                    const currentList = currentIncident[listKey] || [];
                    if (!currentList.includes(watchlistInput.trim())) {
                      const updated = {
                        ...currentIncident,
                        [listKey]: [...currentList, watchlistInput.trim()]
                      };
                      setCurrentIncident(updated);
                      setIncidentsList(prev => prev.map(inc => inc.id === updated.id ? updated : inc));
                      syncToSupabase(updated);
                      showToast(`Added ${watchlistInput.trim()} to ${watchlistField}`);
                    }
                    setWatchlistInput('');
                  }}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[11px] rounded cursor-pointer"
                >
                  Add
                </button>
              </div>

              <div className="space-y-1.5 pt-2">
                <div className="text-slate-600 text-[11px] font-bold">Current Recipients:</div>
                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 bg-slate-50 border border-slate-200 rounded">
                  {(currentIncident[watchlistField] || []).length === 0 && (
                    <span className="text-slate-400 text-[11px] italic">No members added yet</span>
                  )}
                  {(currentIncident[watchlistField] || []).map((member: string, idx: number) => (
                    <span key={idx} className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-blue-100 text-blue-900 rounded-full text-[11px] font-medium border border-blue-200">
                      <span>{member}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const listKey = watchlistField;
                          const updatedList = (currentIncident[listKey] || []).filter((m: string) => m !== member);
                          const updated = { ...currentIncident, [listKey]: updatedList };
                          setCurrentIncident(updated);
                          setIncidentsList(prev => prev.map(inc => inc.id === updated.id ? updated : inc));
                          syncToSupabase(updated);
                          showToast(`Removed ${member}`);
                        }}
                        className="hover:text-red-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-3 bg-slate-100 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setWatchlistField(null)}
                className="px-3.5 py-1.5 bg-slate-800 text-white hover:bg-slate-700 text-[11px] font-semibold rounded cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* KNOWLEDGE BASE READER MODAL */}
      {selectedKbArticle && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-lg shadow-xl border border-slate-300 w-full max-w-xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-4 py-3 bg-[#1E293B] text-white flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-[13px]">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span>ServiceNow Knowledge Base - {selectedKbArticle.id}</span>
              </div>
              <button onClick={() => setSelectedKbArticle(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <h3 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-2">
                {selectedKbArticle.title}
              </h3>

              <div className="flex items-center gap-4 text-[11px] text-slate-500">
                <span>Category: <strong>{selectedKbArticle.category}</strong></span>
                <span>Views: <strong>{selectedKbArticle.views}</strong></span>
              </div>

              <pre className="p-4 bg-slate-50 border border-slate-200 rounded text-slate-800 text-[12px] whitespace-pre-wrap font-sans leading-relaxed">
                {selectedKbArticle.content}
              </pre>
            </div>

            <div className="p-3 bg-slate-100 border-t border-slate-200 flex justify-between items-center">
              <button
                onClick={() => {
                  handleInputChange('workNotes', `Applied Knowledge Article ${selectedKbArticle.id}: ${selectedKbArticle.title}\n\nResolution steps referenced from KB article.`);
                  setSelectedKbArticle(null);
                  showToast(`Attached ${selectedKbArticle.id} to Work Notes!`);
                }}
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-semibold text-[11px] rounded cursor-pointer transition-colors"
              >
                Attach KB Solution to Work Notes
              </button>
              <button
                onClick={() => setSelectedKbArticle(null)}
                className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 text-[11px] font-semibold rounded cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* COMPOSE EMAIL NOTIFICATION MODAL */}
      {showEmailModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-lg shadow-xl border border-slate-300 w-full max-w-lg overflow-hidden flex flex-col">
            <div className="px-4 py-3 bg-[#1E293B] text-white flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-[13px]">
                <Mail className="w-4 h-4 text-blue-400" />
                <span>Compose Incident Email Notification</span>
              </div>
              <button onClick={() => setShowEmailModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">To (Recipient):</label>
                <input
                  type="text"
                  value={emailRecipient}
                  onChange={(e) => setEmailRecipient(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Subject:</label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Message Body:</label>
                <textarea
                  rows={5}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded text-slate-900 text-[12px] focus:outline-none focus:border-blue-500 font-sans"
                />
              </div>
            </div>

            <div className="p-3 bg-slate-100 border-t border-slate-200 flex justify-end gap-2">
              <button
                onClick={() => setShowEmailModal(false)}
                className="px-3.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 text-[11px] font-semibold rounded cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  showToast(`Email notification dispatched to ${emailRecipient}!`);
                  setShowEmailModal(false);
                }}
                className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold rounded cursor-pointer"
              >
                Send Email
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HELP & DOCUMENTATION MODAL */}
      {showHelpModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-lg shadow-xl border border-slate-300 w-full max-w-xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-4 py-3 bg-[#1E293B] text-white flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-[13px]">
                <HelpCircle className="w-4 h-4 text-emerald-400" />
                <span>ServiceNow Enterprise Portal - Operational Guide</span>
              </div>
              <button onClick={() => setShowHelpModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1 text-[12px] text-slate-800 leading-relaxed">
              <div className="p-3 bg-blue-50 border border-blue-200 rounded text-blue-900 font-semibold">
                Welcome to the ServiceNow Utah / Vancouver Classic UI Incident Management Center.
              </div>

              <div>
                <h4 className="font-bold text-slate-900 text-[13px] mb-1">1. Live Data Sync & Supabase Backend</h4>
                <p className="text-slate-600">
                  Every field change, work note, attachment, and state transition automatically synchronizes with your Supabase database in real-time. Use the <strong>Supabase DB</strong> button in the header to view or copy the SQL schema.
                </p>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 text-[13px] mb-1">2. Module Ribbon & Ticket Switcher</h4>
                <p className="text-slate-600">
                  Switch between <strong>Incident</strong>, <strong>Service Request</strong>, <strong>Change Management</strong>, and <strong>Problem Management</strong> modules directly from the top ribbon.
                </p>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 text-[13px] mb-1">3. File Attachments & Automatic Bucket Storage</h4>
                <p className="text-slate-600">
                  Click the <strong>Paperclip</strong> icon in the header to attach files. Files are uploaded directly to Supabase Storage (<code className="bg-slate-100 px-1 rounded text-slate-800 font-mono">ticket-attachments</code>).
                </p>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 text-[13px] mb-1">4. Work Notes & Activity Logs</h4>
                <p className="text-slate-600">
                  Post internal <strong>Work Notes</strong> or customer-facing <strong>Additional Comments</strong> to log updates straight into the timeline.
                </p>
              </div>
            </div>

            <div className="p-3 bg-slate-100 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setShowHelpModal(false)}
                className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-semibold text-[11px] rounded cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PERSONALIZE FORM / SETTINGS MODAL */}
      {showSettingsModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-lg shadow-xl border border-slate-300 w-full max-w-md overflow-hidden">
            <div className="px-4 py-3 bg-[#1E293B] text-white flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-[13px]">
                <Settings className="w-4 h-4 text-blue-400" />
                <span>Personalize Form Layout & Preferences</span>
              </div>
              <button onClick={() => setShowSettingsModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 text-[12px]">
              <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded">
                <div>
                  <div className="font-bold text-slate-900">Compact Density View</div>
                  <div className="text-[11px] text-slate-500">Reduces field padding for high-density screens</div>
                </div>
                <input
                  type="checkbox"
                  checked={compactMode}
                  onChange={(e) => {
                    setCompactMode(e.target.checked);
                    showToast(e.target.checked ? 'Compact view enabled' : 'Standard view restored');
                  }}
                  className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded">
                <div>
                  <div className="font-bold text-slate-900">Auto-Expand Activity Notes</div>
                  <div className="text-[11px] text-slate-500">Keep Notes section open by default</div>
                </div>
                <input
                  type="checkbox"
                  checked={notesExpanded}
                  onChange={(e) => setNotesExpanded(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                />
              </div>

              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded text-[11px]">
                <strong>ServiceNow Version:</strong> Utah Patch 4 (Build 2026.08)
              </div>
            </div>

            <div className="p-3 bg-slate-100 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setShowSettingsModal(false)}
                className="px-4 py-1.5 bg-slate-800 text-white font-semibold text-[11px] rounded cursor-pointer"
              >
                Save Preferences
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE INCIDENT CONFIRMATION MODAL */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-300 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-rose-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                <span className="font-bold text-sm">Delete Ticket ({currentIncident.number})</span>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                disabled={isDeleting}
                className="text-white/80 hover:text-white p-1 rounded hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs text-slate-700">
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900 space-y-1">
                <p className="font-bold text-rose-950 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>Permanent Ticket Removal</span>
                </p>
                <p className="text-[11px] text-rose-800">
                  Are you sure you want to delete incident <strong className="font-mono font-bold text-rose-950">{currentIncident.number}</strong>? All associated activity logs and notes will be removed.
                </p>
              </div>

              <div className="bg-slate-50 p-2.5 rounded border border-slate-200 text-[11px] space-y-1">
                <div><strong>Short Description:</strong> {currentIncident.shortDescription || 'N/A'}</div>
                <div><strong>Caller:</strong> {currentIncident.caller || 'N/A'}</div>
                <div><strong>State:</strong> {currentIncident.state || 'Open'}</div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                disabled={isDeleting}
                className="px-3.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-xs rounded transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteIncident}
                disabled={isDeleting}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeleting ? 'Deleting...' : 'Confirm Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
