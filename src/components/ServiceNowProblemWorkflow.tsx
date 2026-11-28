import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Menu,
  Paperclip,
  Activity,
  SlidersHorizontal,
  Search,
  Info,
  Calendar,
  Filter,
  X,
  Plus,
  Trash2,
  Eye,
  Download,
  Upload,
  FileText,
  CheckCircle2,
  Link as LinkIcon,
  Sparkles,
  Clock,
  AlertCircle,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';
import {
  User,
  ServiceNowIncident,
  TicketAttachment,
  ActivityItem,
  getTicketModuleCategory
} from '../types';
import { AttachmentViewerModal } from './AttachmentViewerModal';
import {
  saveTicketToIDB,
  deleteTicketFromIDB,
  getNextSequentialNumberSync,
  saveAttachmentToStorage,
  getAttachmentsForTicketFromStorage
} from '../lib/idbDatabase';
import { supabase } from '../lib/supabase';
import { ProblemManagementHub, ProblemHubView } from './ProblemManagementHub';
import {
  detectSimilarIncidentClusters,
  getProblemKBArticles,
  publishProblemToKB,
  syncProblemToRelatedIncidents
} from '../lib/problemOperations';

interface ServiceNowProblemWorkflowProps {
  user: User;
  initialData?: ServiceNowIncident | null;
  showToast?: (msg: string) => void;
  incidentsList: ServiceNowIncident[];
  setIncidentsList: React.Dispatch<React.SetStateAction<ServiceNowIncident[]>>;
  onBackToPortal?: () => void;
  onSwitchCategory?: (cat: string) => void;
}

type ProblemBottomTab = 'Analysis' | 'Related Records' | 'Work notes' | 'Resolution' | 'Approval';
type SidebarViewMode = 'form' | 'open' | 'resolved' | 'all' | ProblemHubView;

const APPROVER_DIRECTORY = [
  { name: 'Sarah Jenkins', role: 'Problem Manager', email: 'sarah.jenkins@enterprise.com' },
  { name: 'Rajesh Kulkarni', role: 'IT Manager', email: 'rajesh.kulkarni@enterprise.com' },
  { name: 'Emily Carter', role: 'Change Manager', email: 'emily.carter@enterprise.com' },
  { name: 'Marcus Bennett', role: 'Senior Problem Manager', email: 'marcus.bennett@enterprise.com' },
  { name: 'Ananya Deshmukh', role: 'IT Operations Manager', email: 'ananya.deshmukh@enterprise.com' },
  { name: 'Daniel Morales', role: 'Change Advisory Board Lead', email: 'daniel.morales@enterprise.com' }
] as const;

const resolveApproverEntry = (value?: string) => {
  if (!value) return APPROVER_DIRECTORY[0];
  const normalized = value.trim().toLowerCase();
  return (
    APPROVER_DIRECTORY.find(
      item =>
        item.name.toLowerCase() === normalized ||
        item.email.toLowerCase() === normalized ||
        item.role.toLowerCase() === normalized
    ) || APPROVER_DIRECTORY[0]
  );
};

const AUTHORIZED_APPROVER_ROLES = [
  'IT Administrator',
  'Problem Manager',
  'IT Manager',
  'Change Manager',
  'Manager',
  'Admin'
];

const CATEGORY_OPTIONS = [
  'Email',
  'Hardware',
  'Software',
  'Network',
  'Database',
  'Infrastructure',
  'Security',
  'Access / Identity',
  'Inquiry / Help'
];

const SUBCATEGORY_MAP: Record<string, string[]> = {
  Email: ['Outlook', 'Exchange Online', 'Mail Flow / Routing', 'Calendar & Shared Mailbox', 'Spam / Filtering'],
  Hardware: ['Laptop / Workstation', 'Docking Station', 'Server Hardware', 'Printer / Peripheral', 'Storage Array'],
  Software: ['Microsoft 365', 'ERP / SAP', 'Browser / Web App', 'Operating System', 'Custom Application'],
  Network: ['VPN', 'Wi-Fi / Wireless', 'DNS / DHCP', 'Firewall / Routing', 'WAN / ISP Link'],
  Database: ['SQL Server', 'PostgreSQL', 'Oracle DB', 'Replication / Sync', 'Performance / Indexing'],
  Infrastructure: ['Cloud Platform', 'Virtualization / VM', 'Active Directory', 'Load Balancer', 'Backup & Recovery'],
  Security: ['SSO / MFA', 'Endpoint Protection', 'Certificate Expiry', 'Access Policy', 'Vulnerability'],
  'Access / Identity': ['Account Lockout', 'Role / Permissions', 'License Provisioning', 'Password Sync'],
  'Inquiry / Help': ['General Inquiry', 'Documentation', 'Configuration Guidance']
};

const ASSIGNMENT_GROUPS = [
  { name: 'Problem Management', manager: 'Sarah Jenkins', email: 'problem.mgmt@enterprise.com', members: 8 },
  { name: 'Email & Messaging Ops', manager: 'Alice Thomas', email: 'messaging.ops@enterprise.com', members: 6 },
  { name: 'Service Desk L2', manager: 'Alex Mercer', email: 'servicedesk.l2@enterprise.com', members: 14 },
  { name: 'Network Engineering', manager: 'David Chen', email: 'neteng@enterprise.com', members: 9 },
  { name: 'Database Reliability', manager: 'Priya Nair', email: 'dba.sre@enterprise.com', members: 5 },
  { name: 'Cloud Infrastructure', manager: 'Michael Brooks', email: 'cloud.infra@enterprise.com', members: 11 },
  { name: 'Security Operations', manager: 'Elena Rostova', email: 'secops@enterprise.com', members: 7 }
];

const ASSIGNEE_DIRECTORY = [
  { name: 'Alice Thomas', role: 'Senior Problem Coordinator', email: 'alice.thomas@enterprise.com', department: 'Problem Management' },
  { name: 'Alex Mercer', role: 'Lead Systems Engineer', email: 'alex.mercer@enterprise.com', department: 'IT Operations' },
  { name: 'Jashmi KS', role: 'Service Desk Specialist', email: 'jashmiks29@gmail.com', department: 'IT Operations' },
  { name: 'Sarah Jenkins', role: 'ITSM Problem Manager', email: 'sarah.jenkins@enterprise.com', department: 'Service Management' },
  { name: 'David Chen', role: 'Principal Network Architect', email: 'david.chen@enterprise.com', department: 'Network Engineering' },
  { name: 'Priya Nair', role: 'Database Reliability Engineer', email: 'priya.nair@enterprise.com', department: 'Database Reliability' },
  { name: 'Michael Brooks', role: 'Cloud Messaging Engineer', email: 'michael.brooks@enterprise.com', department: 'Cloud Infrastructure' }
];

const RESOLUTION_CODES = [
  '',
  'Fix Applied',
  'Permanent Fix Deployed',
  'Workaround Implemented',
  'Risk Accepted',
  'Duplicate',
  'Canceled'
];

const formatDateTime = (date: Date = new Date()): string => {
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

const toDatetimeLocalValue = (val: string): string => {
  if (!val) return '';
  const cleaned = val.trim().replace(' ', 'T');
  if (cleaned.length >= 16) return cleaned.substring(0, 16);
  return '';
};

const fromDatetimeLocalValue = (val: string): string => {
  if (!val) return '';
  const base = val.replace('T', ' ');
  return base.length === 16 ? `${base}:00` : base;
};

const normalizeStoredDate = (val?: string): string => {
  if (!val) return '';
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(val)) return val.substring(0, 19);
  const parsed = new Date(val);
  if (!isNaN(parsed.getTime())) return formatDateTime(parsed);
  return val;
};

