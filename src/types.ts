export type TicketCategory = 'Incident' | 'Request' | 'Change Management' | 'Problem Management';

export function getTicketModuleCategory(ticketOrCategory: any): TicketCategory {
  if (!ticketOrCategory) return 'Incident';
  if (typeof ticketOrCategory === 'string') {
    const val = ticketOrCategory.trim();
    if (val === 'Incident' || val === 'Request' || val === 'Change Management' || val === 'Problem Management') {
      return val;
    }
    const valUpper = val.toUpperCase();
    if (valUpper.startsWith('REQ') || valUpper.startsWith('RITM') || valUpper.startsWith('SCTASK')) return 'Request';
    if (valUpper.startsWith('CHG')) return 'Change Management';
    if (valUpper.startsWith('PRB')) return 'Problem Management';
    return 'Incident';
  }

  const num = ((ticketOrCategory.number || ticketOrCategory.id || '') as string).toUpperCase();
  if (num.startsWith('REQ') || num.startsWith('RITM') || num.startsWith('SCTASK')) {
    return 'Request';
  }
  if (num.startsWith('CHG')) {
    return 'Change Management';
  }
  if (num.startsWith('PRB')) {
    return 'Problem Management';
  }
  if (num.startsWith('INC')) {
    return 'Incident';
  }

  const cat = ticketOrCategory.category || ticketOrCategory.ticket_type || '';
  if (typeof cat === 'string') {
    if (cat === 'Request') return 'Request';
    if (cat === 'Change Management') return 'Change Management';
    if (cat === 'Problem Management') return 'Problem Management';
  }

  return 'Incident';
}

export interface User {
  id: string;
  name: string;
  email: string;
  employeeId: string;
  phone?: string;
  role: 'IT Administrator' | 'Service Desk Agent' | 'Enterprise Employee';
  department: string;
  avatarUrl?: string;
}

export type DemoUser = User;
export type UserProfile = User;
export type UserAccount = User;

export type ModalType = 'forgotPassword' | 'support' | 'privacy' | 'terms' | 'ssoAuth' | 'register' | null;

export interface SSOProvider {
  id: 'microsoft' | 'google';
  name: string;
  domain: string;
  color: string;
}

export interface TicketRequest {
  email: string;
  subject: string;
  urgency: 'low' | 'medium' | 'high' | 'critical';
  description: string;
}

export interface ActivityItem {
  id: string;
  timestamp: string;
  user: string;
  actionSummary: string;
  comments?: string;
  workNotes?: string;
  changes?: string[];
}

export interface ServiceNowIncident {
  id: string;
  number: string;
  caller: string;
  callerEmployeeId?: string;
  altContactNumber?: string;
  location: string;
  category: string;
  subcategory: string;
  cmdbCi: string;
  impact: string;
  urgency: string;
  priority: string;
  shortDescription: string;
  description?: string;
  openedAt: string;
  openedBy: string;
  contactType: string;
  state: 'Open' | 'In Progress' | 'On Hold' | 'Resolved' | 'Closed' | 'Escalated' | 'New';
  assignmentGroup: string;
  assignedTo: string;
  watchList: string[];
  workNotesList: string[];
  additionalComments: string;
  workNotes: string;
  activityHistory: ActivityItem[];

  // Ticket Creation Additional Fields
  workLocation?: 'Office' | 'Home / Remote';
  issueType?: 'New Issue' | 'Existing Issue';
  previousIncidentNumber?: string;

  // Lifecycle & State Mandatory Fields
  email?: string;
  facilitySite?: string;
  onHoldReason?: string;
  resolutionCode?: string;
  resolutionNotes?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  closedBy?: string;
  closedAt?: string;
  reopenReason?: string;
  reopenedBy?: string;
  reopenedAt?: string;
  assignedAt?: string;
  statusChangedAt?: string;

  // SLA Persistence Fields
  slaDuration?: string;
  slaStartAt?: string;
  slaTargetAt?: string;
  slaRemaining?: string;
  slaTargetMinutes?: number;
  slaDueAt?: string;
  slaStatus?: 'Within SLA' | 'Approaching SLA' | 'Breached';
  slaBreachedAt?: string;

  // Escalation Fields
  isEscalated?: boolean;
  escalatedAt?: string;
  escalationReason?: string;
  escalationLevel?: string;

  // Module Specific Fields
  requestItem?: string;
  requestQty?: number;
  requestJustification?: string;
  changeType?: string;
  riskLevel?: string;
  problemCategory?: string;
  knownErrorStatus?: string;
  rcaSummary?: string;
  rootCause?: string;
  problemStatement?: string;
  rootCauseAnalysis?: string;
  workaround?: string;
  permanentFix?: string;
  relatedIncidents?: string[];
  relatedChangeNumber?: string;
  knownError?: boolean;
  approvalStatus?: 'Requested' | 'Approved' | 'Rejected';
  approver?: string;
  approvalDate?: string;
  approvalComments?: string;
  attachments?: TicketAttachment[];
  createdAt?: string;
  updatedAt?: string;
  created_by_user_id?: string | null;
  created_by_employee_id?: string | null;
  createdByUserId?: string | null;
  createdByEmployeeId?: string | null;
}

export interface TicketAttachment {
  id: string;
  ticket_id: string;
  ticket_number?: string;
  file_name: string;
  file_type?: string;
  file_size?: number;
  file_url: string;
  data_url?: string;
  text_content?: string;
  uploaded_by?: string;
  created_at?: string;
}