export const ServiceNowProblemWorkflow: React.FC<ServiceNowProblemWorkflowProps> = ({
  user,
  initialData,
  showToast: parentShowToast,
  incidentsList,
  setIncidentsList,
  onBackToPortal,
  onSwitchCategory
}) => {
  const isExistingProblem = Boolean(
    initialData &&
    getTicketModuleCategory(initialData) === 'Problem Management' &&
    initialData.number
  );

  // Local toast notification
  const [localToast, setLocalToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = (msg: string) => {
    setLocalToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setLocalToast(null), 3200);
    if (parentShowToast) parentShowToast(msg);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Sidebar & Navigation state
  const [showSidebar, setShowSidebar] = useState<boolean>(true);
  const [sidebarFilter, setSidebarFilter] = useState<string>('');
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    'Self-Service': false,
    'Service Catalog': false,
    Incidents: false,
    Problems: true,
    Changes: false,
    Requests: false,
    'Catalog Tasks': false,
    Configuration: false,
    Reports: false
  });
  const [sidebarView, setSidebarView] = useState<SidebarViewMode>('form');
  const [activeNavItem, setActiveNavItem] = useState<
    'create' | 'open' | 'resolved' | 'all' | 'similar' | 'operations' | 'kb' | 'reports'
  >('open');
  const [listSearch, setListSearch] = useState<string>('');
  const [kbArticleCount, setKbArticleCount] = useState<number>(() => getProblemKBArticles().length);
  const similarClustersCount = useMemo(
    () => detectSimilarIncidentClusters(incidentsList).length,
    [incidentsList]
  );

  // Keyboard shortcut Ctrl+B / Cmd+B to toggle sidebar (matching Request workflow)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setShowSidebar(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Form Record Identity
  const [recordId, setRecordId] = useState<string>(() => {
    if (isExistingProblem && initialData?.id) return initialData.id;
    return '';
  });
  const [prbNumber, setPrbNumber] = useState<string>(() => {
    if (isExistingProblem && initialData?.number) return initialData.number;
    return getNextSequentialNumberSync('PRB', incidentsList);
  });

  // Main Problem Form Fields (Left Column)
  const [shortDescription, setShortDescription] = useState<string>(() =>
    isExistingProblem ? (initialData?.shortDescription || '') : ''
  );
  const [description, setDescription] = useState<string>(() =>
    isExistingProblem ? (initialData?.description || '') : ''
  );
  const [problemCategory, setProblemCategory] = useState<string>(() => {
    if (isExistingProblem) {
      if (initialData?.problemCategory) return initialData.problemCategory;
      return 'Email';
    }
    return 'Email';
  });
  const [subcategory, setSubcategory] = useState<string>(() => {
    if (isExistingProblem) {
      if (initialData?.subcategory && initialData.subcategory !== '-- None --') return initialData.subcategory;
      return 'Outlook';
    }
    return 'Outlook';
  });
  const [assignmentGroup, setAssignmentGroup] = useState<string>(() =>
    isExistingProblem ? (initialData?.assignmentGroup || 'Problem Management') : 'Problem Management'
  );

  // Main Problem Form Fields (Right Column)
  const [state, setState] = useState<ServiceNowIncident['state']>(() =>
    isExistingProblem ? (initialData?.state || 'In Progress') : 'In Progress'
  );
  const [priority, setPriority] = useState<string>(() =>
    isExistingProblem ? (initialData?.priority || '2 - High') : '2 - High'
  );
  const [impact, setImpact] = useState<string>(() =>
    isExistingProblem ? (initialData?.impact || '2 - Medium') : '2 - Medium'
  );
  const [urgency, setUrgency] = useState<string>(() =>
    isExistingProblem ? (initialData?.urgency || '2 - Medium') : '2 - Medium'
  );
  const [assignedTo, setAssignedTo] = useState<string>(() =>
    isExistingProblem ? (initialData?.assignedTo || '') : ''
  );
  const [rootCause, setRootCause] = useState<string>(() =>
    isExistingProblem ? (initialData?.rootCause || initialData?.rcaSummary || '') : ''
  );

  // Bottom Tab: Analysis
  const [activeTab, setActiveTab] = useState<ProblemBottomTab>('Analysis');
  const [problemStatement, setProblemStatement] = useState<string>(() =>
    isExistingProblem ? (initialData?.problemStatement || '') : ''
  );
  const [rootCauseAnalysis, setRootCauseAnalysis] = useState<string>(() =>
    isExistingProblem ? (initialData?.rootCauseAnalysis || initialData?.rcaSummary || '') : ''
  );
  const [workaround, setWorkaround] = useState<string>(() =>
    isExistingProblem ? (initialData?.workaround || '') : ''
  );
  const [permanentFix, setPermanentFix] = useState<string>(() =>
    isExistingProblem ? (initialData?.permanentFix || '') : ''
  );

  // Timestamps (Right side of Analysis Tab)
  const [openedAt, setOpenedAt] = useState<string>(() => {
    if (isExistingProblem && (initialData?.openedAt || initialData?.createdAt)) {
      return normalizeStoredDate(initialData.openedAt || initialData.createdAt);
    }
    return formatDateTime(new Date());
  });
  const [updatedAt, setUpdatedAt] = useState<string>(() => {
    if (isExistingProblem && initialData?.updatedAt) {
      return normalizeStoredDate(initialData.updatedAt);
    }
    return formatDateTime(new Date());
  });
  const [resolvedAt, setResolvedAt] = useState<string>(() =>
    isExistingProblem ? normalizeStoredDate(initialData?.resolvedAt) : ''
  );
  const [closedAt, setClosedAt] = useState<string>(() =>
    isExistingProblem ? normalizeStoredDate(initialData?.closedAt) : ''
  );

  // Bottom Tab: Related Records
  const [relatedIncidents, setRelatedIncidents] = useState<string[]>(() =>
    isExistingProblem && Array.isArray(initialData?.relatedIncidents) ? initialData.relatedIncidents : []
  );
  const [relatedChangeNumber, setRelatedChangeNumber] = useState<string>(() =>
    isExistingProblem ? (initialData?.relatedChangeNumber || '') : ''
  );
  const [selectedIncidentToLink, setSelectedIncidentToLink] = useState<string>('');
  const [customIncidentInput, setCustomIncidentInput] = useState<string>('');

  // Bottom Tab: Work notes & Activity
  const [workNoteDraft, setWorkNoteDraft] = useState<string>('');
  const [activityHistory, setActivityHistory] = useState<ActivityItem[]>(() =>
    isExistingProblem && Array.isArray(initialData?.activityHistory) ? initialData.activityHistory : []
  );

  // Bottom Tab: Resolution
  const [resolutionCode, setResolutionCode] = useState<string>(() =>
    isExistingProblem ? (initialData?.resolutionCode || '') : ''
  );
  const [resolutionNotes, setResolutionNotes] = useState<string>(() =>
    isExistingProblem ? (initialData?.resolutionNotes || '') : ''
  );
  const [knownError, setKnownError] = useState<boolean>(() =>
    isExistingProblem ? Boolean(initialData?.knownError) : false
  );
  const [knownErrorStatus, setKnownErrorStatus] = useState<string>(() =>
    isExistingProblem ? (initialData?.knownErrorStatus || 'RCA In Progress') : 'RCA In Progress'
  );
  const [resolvedBy, setResolvedBy] = useState<string>(() =>
    isExistingProblem ? (initialData?.resolvedBy || '') : ''
  );
  const [closedBy, setClosedBy] = useState<string>(() =>
    isExistingProblem ? (initialData?.closedBy || '') : ''
  );

  // Bottom Tab: Approval
  const [approvalStatus, setApprovalStatus] = useState<'Requested' | 'Approved' | 'Rejected'>(() =>
    isExistingProblem && (initialData?.approvalStatus === 'Approved' || initialData?.approvalStatus === 'Rejected' || initialData?.approvalStatus === 'Requested')
      ? initialData.approvalStatus
      : 'Requested'
  );
  const [approver, setApprover] = useState<string>(() =>
    resolveApproverEntry(isExistingProblem ? initialData?.approver : undefined).name
  );
  const selectedApprover = useMemo(() => resolveApproverEntry(approver), [approver]);
  const [approvalDate, setApprovalDate] = useState<string>(() =>
    isExistingProblem ? normalizeStoredDate(initialData?.approvalDate) : ''
  );
  const [approvalComments, setApprovalComments] = useState<string>(() =>
    isExistingProblem ? (initialData?.approvalComments || '') : ''
  );

  const isAuthorizedApprover = AUTHORIZED_APPROVER_ROLES.includes(String(user?.role || '').trim());

  // Attachments
  const [attachments, setAttachments] = useState<TicketAttachment[]>(() => {
    if (isExistingProblem) {
      if (Array.isArray(initialData?.attachments) && initialData.attachments.length > 0) {
        return initialData.attachments;
      }
      const key = initialData?.id || initialData?.number || '';
      if (key) return getAttachmentsForTicketFromStorage(key);
    }
    return [];
  });
  const [showAttachmentsModal, setShowAttachmentsModal] = useState<boolean>(false);
  const [uploadingAttachment, setUploadingAttachment] = useState<boolean>(false);
  const [viewingAttachment, setViewingAttachment] = useState<TicketAttachment | null>(null);

  // Interactive Popovers & Modals
  const [showGroupLookup, setShowGroupLookup] = useState<boolean>(false);
  const [showGroupInfo, setShowGroupInfo] = useState<boolean>(false);
  const [showAssigneeLookup, setShowAssigneeLookup] = useState<boolean>(false);
  const [showAssigneeInfo, setShowAssigneeInfo] = useState<boolean>(false);
  const [showOptionsMenu, setShowOptionsMenu] = useState<boolean>(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<boolean>(false);
  const [openDatePicker, setOpenDatePicker] = useState<'opened' | 'updated' | 'resolved' | 'closed' | 'approval' | null>(null);

  // Track whether user has made edits to enable safe debounced auto-save
  const hasUserEditedRef = useRef<boolean>(false);
  const isHydratingRef = useRef<boolean>(false);
  const autoSaveTimerRef = useRef<number | null>(null);
  const workNotesInputRef = useRef<HTMLTextAreaElement | null>(null);

  // Load any saved attachments from storage when record changes
  useEffect(() => {
    const key = recordId || prbNumber;
    if (!key) return;
    const stored = getAttachmentsForTicketFromStorage(key);
    if (stored.length > 0) {
      setAttachments(prev => {
        const map = new Map<string, TicketAttachment>();
        prev.forEach(a => map.set(a.id, a));
        stored.forEach(a => {
          if (!map.has(a.id)) map.set(a.id, a);
        });
        return Array.from(map.values());
      });
    }
  }, [recordId, prbNumber]);

  // All Problem records from incidentsList
  const problemRecords = useMemo(() => {
    return incidentsList
      .filter(t => getTicketModuleCategory(t) === 'Problem Management')
      .sort((a, b) => new Date(b.updatedAt || b.openedAt || 0).getTime() - new Date(a.updatedAt || a.openedAt || 0).getTime());
  }, [incidentsList]);

  // Available Incidents & Changes for Related Records linking
  const availableIncidents = useMemo(() => {
    return incidentsList.filter(t => getTicketModuleCategory(t) === 'Incident');
  }, [incidentsList]);

  const availableChanges = useMemo(() => {
    return incidentsList.filter(t => getTicketModuleCategory(t) === 'Change Management');
  }, [incidentsList]);

  // Subcategories for active Category
  const subcategoryOptions = useMemo(() => {
    const base = SUBCATEGORY_MAP[problemCategory] || ['Outlook', 'Application', 'Infrastructure', 'Other'];
    if (subcategory && !base.includes(subcategory)) {
      return [subcategory, ...base];
    }
    return base;
  }, [problemCategory, subcategory]);

  const categoryOptions = useMemo(() => {
    if (problemCategory && !CATEGORY_OPTIONS.includes(problemCategory)) {
      return [problemCategory, ...CATEGORY_OPTIONS];
    }
    return CATEGORY_OPTIONS;
  }, [problemCategory]);

  // Helper to hydrate form from any saved Problem record
  const loadProblemIntoForm = (rec: ServiceNowIncident) => {
    isHydratingRef.current = true;
    hasUserEditedRef.current = false;

    setRecordId(rec.id || `prb-${String(rec.number || Date.now()).toLowerCase()}`);
    setPrbNumber(rec.number || getNextSequentialNumberSync('PRB', incidentsList));
    setShortDescription(rec.shortDescription || '');
    setDescription(rec.description || '');
    setProblemCategory(rec.problemCategory || 'Email');
    setSubcategory(rec.subcategory && rec.subcategory !== '-- None --' ? rec.subcategory : 'Outlook');
    setAssignmentGroup(rec.assignmentGroup || 'Problem Management');
    setState(rec.state || 'In Progress');
    setPriority(rec.priority || '2 - High');
    setImpact(rec.impact || '2 - Medium');
    setUrgency(rec.urgency || '2 - Medium');
    setAssignedTo(rec.assignedTo || '');
    setRootCause(rec.rootCause || rec.rcaSummary || '');
    setProblemStatement(rec.problemStatement || '');
    setRootCauseAnalysis(rec.rootCauseAnalysis || rec.rcaSummary || '');
    setWorkaround(rec.workaround || '');
    setPermanentFix(rec.permanentFix || '');
    setOpenedAt(normalizeStoredDate(rec.openedAt || rec.createdAt) || formatDateTime(new Date()));
    setUpdatedAt(normalizeStoredDate(rec.updatedAt) || formatDateTime(new Date()));
    setResolvedAt(normalizeStoredDate(rec.resolvedAt));
    setClosedAt(normalizeStoredDate(rec.closedAt));
    setRelatedIncidents(Array.isArray(rec.relatedIncidents) ? rec.relatedIncidents : []);
    setRelatedChangeNumber(rec.relatedChangeNumber || '');
    setWorkNoteDraft('');
    setActivityHistory(Array.isArray(rec.activityHistory) ? rec.activityHistory : []);
    setResolutionCode(rec.resolutionCode || '');
    setResolutionNotes(rec.resolutionNotes || '');
    setKnownError(Boolean(rec.knownError));
    setKnownErrorStatus(rec.knownErrorStatus || 'RCA In Progress');
    setResolvedBy(rec.resolvedBy || '');
    setClosedBy(rec.closedBy || '');
    setApprovalStatus(
      rec.approvalStatus === 'Approved' || rec.approvalStatus === 'Rejected' || rec.approvalStatus === 'Requested'
        ? rec.approvalStatus
        : 'Requested'
    );
    setApprover(resolveApproverEntry(rec.approver).name);
    setApprovalDate(normalizeStoredDate(rec.approvalDate));
    setApprovalComments(rec.approvalComments || '');

    const storedAtts = getAttachmentsForTicketFromStorage(rec.id || rec.number || '');
    const mergedAttMap = new Map<string, TicketAttachment>();
    (rec.attachments || []).forEach(a => { if (a?.id) mergedAttMap.set(a.id, a); });
    storedAtts.forEach(a => { if (a?.id && !mergedAttMap.has(a.id)) mergedAttMap.set(a.id, a); });
    setAttachments(Array.from(mergedAttMap.values()));

    setSidebarView('form');
    setActiveNavItem(rec.state === 'Resolved' || rec.state === 'Closed' ? 'resolved' : 'open');

    window.setTimeout(() => {
      isHydratingRef.current = false;
    }, 50);
  };

  // Start a brand new Problem record
  const handleStartNewProblem = () => {
    isHydratingRef.current = true;
    hasUserEditedRef.current = false;

    const nowStr = formatDateTime(new Date());
    const nextNum = getNextSequentialNumberSync('PRB', incidentsList);

    setRecordId('');
    setPrbNumber(nextNum);
    setShortDescription('');
    setDescription('');
    setProblemCategory('Email');
    setSubcategory('Outlook');
    setAssignmentGroup('Problem Management');
    setState('In Progress');
    setPriority('2 - High');
    setImpact('2 - Medium');
    setUrgency('2 - Medium');
    setAssignedTo('');
    setRootCause('');
    setProblemStatement('');
    setRootCauseAnalysis('');
    setWorkaround('');
    setPermanentFix('');
    setOpenedAt(nowStr);
    setUpdatedAt(nowStr);
    setResolvedAt('');
    setClosedAt('');
    setRelatedIncidents([]);
    setRelatedChangeNumber('');
    setWorkNoteDraft('');
    setActivityHistory([]);
    setResolutionCode('');
    setResolutionNotes('');
    setKnownError(false);
    setKnownErrorStatus('RCA In Progress');
    setResolvedBy('');
    setClosedBy('');
    setApprovalStatus('Requested');
    setApprover(APPROVER_DIRECTORY[0].name);
    setApprovalDate('');
    setApprovalComments('');
    setAttachments([]);
    setActiveTab('Analysis');
    setSidebarView('form');
    setActiveNavItem('create');

    window.setTimeout(() => {
      isHydratingRef.current = false;
    }, 50);
    notify(`Created new Problem draft ${nextNum}`);
  };

  // Build canonical ServiceNowIncident payload from current form state
  const buildProblemRecord = (overrides?: Partial<ServiceNowIncident>): ServiceNowIncident => {
    const nowFormatted = formatDateTime(new Date());
    const canonicalNum = (overrides?.number || prbNumber || getNextSequentialNumberSync('PRB', incidentsList)).trim().toUpperCase();
    const stableId = overrides?.id || recordId || `prb-${canonicalNum.toLowerCase()}`;

    const effectiveShortDesc =
      overrides?.shortDescription !== undefined
        ? overrides.shortDescription
        : shortDescription.trim() || problemStatement.trim() || `${problemCategory} - ${subcategory} Problem`;

    const effectiveUpdated = overrides?.updatedAt ?? nowFormatted;

    return {
      id: stableId,
      number: canonicalNum,
      caller: initialData?.caller || user?.name || 'Jashmi KS',
      callerEmployeeId: initialData?.callerEmployeeId || user?.employeeId || 'EMP-668',
      altContactNumber: initialData?.altContactNumber || user?.phone || '+1 555-0668',
      location: initialData?.location || 'Grand Rapids HQ',
      // Keep module category as 'Problem Management' so dashboard counters & filters stay 100% consistent
      category: 'Problem Management',
      problemCategory: overrides?.problemCategory ?? problemCategory,
      subcategory: overrides?.subcategory ?? subcategory,
      cmdbCi: initialData?.cmdbCi || subcategory || 'Enterprise Service',
      impact: overrides?.impact ?? impact,
      urgency: overrides?.urgency ?? urgency,
      priority: overrides?.priority ?? priority,
      shortDescription: effectiveShortDesc,
      description: overrides?.description ?? description,
      openedAt: overrides?.openedAt ?? (openedAt || nowFormatted),
      openedBy: initialData?.openedBy || user?.name || 'Jashmi KS',
      contactType: initialData?.contactType || 'Self-service',
      state: overrides?.state ?? state,
      assignmentGroup: overrides?.assignmentGroup ?? assignmentGroup,
      assignedTo: overrides?.assignedTo ?? assignedTo,
      watchList: initialData?.watchList || [],
      workNotesList: initialData?.workNotesList || [],
      additionalComments: '',
      workNotes: overrides?.workNotes ?? (workNoteDraft || initialData?.workNotes || ''),
      activityHistory: overrides?.activityHistory ?? activityHistory,
      rootCause: overrides?.rootCause ?? rootCause,
      rcaSummary: overrides?.rcaSummary ?? (rootCause || rootCauseAnalysis),
      problemStatement: overrides?.problemStatement ?? problemStatement,
      rootCauseAnalysis: overrides?.rootCauseAnalysis ?? rootCauseAnalysis,
      workaround: overrides?.workaround ?? workaround,
      permanentFix: overrides?.permanentFix ?? permanentFix,
      relatedIncidents: overrides?.relatedIncidents ?? relatedIncidents,
      relatedChangeNumber: overrides?.relatedChangeNumber ?? relatedChangeNumber,
      knownError: overrides?.knownError ?? knownError,
      knownErrorStatus: overrides?.knownErrorStatus ?? knownErrorStatus,
      resolutionCode: overrides?.resolutionCode ?? resolutionCode,
      resolutionNotes: overrides?.resolutionNotes ?? resolutionNotes,
      resolvedBy: overrides?.resolvedBy ?? resolvedBy,
      resolvedAt: overrides?.resolvedAt ?? resolvedAt,
      closedBy: overrides?.closedBy ?? closedBy,
      closedAt: overrides?.closedAt ?? closedAt,
      approvalStatus: overrides?.approvalStatus ?? approvalStatus,
      approver: overrides?.approver ?? approver,
      approvalDate: overrides?.approvalDate ?? approvalDate,
      approvalComments: overrides?.approvalComments ?? approvalComments,
      attachments: overrides?.attachments ?? attachments,
      createdAt: initialData?.createdAt || openedAt || nowFormatted,
      updatedAt: effectiveUpdated,
      created_by_user_id: initialData?.created_by_user_id || user?.id || null,
      created_by_employee_id: initialData?.created_by_employee_id || user?.employeeId || null
    };
  };

  // Persist to IndexedDB + React state + Supabase
  const persistProblemRecord = async (
    options?: {
      overrides?: Partial<ServiceNowIncident>;
      toastMessage?: string;
      activitySummary?: string;
      activityWorkNote?: string;
      silent?: boolean;
    }
  ) => {
    const nowFormatted = formatDateTime(new Date());
    let nextActivityHistory = options?.overrides?.activityHistory ?? activityHistory;

    if (options?.activitySummary) {
      const entry: ActivityItem = {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowFormatted,
        user: user?.name || 'Jashmi KS',
        actionSummary: options.activitySummary,
        workNotes: options.activityWorkNote
      };
      nextActivityHistory = [entry, ...nextActivityHistory];
      setActivityHistory(nextActivityHistory);
    }

    const record = buildProblemRecord({
      ...options?.overrides,
      activityHistory: nextActivityHistory,
      updatedAt: nowFormatted
    });

    setRecordId(record.id);
    setUpdatedAt(nowFormatted);

    try {
      await saveTicketToIDB(record);
    } catch (err) {
      console.warn('IDB save warning for Problem:', err);
    }

    setIncidentsList(prev => {
      const exists = prev.some(
        t =>
          (t.id && t.id.toLowerCase() === record.id.toLowerCase()) ||
          (t.number && t.number.toUpperCase() === record.number.toUpperCase())
      );
      if (exists) {
        return prev.map(t =>
          (t.id && t.id.toLowerCase() === record.id.toLowerCase()) ||
          (t.number && t.number.toUpperCase() === record.number.toUpperCase())
            ? record
            : t
        );
      }
      return [record, ...prev];
    });

    try {
      await supabase.from('problem_tickets').upsert([
        {
          id: record.id,
          number: record.number,
          category: record.problemCategory || problemCategory,
          cmdb_ci: record.subcategory || subcategory,
          impact: record.impact,
          urgency: record.urgency,
          priority: record.priority,
          short_description: record.shortDescription,
          description: record.description || '',
          known_error: Boolean(record.knownError),
          workaround: record.workaround || '',
          root_cause: record.rootCause || record.rootCauseAnalysis || '',
          state: record.state
        }
      ]);
      await supabase.from('incidents').upsert([
        {
          id: record.id,
          number: record.number,
          caller: record.caller,
          category: 'Problem Management',
          subcategory: record.subcategory,
          impact: record.impact,
          urgency: record.urgency,
          priority: record.priority,
          short_description: record.shortDescription,
          description: record.description || '',
          opened_at: record.openedAt,
          opened_by: record.openedBy,
          state: record.state,
          assignment_group: record.assignmentGroup,
          assigned_to: record.assignedTo,
          work_notes: record.workNotes || '',
          activity_history: record.activityHistory || [],
          resolution_notes: record.resolutionNotes || null,
          resolved_by: record.resolvedBy || null,
          resolved_at: record.resolvedAt || null,
          closed_by: record.closedBy || null,
          closed_at: record.closedAt || null,
          updated_at: new Date().toISOString()
        }
      ]);
    } catch {
      // Offline / local-only mode works seamlessly via IndexedDB
    }

    if (!options?.silent && options?.toastMessage) {
      notify(options.toastMessage);
    }
    return record;
  };

  const markEdited = () => {
    if (!isHydratingRef.current) {
      hasUserEditedRef.current = true;
    }
  };

  // Debounced auto-save whenever any form field is edited by the user
  useEffect(() => {
    if (!hasUserEditedRef.current || isHydratingRef.current) return;
    if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);

    autoSaveTimerRef.current = window.setTimeout(() => {
      persistProblemRecord({ silent: true });
    }, 650);

    return () => {
      if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    };
  }, [
    prbNumber,
    shortDescription,
    description,
    problemCategory,
    subcategory,
    assignmentGroup,
    state,
    priority,
    impact,
    urgency,
    assignedTo,
    rootCause,
    problemStatement,
    rootCauseAnalysis,
    workaround,
    permanentFix,
    openedAt,
    resolvedAt,
    closedAt,
    relatedIncidents,
    relatedChangeNumber,
    resolutionCode,
    resolutionNotes,
    knownError,
    knownErrorStatus,
    resolvedBy,
    closedBy,
    approvalStatus,
    approver,
    approvalDate,
    approvalComments
  ]);

  // Approval Actions (Authorized Approvers Only)
  const handleApproveProblem = async () => {
    if (!isAuthorizedApprover) {
      notify('Only authorized approvers can approve or reject this problem.');
      return;
    }
    if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    hasUserEditedRef.current = false;
    const nowStr = formatDateTime(new Date());
    setApprovalStatus('Approved');
    setApprovalDate(nowStr);

    await persistProblemRecord({
      overrides: {
        approvalStatus: 'Approved',
        approver,
        approvalDate: nowStr,
        approvalComments
      },
      activitySummary: `Problem ${prbNumber} approved by ${user?.name || approver} (${approver})`,
      activityWorkNote: approvalComments.trim() || undefined,
      toastMessage: `Problem ${prbNumber} approved and saved.`
    });
  };

  const handleRejectProblem = async () => {
    if (!isAuthorizedApprover) {
      notify('Only authorized approvers can approve or reject this problem.');
      return;
    }
    if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    hasUserEditedRef.current = false;
    const nowStr = formatDateTime(new Date());
    setApprovalStatus('Rejected');
    setApprovalDate(nowStr);

    await persistProblemRecord({
      overrides: {
        approvalStatus: 'Rejected',
        approver,
        approvalDate: nowStr,
        approvalComments
      },
      activitySummary: `Problem ${prbNumber} rejected by ${user?.name || approver} (${approver})`,
      activityWorkNote: approvalComments.trim() || undefined,
      toastMessage: `Problem ${prbNumber} rejected and saved.`
    });
  };

  // Action Button: Update
  const handleUpdate = async () => {
    if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    hasUserEditedRef.current = false;
    await persistProblemRecord({
      activitySummary: `Updated Problem ${prbNumber} (State: ${state}, Priority: ${priority})`,
      toastMessage: `Problem ${prbNumber} saved successfully.`
    });
  };

  // Action Button: Resolve
  const handleResolve = async () => {
    if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    hasUserEditedRef.current = false;
    const nowStr = formatDateTime(new Date());
    const nextResolvedAt = resolvedAt || nowStr;
    const nextResolvedBy = resolvedBy || user?.name || 'Jashmi KS';
    const nextResolutionCode = resolutionCode || 'Fix Applied';

    setState('Resolved');
    setResolvedAt(nextResolvedAt);
    setResolvedBy(nextResolvedBy);
    setResolutionCode(nextResolutionCode);

    const savedProblem = await persistProblemRecord({
      overrides: {
        state: 'Resolved',
        resolvedAt: nextResolvedAt,
        resolvedBy: nextResolvedBy,
        resolutionCode: nextResolutionCode
      },
      activitySummary: `Problem ${prbNumber} marked as Resolved`,
      activityWorkNote: permanentFix || workaround || resolutionNotes || undefined,
      toastMessage: `Problem ${prbNumber} resolved and saved.`
    });

    // Background sync: update linked incidents & publish documented solution to Knowledge Base
    if (savedProblem) {
      if (Array.isArray(savedProblem.relatedIncidents) && savedProblem.relatedIncidents.length > 0) {
        const { updatedIncidents } = await syncProblemToRelatedIncidents({
          problem: savedProblem,
          allTickets: incidentsList,
          actorName: nextResolvedBy,
          resolveLinkedIncidents: true
        });
        if (updatedIncidents.length > 0) {
          const updatedMap = new Map(updatedIncidents.map(u => [u.number.toUpperCase(), u]));
          setIncidentsList(prev => prev.map(t => updatedMap.get(String(t.number || '').toUpperCase()) || t));
        }
      }
      if (
        savedProblem.permanentFix?.trim() ||
        savedProblem.workaround?.trim() ||
        savedProblem.resolutionNotes?.trim() ||
        savedProblem.knownError
      ) {
        const { allArticles } = publishProblemToKB(savedProblem, nextResolvedBy);
        setKbArticleCount(allArticles.length);
      }
    }
  };

  // Action Button: Close
  const handleClose = async () => {
    if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    hasUserEditedRef.current = false;
    const nowStr = formatDateTime(new Date());
    const nextResolvedAt = resolvedAt || nowStr;
    const nextClosedAt = closedAt || nowStr;
    const nextClosedBy = closedBy || user?.name || 'Jashmi KS';
    const nextResolvedBy = resolvedBy || user?.name || 'Jashmi KS';

    setState('Closed');
    setResolvedAt(nextResolvedAt);
    setResolvedBy(nextResolvedBy);
    setClosedAt(nextClosedAt);
    setClosedBy(nextClosedBy);

    const savedProblem = await persistProblemRecord({
      overrides: {
        state: 'Closed',
        resolvedAt: nextResolvedAt,
        resolvedBy: nextResolvedBy,
        closedAt: nextClosedAt,
        closedBy: nextClosedBy
      },
      activitySummary: `Problem ${prbNumber} closed`,
      activityWorkNote: resolutionNotes || permanentFix || undefined,
      toastMessage: `Problem ${prbNumber} closed and saved.`
    });

    // Background sync: update linked incidents & publish documented solution to Knowledge Base
    if (savedProblem) {
      if (Array.isArray(savedProblem.relatedIncidents) && savedProblem.relatedIncidents.length > 0) {
        const { updatedIncidents } = await syncProblemToRelatedIncidents({
          problem: savedProblem,
          allTickets: incidentsList,
          actorName: nextClosedBy,
          resolveLinkedIncidents: true
        });
        if (updatedIncidents.length > 0) {
          const updatedMap = new Map(updatedIncidents.map(u => [u.number.toUpperCase(), u]));
          setIncidentsList(prev => prev.map(t => updatedMap.get(String(t.number || '').toUpperCase()) || t));
        }
      }
      if (
        savedProblem.permanentFix?.trim() ||
        savedProblem.workaround?.trim() ||
        savedProblem.resolutionNotes?.trim() ||
        savedProblem.knownError
      ) {
        const { allArticles } = publishProblemToKB(savedProblem, nextClosedBy);
        setKbArticleCount(allArticles.length);
      }
    }
  };

  // Post Work Note
  const handlePostWorkNote = async () => {
    const trimmed = workNoteDraft.trim();
    if (!trimmed) {
      notify('Please enter a work note before posting.');
      return;
    }
    setWorkNoteDraft('');
    await persistProblemRecord({
      overrides: { workNotes: '' },
      activitySummary: 'Added Work Note',
      activityWorkNote: trimmed,
      toastMessage: 'Work note saved to activity stream.'
    });
  };

  // Link Related Incident
  const handleLinkIncident = async (incNumber: string) => {
    const clean = incNumber.trim().toUpperCase();
    if (!clean) return;
    if (relatedIncidents.includes(clean)) {
      notify(`${clean} is already linked to ${prbNumber}.`);
      return;
    }
    const nextLinked = [...relatedIncidents, clean];
    setRelatedIncidents(nextLinked);
    setSelectedIncidentToLink('');
    setCustomIncidentInput('');
    await persistProblemRecord({
      overrides: { relatedIncidents: nextLinked },
      activitySummary: `Linked Related Incident ${clean}`,
      toastMessage: `Linked ${clean} to ${prbNumber} and saved.`
    });
  };

  const handleUnlinkIncident = async (incNumber: string) => {
    const nextLinked = relatedIncidents.filter(n => n !== incNumber);
    setRelatedIncidents(nextLinked);
    await persistProblemRecord({
      overrides: { relatedIncidents: nextLinked },
      activitySummary: `Removed Related Incident ${incNumber}`,
      toastMessage: `Unlinked ${incNumber} and saved.`
    });
  };

  // Attachment Upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingAttachment(true);
    try {
      const fileExt = file.name.split('.').pop()?.toLowerCase() || 'file';
      const stableTicketId = recordId || `prb-${prbNumber.toLowerCase()}`;
      const filePath = `${stableTicketId}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;

      let dataUrl = '';
      try {
        dataUrl = await new Promise<string>(resolve => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => resolve('');
          reader.readAsDataURL(file);
        });
      } catch {}

      let textContent: string | undefined = undefined;
      const isText =
        file.type.startsWith('text/') ||
        ['txt', 'log', 'json', 'csv', 'xml', 'md', 'js', 'ts', 'sql', 'yml'].includes(fileExt);
      if (isText) {
        try {
          textContent = await file.text();
        } catch {}
      }

      let publicUrl = dataUrl;
      try {
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('ticket-attachments')
          .upload(filePath, file, { upsert: true });
        if (!uploadError && uploadData) {
          const { data: urlRes } = supabase.storage.from('ticket-attachments').getPublicUrl(filePath);
          if (urlRes?.publicUrl) publicUrl = urlRes.publicUrl;
        }
      } catch {}

      const newAtt: TicketAttachment = {
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ticket_id: stableTicketId,
        ticket_number: prbNumber,
        file_name: file.name,
        file_type: file.type || fileExt,
        file_size: file.size,
        file_url: publicUrl,
        data_url: dataUrl,
        text_content: textContent,
        uploaded_by: user?.name || 'Jashmi KS',
        created_at: new Date().toISOString()
      };

      saveAttachmentToStorage(newAtt);
      try {
        await supabase.from('attachments').insert([
          {
            id: newAtt.id,
            ticket_id: newAtt.ticket_id,
            ticket_number: newAtt.ticket_number,
            file_name: newAtt.file_name,
            file_type: newAtt.file_type,
            file_size: newAtt.file_size,
            file_url: newAtt.file_url,
            uploaded_by: newAtt.uploaded_by
          }
        ]);
      } catch {}

      const updatedAtts = [newAtt, ...attachments];
      setAttachments(updatedAtts);
      await persistProblemRecord({
        overrides: { attachments: updatedAtts },
        activitySummary: `Attached file "${file.name}"`,
        toastMessage: `Attachment "${file.name}" uploaded and saved.`
      });
    } finally {
      setUploadingAttachment(false);
      e.target.value = '';
    }
  };

  const handleDeleteAttachment = async (attId: string, fileName: string) => {
    const filtered = attachments.filter(a => a.id !== attId);
    setAttachments(filtered);
    if (viewingAttachment?.id === attId) setViewingAttachment(null);
    try {
      await supabase.from('attachments').delete().eq('id', attId);
    } catch {}
    await persistProblemRecord({
      overrides: { attachments: filtered },
      activitySummary: `Removed attachment "${fileName}"`,
      toastMessage: `Removed attachment "${fileName}".`
    });
  };

  const handleDownloadAttachment = (att: TicketAttachment) => {
    const src = att.data_url || att.file_url;
    if (!src) return;
    const link = document.createElement('a');
    link.href = src;
    link.download = att.file_name || 'attachment';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Delete Problem Record
  const handleConfirmDelete = async () => {
    const targetId = recordId || `prb-${prbNumber.toLowerCase()}`;
    try {
      await deleteTicketFromIDB(prbNumber);
      if (targetId) await deleteTicketFromIDB(targetId);
      setIncidentsList(prev =>
        prev.filter(
          t =>
            t.id?.toLowerCase() !== targetId.toLowerCase() &&
            t.number?.toUpperCase() !== prbNumber.toUpperCase()
        )
      );
      setShowDeleteConfirm(false);
      notify(`Problem ${prbNumber} deleted.`);
      if (onBackToPortal) onBackToPortal();
    } catch {
      setShowDeleteConfirm(false);
    }
  };

  // Filtered Problem list for sidebar views (Open / Resolved / All)
  const filteredProblemList = useMemo(() => {
    let list = problemRecords;
    if (sidebarView === 'open') {
      list = list.filter(t => t.state !== 'Resolved' && t.state !== 'Closed');
    } else if (sidebarView === 'resolved') {
      list = list.filter(t => t.state === 'Resolved' || t.state === 'Closed');
    }
    if (listSearch.trim()) {
      const q = listSearch.toLowerCase();
      list = list.filter(
        t =>
          (t.number || '').toLowerCase().includes(q) ||
          (t.shortDescription || '').toLowerCase().includes(q) ||
          (t.problemCategory || '').toLowerCase().includes(q) ||
          (t.assignedTo || '').toLowerCase().includes(q) ||
          (t.state || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [problemRecords, sidebarView, listSearch]);

  // Sidebar sections
  const navSections = [
    { id: 'Self-Service', label: 'Self-Service', children: [{ label: 'Homepage', action: () => onBackToPortal?.() }] },
    { id: 'Service Catalog', label: 'Service Catalog', children: [{ label: 'Browse Catalog', action: () => onSwitchCategory?.('Request') }] },
    { id: 'Incidents', label: 'Incidents', children: [{ label: 'Create / View Incidents', action: () => onSwitchCategory?.('Incident') }] },
    { id: 'Problems', label: 'Problems', isProblems: true },
    { id: 'Changes', label: 'Changes', children: [{ label: 'Change Management', action: () => onSwitchCategory?.('Change Management') }] },
    { id: 'Requests', label: 'Requests', children: [{ label: 'Service Requests', action: () => onSwitchCategory?.('Request') }] },
    { id: 'Catalog Tasks', label: 'Catalog Tasks', children: [{ label: 'Open Catalog Tasks', action: () => onSwitchCategory?.('Request') }] },
    { id: 'Configuration', label: 'Configuration', children: [{ label: 'CI Overview (Portal)', action: () => onBackToPortal?.() }] },
    {
      id: 'Reports',
      label: 'Reports',
      children: [
        {
          label: 'Problem Analysis Reports',
          action: () => {
            setActiveNavItem('reports');
            setSidebarView('reports');
          }
        },
        { label: 'Analytics Dashboard', action: () => onBackToPortal?.() }
      ]
    }
  ];

  const toggleSection = (id: string) => {
    setExpandedSections(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const selectedGroupMeta = ASSIGNMENT_GROUPS.find(
    g => g.name.toLowerCase() === assignmentGroup.trim().toLowerCase()
  );
  const selectedAssigneeMeta = ASSIGNEE_DIRECTORY.find(
    u => u.name.toLowerCase() === assignedTo.trim().toLowerCase()
  );

  // Reusable Date/Time field with calendar popover (Green & White Portal Theme)
  const renderDateField = (
    label: string,
    fieldKey: 'opened' | 'updated' | 'resolved' | 'closed' | 'approval',
    value: string,
    onChange: (next: string) => void
  ) => (
    <div className="flex items-center gap-3 relative">
      <label className="w-20 text-right text-[12px] font-semibold text-slate-700 shrink-0">
        {label}
      </label>
      <div className="flex-1 flex items-center">
        <input
          type="text"
          value={value}
          onChange={e => {
            markEdited();
            onChange(e.target.value);
          }}
          placeholder="YYYY-MM-DD HH:mm:ss"
          className="flex-1 min-w-0 px-2.5 py-1.5 bg-white border border-slate-300 rounded-l text-[12px] font-mono text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
        />
        <button
          type="button"
          onClick={() => setOpenDatePicker(prev => (prev === fieldKey ? null : fieldKey))}
          className="px-2.5 py-1.5 bg-[#F8FAFC] hover:bg-[#E6F4EA] border border-l-0 border-slate-300 rounded-r text-slate-600 hover:text-[#137333] cursor-pointer flex items-center justify-center transition-colors"
          title={`Pick ${label} date & time`}
        >
          <Calendar className="w-3.5 h-3.5" />
        </button>
      </div>

      {openDatePicker === fieldKey && (
        <div className="absolute right-0 top-full mt-1.5 z-40 w-64 bg-white border border-slate-200 rounded-lg shadow-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-bold text-slate-800">
            <span>Set {label} Date & Time</span>
            <button
              type="button"
              onClick={() => setOpenDatePicker(null)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <input
            type="datetime-local"
            value={toDatetimeLocalValue(value)}
            onChange={e => {
              markEdited();
              onChange(fromDatetimeLocalValue(e.target.value));
            }}
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs text-slate-800 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
          />
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                markEdited();
                onChange(formatDateTime(new Date()));
                setOpenDatePicker(null);
              }}
              className="px-2.5 py-1 bg-[#E6F4EA] hover:bg-emerald-100 text-[#137333] font-bold text-[11px] rounded border border-emerald-200 cursor-pointer"
            >
              Set to Now
            </button>
            <button
              type="button"
              onClick={() => {
                markEdited();
                onChange('');
                setOpenDatePicker(null);
              }}
              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold text-[11px] rounded cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex flex-1 min-h-[calc(100vh-53px)] bg-[#F0F3F6] text-slate-800 font-sans text-[12px] selection:bg-emerald-100 selection:text-emerald-900 relative">
      {/* Toast Notification */}
      {localToast && (
        <div className="fixed top-16 right-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-lg shadow-xl text-xs font-semibold flex items-center gap-2 border border-slate-700">
          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{localToast}</span>
        </div>
      )}

      {/* LEFT SERVICENOW NAVIGATION SIDEBAR (Aligned with Portal Green & White Theme) */}
      {showSidebar ? (
        <aside className="w-56 bg-white text-slate-700 border-r border-slate-200 flex flex-col shrink-0 select-none relative transition-all duration-150 z-10 shadow-xs">
          {/* Filter navigator input header */}
          <div className="p-2 border-b border-slate-200 flex items-center gap-1.5 bg-[#FAFCFD]">
            <div className="relative flex-1">
              <Filter className="w-3 h-3 text-[#22995B] absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={sidebarFilter}
                onChange={e => setSidebarFilter(e.target.value)}
                placeholder="Filter navigator"
                className="w-full pl-7 pr-5 py-1 bg-white border border-slate-200 rounded text-[11px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B] transition-all"
              />
              {sidebarFilter && (
                <button
                  type="button"
                  onClick={() => setSidebarFilter('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowSidebar(false)}
              className="p-1 text-slate-400 hover:text-[#22995B] hover:bg-emerald-50 rounded transition-colors cursor-pointer"
              title="Collapse navigator (Ctrl+B)"
            >
              <PanelLeftClose className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Tree Navigation Menu */}
          <nav className="flex-1 overflow-y-auto p-2 space-y-1.5 text-[11px] bg-white">
            {navSections
              .filter(sec => {
                if (!sidebarFilter.trim()) return true;
                const q = sidebarFilter.toLowerCase();
                if (sec.label.toLowerCase().includes(q)) return true;
                if (
                  sec.isProblems &&
                  [
                    'create new',
                    'open',
                    'resolved',
                    'all',
                    'similar incidents',
                    'rfc',
                    'incident sync',
                    'knowledge base',
                    'reports'
                  ].some(x => x.includes(q))
                ) {
                  return true;
                }
                return false;
              })
              .map(sec => {
                const isExpanded = Boolean(expandedSections[sec.id]) || Boolean(sidebarFilter.trim());
                return (
                  <div key={sec.id} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => toggleSection(sec.id)}
                      className={`w-full px-2 py-1.5 rounded flex items-center justify-between transition-colors cursor-pointer text-left ${
                        sec.isProblems
                          ? 'text-slate-800 font-bold uppercase tracking-wider text-[10px]'
                          : 'text-slate-500 hover:text-slate-900 font-bold uppercase tracking-wider text-[10px]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        {isExpanded ? (
                          <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                        )}
                        <span>{sec.label}</span>
                      </span>
                    </button>

                    {/* Problems Sub-items */}
                    {sec.isProblems && isExpanded && (
                      <div className="space-y-0.5 pl-1">
                        <button
                          type="button"
                          onClick={handleStartNewProblem}
                          className={`w-full px-3 py-1.5 rounded text-left text-[11px] transition-colors cursor-pointer flex items-center justify-between relative ${
                            activeNavItem === 'create' && sidebarView === 'form'
                              ? 'bg-[#E6F4EA] text-[#137333] font-bold shadow-2xs'
                              : 'text-slate-600 hover:text-[#137333] hover:bg-emerald-50/70 font-medium'
                          }`}
                        >
                          {activeNavItem === 'create' && sidebarView === 'form' && (
                            <span className="absolute left-0 top-1 bottom-1 w-[3.5px] bg-[#22995B] rounded-r" />
                          )}
                          <span className={activeNavItem === 'create' && sidebarView === 'form' ? 'pl-1.5' : ''}>
                            Create New
                          </span>
                          {activeNavItem === 'create' && sidebarView === 'form' && (
                            <span className="w-2 h-2 rounded-full bg-[#22995B] inline-block ring-2 ring-emerald-200" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setActiveNavItem('open');
                            setSidebarView(prev => (prev === 'open' ? 'form' : 'open'));
                          }}
                          className={`w-full px-3 py-1.5 rounded text-left text-[11px] transition-colors cursor-pointer flex items-center justify-between relative ${
                            activeNavItem === 'open'
                              ? 'bg-[#E6F4EA] text-[#137333] font-bold shadow-2xs'
                              : 'text-slate-600 hover:text-[#137333] hover:bg-emerald-50/70 font-medium'
                          }`}
                        >
                          {activeNavItem === 'open' && (
                            <span className="absolute left-0 top-1 bottom-1 w-[3.5px] bg-[#22995B] rounded-r" />
                          )}
                          <span className={activeNavItem === 'open' ? 'pl-1.5' : ''}>Open</span>
                          <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${activeNavItem === 'open' ? 'bg-white text-[#137333] font-bold' : 'text-slate-400'}`}>
                            {problemRecords.filter(p => p.state !== 'Resolved' && p.state !== 'Closed').length}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setActiveNavItem('resolved');
                            setSidebarView('resolved');
                          }}
                          className={`w-full px-3 py-1.5 rounded text-left text-[11px] transition-colors cursor-pointer flex items-center justify-between relative ${
                            activeNavItem === 'resolved'
                              ? 'bg-[#E6F4EA] text-[#137333] font-bold shadow-2xs'
                              : 'text-slate-600 hover:text-[#137333] hover:bg-emerald-50/70 font-medium'
                          }`}
                        >
                          {activeNavItem === 'resolved' && (
                            <span className="absolute left-0 top-1 bottom-1 w-[3.5px] bg-[#22995B] rounded-r" />
                          )}
                          <span className={activeNavItem === 'resolved' ? 'pl-1.5' : ''}>Resolved</span>
                          <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${activeNavItem === 'resolved' ? 'bg-white text-[#137333] font-bold' : 'text-slate-400'}`}>
                            {problemRecords.filter(p => p.state === 'Resolved' || p.state === 'Closed').length}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setActiveNavItem('all');
                            setSidebarView('all');
                          }}
                          className={`w-full px-3 py-1.5 rounded text-left text-[11px] transition-colors cursor-pointer flex items-center justify-between relative ${
                            activeNavItem === 'all'
                              ? 'bg-[#E6F4EA] text-[#137333] font-bold shadow-2xs'
                              : 'text-slate-600 hover:text-[#137333] hover:bg-emerald-50/70 font-medium'
                          }`}
                        >
                          {activeNavItem === 'all' && (
                            <span className="absolute left-0 top-1 bottom-1 w-[3.5px] bg-[#22995B] rounded-r" />
                          )}
                          <span className={activeNavItem === 'all' ? 'pl-1.5' : ''}>All</span>
                          <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${activeNavItem === 'all' ? 'bg-white text-[#137333] font-bold' : 'text-slate-400'}`}>
                            {problemRecords.length}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setActiveNavItem('similar');
                            setSidebarView('similar');
                          }}
                          className={`w-full px-3 py-1.5 rounded text-left text-[11px] transition-colors cursor-pointer flex items-center justify-between relative ${
                            activeNavItem === 'similar'
                              ? 'bg-[#E6F4EA] text-[#137333] font-bold shadow-2xs'
                              : 'text-slate-600 hover:text-[#137333] hover:bg-emerald-50/70 font-medium'
                          }`}
                        >
                          {activeNavItem === 'similar' && (
                            <span className="absolute left-0 top-1 bottom-1 w-[3.5px] bg-[#22995B] rounded-r" />
                          )}
                          <span className={activeNavItem === 'similar' ? 'pl-1.5' : ''}>Similar Incidents</span>
                          <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${activeNavItem === 'similar' ? 'bg-white text-[#137333] font-bold' : 'text-slate-400'}`}>
                            {similarClustersCount}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setActiveNavItem('operations');
                            setSidebarView('operations');
                          }}
                          className={`w-full px-3 py-1.5 rounded text-left text-[11px] transition-colors cursor-pointer flex items-center justify-between relative ${
                            activeNavItem === 'operations'
                              ? 'bg-[#E6F4EA] text-[#137333] font-bold shadow-2xs'
                              : 'text-slate-600 hover:text-[#137333] hover:bg-emerald-50/70 font-medium'
                          }`}
                        >
                          {activeNavItem === 'operations' && (
                            <span className="absolute left-0 top-1 bottom-1 w-[3.5px] bg-[#22995B] rounded-r" />
                          )}
                          <span className={activeNavItem === 'operations' ? 'pl-1.5' : ''}>RFC & Incident Sync</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setActiveNavItem('kb');
                            setSidebarView('kb');
                          }}
                          className={`w-full px-3 py-1.5 rounded text-left text-[11px] transition-colors cursor-pointer flex items-center justify-between relative ${
                            activeNavItem === 'kb'
                              ? 'bg-[#E6F4EA] text-[#137333] font-bold shadow-2xs'
                              : 'text-slate-600 hover:text-[#137333] hover:bg-emerald-50/70 font-medium'
                          }`}
                        >
                          {activeNavItem === 'kb' && (
                            <span className="absolute left-0 top-1 bottom-1 w-[3.5px] bg-[#22995B] rounded-r" />
                          )}
                          <span className={activeNavItem === 'kb' ? 'pl-1.5' : ''}>Knowledge Base</span>
                          <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${activeNavItem === 'kb' ? 'bg-white text-[#137333] font-bold' : 'text-slate-400'}`}>
                            {kbArticleCount}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setActiveNavItem('reports');
                            setSidebarView('reports');
                          }}
                          className={`w-full px-3 py-1.5 rounded text-left text-[11px] transition-colors cursor-pointer flex items-center justify-between relative ${
                            activeNavItem === 'reports'
                              ? 'bg-[#E6F4EA] text-[#137333] font-bold shadow-2xs'
                              : 'text-slate-600 hover:text-[#137333] hover:bg-emerald-50/70 font-medium'
                          }`}
                        >
                          {activeNavItem === 'reports' && (
                            <span className="absolute left-0 top-1 bottom-1 w-[3.5px] bg-[#22995B] rounded-r" />
                          )}
                          <span className={activeNavItem === 'reports' ? 'pl-1.5' : ''}>Analysis Reports</span>
                        </button>
                      </div>
                    )}

                    {/* Other Navigation Children */}
                    {!sec.isProblems && isExpanded && sec.children && (
                      <div className="space-y-0.5 pl-1">
                        {sec.children.map(child => (
                          <button
                            key={child.label}
                            type="button"
                            onClick={child.action}
                            className="w-full px-3 py-1.5 text-left text-[11px] text-slate-600 hover:text-[#137333] hover:bg-emerald-50/70 rounded transition-colors cursor-pointer font-medium"
                          >
                            {child.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
          </nav>

          {/* Bottom Collapse Bar (Matches Request Workflow) */}
          <div
            onClick={() => setShowSidebar(false)}
            className="px-3 py-2.5 border-t border-slate-200 bg-[#F8FAFC] hover:bg-[#E6F4EA] flex items-center justify-between text-slate-600 hover:text-[#137333] cursor-pointer transition-colors text-[11px] group font-medium"
            title="Collapse navigator (Ctrl+B)"
          >
            <div className="flex items-center gap-2">
              <ChevronLeft className="w-3.5 h-3.5 text-slate-500 group-hover:text-[#22995B] group-hover:-translate-x-0.5 transition-all" />
              <span className="font-semibold">Collapse navigator</span>
            </div>
            <kbd className="text-[9px] bg-white text-slate-500 group-hover:text-[#137333] group-hover:border-emerald-300 px-1.5 py-0.5 rounded border border-slate-200 font-mono shadow-2xs">
              Ctrl+B
            </kbd>
          </div>

          {/* Vertical Collapse Bar Handle on Right Edge */}
          <button
            type="button"
            onClick={() => setShowSidebar(false)}
            className="absolute -right-3 top-1/2 -translate-y-1/2 w-3.5 h-10 bg-white hover:bg-[#E6F4EA] border border-slate-300 hover:border-[#22995B] rounded-r flex items-center justify-center text-slate-500 hover:text-[#22995B] shadow-sm cursor-pointer transition-all z-20"
            title="Collapse navigator (Ctrl+B)"
          >
            <ChevronLeft className="w-3 h-3" />
          </button>
        </aside>
      ) : (
        /* Collapsed Slim Vertical Rail (Matches Request Workflow) */
        <div className="w-11 bg-white text-slate-700 border-r border-slate-200 flex flex-col items-center py-2 shrink-0 select-none relative z-10 transition-all duration-150 shadow-xs">
          <button
            type="button"
            onClick={() => setShowSidebar(true)}
            className="p-1.5 text-slate-500 hover:text-[#22995B] hover:bg-[#E6F4EA] rounded-md transition-colors cursor-pointer"
            title="Expand navigator (Ctrl+B)"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>

          <div className="flex-1" />

          <button
            type="button"
            onClick={() => setShowSidebar(true)}
            className="absolute -right-3 top-1/2 -translate-y-1/2 w-3.5 h-10 bg-white hover:bg-[#E6F4EA] border border-slate-300 hover:border-[#22995B] rounded-r flex items-center justify-center text-slate-500 hover:text-[#22995B] shadow-sm cursor-pointer transition-all z-20"
            title="Expand navigator (Ctrl+B)"
          >
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* RIGHT MAIN CONTENT AREA */}
      <main className="flex-1 flex flex-col min-w-0 bg-[#F8FAFC]">
        {sidebarView === 'similar' ||
        sidebarView === 'operations' ||
        sidebarView === 'kb' ||
        sidebarView === 'reports' ? (
          <ProblemManagementHub
            view={sidebarView}
            user={user}
            incidentsList={incidentsList}
            setIncidentsList={setIncidentsList}
            problemRecords={problemRecords}
            currentPrbNumber={prbNumber}
            onToggleSidebar={() => setShowSidebar(prev => !prev)}
            onReturnToForm={() => setSidebarView('form')}
            onOpenProblem={loadProblemIntoForm}
            onProblemUpdated={updated => {
              if (updated.number?.toUpperCase() === prbNumber.toUpperCase()) {
                setRelatedChangeNumber(updated.relatedChangeNumber || '');
                if (Array.isArray(updated.activityHistory)) {
                  setActivityHistory(updated.activityHistory);
                }
              }
            }}
            onKBCountChange={setKbArticleCount}
            notify={notify}
          />
        ) : sidebarView !== 'form' ? (
          /* PROBLEM LIST VIEW (Open / Resolved / All) */
          <div className="flex-1 flex flex-col bg-[#F8FAFC]">
            <div className="bg-white border-b border-slate-200 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-2xs sticky top-0 z-20">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setSidebarView('form')}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#137333] hover:bg-[#E6F4EA] hover:border-emerald-300 flex items-center justify-center cursor-pointer transition-colors"
                  title="Return to Problem Form"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowSidebar(prev => !prev)}
                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                  title="Toggle Navigator Sidebar"
                >
                  <Menu className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#22995B]" />
                  <div>
                    <div className="text-[13px] font-bold text-slate-900 leading-tight">
                      Problems — {sidebarView === 'open' ? 'Open' : sidebarView === 'resolved' ? 'Resolved' : 'All Records'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {filteredProblemList.length} record{filteredProblemList.length === 1 ? '' : 's'} saved
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={listSearch}
                    onChange={e => setListSearch(e.target.value)}
                    placeholder="Search problems..."
                    className="pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setSidebarView('form')}
                  className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold text-xs rounded-lg cursor-pointer"
                >
                  Current Form ({prbNumber})
                </button>
                <button
                  type="button"
                  onClick={handleStartNewProblem}
                  className="px-3.5 py-1.5 bg-[#22995B] hover:bg-[#1C824C] text-white font-bold text-xs rounded-lg cursor-pointer flex items-center gap-1 shadow-2xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              </div>
            </div>

            <div className="p-5 flex-1 overflow-auto">
              <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-x-auto">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-slate-200 text-slate-600 font-bold">
                      <th className="py-2.5 px-4">Number</th>
                      <th className="py-2.5 px-4">Short description</th>
                      <th className="py-2.5 px-4">State</th>
                      <th className="py-2.5 px-4">Priority</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4">Assigned to</th>
                      <th className="py-2.5 px-4">Updated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredProblemList.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-500">
                          No Problem records found in this view. Click <strong>New</strong> or open the form to save one.
                        </td>
                      </tr>
                    ) : (
                      filteredProblemList.map(rec => (
                        <tr
                          key={rec.id || rec.number}
                          onClick={() => loadProblemIntoForm(rec)}
                          className="hover:bg-emerald-50/50 cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-4 font-mono font-bold text-[#137333] hover:underline whitespace-nowrap">
                            {rec.number}
                          </td>
                          <td className="py-2.5 px-4 text-slate-900 font-medium max-w-md truncate">
                            {rec.shortDescription || '(No short description)'}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                                rec.state === 'Resolved'
                                  ? 'bg-[#E6F4EA] text-[#137333] border-emerald-300'
                                  : rec.state === 'Closed'
                                  ? 'bg-slate-100 text-slate-700 border-slate-300'
                                  : rec.state === 'On Hold'
                                  ? 'bg-purple-50 text-purple-800 border-purple-200'
                                  : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                              }`}
                            >
                              {rec.state || 'In Progress'}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">{rec.priority || '2 - High'}</td>
                          <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">
                            {rec.problemCategory || 'Email'}
                            {rec.subcategory ? ` / ${rec.subcategory}` : ''}
                          </td>
                          <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">{rec.assignedTo || 'Unassigned'}</td>
                          <td className="py-2.5 px-4 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                            {normalizeStoredDate(rec.updatedAt || rec.openedAt)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          /* PROBLEM FORM VIEW (Aligned with Existing Green & White ServiceNow Theme) */
          <div className="flex-1 flex flex-col bg-[#F8FAFC]">
            {/* TOP FORM ACTION HEADER BAR */}
            <div className="bg-white border-b border-slate-200/90 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-2xs select-none sticky top-0 z-20">
              {/* Left: Back Button, Hamburger, Problem Title & Number */}
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={async () => {
                    if (hasUserEditedRef.current) {
                      if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
                      hasUserEditedRef.current = false;
                      await persistProblemRecord({ silent: true });
                    }
                    if (onBackToPortal) onBackToPortal();
                  }}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#137333] hover:bg-[#E6F4EA] hover:border-emerald-300 flex items-center justify-center cursor-pointer transition-colors"
                  title="Back to Portal Dashboard"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowSidebar(prev => !prev)}
                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors"
                  title={showSidebar ? 'Collapse navigator (Ctrl+B)' : 'Expand navigator (Ctrl+B)'}
                >
                  <Menu className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-2 ml-0.5">
                  <span className="w-2 h-2 rounded-full bg-[#22995B] shrink-0" />
                  <div className="leading-tight">
                    <div className="text-[11px] font-semibold text-slate-500">Problem</div>
                    <div className="text-[13px] font-bold text-slate-900 font-mono tracking-tight">
                      {prbNumber}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Action Icons + Update / Resolve / Close Buttons */}
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 pr-2 border-r border-slate-200">
                  {/* Attachments Paperclip */}
                  <button
                    type="button"
                    onClick={() => setShowAttachmentsModal(true)}
                    className="p-1.5 text-slate-600 hover:text-[#137333] hover:bg-[#E6F4EA] rounded-lg cursor-pointer transition-colors relative"
                    title="Manage Attachments"
                  >
                    <Paperclip className="w-4 h-4" />
                    {attachments.length > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[15px] h-4 px-1 bg-[#22995B] text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                        {attachments.length}
                      </span>
                    )}
                  </button>

                  {/* Activity / Work notes Pulse */}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('Work notes');
                      window.setTimeout(() => workNotesInputRef.current?.focus(), 60);
                    }}
                    className="p-1.5 text-slate-600 hover:text-[#137333] hover:bg-[#E6F4EA] rounded-lg cursor-pointer transition-colors"
                    title="View Activity & Work Notes"
                  >
                    <Activity className="w-4 h-4" />
                  </button>

                  {/* Sliders / Form Options Menu */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowOptionsMenu(prev => !prev)}
                      className="p-1.5 text-slate-600 hover:text-[#137333] hover:bg-[#E6F4EA] rounded-lg cursor-pointer transition-colors"
                      title="Form Options"
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                    </button>

                    {showOptionsMenu && (
                      <div className="absolute right-0 top-full mt-1.5 w-48 bg-white border border-slate-200 rounded-lg shadow-xl z-40 py-1 text-[12px]">
                        <button
                          type="button"
                          onClick={() => {
                            setShowOptionsMenu(false);
                            handleStartNewProblem();
                          }}
                          className="w-full px-3 py-2 text-left text-slate-700 hover:bg-[#E6F4EA] hover:text-[#137333] flex items-center gap-2 cursor-pointer font-medium"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#22995B]" />
                          <span>Create New Problem</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowOptionsMenu(false);
                            setSidebarView('all');
                          }}
                          className="w-full px-3 py-2 text-left text-slate-700 hover:bg-[#E6F4EA] hover:text-[#137333] flex items-center gap-2 cursor-pointer font-medium"
                        >
                          <FileText className="w-3.5 h-3.5 text-slate-500" />
                          <span>View All Problems</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowOptionsMenu(false);
                            setShowDeleteConfirm(true);
                          }}
                          className="w-full px-3 py-2 text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer border-t border-slate-100 mt-1 font-medium"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Record</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Primary Buttons (Green & White Portal Theme): Update, Resolve, Close */}
                <button
                  type="button"
                  onClick={handleUpdate}
                  className="px-3.5 py-1.5 bg-[#22995B] hover:bg-[#1C824C] active:bg-[#166B3E] text-white font-bold text-xs rounded-lg transition-colors shadow-2xs cursor-pointer"
                >
                  Update
                </button>
                <button
                  type="button"
                  onClick={handleResolve}
                  className="px-3.5 py-1.5 bg-[#E6F4EA] hover:bg-emerald-100 border border-emerald-300 text-[#137333] font-bold text-xs rounded-lg transition-colors shadow-2xs cursor-pointer"
                >
                  Resolve
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-3.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold text-xs rounded-lg transition-colors shadow-2xs cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

            {/* SCROLLABLE FORM CONTENT */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 max-w-[1380px] w-full mx-auto space-y-5">
              {/* Attachments Strip (Only rendered when files are attached) */}
              {attachments.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Paperclip className="w-3.5 h-3.5 text-[#22995B]" />
                      Attachments ({attachments.length}):
                    </span>
                    {attachments.map(att => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => setViewingAttachment(att)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 hover:bg-[#E6F4EA] border border-slate-200 hover:border-emerald-300 rounded-md text-xs font-medium text-slate-800 hover:text-[#137333] cursor-pointer transition-colors"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#22995B]" />
                        <span className="max-w-[180px] truncate">{att.file_name}</span>
                        <Eye className="w-3 h-3 opacity-70" />
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAttachmentsModal(true)}
                    className="text-xs font-bold text-[#137333] hover:underline cursor-pointer"
                  >
                    Manage
                  </button>
                </div>
              )}

              {/* UPPER 2-COLUMN PROBLEM FORM CARD */}
              <div className="bg-white border border-slate-200/90 rounded-lg p-5 sm:p-6 shadow-2xs">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-10 gap-y-3.5">
                  {/* LEFT COLUMN */}
                  <div className="space-y-3">
                    {/* Number */}
                    <div className="flex items-center gap-3.5">
                      <label className="w-36 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                        Number
                      </label>
                      <input
                        type="text"
                        value={prbNumber}
                        readOnly
                        className="w-64 max-w-full px-3 py-1.5 bg-slate-100 border border-slate-300 rounded text-[12px] font-mono font-bold text-slate-800 cursor-default focus:outline-none"
                      />
                    </div>

                    {/* Short description */}
                    <div className="flex items-center gap-3.5">
                      <label className="w-36 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                        Short description
                      </label>
                      <input
                        type="text"
                        value={shortDescription}
                        onChange={e => {
                          markEdited();
                          setShortDescription(e.target.value);
                        }}
                        placeholder="Outlook is not syncing for multiple users"
                        className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                      />
                    </div>

                    {/* Description */}
                    <div className="flex items-start gap-3.5">
                      <label className="w-36 text-right text-[12px] font-semibold text-slate-700 pt-1.5 shrink-0">
                        Description
                      </label>
                      <textarea
                        rows={3}
                        value={description}
                        onChange={e => {
                          markEdited();
                          setDescription(e.target.value);
                        }}
                        placeholder="Multiple users are reporting that Outlook is not syncing emails. The issue is occurring intermittently..."
                        className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30 resize-y"
                      />
                    </div>

                    {/* Category */}
                    <div className="flex items-center gap-3.5">
                      <label className="w-36 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                        Category
                      </label>
                      <select
                        value={problemCategory}
                        onChange={e => {
                          markEdited();
                          const nextCat = e.target.value;
                          setProblemCategory(nextCat);
                          const validSubs = SUBCATEGORY_MAP[nextCat];
                          if (validSubs && validSubs.length > 0 && !validSubs.includes(subcategory)) {
                            setSubcategory(validSubs[0]);
                          }
                        }}
                        className="w-64 max-w-full px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30 cursor-pointer"
                      >
                        {categoryOptions.map(opt => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Subcategory */}
                    <div className="flex items-center gap-3.5">
                      <label className="w-36 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                        Subcategory
                      </label>
                      <select
                        value={subcategory}
                        onChange={e => {
                          markEdited();
                          setSubcategory(e.target.value);
                        }}
                        className="w-64 max-w-full px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30 cursor-pointer"
                      >
                        {subcategoryOptions.map(opt => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Assignment group */}
                    <div className="flex items-center gap-3.5 relative">
                      <label className="w-36 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                        Assignment group
                      </label>
                      <div className="flex items-center gap-1.5 w-72 max-w-full">
                        <div className="flex-1 flex items-center">
                          <input
                            type="text"
                            value={assignmentGroup}
                            onChange={e => {
                              markEdited();
                              setAssignmentGroup(e.target.value);
                            }}
                            placeholder="Problem Management"
                            className="flex-1 min-w-0 px-3 py-1.5 bg-white border border-slate-300 rounded-l text-[12px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setShowGroupLookup(prev => !prev);
                              setShowGroupInfo(false);
                            }}
                            className="px-2.5 py-1.5 bg-[#F8FAFC] hover:bg-[#E6F4EA] border border-l-0 border-slate-300 rounded-r text-slate-600 hover:text-[#137333] cursor-pointer flex items-center justify-center transition-colors"
                            title="Look up Assignment Group"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setShowGroupInfo(prev => !prev);
                            setShowGroupLookup(false);
                          }}
                          className="w-8 h-8 bg-white hover:bg-[#E6F4EA] border border-slate-300 hover:border-emerald-300 rounded text-[#22995B] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                          title="Assignment Group Information"
                        >
                          <Info className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {showGroupLookup && (
                        <div className="absolute left-40 top-full mt-1 z-40 w-64 bg-white border border-slate-200 rounded-lg shadow-xl py-1 max-h-56 overflow-y-auto">
                          <div className="px-3 py-1.5 text-[10px] font-bold text-slate-500 uppercase border-b border-slate-100 flex items-center justify-between">
                            <span>Select Assignment Group</span>
                            <button type="button" onClick={() => setShowGroupLookup(false)} className="cursor-pointer">
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {ASSIGNMENT_GROUPS.map(g => (
                            <button
                              key={g.name}
                              type="button"
                              onClick={() => {
                                markEdited();
                                setAssignmentGroup(g.name);
                                setShowGroupLookup(false);
                              }}
                              className="w-full px-3 py-2 text-left text-xs hover:bg-[#E6F4EA] text-slate-800 hover:text-[#137333] flex flex-col cursor-pointer transition-colors"
                            >
                              <span className="font-semibold">{g.name}</span>
                              <span className="text-[10px] text-slate-500">Manager: {g.manager}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {showGroupInfo && (
                        <div className="absolute left-40 top-full mt-1 z-40 w-64 bg-white border border-slate-200 rounded-lg shadow-xl p-3 text-xs space-y-1">
                          <div className="flex items-center justify-between font-bold text-slate-900 border-b border-slate-100 pb-1.5">
                            <span>{assignmentGroup || 'Assignment Group'}</span>
                            <button type="button" onClick={() => setShowGroupInfo(false)} className="cursor-pointer text-slate-400">
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="text-slate-600">
                            <span className="font-semibold text-slate-800">Manager:</span>{' '}
                            {selectedGroupMeta?.manager || 'Sarah Jenkins'}
                          </div>
                          <div className="text-slate-600">
                            <span className="font-semibold text-slate-800">Email:</span>{' '}
                            {selectedGroupMeta?.email || 'itsm.group@enterprise.com'}
                          </div>
                          <div className="text-slate-600">
                            <span className="font-semibold text-slate-800">Members:</span>{' '}
                            {selectedGroupMeta?.members || 8} engineers
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* RIGHT COLUMN */}
                  <div className="space-y-3">
                    {/* State */}
                    <div className="flex items-center gap-3.5">
                      <label className="w-32 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                        State
                      </label>
                      <select
                        value={state}
                        onChange={e => {
                          markEdited();
                          const nextState = e.target.value as ServiceNowIncident['state'];
                          setState(nextState);
                          const nowStr = formatDateTime(new Date());
                          if (nextState === 'Resolved' && !resolvedAt) {
                            setResolvedAt(nowStr);
                            if (!resolvedBy) setResolvedBy(user?.name || 'Jashmi KS');
                          }
                          if (nextState === 'Closed' && !closedAt) {
                            setClosedAt(nowStr);
                            if (!closedBy) setClosedBy(user?.name || 'Jashmi KS');
                          }
                        }}
                        className="w-64 max-w-full px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30 cursor-pointer"
                      >
                        <option value="New">New</option>
                        <option value="Open">Open</option>
                        <option value="In Progress">In Progress</option>
                        <option value="On Hold">On Hold</option>
                        <option value="Resolved">Resolved</option>
                        <option value="Closed">Closed</option>
                      </select>
                    </div>

                    {/* Priority */}
                    <div className="flex items-center gap-3.5">
                      <label className="w-32 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                        Priority
                      </label>
                      <select
                        value={priority}
                        onChange={e => {
                          markEdited();
                          setPriority(e.target.value);
                        }}
                        className="w-64 max-w-full px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30 cursor-pointer"
                      >
                        <option value="1 - Critical">1 - Critical</option>
                        <option value="2 - High">2 - High</option>
                        <option value="3 - Medium">3 - Medium</option>
                        <option value="4 - Low">4 - Low</option>
                      </select>
                    </div>

                    {/* Impact */}
                    <div className="flex items-center gap-3.5">
                      <label className="w-32 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                        Impact
                      </label>
                      <select
                        value={impact}
                        onChange={e => {
                          markEdited();
                          setImpact(e.target.value);
                        }}
                        className="w-64 max-w-full px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30 cursor-pointer"
                      >
                        <option value="1 - High">1 - High</option>
                        <option value="2 - Medium">2 - Medium</option>
                        <option value="3 - Low">3 - Low</option>
                      </select>
                    </div>

                    {/* Urgency */}
                    <div className="flex items-center gap-3.5">
                      <label className="w-32 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                        Urgency
                      </label>
                      <select
                        value={urgency}
                        onChange={e => {
                          markEdited();
                          setUrgency(e.target.value);
                        }}
                        className="w-64 max-w-full px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30 cursor-pointer"
                      >
                        <option value="1 - High">1 - High</option>
                        <option value="2 - Medium">2 - Medium</option>
                        <option value="3 - Low">3 - Low</option>
                      </select>
                    </div>

                    {/* Assigned to */}
                    <div className="flex items-center gap-3.5 relative">
                      <label className="w-32 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                        Assigned to
                      </label>
                      <div className="flex items-center gap-1.5 w-72 max-w-full">
                        <div className="flex-1 flex items-center">
                          <input
                            type="text"
                            value={assignedTo}
                            onChange={e => {
                              markEdited();
                              setAssignedTo(e.target.value);
                            }}
                            placeholder="Alice Thomas"
                            className="flex-1 min-w-0 px-3 py-1.5 bg-white border border-slate-300 rounded-l text-[12px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setShowAssigneeLookup(prev => !prev);
                              setShowAssigneeInfo(false);
                            }}
                            className="px-2.5 py-1.5 bg-[#F8FAFC] hover:bg-[#E6F4EA] border border-l-0 border-slate-300 rounded-r text-slate-600 hover:text-[#137333] cursor-pointer flex items-center justify-center transition-colors"
                            title="Look up User"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setShowAssigneeInfo(prev => !prev);
                            setShowAssigneeLookup(false);
                          }}
                          className="w-8 h-8 bg-white hover:bg-[#E6F4EA] border border-slate-300 hover:border-emerald-300 rounded text-[#22995B] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                          title="Assignee Information"
                        >
                          <Info className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {showAssigneeLookup && (
                        <div className="absolute left-36 top-full mt-1 z-40 w-64 bg-white border border-slate-200 rounded-lg shadow-xl py-1 max-h-56 overflow-y-auto">
                          <div className="px-3 py-1.5 text-[10px] font-bold text-slate-500 uppercase border-b border-slate-100 flex items-center justify-between">
                            <span>Select Assignee</span>
                            <button type="button" onClick={() => setShowAssigneeLookup(false)} className="cursor-pointer">
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {ASSIGNEE_DIRECTORY.map(person => (
                            <button
                              key={person.name}
                              type="button"
                              onClick={() => {
                                markEdited();
                                setAssignedTo(person.name);
                                setShowAssigneeLookup(false);
                              }}
                              className="w-full px-3 py-2 text-left text-xs hover:bg-[#E6F4EA] text-slate-800 hover:text-[#137333] flex flex-col cursor-pointer transition-colors"
                            >
                              <span className="font-semibold">{person.name}</span>
                              <span className="text-[10px] text-slate-500">{person.role}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {showAssigneeInfo && (
                        <div className="absolute left-36 top-full mt-1 z-40 w-64 bg-white border border-slate-200 rounded-lg shadow-xl p-3 text-xs space-y-1">
                          <div className="flex items-center justify-between font-bold text-slate-900 border-b border-slate-100 pb-1.5">
                            <span>{assignedTo || 'Unassigned'}</span>
                            <button type="button" onClick={() => setShowAssigneeInfo(false)} className="cursor-pointer text-slate-400">
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="text-slate-600">
                            <span className="font-semibold text-slate-800">Role:</span>{' '}
                            {selectedAssigneeMeta?.role || 'Problem Specialist'}
                          </div>
                          <div className="text-slate-600">
                            <span className="font-semibold text-slate-800">Email:</span>{' '}
                            {selectedAssigneeMeta?.email || 'specialist@enterprise.com'}
                          </div>
                          <div className="text-slate-600">
                            <span className="font-semibold text-slate-800">Department:</span>{' '}
                            {selectedAssigneeMeta?.department || 'IT Operations'}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Root cause */}
                    <div className="flex items-start gap-3.5">
                      <label className="w-32 text-right text-[12px] font-semibold text-slate-700 pt-1.5 shrink-0">
                        Root cause
                      </label>
                      <textarea
                        rows={3}
                        value={rootCause}
                        onChange={e => {
                          markEdited();
                          setRootCause(e.target.value);
                        }}
                        placeholder="Identified as an issue with the Exchange Online service connectivity."
                        className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30 resize-y"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* BOTTOM TABBED SECTION (Analysis / Related Records / Work notes / Resolution) */}
              <div>
                {/* Tab Bar (Aligned with Existing Green & White Theme) */}
                <div className="flex items-end gap-1 overflow-x-auto">
                  {(['Analysis', 'Related Records', 'Work notes', 'Resolution', 'Approval'] as ProblemBottomTab[]).map(tab => {
                    const isActive = activeTab === tab;
                    const countBadge =
                      tab === 'Related Records' && relatedIncidents.length > 0
                        ? relatedIncidents.length
                        : tab === 'Work notes' && activityHistory.length > 0
                        ? activityHistory.length
                        : null;

                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setActiveTab(tab)}
                        className={`px-4 py-2 text-xs rounded-t-lg transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                          isActive
                            ? 'bg-white text-[#137333] font-bold border-t-2 border-t-[#22995B] border-x border-slate-200 -mb-px relative z-10 shadow-2xs'
                            : 'bg-[#F1F5F9] text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 font-semibold border border-slate-200 border-b-0'
                        }`}
                      >
                        <span>{tab}</span>
                        {countBadge !== null && (
                          <span
                            className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                              isActive ? 'bg-[#E6F4EA] text-[#137333]' : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {countBadge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Tab Panel Card */}
                <div className="bg-white border border-slate-200 rounded-b-lg rounded-tr-lg p-5 sm:p-6 shadow-2xs">
                  {/* TAB 1: ANALYSIS */}
                  {activeTab === 'Analysis' && (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-x-8 gap-y-3.5">
                      {/* Left Side: Problem statement, Root cause analysis, Workaround, Permanent fix */}
                      <div className="lg:col-span-8 space-y-3.5">
                        <div className="flex items-center gap-3.5">
                          <label className="w-36 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                            Problem statement
                          </label>
                          <input
                            type="text"
                            value={problemStatement}
                            onChange={e => {
                              markEdited();
                              setProblemStatement(e.target.value);
                            }}
                            placeholder="Recurring Outlook sync issue affecting multiple users."
                            className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                          />
                        </div>

                        <div className="flex items-start gap-3.5">
                          <label className="w-36 text-right text-[12px] font-semibold text-slate-700 pt-1.5 shrink-0">
                            Root cause analysis
                          </label>
                          <textarea
                            rows={2}
                            value={rootCauseAnalysis}
                            onChange={e => {
                              markEdited();
                              setRootCauseAnalysis(e.target.value);
                            }}
                            placeholder="Investigated mail flow and service health. Identified temporary service disruption in Exchange Online."
                            className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30 resize-y"
                          />
                        </div>

                        <div className="flex items-center gap-3.5">
                          <label className="w-36 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                            Workaround
                          </label>
                          <input
                            type="text"
                            value={workaround}
                            onChange={e => {
                              markEdited();
                              setWorkaround(e.target.value);
                            }}
                            placeholder="Use Outlook Web Access (OWA) to access emails until service is fully restored."
                            className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                          />
                        </div>

                        <div className="flex items-center gap-3.5">
                          <label className="w-36 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                            Permanent fix
                          </label>
                          <input
                            type="text"
                            value={permanentFix}
                            onChange={e => {
                              markEdited();
                              setPermanentFix(e.target.value);
                            }}
                            placeholder="Coordinated with the Microsoft service team. Service restored and monitored."
                            className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                          />
                        </div>
                      </div>

                      {/* Right Side: Opened, Updated, Resolved, Closed timestamps */}
                      <div className="lg:col-span-4 space-y-3.5">
                        {renderDateField('Opened', 'opened', openedAt, setOpenedAt)}
                        {renderDateField('Updated', 'updated', updatedAt, setUpdatedAt)}
                        {renderDateField('Resolved', 'resolved', resolvedAt, setResolvedAt)}
                        {renderDateField('Closed', 'closed', closedAt, setClosedAt)}
                      </div>
                    </div>
                  )}

                  {/* TAB 2: RELATED RECORDS */}
                  {activeTab === 'Related Records' && (
                    <div className="space-y-5">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Link Existing Incident */}
                        <div className="space-y-2">
                          <label className="block text-[12px] font-semibold text-slate-700">
                            Link Related Incident
                          </label>
                          <div className="flex items-center gap-2">
                            <select
                              value={selectedIncidentToLink}
                              onChange={e => setSelectedIncidentToLink(e.target.value)}
                              className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-800 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                            >
                              <option value="">-- Select an existing Incident --</option>
                              {availableIncidents.map(inc => (
                                <option key={inc.id || inc.number} value={inc.number}>
                                  {inc.number} — {inc.shortDescription || 'Incident'}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => handleLinkIncident(selectedIncidentToLink)}
                              disabled={!selectedIncidentToLink}
                              className="px-3.5 py-1.5 bg-[#22995B] hover:bg-[#1C824C] disabled:opacity-40 text-white font-bold text-xs rounded-lg cursor-pointer flex items-center gap-1 shadow-2xs"
                            >
                              <LinkIcon className="w-3.5 h-3.5" />
                              <span>Link</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-2 pt-1">
                            <input
                              type="text"
                              value={customIncidentInput}
                              onChange={e => setCustomIncidentInput(e.target.value)}
                              placeholder="Or type incident # (e.g. INC0000001)"
                              className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-800 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                            />
                            <button
                              type="button"
                              onClick={() => handleLinkIncident(customIncidentInput)}
                              disabled={!customIncidentInput.trim()}
                              className="px-3 py-1.5 bg-[#E6F4EA] hover:bg-emerald-100 disabled:opacity-40 text-[#137333] border border-emerald-200 font-bold text-xs rounded-lg cursor-pointer"
                            >
                              Add #
                            </button>
                          </div>
                        </div>

                        {/* Related Change Request */}
                        <div className="space-y-2">
                          <label className="block text-[12px] font-semibold text-slate-700">
                            Related Change Request (RFC)
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={relatedChangeNumber}
                              onChange={e => {
                                markEdited();
                                setRelatedChangeNumber(e.target.value);
                              }}
                              placeholder="e.g. CHG0000001"
                              className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-800 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                            />
                            {availableChanges.length > 0 && (
                              <select
                                value=""
                                onChange={e => {
                                  if (e.target.value) {
                                    markEdited();
                                    setRelatedChangeNumber(e.target.value);
                                  }
                                }}
                                className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded text-xs text-slate-700 focus:outline-none focus:border-[#22995B]"
                              >
                                <option value="">Pick CHG...</option>
                                {availableChanges.map(chg => (
                                  <option key={chg.id || chg.number} value={chg.number}>
                                    {chg.number}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Linked Incidents Table */}
                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        <div className="bg-[#F8FAFC] px-4 py-2 border-b border-slate-200 text-xs font-bold text-slate-700 flex items-center justify-between">
                          <span>Linked Incidents ({relatedIncidents.length})</span>
                        </div>
                        {relatedIncidents.length === 0 ? (
                          <div className="p-6 text-center text-xs text-slate-500">
                            No related incidents linked yet. Select an incident above to link it to {prbNumber}.
                          </div>
                        ) : (
                          <table className="w-full text-left text-xs border-collapse">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                <th className="py-2 px-4">Number</th>
                                <th className="py-2 px-4">Short description</th>
                                <th className="py-2 px-4">State</th>
                                <th className="py-2 px-4">Priority</th>
                                <th className="py-2 px-4 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {relatedIncidents.map(incNum => {
                                const match = availableIncidents.find(
                                  i => i.number?.toUpperCase() === incNum.toUpperCase()
                                );
                                return (
                                  <tr key={incNum} className="hover:bg-emerald-50/40">
                                    <td className="py-2 px-4 font-mono font-bold text-[#137333]">{incNum}</td>
                                    <td className="py-2 px-4 text-slate-800">
                                      {match?.shortDescription || 'Linked Incident Record'}
                                    </td>
                                    <td className="py-2 px-4 text-slate-700">{match?.state || 'Open'}</td>
                                    <td className="py-2 px-4 text-slate-700">{match?.priority || '2 - High'}</td>
                                    <td className="py-2 px-4 text-right">
                                      <button
                                        type="button"
                                        onClick={() => handleUnlinkIncident(incNum)}
                                        className="text-rose-600 hover:underline font-semibold cursor-pointer"
                                      >
                                        Unlink
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB 3: WORK NOTES */}
                  {activeTab === 'Work notes' && (
                    <div className="space-y-5">
                      <div className="space-y-2">
                        <label className="block text-[12px] font-semibold text-slate-700">
                          Work notes (Internal)
                        </label>
                        <textarea
                          ref={workNotesInputRef}
                          rows={3}
                          value={workNoteDraft}
                          onChange={e => setWorkNoteDraft(e.target.value)}
                          placeholder="Add investigation notes, vendor updates, or troubleshooting details..."
                          className="w-full px-3 py-2 bg-[#FFFDF0] border border-amber-300 border-l-4 border-l-amber-400 rounded text-[12px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
                        />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={handlePostWorkNote}
                            className="px-4 py-1.5 bg-[#22995B] hover:bg-[#1C824C] text-white font-bold text-xs rounded-lg cursor-pointer transition-colors shadow-2xs"
                          >
                            Post Work Note
                          </button>
                        </div>
                      </div>

                      {/* Activity Stream */}
                      <div className="border-t border-slate-200 pt-4 space-y-3">
                        <div className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#22995B]" />
                          <span>Activity Stream ({activityHistory.length})</span>
                        </div>
                        {activityHistory.length === 0 ? (
                          <div className="text-xs text-slate-500 py-4 text-center bg-slate-50 rounded-lg border border-slate-200">
                            No work notes or updates logged yet. Post a note or click Update to record activity.
                          </div>
                        ) : (
                          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                            {activityHistory.map(item => (
                              <div
                                key={item.id}
                                className="p-3 bg-[#F8FAFC] border border-slate-200 rounded-lg space-y-1"
                              >
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-bold text-slate-900">{item.user}</span>
                                  <span className="font-mono text-[11px] text-slate-500">{item.timestamp}</span>
                                </div>
                                <div className="text-xs font-medium text-slate-700">{item.actionSummary}</div>
                                {item.workNotes && (
                                  <div className="mt-1.5 p-2 bg-[#FFFDF0] border-l-2 border-amber-400 text-xs text-slate-800 whitespace-pre-wrap">
                                    {item.workNotes}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB 4: RESOLUTION */}
                  {activeTab === 'Resolution' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-10 gap-y-3.5">
                      <div className="space-y-3">
                        <div className="flex items-center gap-3.5">
                          <label className="w-36 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                            Resolution code
                          </label>
                          <select
                            value={resolutionCode}
                            onChange={e => {
                              markEdited();
                              setResolutionCode(e.target.value);
                            }}
                            className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                          >
                            {RESOLUTION_CODES.map(code => (
                              <option key={code || 'none'} value={code}>
                                {code || '-- None --'}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-3.5">
                          <label className="w-36 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                            Known error status
                          </label>
                          <select
                            value={knownErrorStatus}
                            onChange={e => {
                              markEdited();
                              setKnownErrorStatus(e.target.value);
                            }}
                            className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                          >
                            <option value="RCA In Progress">RCA In Progress</option>
                            <option value="Workaround Available">Workaround Available</option>
                            <option value="Known Error Published">Known Error Published</option>
                            <option value="Fix Deployed">Fix Deployed</option>
                          </select>
                        </div>

                        <div className="flex items-center gap-3.5">
                          <label className="w-36 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                            Known error
                          </label>
                          <label className="inline-flex items-center gap-2 text-[12px] text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={knownError}
                              onChange={e => {
                                markEdited();
                                setKnownError(e.target.checked);
                              }}
                              className="w-4 h-4 rounded border-slate-300 accent-[#22995B]"
                            />
                            <span>Mark as Known Error article</span>
                          </label>
                        </div>

                        <div className="flex items-start gap-3.5">
                          <label className="w-36 text-right text-[12px] font-semibold text-slate-700 pt-1.5 shrink-0">
                            Resolution notes
                          </label>
                          <textarea
                            rows={3}
                            value={resolutionNotes}
                            onChange={e => {
                              markEdited();
                              setResolutionNotes(e.target.value);
                            }}
                            placeholder="Document final resolution summary, verification steps, and closure notes..."
                            className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                          />
                        </div>
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-center gap-3.5">
                          <label className="w-32 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                            Resolved by
                          </label>
                          <input
                            type="text"
                            value={resolvedBy}
                            onChange={e => {
                              markEdited();
                              setResolvedBy(e.target.value);
                            }}
                            placeholder={user?.name || 'Alice Thomas'}
                            className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                          />
                        </div>

                        <div className="flex items-center gap-3.5">
                          <label className="w-32 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                            Resolved
                          </label>
                          <input
                            type="text"
                            value={resolvedAt}
                            onChange={e => {
                              markEdited();
                              setResolvedAt(e.target.value);
                            }}
                            placeholder="YYYY-MM-DD HH:mm:ss"
                            className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] font-mono text-slate-900 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                          />
                        </div>

                        <div className="flex items-center gap-3.5">
                          <label className="w-32 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                            Closed by
                          </label>
                          <input
                            type="text"
                            value={closedBy}
                            onChange={e => {
                              markEdited();
                              setClosedBy(e.target.value);
                            }}
                            placeholder={user?.name || 'Alice Thomas'}
                            className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                          />
                        </div>

                        <div className="flex items-center gap-3.5">
                          <label className="w-32 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                            Closed
                          </label>
                          <input
                            type="text"
                            value={closedAt}
                            onChange={e => {
                              markEdited();
                              setClosedAt(e.target.value);
                            }}
                            placeholder="YYYY-MM-DD HH:mm:ss"
                            className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] font-mono text-slate-900 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 5: APPROVAL */}
                  {activeTab === 'Approval' && (
                    <div className="space-y-5">
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-10 gap-y-3.5">
                        <div className="space-y-3">
                          {/* Approval Status */}
                          <div className="flex items-center gap-3.5">
                            <label className="w-36 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                              Approval Status
                            </label>
                            <div className="flex-1 flex items-center gap-2">
                              <select
                                value={approvalStatus}
                                disabled={!isAuthorizedApprover}
                                onChange={e => {
                                  if (!isAuthorizedApprover) return;
                                  markEdited();
                                  const nextStatus = e.target.value as 'Requested' | 'Approved' | 'Rejected';
                                  setApprovalStatus(nextStatus);
                                  if ((nextStatus === 'Approved' || nextStatus === 'Rejected') && !approvalDate) {
                                    setApprovalDate(formatDateTime(new Date()));
                                  }
                                }}
                                className="flex-1 px-3 py-1.5 bg-white disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed border border-slate-300 rounded text-[12px] text-slate-900 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30 cursor-pointer"
                              >
                                <option value="Requested">Requested</option>
                                <option value="Approved">Approved</option>
                                <option value="Rejected">Rejected</option>
                              </select>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${
                                  approvalStatus === 'Approved'
                                    ? 'bg-[#E6F4EA] text-[#137333] border-emerald-300'
                                    : approvalStatus === 'Rejected'
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}
                              >
                                {approvalStatus}
                              </span>
                            </div>
                          </div>

                          {/* Approver */}
                          <div className="flex items-start gap-3.5">
                            <label className="w-36 text-right text-[12px] font-semibold text-slate-700 pt-1.5 shrink-0">
                              Approver
                            </label>
                            <div className="flex-1 space-y-2">
                              <select
                                value={selectedApprover.name}
                                onChange={e => {
                                  markEdited();
                                  setApprover(e.target.value);
                                }}
                                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30 cursor-pointer"
                              >
                                {APPROVER_DIRECTORY.map(emp => (
                                  <option key={emp.email} value={emp.name}>
                                    {emp.name} — {emp.role} ({emp.email})
                                  </option>
                                ))}
                              </select>

                              <div className="bg-[#F8FAFC] border border-slate-200 rounded-md px-3 py-2 text-[11px] space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-slate-900">{selectedApprover.name}</span>
                                  <span className="px-2 py-0.5 rounded-full bg-[#E6F4EA] text-[#137333] border border-emerald-200 font-semibold text-[10px]">
                                    {selectedApprover.role}
                                  </span>
                                </div>
                                <div className="text-slate-600 font-mono text-[11px]">
                                  {selectedApprover.email}
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Approval Date */}
                          <div className="flex items-center gap-3.5 relative">
                            <label className="w-36 text-right text-[12px] font-semibold text-slate-700 shrink-0">
                              Approval Date
                            </label>
                            <div className="flex-1 flex items-center">
                              <input
                                type="text"
                                value={approvalDate}
                                readOnly={!isAuthorizedApprover}
                                onChange={e => {
                                  if (!isAuthorizedApprover) return;
                                  markEdited();
                                  setApprovalDate(e.target.value);
                                }}
                                placeholder="YYYY-MM-DD HH:mm:ss"
                                className="flex-1 min-w-0 px-2.5 py-1.5 bg-white read-only:bg-slate-100 read-only:text-slate-500 border border-slate-300 rounded-l text-[12px] font-mono text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                              />
                              <button
                                type="button"
                                disabled={!isAuthorizedApprover}
                                onClick={() => setOpenDatePicker(prev => (prev === 'approval' ? null : 'approval'))}
                                className="px-2.5 py-1.5 bg-[#F8FAFC] hover:bg-[#E6F4EA] disabled:opacity-50 disabled:cursor-not-allowed border border-l-0 border-slate-300 rounded-r text-slate-600 hover:text-[#137333] cursor-pointer flex items-center justify-center transition-colors"
                                title="Pick Approval Date & Time"
                              >
                                <Calendar className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {openDatePicker === 'approval' && isAuthorizedApprover && (
                              <div className="absolute right-0 top-full mt-1.5 z-40 w-64 bg-white border border-slate-200 rounded-lg shadow-xl p-3 space-y-2.5">
                                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                                  <span>Set Approval Date & Time</span>
                                  <button
                                    type="button"
                                    onClick={() => setOpenDatePicker(null)}
                                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <input
                                  type="datetime-local"
                                  value={toDatetimeLocalValue(approvalDate)}
                                  onChange={e => {
                                    markEdited();
                                    setApprovalDate(fromDatetimeLocalValue(e.target.value));
                                  }}
                                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs text-slate-800 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                                />
                                <div className="flex items-center justify-between gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      markEdited();
                                      setApprovalDate(formatDateTime(new Date()));
                                      setOpenDatePicker(null);
                                    }}
                                    className="px-2.5 py-1 bg-[#E6F4EA] hover:bg-emerald-100 text-[#137333] font-bold text-[11px] rounded border border-emerald-200 cursor-pointer"
                                  >
                                    Set to Now
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      markEdited();
                                      setApprovalDate('');
                                      setOpenDatePicker(null);
                                    }}
                                    className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold text-[11px] rounded cursor-pointer"
                                  >
                                    Clear
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="space-y-3">
                          {/* Approval Comments */}
                          <div className="flex items-start gap-3.5">
                            <label className="w-36 text-right text-[12px] font-semibold text-slate-700 pt-1.5 shrink-0">
                              Approval Comments
                            </label>
                            <textarea
                              rows={4}
                              value={approvalComments}
                              onChange={e => {
                                markEdited();
                                setApprovalComments(e.target.value);
                              }}
                              placeholder="Add approval decision rationale, review notes, or conditions..."
                              className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30 resize-y"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Approval Action Buttons & Authorization Guard */}
                      <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                        {!isAuthorizedApprover ? (
                          <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 font-medium">
                            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>
                              Only authorized approvers (Problem Manager, IT Manager, Change Manager, or IT Administrator) can approve or reject this problem.
                            </span>
                          </div>
                        ) : (
                          <div className="text-xs text-slate-500">
                            Authorized approver: <span className="font-semibold text-slate-700">{user?.name}</span> ({user?.role})
                          </div>
                        )}

                        <div className="flex items-center gap-2 ml-auto">
                          <button
                            type="button"
                            disabled={!isAuthorizedApprover}
                            onClick={handleApproveProblem}
                            className="px-4 py-1.5 bg-[#22995B] hover:bg-[#1C824C] active:bg-[#166B3E] disabled:opacity-45 disabled:cursor-not-allowed text-white font-bold text-xs rounded-lg transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            disabled={!isAuthorizedApprover}
                            onClick={handleRejectProblem}
                            className="px-4 py-1.5 bg-white hover:bg-rose-50 active:bg-rose-100 disabled:opacity-45 disabled:cursor-not-allowed border border-rose-300 text-rose-700 font-bold text-xs rounded-lg transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ATTACHMENTS MODAL */}
      {showAttachmentsModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden">
            <div className="bg-[#22995B] text-white px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Paperclip className="w-4 h-4 text-emerald-100" />
                <span>Problem Attachments — {prbNumber}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowAttachmentsModal(false)}
                className="p-1 text-emerald-100 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 text-xs">
              <label className="border-2 border-dashed border-slate-300 hover:border-[#22995B] rounded-lg p-5 bg-slate-50 hover:bg-[#E6F4EA]/40 transition-colors flex flex-col items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="w-6 h-6 text-[#22995B]" />
                <span className="font-semibold text-slate-800">
                  {uploadingAttachment ? 'Uploading & saving...' : 'Click to attach a file'}
                </span>
                <span className="text-[11px] text-slate-500">
                  Logs, screenshots, RCA reports, PDFs, or spreadsheets
                </span>
                <input
                  type="file"
                  className="hidden"
                  disabled={uploadingAttachment}
                  onChange={handleFileUpload}
                />
              </label>

              <div className="space-y-2 max-h-60 overflow-y-auto">
                {attachments.length === 0 ? (
                  <div className="text-center text-slate-500 py-4">No files attached to {prbNumber} yet.</div>
                ) : (
                  attachments.map(att => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-md gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => setViewingAttachment(att)}
                        className="flex items-center gap-2 text-left min-w-0 flex-1 hover:text-[#137333] cursor-pointer"
                      >
                        <FileText className="w-4 h-4 text-[#22995B] shrink-0" />
                        <span className="font-medium truncate">{att.file_name}</span>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setViewingAttachment(att)}
                          className="p-1.5 text-slate-600 hover:text-[#137333] cursor-pointer"
                          title="View"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadAttachment(att)}
                          className="p-1.5 text-slate-600 hover:text-[#22995B] cursor-pointer"
                          title="Download / Save"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAttachment(att.id, att.file_name)}
                          className="p-1.5 text-slate-600 hover:text-rose-600 cursor-pointer"
                          title="Remove"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    persistProblemRecord({ toastMessage: `Attachments saved for ${prbNumber}.` });
                    setShowAttachmentsModal(false);
                  }}
                  className="px-4 py-1.5 bg-[#22995B] hover:bg-[#1C824C] text-white font-bold rounded-lg cursor-pointer flex items-center gap-1.5 shadow-2xs"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Save & Close</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ATTACHMENT VIEWER MODAL */}
      {viewingAttachment && (
        <AttachmentViewerModal
          attachment={viewingAttachment}
          onClose={() => setViewingAttachment(null)}
          onDownload={handleDownloadAttachment}
          onDelete={handleDeleteAttachment}
        />
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-2xl border border-slate-200 max-w-sm w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Delete Problem {prbNumber}?</h3>
                <p className="text-xs text-slate-600 mt-1">
                  This permanently removes {prbNumber} from your workspace.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs rounded-lg cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
