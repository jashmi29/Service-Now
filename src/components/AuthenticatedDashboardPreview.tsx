import React, { useState, useEffect } from 'react';
import { 
  LogOut, 
  Ticket, 
  Search, 
  Laptop, 
  Server, 
  Bell, 
  CheckCircle2, 
  FileText, 
  LayoutDashboard, 
  HelpCircle, 
  Clock, 
  Shield, 
  User as UserIcon, 
  Briefcase, 
  PlusCircle, 
  AlertCircle, 
  Edit3, 
  X, 
  Save, 
  Check, 
  ChevronRight, 
  ArrowUpRight, 
  Trash2,
  BookOpen,
  ExternalLink,
  ThumbsUp,
  Filter,
  History,
  ChevronDown,
  Copy,
  Layers,
  Sparkles
} from 'lucide-react';
import { User, TicketCategory, getTicketModuleCategory } from '../types';
import { ServiceNowIncidentForm } from './ServiceNowIncidentForm';
import { supabase } from '../lib/supabase';
import { getAllTicketsFromIDB, deleteTicketFromIDB, restoreSampleTicketsToIDB, deduplicateTicketsList } from '../lib/idbDatabase';
import { updateUserProfileInIDB } from '../lib/authStore';
import { calculateIncidentSla, autoCheckAndPersistSlaBreach } from '../lib/slaEngine';

export interface KbArticle {
  id: string;
  title: string;
  category: string;
  author: string;
  views: string;
  rating: string;
  summary: string;
  content: string[];
}

export const ENTERPRISE_KB_ARTICLES: KbArticle[] = [
  {
    id: 'KB001092',
    title: 'Resetting Single Sign-On (SSO) & Multi-Factor Authentication',
    category: 'Security & Access',
    author: 'Identity Engineering Team',
    views: '1,420',
    rating: '98%',
    summary: 'Instructions for resetting enterprise SSO credentials, clearing expired session tokens, and re-binding Authenticator devices.',
    content: [
      'Navigate to the corporate SSO portal (https://sso.enterprise.internal).',
      'Select "Forgot Password / Reset Login" and supply your corporate email address or Staff ID.',
      'Authenticate with your registered secondary verification factor (Push Notification or Security Key).',
      'Configure a new enterprise password complying with corporate policy (minimum 14 characters, uppercase, lowercase, numeric, and symbol characters).',
      'Allow 2-3 minutes for domain controller replication across LDAP, Azure AD, and Active Directory clusters.',
      'If you have lost access to your primary MFA device, contact the IT Service Desk to request a temporary one-time bypass code.'
    ]
  },
  {
    id: 'KB001140',
    title: 'Enterprise VPN (GlobalProtect) Setup & Routing Guide',
    category: 'Network & Connectivity',
    author: 'Network Operations (NOC)',
    views: '2,890',
    rating: '95%',
    summary: 'Step-by-step setup guide for remote engineers accessing internal production VPCs, staging clusters, and intranet services.',
    content: [
      'Download and install the GlobalProtect enterprise client from the Corporate Software Catalog.',
      'Launch the application and set Portal URL to: "vpn.enterprise.corp" (Port 443).',
      'Authenticate with your corporate credentials and approve the Duo push request on your mobile device.',
      'Verify connection indicator transitions to solid green with an assigned 10.240.x.x virtual network subnet.',
      'For internal DNS resolution issues, execute "ipconfig /flushdns" (Windows) or "sudo dscacheutil -flushcache" (macOS).',
      'If error 502 occurs, reconnect after disconnecting any third-party proxy tools.'
    ]
  },
  {
    id: 'KB001205',
    title: 'Resolving Outlook Exchange Mailbox Sync Delays',
    category: 'Software & Productivity',
    author: 'Collaboration Systems Team',
    views: '840',
    rating: '92%',
    summary: 'Procedures for correcting local OST file corruption, Cached Exchange Mode synchronization latency, and outbox stalls.',
    content: [
      'Inspect the Outlook status bar at bottom right to ensure status displays "Connected to: Microsoft Exchange".',
      'Navigate to Send / Receive tab in Outlook ribbon and select "Send/Receive All Folders".',
      'If messages remain stalled in Outbox, toggle Cached Exchange Mode off temporarily under File > Account Settings > Change.',
      'Restart Outlook to initiate direct server retrieval, then re-enable Cached Exchange Mode for 3 months sliding window.',
      'Clear local OST temporary caches if stalls persist: %localappdata%\\Microsoft\\Outlook.'
    ]
  },
  {
    id: 'KB001350',
    title: 'ITIL Severity Matrix & SLA Escalation Standards',
    category: 'ITSM Framework',
    author: 'Incident Management Board',
    views: '3,110',
    rating: '99%',
    summary: 'Reference matrix for P1 (Critical Outage), P2 (High Impact), P3 (Medium), and P4 (Low) incident classification and escalation criteria.',
    content: [
      'P1 - Critical (Core Infrastructure Outage): 15-minute response SLA, 4-hour target resolution. Requires immediate Major Incident bridge and Incident Commander.',
      'P2 - High (Severe Performance Degradation with No Workaround): 30-minute response SLA, 8-hour target resolution.',
      'P3 - Medium (Standard Degradation with Workaround): 2-hour response SLA, 24-hour target resolution.',
      'P4 - Low (Minor Operational Inquiry): 8-hour response SLA, 72-hour target resolution.',
      'Automated SLA Monitoring: Tickets reaching 50% SLA duration threshold trigger "Approaching SLA" status flags to alert on-call duty managers.'
    ]
  }
];

interface EnterpriseNotification {
  id: string;
  title: string;
  detail: string;
  time: string;
  type: 'escalation' | 'sla' | 'approval' | 'system';
  unread: boolean;
}

const INITIAL_NOTIFICATIONS: EnterpriseNotification[] = [
  {
    id: 'notif-1',
    title: 'Incident INC0000001 Escalated',
    detail: 'Ticket escalated to Tier 3 Infrastructure due to critical payment gateway impact.',
    time: '12m ago',
    type: 'escalation',
    unread: true
  },
  {
    id: 'notif-2',
    title: 'SLA Warning: VPN Gateway',
    detail: 'Ticket INC0000002 has 3h 15m remaining before SLA resolution commitment.',
    time: '28m ago',
    type: 'sla',
    unread: true
  },
  {
    id: 'notif-3',
    title: 'Change Request CHG0000003 Approved',
    detail: 'CAB Board formally approved scheduled database maintenance window for Sunday 02:00 UTC.',
    time: '1h ago',
    type: 'approval',
    unread: false
  },
  {
    id: 'notif-4',
    title: 'Daily Service Health Check',
    detail: 'All ITSM audit tables and SLA compliance metrics validated with zero anomalies.',
    time: '3h ago',
    type: 'system',
    unread: false
  }
];

interface AuthenticatedDashboardPreviewProps {
  user: User;
  onSignOut: () => void;
}

export const AuthenticatedDashboardPreview: React.FC<AuthenticatedDashboardPreviewProps> = ({
  user,
  onSignOut
}) => {
  const isEmployeeRole = user.role === 'Service Desk Agent' || user.role === 'IT Administrator' || user.role === 'Manager' || user.role === 'Admin';

  // State
  const [activeTab, setActiveTab] = useState<'incidentForm' | 'portalDashboard'>('portalDashboard');
  const [selectedCategory, setSelectedCategory] = useState<TicketCategory>('Incident');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [selectedIncidentData, setSelectedIncidentData] = useState<any | null>(null);
  const [selectedSlaTicket, setSelectedSlaTicket] = useState<any | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Filtering & Dropdown States
  const [selectedMetricFilter, setSelectedMetricFilter] = useState<'all' | 'assigned' | 'open' | 'high' | 'critical' | 'requests' | 'problems' | 'changes' | 'escalated' | 'approvals'>('all');
  const [showNewTicketDropdown, setShowNewTicketDropdown] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notificationsList, setNotificationsList] = useState<EnterpriseNotification[]>(INITIAL_NOTIFICATIONS);

  // Knowledge Base & Audit States
  const [selectedKbArticle, setSelectedKbArticle] = useState<KbArticle | null>(null);
  const [showKbDirectoryModal, setShowKbDirectoryModal] = useState(false);
  const [kbSearchQuery, setKbSearchQuery] = useState('');
  const [kbFilterCategory, setKbFilterCategory] = useState<string>('All');
  const [kbFeedback, setKbFeedback] = useState<Record<string, 'helpful' | 'unhelpful'>>({});
  const [copiedKbId, setCopiedKbId] = useState<string | null>(null);
  const [showAuditModal, setShowAuditModal] = useState(false);

  // Database Driven Stats and Profile
  const [dbIncidents, setDbIncidents] = useState<any[]>([]);
  const [userProfile, setUserProfile] = useState<User>(user);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSuccessMsg, setProfileSuccessMsg] = useState('');
  const [ticketToDelete, setTicketToDelete] = useState<any | null>(null);
  const [isDeletingTicket, setIsDeletingTicket] = useState(false);
  const [deleteSuccessToast, setDeleteSuccessToast] = useState('');
  
  const [profileName, setProfileName] = useState(user.name);
  const [profilePhone, setProfilePhone] = useState(user.phone || '');
  const [profileDepartment, setProfileDepartment] = useState(user.department || '');
  const [currentTime, setCurrentTime] = useState<number>(Date.now());

  // Count unread notifications
  const unreadNotificationsCount = notificationsList.filter(n => n.unread).length;

  const markAllNotificationsAsRead = () => {
    setNotificationsList(prev => prev.map(n => ({ ...n, unread: false })));
  };

  // 1-second timer ticker for real-time SLA calculation
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch Database Data on Mount and User Change
  useEffect(() => {
    const loadDashboardData = async () => {
      try {
        // 1. Refresh User Profile from DB if available
        if (user.id) {
          try {
            const { data: profData } = await supabase
              .from('user_profiles')
              .select('*')
              .eq('id', user.id)
              .maybeSingle();

            if (profData) {
              const updatedUser: User = {
                id: profData.id,
                name: profData.full_name || user.name,
                email: profData.email || user.email,
                phone: profData.phone || '',
                employeeId: profData.employee_id || user.employeeId,
                role: (profData.role as User['role']) || user.role,
                department: profData.department || user.department
              };
              setUserProfile(updatedUser);
              setProfileName(updatedUser.name);
              setProfilePhone(updatedUser.phone || '');
              setProfileDepartment(updatedUser.department || '');
            }
          } catch (err) {
            console.warn('Profile fetch warning:', err);
          }
        }

        // 2. Fetch Tickets directly from Single Source of Truth (IndexedDB)
        const idbTickets = await getAllTicketsFromIDB();
        setDbIncidents(deduplicateTicketsList(idbTickets || []));
      } catch (err) {
        console.warn('Database fetch warning:', err);
      }
    };

    loadDashboardData();

    if (typeof window !== 'undefined') {
      window.addEventListener('servicenow_tickets_updated', loadDashboardData);
      return () => {
        window.removeEventListener('servicenow_tickets_updated', loadDashboardData);
      };
    }
  }, [user.id]);

  const handleOpenTicketCategory = (category: TicketCategory) => {
    setSelectedCategory(category);
    setSelectedIncidentId(null); // null means CREATE MODE
    setSelectedIncidentData(null);
    setActiveTab('incidentForm');
  };

  const handleOpenTicket = (ticket: any) => {
    if (!ticket) return;
    const moduleCategory = getTicketModuleCategory(ticket);
    setSelectedCategory(moduleCategory);
    setSelectedIncidentId(ticket.id || ticket.number);
    setSelectedIncidentData(ticket);
    setActiveTab('incidentForm');
  };

  const handleDeleteTicket = (ticket: any, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!ticket) return;
    setTicketToDelete(ticket);
  };

  const confirmDeleteTicket = async () => {
    if (!ticketToDelete) return;
    const target = ticketToDelete;
    const targetId = target.id ? String(target.id).trim().toLowerCase() : '';
    const targetNum = target.number ? String(target.number).trim().toLowerCase() : '';
    const displayNum = target.number || target.id || 'Ticket';
    setIsDeletingTicket(true);

    // 1. Immediately prune ONLY this exact ticket from UI state without touching other tickets
    setDbIncidents(prev => prev.filter(t => {
      if (!t) return false;
      const tId = t.id ? String(t.id).trim().toLowerCase() : '';
      const tNum = t.number ? String(t.number).trim().toLowerCase() : '';
      const isMatch = (targetId && tId && tId === targetId) || (targetNum && tNum && tNum === targetNum);
      return !isMatch;
    }));

    try {
      // 2. Delete strictly this ticket from IndexedDB using its primary key
      if (target.id) {
        await deleteTicketFromIDB(String(target.id).trim());
      } else if (target.number) {
        await deleteTicketFromIDB(String(target.number).trim());
      }

      // 3. Delete from Supabase if connected
      try {
        if (target.id) await supabase.from('incidents').delete().eq('id', target.id);
        else if (target.number) await supabase.from('incidents').delete().eq('number', target.number);
      } catch (err) {
        console.warn('Supabase delete sync skipped:', err);
      }

      setDeleteSuccessToast(`✅ Ticket ${displayNum} was permanently deleted.`);
      setTimeout(() => setDeleteSuccessToast(''), 3500);
    } catch (err) {
      console.warn('Error deleting ticket:', err);
    } finally {
      setIsDeletingTicket(false);
      setTicketToDelete(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingProfile(true);
    setProfileSuccessMsg('');

    try {
      const updatedUser: User = {
        ...userProfile,
        name: profileName.trim(),
        phone: profilePhone.trim(),
        department: profileDepartment.trim()
      };

      // Update IndexedDB Local Database
      if (userProfile.id) {
        await updateUserProfileInIDB(userProfile.id, {
          fullName: updatedUser.name,
          phoneNumber: updatedUser.phone,
          department: updatedUser.department
        });
      }

      setUserProfile(updatedUser);
      setProfileSuccessMsg('Profile updated successfully.');
      setTimeout(() => {
        setProfileSuccessMsg('');
        setShowProfileModal(false);
      }, 1200);
    } catch (err: any) {
      console.error('Save profile error:', err);
      setProfileSuccessMsg(err?.message || 'Error saving profile.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Calculate live DB stats
  const rawUserTickets = isEmployeeRole || dbIncidents.length <= 25
    ? dbIncidents 
    : dbIncidents.filter(i => 
        !i.created_by_user_id ||
        i.created_by_user_id === userProfile.id || 
        i.opened_by === userProfile.name || 
        i.openedBy === userProfile.name || 
        i.caller === userProfile.name ||
        i.callerEmployeeId === userProfile.employeeId
      );

  const userTickets = deduplicateTicketsList(rawUserTickets);

  const stats = {
    total: userTickets.length,
    open: userTickets.filter(i => 
      (!i.category || i.category === 'Incident' || i.category === 'EM Incident') &&
      (i.state === 'Open' || i.state === 'New' || i.state === 'In Progress' || i.state === 'On Hold' || i.state === 'Escalated' || i.isEscalated)
    ).length,
    assigned: userTickets.filter(i => 
      i.assignedTo && 
      i.assignedTo !== 'Unassigned' && 
      (i.assignedTo.toLowerCase().includes(userProfile.name.toLowerCase()) || userProfile.name.toLowerCase().includes(i.assignedTo.toLowerCase()))
    ).length,
    inProgress: userTickets.filter(i => i.state === 'In Progress').length,
    resolved: userTickets.filter(i => i.state === 'Resolved').length,
    closed: userTickets.filter(i => i.state === 'Closed').length,
    highPriority: userTickets.filter(i => i.priority?.startsWith('2') || i.priority?.includes('High')).length,
    criticalPriority: userTickets.filter(i => i.priority?.startsWith('1') || i.priority?.includes('Critical')).length,
    pendingRequests: userTickets.filter(i => i.category === 'Request' && i.state !== 'Closed' && i.state !== 'Resolved').length,
    problems: userTickets.filter(i => i.category === 'Problem Management').length,
    changes: userTickets.filter(i => i.category === 'Change Management').length
  };

  // Filter tickets based on selected metric filter
  const displayedTickets = deduplicateTicketsList(userTickets.filter((t: any) => {
    if (selectedMetricFilter === 'assigned') {
      return (
        t.assignedTo &&
        t.assignedTo !== 'Unassigned' &&
        (t.assignedTo.toLowerCase().includes(userProfile.name.toLowerCase()) ||
          userProfile.name.toLowerCase().includes(t.assignedTo.toLowerCase()))
      );
    }
    if (selectedMetricFilter === 'open') {
      return (
        (!t.category || t.category === 'Incident' || t.category === 'EM Incident') &&
        (t.state === 'Open' ||
          t.state === 'New' ||
          t.state === 'In Progress' ||
          t.state === 'On Hold' ||
          t.state === 'Escalated' ||
          t.isEscalated)
      );
    }
    if (selectedMetricFilter === 'high') {
      return t.priority?.startsWith('2') || t.priority?.includes('High');
    }
    if (selectedMetricFilter === 'critical') {
      return t.priority?.startsWith('1') || t.priority?.includes('Critical');
    }
    if (selectedMetricFilter === 'requests') {
      return t.category === 'Request';
    }
    if (selectedMetricFilter === 'problems') {
      return t.category === 'Problem Management';
    }
    if (selectedMetricFilter === 'changes') {
      return t.category === 'Change Management';
    }
    if (selectedMetricFilter === 'escalated') {
      return (t.state === 'Escalated' || t.isEscalated) && t.state !== 'Resolved' && t.state !== 'Closed';
    }
    if (selectedMetricFilter === 'approvals') {
      return (
        t.category === 'Request' ||
        t.category === 'Change Management' ||
        (t.assignmentGroup && t.assignmentGroup.toLowerCase().includes('approval')) ||
        (t.assignmentGroup && t.assignmentGroup.toLowerCase().includes('cab'))
      );
    }
    return true;
  }));

  const getFilterLabel = (filter: typeof selectedMetricFilter) => {
    switch (filter) {
      case 'assigned': return 'Assigned to You';
      case 'open': return 'Open Incidents';
      case 'high': return 'High Priority (P2)';
      case 'critical': return 'Critical Priority (P1)';
      case 'requests': return 'Service Requests';
      case 'problems': return 'Problem Records';
      case 'changes': return 'Change Requests';
      case 'escalated': return 'Escalated Incidents';
      case 'approvals': return 'Pending Approvals';
      default: return 'All Tickets';
    }
  };

  // Aggregate audit entries across all tickets
  const allAuditEntries = dbIncidents.flatMap((t: any) => {
    const history = Array.isArray(t.activityHistory) ? t.activityHistory : [];
    if (history.length > 0) {
      return history.map((h: any) => ({
        ...h,
        ticketNumber: t.number || t.id,
        ticketCategory: t.category || 'Incident',
        ticketShortDesc: t.shortDescription || t.short_description || 'IT Ticket'
      }));
    }
    // Fallback if no activity history array
    return [
      {
        id: `gen-${t.id || t.number}`,
        type: t.state === 'Resolved' ? 'resolution' : (t.state === 'Escalated' || t.isEscalated) ? 'escalation' : 'creation',
        author: t.opened_by || t.openedBy || t.caller || 'System',
        timestamp: t.openedAt || t.created_at || t.createdAt || new Date().toISOString(),
        text: `Ticket record active with state ${t.state || 'Open'}`,
        ticketNumber: t.number || t.id,
        ticketCategory: t.category || 'Incident',
        ticketShortDesc: t.shortDescription || t.short_description || 'IT Ticket'
      }
    ];
  }).sort((a: any, b: any) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());

  // -------------------------------------------------------------
  // VIEW 1: TICKET FORM (Incident / Request / Change / Problem)
  // -------------------------------------------------------------
  if (activeTab === 'incidentForm') {
    return (
      <div className="flex flex-col min-h-screen bg-[#F8FAFC]">
        {/* Top Header Bar matching Ref Image 1 */}
        <header className="bg-white border-b border-slate-200/80 px-6 py-2.5 sticky top-0 z-30 shadow-2xs flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#22995B] text-white flex items-center justify-center font-black text-lg shadow-xs select-none">
              S
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-900 text-base tracking-tight">ServiceNow</span>
              <span className="text-xs text-slate-400 border-l border-slate-300 pl-2 hidden sm:inline font-medium">
                ITSM Ticketing Portal
              </span>
            </div>
          </div>

          {/* Navigation Controls */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
              <span className="text-xs text-slate-500 font-medium">Form Category:</span>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value as TicketCategory)}
                className="bg-transparent text-slate-900 font-bold text-xs focus:outline-none cursor-pointer"
              >
                <option value="Incident">Incident</option>
                <option value="Request">Request</option>
                <option value="Change Management">Change Management</option>
                <option value="Problem Management">Problem Management</option>
              </select>
            </div>

            <button
              onClick={() => setActiveTab('portalDashboard')}
              className="px-3 py-1.5 bg-[#E6F4EA] text-[#137333] hover:bg-emerald-100 font-bold text-xs rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <LayoutDashboard className="w-4 h-4 text-[#137333]" />
              <span>Back to Dashboard</span>
            </button>

            <button
              onClick={onSignOut}
              className="p-1.5 text-slate-500 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer flex items-center gap-1 text-xs font-semibold"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden md:inline">Sign Out</span>
            </button>
          </div>
        </header>

        {/* Render ServiceNow Ticket Form Component */}
        <ServiceNowIncidentForm 
          key={selectedIncidentId || ('new-' + selectedCategory)}
          user={userProfile} 
          initialCategory={selectedCategory}
          initialIncidentId={selectedIncidentId}
          initialIncidentData={selectedIncidentData}
          onBackToPortal={() => {
            setSelectedIncidentId(null);
            setSelectedIncidentData(null);
            setActiveTab('portalDashboard');
          }} 
        />
      </div>
    );
  }

  // -------------------------------------------------------------
  // VIEW 2: PORTAL DASHBOARD MATCHING REFERENCE IMAGE 1
  // -------------------------------------------------------------
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-800 flex flex-col font-sans selection:bg-emerald-100 selection:text-emerald-900">
      
      {/* Top Header Navigation Bar (Ref Image 1) */}
      <header className="bg-white border-b border-slate-200/80 px-6 py-2.5 sticky top-0 z-30 shadow-2xs flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#22995B] text-white flex items-center justify-center font-black text-lg shadow-xs select-none">
            S
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-900 text-base tracking-tight">ServiceNow</span>
            <span className="text-xs text-slate-400 border-l border-slate-300 pl-2 hidden sm:inline font-medium">
              ITSM Ticketing Portal
            </span>
          </div>
        </div>

        {/* Search Bar in Center */}
        <div className="relative w-full max-w-md mx-4 hidden md:block">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search incidents, requests, problems, changes, or knowledge..."
            className="w-full pl-9 pr-4 py-1.5 rounded-lg bg-[#F1F5F9] border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B] transition-all"
          />

          {/* Search Dropdown Popover */}
          {searchQuery.trim().length > 0 && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl z-50 max-h-80 overflow-y-auto p-2 space-y-1">
              <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between border-b border-slate-100 pb-1.5 mb-1">
                <span>Matching Search Results ({dbIncidents.filter(i => 
                  (i.number && i.number.toLowerCase().includes(searchQuery.toLowerCase())) ||
                  (i.shortDescription && i.shortDescription.toLowerCase().includes(searchQuery.toLowerCase())) ||
                  (i.short_description && i.short_description.toLowerCase().includes(searchQuery.toLowerCase())) ||
                  (i.description && i.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
                  (i.caller && i.caller.toLowerCase().includes(searchQuery.toLowerCase()))
                ).length})</span>
                <button type="button" onClick={() => setSearchQuery('')} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {dbIncidents.filter(i => 
                (i.number && i.number.toLowerCase().includes(searchQuery.toLowerCase())) ||
                (i.shortDescription && i.shortDescription.toLowerCase().includes(searchQuery.toLowerCase())) ||
                (i.short_description && i.short_description.toLowerCase().includes(searchQuery.toLowerCase())) ||
                (i.description && i.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
                (i.caller && i.caller.toLowerCase().includes(searchQuery.toLowerCase()))
              ).slice(0, 8).map((inc) => (
                <div 
                  key={inc.id || inc.number}
                  onClick={() => {
                    handleOpenTicket(inc);
                    setSearchQuery('');
                  }}
                  className="p-2 hover:bg-emerald-50/80 rounded-lg cursor-pointer transition-colors border border-transparent hover:border-emerald-200 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-900 px-1.5 py-0.5 bg-slate-100 rounded text-[10px]">{inc.number}</span>
                      <span className="font-semibold text-slate-800 truncate">{inc.short_description || inc.shortDescription}</span>
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {inc.category || 'Incident'} • {inc.opened_by || inc.openedBy || inc.caller} • {inc.priority || '3 - Moderate'}
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                    (inc.state === 'Escalated' || inc.isEscalated) && inc.state !== 'Resolved' && inc.state !== 'Closed'
                      ? 'bg-amber-100 text-amber-900 border border-amber-300'
                      : 'bg-slate-100 text-slate-700'
                  }`}>
                    {(inc.state === 'Escalated' || inc.isEscalated) && inc.state !== 'Resolved' && inc.state !== 'Closed' ? 'Escalated' : (inc.state || 'Open')}
                  </span>
                </div>
              ))}
              {dbIncidents.filter(i => 
                (i.number && i.number.toLowerCase().includes(searchQuery.toLowerCase())) ||
                (i.shortDescription && i.shortDescription.toLowerCase().includes(searchQuery.toLowerCase())) ||
                (i.short_description && i.short_description.toLowerCase().includes(searchQuery.toLowerCase())) ||
                (i.description && i.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
                (i.caller && i.caller.toLowerCase().includes(searchQuery.toLowerCase()))
              ).length === 0 && (
                <div className="p-4 text-center text-xs text-slate-500 italic">
                  No matching incidents found for "{searchQuery}"
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Header User & Actions */}
        <div className="flex items-center gap-3 relative">
          {/* Green + New Ticket Dropdown Button */}
          <div className="relative">
            <button 
              onClick={() => {
                setShowNewTicketDropdown(prev => !prev);
                setShowNotifications(false);
              }}
              className="px-3.5 py-1.5 bg-[#22995B] hover:bg-[#1C824C] text-white font-semibold text-xs rounded-lg shadow-2xs transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <PlusCircle className="w-4 h-4" />
              <span>+ New Ticket</span>
              <span className="text-[10px] ml-0.5">▾</span>
            </button>

            {/* Dropdown Menu */}
            {showNewTicketDropdown && (
              <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50 animate-in fade-in slide-in-from-top-2">
                <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Create New Record
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowNewTicketDropdown(false);
                    handleOpenTicketCategory('Incident');
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2.5 text-xs text-slate-700 hover:text-slate-900 transition-colors cursor-pointer"
                >
                  <AlertCircle className="w-4 h-4 text-emerald-600" />
                  <div>
                    <div className="font-semibold">Incident Ticket</div>
                    <div className="text-[10px] text-slate-400">Unplanned outage or defect</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowNewTicketDropdown(false);
                    handleOpenTicketCategory('Request');
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2.5 text-xs text-slate-700 hover:text-slate-900 transition-colors cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-blue-600" />
                  <div>
                    <div className="font-semibold">Service Request</div>
                    <div className="text-[10px] text-slate-400">Hardware, software, access</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowNewTicketDropdown(false);
                    handleOpenTicketCategory('Change Management');
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2.5 text-xs text-slate-700 hover:text-slate-900 transition-colors cursor-pointer"
                >
                  <Laptop className="w-4 h-4 text-amber-600" />
                  <div>
                    <div className="font-semibold">Change Request</div>
                    <div className="text-[10px] text-slate-400">Infrastructure & deployments</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowNewTicketDropdown(false);
                    handleOpenTicketCategory('Problem Management');
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2.5 text-xs text-slate-700 hover:text-slate-900 transition-colors cursor-pointer"
                >
                  <Server className="w-4 h-4 text-purple-600" />
                  <div>
                    <div className="font-semibold">Problem Record</div>
                    <div className="text-[10px] text-slate-400">Root cause investigation</div>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Notifications Center Bell */}
          <div className="relative">
            <button 
              onClick={() => {
                setShowNotifications(prev => !prev);
                setShowNewTicketDropdown(false);
              }}
              className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors relative cursor-pointer"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-emerald-500"></span>
              )}
            </button>

            {/* Notifications Popover */}
            {showNotifications && (
              <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-50 animate-in fade-in slide-in-from-top-2">
                <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-emerald-400" />
                    <span className="font-bold text-xs">Notifications</span>
                    {unreadNotificationsCount > 0 && (
                      <span className="px-1.5 py-0.2 bg-emerald-500 text-white text-[10px] font-bold rounded-full">
                        {unreadNotificationsCount}
                      </span>
                    )}
                  </div>
                  {unreadNotificationsCount > 0 && (
                    <button
                      onClick={markAllNotificationsAsRead}
                      className="text-[10px] text-slate-300 hover:text-white transition-colors cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>

                <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                  {notificationsList.map((notif) => (
                    <div 
                      key={notif.id}
                      className={`p-3 text-xs transition-colors hover:bg-slate-50 ${notif.unread ? 'bg-emerald-50/30' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-slate-900 text-[11px]">{notif.title}</span>
                        <span className="text-[10px] text-slate-400 shrink-0">{notif.time}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{notif.detail}</p>
                    </div>
                  ))}
                </div>

                <div className="p-2.5 bg-slate-50 text-center border-t border-slate-100">
                  <button
                    onClick={() => {
                      setShowNotifications(false);
                      setShowAuditModal(true);
                    }}
                    className="text-[11px] text-[#22995B] font-semibold hover:underline cursor-pointer"
                  >
                    View System Audit Logs &rarr;
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="h-5 w-px bg-slate-200 mx-1"></div>

          {/* User Profile Info */}
          <div 
            onClick={() => setShowProfileModal(true)}
            className="flex items-center gap-2.5 p-1 rounded-lg hover:bg-slate-100 cursor-pointer transition-colors"
          >
            <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center border border-slate-300">
              {userProfile.name ? userProfile.name.charAt(0) : 'J'}
            </div>
            <div className="text-left hidden lg:block leading-tight">
              <div className="text-xs font-bold text-slate-900 flex items-center gap-1">
                <span>{userProfile.name}</span>
                <span className="text-[10px] text-slate-400">▾</span>
              </div>
              <div className="text-[10px] text-slate-500 font-medium">
                {userProfile.role || 'Employee'}
              </div>
            </div>
          </div>

          <button
            onClick={onSignOut}
            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
            title="Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Workspace App Layout: Left Sidebar + Main Content (Ref Image 1) */}
      <div className="flex flex-1 w-full">
        
        {/* Left Sidebar Workspace Navigation */}
        <aside className="w-56 bg-white border-r border-slate-200/80 p-4 hidden md:flex flex-col justify-between flex-shrink-0">
          <div className="space-y-6">
            
            {/* WORKSPACE */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2">
                WORKSPACE
              </div>
              <button 
                onClick={() => {
                  setSelectedMetricFilter('all');
                  setActiveTab('portalDashboard');
                }}
                className={`w-full px-3 py-2 font-bold text-xs rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                  selectedMetricFilter === 'all'
                    ? 'bg-[#E6F4EA] text-[#137333]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <LayoutDashboard className={`w-4 h-4 ${selectedMetricFilter === 'all' ? 'text-[#137333]' : 'text-slate-400'}`} />
                <span>Dashboard</span>
              </button>
            </div>

            {/* TICKETS */}
            <div className="space-y-1">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2">
                TICKETS
              </div>
              <button 
                onClick={() => setSelectedMetricFilter(prev => prev === 'open' ? 'all' : 'open')}
                className={`w-full px-3 py-1.5 font-medium text-xs rounded-lg flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                  selectedMetricFilter === 'open'
                    ? 'bg-emerald-50 text-emerald-800 font-bold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <AlertCircle className={`w-4 h-4 ${selectedMetricFilter === 'open' ? 'text-emerald-600' : 'text-slate-400'}`} />
                  <span>Incidents</span>
                </div>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-bold">{stats.open}</span>
              </button>
              <button 
                onClick={() => setSelectedMetricFilter(prev => prev === 'requests' ? 'all' : 'requests')}
                className={`w-full px-3 py-1.5 font-medium text-xs rounded-lg flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                  selectedMetricFilter === 'requests'
                    ? 'bg-emerald-50 text-emerald-800 font-bold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <FileText className={`w-4 h-4 ${selectedMetricFilter === 'requests' ? 'text-emerald-600' : 'text-slate-400'}`} />
                  <span>Requests</span>
                </div>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-bold">{stats.pendingRequests}</span>
              </button>
              <button 
                onClick={() => setSelectedMetricFilter(prev => prev === 'changes' ? 'all' : 'changes')}
                className={`w-full px-3 py-1.5 font-medium text-xs rounded-lg flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                  selectedMetricFilter === 'changes'
                    ? 'bg-emerald-50 text-emerald-800 font-bold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Laptop className={`w-4 h-4 ${selectedMetricFilter === 'changes' ? 'text-emerald-600' : 'text-slate-400'}`} />
                  <span>Changes</span>
                </div>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-bold">{stats.changes}</span>
              </button>
              <button 
                onClick={() => setSelectedMetricFilter(prev => prev === 'problems' ? 'all' : 'problems')}
                className={`w-full px-3 py-1.5 font-medium text-xs rounded-lg flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                  selectedMetricFilter === 'problems'
                    ? 'bg-emerald-50 text-emerald-800 font-bold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Server className={`w-4 h-4 ${selectedMetricFilter === 'problems' ? 'text-emerald-600' : 'text-slate-400'}`} />
                  <span>Problems</span>
                </div>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-bold">{stats.problems}</span>
              </button>
            </div>

            {/* KNOWLEDGE */}
            <div className="space-y-1">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2">
                KNOWLEDGE
              </div>
              <button 
                onClick={() => setShowKbDirectoryModal(true)}
                className="w-full px-3 py-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-medium text-xs rounded-lg flex items-center justify-between gap-2.5 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <BookOpen className="w-4 h-4 text-slate-400" />
                  <span>Knowledge Base</span>
                </div>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">4 articles</span>
              </button>
            </div>

            {/* MANAGEMENT */}
            <div className="space-y-1">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2">
                MANAGEMENT
              </div>
              <button 
                onClick={() => setSelectedMetricFilter(prev => prev === 'approvals' ? 'all' : 'approvals')}
                className={`w-full px-3 py-1.5 font-medium text-xs rounded-lg flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                  selectedMetricFilter === 'approvals'
                    ? 'bg-emerald-50 text-emerald-800 font-bold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className={`w-4 h-4 ${selectedMetricFilter === 'approvals' ? 'text-emerald-600' : 'text-slate-400'}`} />
                  <span>Approvals</span>
                </div>
              </button>
              <button 
                onClick={() => setSelectedMetricFilter(prev => prev === 'escalated' ? 'all' : 'escalated')}
                className={`w-full px-3 py-1.5 font-medium text-xs rounded-lg flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                  selectedMetricFilter === 'escalated'
                    ? 'bg-amber-50 text-amber-900 font-bold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Clock className={`w-4 h-4 ${selectedMetricFilter === 'escalated' ? 'text-amber-600' : 'text-slate-400'}`} />
                  <span>Escalations</span>
                </div>
              </button>
              <button 
                onClick={() => setShowAuditModal(true)}
                className="w-full px-3 py-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-medium text-xs rounded-lg flex items-center justify-between gap-2.5 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <History className="w-4 h-4 text-slate-400" />
                  <span>Audit History</span>
                </div>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-bold">{allAuditEntries.length}</span>
              </button>
            </div>

          </div>

          <div className="pt-4 border-t border-slate-100 text-[11px] text-slate-400 text-center">
            ServiceNow Washington DC
          </div>
        </aside>

        {/* Main Workspace Body (Ref Image 1) */}
        <main className="flex-1 p-6 space-y-6 overflow-y-auto">
          
          {/* Welcome Header Banner Card */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-2xs flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Welcome, {userProfile.name}
                </h1>
                <span className="bg-[#E6F4EA] text-[#137333] border border-green-200/60 font-medium text-xs px-2.5 py-0.5 rounded-full">
                  {userProfile.role || 'Employee'}
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium margin-0">
                Manage and track your IT service activities.
              </p>
            </div>
          </div>

          {/* IT SERVICE MODULES (Grid of 4 Cards from Ref Image 1) */}
          <div className="space-y-3">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              IT SERVICE MODULES
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              
              {/* Card 1: INCIDENT */}
              <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-2xs flex flex-col justify-between space-y-4 hover:border-emerald-300 transition-colors">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-[#E6F4EA] text-[#137333] flex items-center justify-center font-bold">
                      <AlertCircle className="w-4 h-4" />
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 tracking-tight">INCIDENT</h3>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Unplanned interruption or IT issue.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenTicketCategory('Incident')}
                  className="w-full py-2 bg-[#22995B] hover:bg-[#1C824C] active:bg-[#166B3E] text-white font-medium text-xs rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1"
                >
                  <span>+ Raise Incident</span>
                </button>
              </div>

              {/* Card 2: REQUEST */}
              <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-2xs flex flex-col justify-between space-y-4 hover:border-emerald-300 transition-colors">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-[#E6F4EA] text-[#137333] flex items-center justify-center font-bold">
                      <FileText className="w-4 h-4" />
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 tracking-tight">REQUEST</h3>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Planned request for an IT service or support.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenTicketCategory('Request')}
                  className="w-full py-2 bg-[#22995B] hover:bg-[#1C824C] active:bg-[#166B3E] text-white font-medium text-xs rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1"
                >
                  <span>+ Raise Request</span>
                </button>
              </div>

              {/* Card 3: CHANGE MANAGEMENT */}
              <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-2xs flex flex-col justify-between space-y-4 hover:border-emerald-300 transition-colors">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-[#E6F4EA] text-[#137333] flex items-center justify-center font-bold">
                      <Laptop className="w-4 h-4" />
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 tracking-tight uppercase">CHANGE MANAGEMENT</h3>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Planned change to a server, application, system, or IT infrastructure.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenTicketCategory('Change Management')}
                  className="w-full py-2 bg-[#22995B] hover:bg-[#1C824C] active:bg-[#166B3E] text-white font-medium text-xs rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1"
                >
                  <span>+ Raise Change</span>
                </button>
              </div>

              {/* Card 4: PROBLEM MANAGEMENT */}
              <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-2xs flex flex-col justify-between space-y-4 hover:border-emerald-300 transition-colors">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-[#E6F4EA] text-[#137333] flex items-center justify-center font-bold">
                      <Server className="w-4 h-4" />
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 tracking-tight uppercase">PROBLEM MANAGEMENT</h3>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Investigation of the root cause of an issue, especially recurring issues.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenTicketCategory('Problem Management')}
                  className="w-full py-2 bg-[#22995B] hover:bg-[#1C824C] active:bg-[#166B3E] text-white font-medium text-xs rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1"
                >
                  <span>+ Raise Problem</span>
                </button>
              </div>

            </div>
          </div>

          {/* SUMMARY METRICS (7 Metric Cards from Ref Image 1) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                SUMMARY METRICS
              </div>
              {selectedMetricFilter !== 'all' && (
                <button
                  onClick={() => setSelectedMetricFilter('all')}
                  className="text-xs text-[#22995B] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                >
                  Clear Filter (Showing {getFilterLabel(selectedMetricFilter)})
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {/* Assigned Incidents */}
              <button
                type="button"
                onClick={() => setSelectedMetricFilter(prev => prev === 'assigned' ? 'all' : 'assigned')}
                className={`text-left bg-white border rounded-xl p-3.5 shadow-2xs space-y-2 transition-all cursor-pointer hover:border-[#22995B] ${
                  selectedMetricFilter === 'assigned' ? 'border-[#22995B] ring-2 ring-[#22995B]/20 bg-emerald-50/20' : 'border-slate-200/80'
                }`}
              >
                <div className="text-[11px] font-medium text-slate-500 leading-tight">Assigned Incidents</div>
                <div className="text-2xl font-extrabold text-[#22995B]">{stats.assigned}</div>
                <div className="text-[10px] text-slate-400">Assigned to you</div>
              </button>

              {/* Open Incidents */}
              <button
                type="button"
                onClick={() => setSelectedMetricFilter(prev => prev === 'open' ? 'all' : 'open')}
                className={`text-left bg-white border rounded-xl p-3.5 shadow-2xs space-y-2 transition-all cursor-pointer hover:border-[#22995B] ${
                  selectedMetricFilter === 'open' ? 'border-[#22995B] ring-2 ring-[#22995B]/20 bg-emerald-50/20' : 'border-slate-200/80'
                }`}
              >
                <div className="text-[11px] font-medium text-slate-500 leading-tight">Open Incidents</div>
                <div className="text-2xl font-extrabold text-slate-900">{stats.open}</div>
                <div className="text-[10px] text-slate-400">Unresolved total</div>
              </button>

              {/* High Priority */}
              <button
                type="button"
                onClick={() => setSelectedMetricFilter(prev => prev === 'high' ? 'all' : 'high')}
                className={`text-left bg-white border rounded-xl p-3.5 shadow-2xs space-y-2 transition-all cursor-pointer hover:border-amber-500 ${
                  selectedMetricFilter === 'high' ? 'border-amber-500 ring-2 ring-amber-500/20 bg-amber-50/20' : 'border-slate-200/80'
                }`}
              >
                <div className="text-[11px] font-medium text-slate-500 leading-tight">High Priority</div>
                <div className="text-2xl font-extrabold text-amber-600">{stats.highPriority}</div>
                <div className="text-[10px] text-slate-400">P2 incidents</div>
              </button>

              {/* Critical Priority */}
              <button
                type="button"
                onClick={() => setSelectedMetricFilter(prev => prev === 'critical' ? 'all' : 'critical')}
                className={`text-left bg-white border rounded-xl p-3.5 shadow-2xs space-y-2 transition-all cursor-pointer hover:border-rose-500 ${
                  selectedMetricFilter === 'critical' ? 'border-rose-500 ring-2 ring-rose-500/20 bg-rose-50/20' : 'border-slate-200/80'
                }`}
              >
                <div className="text-[11px] font-medium text-slate-500 leading-tight">Critical Priority</div>
                <div className="text-2xl font-extrabold text-rose-600">{stats.criticalPriority}</div>
                <div className="text-[10px] text-slate-400">P1 incidents</div>
              </button>

              {/* Pending Requests */}
              <button
                type="button"
                onClick={() => setSelectedMetricFilter(prev => prev === 'requests' ? 'all' : 'requests')}
                className={`text-left bg-white border rounded-xl p-3.5 shadow-2xs space-y-2 transition-all cursor-pointer hover:border-blue-500 ${
                  selectedMetricFilter === 'requests' ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/20' : 'border-slate-200/80'
                }`}
              >
                <div className="text-[11px] font-medium text-slate-500 leading-tight">Pending Requests</div>
                <div className="text-2xl font-extrabold text-slate-900">{stats.pendingRequests}</div>
                <div className="text-[10px] text-slate-400">Requests queue</div>
              </button>

              {/* Problems */}
              <button
                type="button"
                onClick={() => setSelectedMetricFilter(prev => prev === 'problems' ? 'all' : 'problems')}
                className={`text-left bg-white border rounded-xl p-3.5 shadow-2xs space-y-2 transition-all cursor-pointer hover:border-purple-500 ${
                  selectedMetricFilter === 'problems' ? 'border-purple-500 ring-2 ring-purple-500/20 bg-purple-50/20' : 'border-slate-200/80'
                }`}
              >
                <div className="text-[11px] font-medium text-slate-500 leading-tight">Problems</div>
                <div className="text-2xl font-extrabold text-slate-900">{stats.problems}</div>
                <div className="text-[10px] text-slate-400">Root cause items</div>
              </button>

              {/* Changes */}
              <button
                type="button"
                onClick={() => setSelectedMetricFilter(prev => prev === 'changes' ? 'all' : 'changes')}
                className={`text-left bg-white border rounded-xl p-3.5 shadow-2xs space-y-2 transition-all cursor-pointer hover:border-indigo-500 ${
                  selectedMetricFilter === 'changes' ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-indigo-50/20' : 'border-slate-200/80'
                }`}
              >
                <div className="text-[11px] font-medium text-slate-500 leading-tight">Changes</div>
                <div className="text-2xl font-extrabold text-slate-900">{stats.changes}</div>
                <div className="text-[10px] text-slate-400">Infrastructure</div>
              </button>
            </div>
          </div>

          {/* Lower Grid: Active Work Queue & Knowledge Base Search */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Active Work Queue */}
            <div className="lg:col-span-2 bg-white border border-slate-200/80 rounded-xl p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-[#22995B]" />
                  <h3 className="font-bold text-sm text-slate-900">Active Work Queue</h3>
                  {selectedMetricFilter !== 'all' && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                      {getFilterLabel(selectedMetricFilter)} ({displayedTickets.length})
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  {selectedMetricFilter !== 'all' && (
                    <button
                      onClick={() => setSelectedMetricFilter('all')}
                      className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Show All
                    </button>
                  )}
                  <button 
                    onClick={() => {
                      if (displayedTickets.length > 0) {
                        handleOpenTicket(displayedTickets[0]);
                      } else {
                        handleOpenTicketCategory('Incident');
                      }
                    }}
                    className="text-xs font-semibold text-[#22995B] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    View All &rarr;
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {displayedTickets.length > 0 ? (
                  displayedTickets.map((t: any) => {
                    const sla = calculateIncidentSla(t, currentTime);

                    const priorityBadgeClass = 
                      sla.priority.startsWith('1') ? 'bg-rose-600 text-white' :
                      sla.priority.startsWith('2') ? 'bg-amber-600 text-white' :
                      sla.priority.startsWith('3') ? 'bg-blue-600 text-white' : 'bg-slate-600 text-white';

                    const slaStatusClass = 
                      sla.slaStatus === 'Breached' ? 'bg-rose-100 text-rose-800 border-rose-300' :
                      sla.slaStatus === 'Approaching SLA' ? 'bg-amber-100 text-amber-800 border-amber-300' :
                      'bg-emerald-100 text-emerald-800 border-emerald-300';

                    return (
                      <div 
                        key={t.id || t.number}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleOpenTicket(t)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleOpenTicket(t);
                          }
                        }}
                        className="p-3.5 bg-slate-50 hover:bg-emerald-50/60 active:bg-emerald-100/50 rounded-xl border border-slate-200 hover:border-emerald-400 transition-all cursor-pointer space-y-2 group shadow-2xs select-none"
                        title="Click to open Incident Form in Edit Mode"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            {/* Incident Number */}
                            <span className="px-2.5 py-1 rounded bg-slate-900 group-hover:bg-[#22995B] text-white font-mono font-bold text-xs transition-colors shadow-2xs flex items-center gap-1">
                              <span>{t.number}</span>
                              <ArrowUpRight className="w-3 h-3 opacity-70 group-hover:opacity-100" />
                            </span>
                            <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${priorityBadgeClass}`}>
                              {sla.priority}
                            </span>
                            
                            {/* SLA Badge */}
                            <span className={`px-2 py-0.5 rounded border font-bold text-[10px] flex items-center gap-1 ${slaStatusClass}`}>
                              <Clock className="w-3 h-3" />
                              <span>{sla.slaStatus}</span>
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenTicket(t);
                              }}
                              className="px-2.5 py-1 rounded bg-[#22995B] hover:bg-[#1C824C] active:bg-[#166B3E] text-white font-bold text-[11px] shadow-2xs flex items-center gap-1 cursor-pointer transition-colors"
                              title="Open ticket with all details filled"
                            >
                              <span>Open</span>
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                            {(() => {
                              const isEscalated = (t.state === 'Escalated' || t.isEscalated) && t.state !== 'Resolved' && t.state !== 'Closed';
                              const displayState = isEscalated ? 'Escalated' : (t.state || 'Open');
                              const badgeStyle = isEscalated
                                ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 font-bold'
                                : t.state === 'In Progress'
                                ? 'bg-indigo-100 hover:bg-indigo-200 text-indigo-800 font-semibold'
                                : t.state === 'On Hold'
                                ? 'bg-purple-100 hover:bg-purple-200 text-purple-800 font-semibold'
                                : t.state === 'Resolved'
                                ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-semibold'
                                : t.state === 'Closed'
                                ? 'bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold'
                                : 'bg-blue-100 hover:bg-blue-200 text-blue-800 font-semibold';

                              return (
                                <span 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenTicket(t);
                                  }}
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] cursor-pointer transition-colors ${badgeStyle}`}
                                  title="Click to open ticket"
                                >
                                  {displayState}
                                </span>
                              );
                            })()}
                            <button
                              type="button"
                              onClick={(e) => handleDeleteTicket(t, e)}
                              className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Delete Ticket"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div>
                          <h4 className="font-bold text-xs text-slate-900 group-hover:text-[#22995B] leading-snug transition-colors">
                            {t.short_description || t.shortDescription || 'Incident Ticket'}
                          </h4>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Opened by: {(t.opened_by === 'David L. Miller' || t.openedBy === 'David L. Miller') ? (userProfile?.name || 'Jashmi KS') : (t.opened_by || t.openedBy || userProfile?.name || 'Jashmi KS')} • Created: {new Date(sla.createdAtISO).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                          </p>
                        </div>

                        {/* SLA Info Row */}
                        <div className="pt-2 border-t border-slate-200/60 flex flex-wrap items-center justify-between text-[11px] text-slate-600 gap-2">
                          <div className="flex items-center gap-1 font-medium">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span>SLA Duration: <strong className="text-slate-800">{sla.slaDurationStr}</strong></span>
                          </div>

                          <div className="flex items-center gap-1">
                            <span className="text-slate-500">Remaining:</span>
                            <span className={`font-mono font-bold px-1.5 py-0.5 rounded text-[11px] ${sla.isBreached ? 'bg-rose-100 text-rose-700' : 'bg-slate-200 text-slate-900'}`}>
                              {sla.formattedCountdown}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-8 text-center text-slate-500 text-xs font-medium space-y-3">
                    <div>No tickets match the "{getFilterLabel(selectedMetricFilter)}" filter.</div>
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      {selectedMetricFilter !== 'all' && (
                        <button
                          onClick={() => setSelectedMetricFilter('all')}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                        >
                          Reset to All Tickets
                        </button>
                      )}
                      <button
                        onClick={async () => {
                          const restored = await restoreSampleTicketsToIDB();
                          setDbIncidents(restored);
                          setSelectedMetricFilter('all');
                          setDeleteSuccessToast('Restored active work queue with default enterprise tickets.');
                          setTimeout(() => setDeleteSuccessToast(''), 3500);
                        }}
                        className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer border border-emerald-200 flex items-center gap-1.5 shadow-2xs"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Restore Sample Work Queue Tickets</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Knowledge Base Quick Search */}
            <div className="bg-white border border-slate-200/80 rounded-xl p-5 shadow-2xs space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[#22995B]" />
                    <h3 className="font-bold text-sm text-slate-900">Knowledge Base</h3>
                  </div>
                  <button
                    onClick={() => setShowKbDirectoryModal(true)}
                    className="text-xs text-[#22995B] font-semibold hover:underline cursor-pointer"
                  >
                    Browse All &rarr;
                  </button>
                </div>

                {/* Quick Search Input */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search articles, procedures..."
                    value={kbSearchQuery}
                    onChange={(e) => setKbSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs placeholder:text-slate-400 text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#22995B] focus:border-[#22995B]"
                  />
                </div>

                <div className="space-y-2 text-xs">
                  {ENTERPRISE_KB_ARTICLES
                    .filter(art => 
                      !kbSearchQuery ||
                      art.title.toLowerCase().includes(kbSearchQuery.toLowerCase()) ||
                      art.category.toLowerCase().includes(kbSearchQuery.toLowerCase()) ||
                      art.summary.toLowerCase().includes(kbSearchQuery.toLowerCase()) ||
                      art.id.toLowerCase().includes(kbSearchQuery.toLowerCase())
                    )
                    .slice(0, 3)
                    .map(art => (
                      <div 
                        key={art.id}
                        onClick={() => setSelectedKbArticle(art)}
                        className="p-3 rounded-lg bg-slate-50 hover:bg-emerald-50/50 border border-slate-200/70 hover:border-emerald-300 transition-all cursor-pointer space-y-1"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-slate-900 text-xs hover:text-emerald-700">{art.id}: {art.title}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium shrink-0">{art.category}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 leading-snug line-clamp-2">{art.summary}</p>
                      </div>
                    ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                <span>Verified ITIL standard docs</span>
                <button
                  onClick={() => setShowKbDirectoryModal(true)}
                  className="text-[#22995B] font-semibold hover:underline cursor-pointer"
                >
                  View full library
                </button>
              </div>
            </div>

          </div>

        </main>
      </div>

      {/* User / Employee Profile Drawer Modal */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserIcon className="w-5 h-5 text-[#22995B]" />
                <h3 className="font-bold text-sm">User Profile & Account Settings</h3>
              </div>
              <button
                onClick={() => setShowProfileModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="p-6 space-y-4 text-xs text-slate-700">
              {profileSuccessMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium rounded-xl flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <span>{profileSuccessMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-medium text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#22995B] focus:border-[#22995B]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email (Read Only)</label>
                  <input
                    type="text"
                    value={userProfile.email}
                    disabled
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-100 font-medium text-slate-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Employee ID / Staff ID</label>
                  <input
                    type="text"
                    value={userProfile.employeeId}
                    disabled
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-100 font-medium text-slate-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Assigned Role</label>
                  <input
                    type="text"
                    value={userProfile.role}
                    disabled
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-100 font-medium text-slate-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    placeholder="+1 (555) 000-0000"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-medium text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#22995B] focus:border-[#22995B]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Department</label>
                  <input
                    type="text"
                    value={profileDepartment}
                    onChange={(e) => setProfileDepartment(e.target.value)}
                    placeholder="Department"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-medium text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#22995B] focus:border-[#22995B]"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-4 py-2 bg-[#22995B] hover:bg-[#1C824C] text-white font-bold rounded-lg transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSavingProfile ? 'Saving...' : 'Save Profile Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SLA POPUP / MODAL (FOR VIEWING SLA INFORMATION ONLY) */}
      {selectedSlaTicket && (() => {
        const sla = calculateIncidentSla(selectedSlaTicket, currentTime);
        const priorityBadgeClass = 
          sla.priority.startsWith('1') ? 'bg-rose-600 text-white' :
          sla.priority.startsWith('2') ? 'bg-amber-600 text-white' :
          sla.priority.startsWith('3') ? 'bg-blue-600 text-white' : 'bg-slate-600 text-white';

        const slaStatusClass = 
          sla.slaStatus === 'Breached' ? 'bg-rose-100 text-rose-800 border-rose-300' :
          sla.slaStatus === 'Approaching SLA' ? 'bg-amber-100 text-amber-800 border-amber-300' :
          'bg-emerald-100 text-emerald-800 border-emerald-300';

        return (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4 z-50 animate-in fade-in">
            <div className="bg-white rounded-xl shadow-2xl border border-slate-300 w-full max-w-md overflow-hidden">
              {/* Modal Header */}
              <div className="px-5 py-4 bg-[#1E293B] text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-emerald-400" />
                  <div>
                    <h3 className="font-bold text-sm">SLA Information</h3>
                    <p className="text-[11px] text-slate-300 font-mono">{selectedSlaTicket.number}</p>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => setSelectedSlaTicket(null)}
                  className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-5 space-y-4 text-xs text-slate-800">
                <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1">
                  <div className="font-bold text-sm text-slate-900">
                    {selectedSlaTicket.short_description || selectedSlaTicket.shortDescription || 'Incident Ticket'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Opened by: <span className="font-medium text-slate-700">{(selectedSlaTicket.opened_by === 'David L. Miller' || selectedSlaTicket.openedBy === 'David L. Miller') ? (userProfile?.name || 'Jashmi KS') : (selectedSlaTicket.opened_by || selectedSlaTicket.openedBy || userProfile?.name || 'Jashmi KS')}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Priority Target</span>
                    <span className={`inline-block px-2 py-0.5 rounded font-bold text-xs ${priorityBadgeClass}`}>
                      {sla.priority}
                    </span>
                  </div>

                  <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Current SLA Status</span>
                    <span className={`inline-block px-2 py-0.5 rounded border font-bold text-xs ${slaStatusClass}`}>
                      {sla.slaStatus}
                    </span>
                  </div>
                </div>

                <div className="bg-slate-900 text-white p-3.5 rounded-lg space-y-2 font-mono">
                  <div className="flex justify-between items-center text-[11px]">
                    <span className="text-slate-400">Total SLA Duration:</span>
                    <span className="font-bold text-emerald-400">{sla.slaDurationStr}</span>
                  </div>
                  <div className="flex justify-between items-center text-[11px]">
                    <span className="text-slate-400">Time Remaining / Status:</span>
                    <span className={`font-bold px-2 py-0.5 rounded ${sla.isBreached ? 'bg-rose-600 text-white' : 'bg-emerald-950 text-emerald-300'}`}>
                      {sla.formattedCountdown}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-[10px] border-t border-slate-800 pt-2 text-slate-400">
                    <span>Target Resolution Due:</span>
                    <span>{new Date(sla.slaTargetAtISO).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>
                  </div>
                </div>

                <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-[11px] text-blue-900 space-y-1">
                  <div className="font-bold">Lifecycle State: {(selectedSlaTicket.state === 'Escalated' || selectedSlaTicket.isEscalated) && selectedSlaTicket.state !== 'Resolved' && selectedSlaTicket.state !== 'Closed' ? 'Escalated' : (selectedSlaTicket.state || 'Open')}</div>
                  <div className="text-slate-600">Assigned Group: {selectedSlaTicket.assignmentGroup || 'Service Desk L2'}</div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedSlaTicket(null)}
                  className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-lg transition-colors cursor-pointer"
                >
                  Close
                </button>
                
                <button
                  type="button"
                  onClick={() => {
                    const ticketToOpen = selectedSlaTicket;
                    setSelectedSlaTicket(null);
                    handleOpenTicket(ticketToOpen);
                  }}
                  className="px-4 py-2 bg-[#22995B] hover:bg-[#1C824C] text-white font-bold text-xs rounded-lg transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
                >
                  <span>Open Complete Incident Form</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* TICKET DELETION CONFIRMATION MODAL */}
      {ticketToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-300 w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="px-6 py-4 bg-rose-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center text-white">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm leading-tight">Delete Ticket</h3>
                  <p className="text-[11px] text-rose-100 font-mono">{ticketToDelete.number || ticketToDelete.id}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTicketToDelete(null)}
                disabled={isDeletingTicket}
                className="text-white/80 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs text-slate-700">
              <div className="bg-rose-50 border border-rose-200 p-3.5 rounded-xl text-rose-900 space-y-1">
                <p className="font-bold text-xs text-rose-950 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>Permanent Ticket Removal</span>
                </p>
                <p className="text-[11px] text-rose-800 leading-relaxed">
                  Are you sure you want to delete <strong className="font-mono font-bold text-rose-950">{ticketToDelete.number || ticketToDelete.id}</strong> from your Active Work Queue and the database? This operation cannot be undone.
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl space-y-1.5">
                <div className="text-[11px] text-slate-500 font-medium">Ticket Summary:</div>
                <div className="font-bold text-slate-900 text-xs line-clamp-2">
                  {ticketToDelete.shortDescription || ticketToDelete.short_description || 'No description provided'}
                </div>
                <div className="flex items-center gap-2 pt-1 text-[10px] text-slate-500 border-t border-slate-200/60 flex-wrap">
                  <span>Priority: <strong>{ticketToDelete.priority || '3 - Medium'}</strong></span>
                  <span>•</span>
                  <span>State: <strong>{(ticketToDelete.state === 'Escalated' || ticketToDelete.isEscalated) && ticketToDelete.state !== 'Resolved' && ticketToDelete.state !== 'Closed' ? 'Escalated' : (ticketToDelete.state || 'Open')}</strong></span>
                  <span>•</span>
                  <span>Caller: <strong>{ticketToDelete.caller || ticketToDelete.opened_by || 'Employee'}</strong></span>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setTicketToDelete(null)}
                disabled={isDeletingTicket}
                className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-xs rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteTicket}
                disabled={isDeletingTicket}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white font-bold text-xs rounded-xl transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-4 h-4" />
                <span>{isDeletingTicket ? 'Deleting...' : 'Confirm Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Success Toast Notification */}
      {deleteSuccessToast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl text-xs font-semibold flex items-center gap-2.5 animate-in slide-in-from-bottom-3 border border-slate-700">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{deleteSuccessToast}</span>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* ENTERPRISE MODAL 1: KNOWLEDGE BASE ARTICLE VIEWER */}
      {/* ------------------------------------------------------------- */}
      {selectedKbArticle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-5 h-5 text-emerald-400" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-emerald-400 font-bold">{selectedKbArticle.id}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-medium">
                      {selectedKbArticle.category}
                    </span>
                  </div>
                  <h3 className="font-bold text-sm text-white mt-0.5">{selectedKbArticle.title}</h3>
                </div>
              </div>
              <button
                onClick={() => setSelectedKbArticle(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto text-xs text-slate-700 flex-1">
              {/* Meta row */}
              <div className="flex flex-wrap items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-[11px] text-slate-500 gap-2">
                <div>Author: <strong className="text-slate-700">{selectedKbArticle.author}</strong></div>
                <div>Last Updated: <strong className="text-slate-700">{selectedKbArticle.updatedAt}</strong></div>
                <div>Category: <strong className="text-slate-700">{selectedKbArticle.category}</strong></div>
              </div>

              {/* Summary */}
              <div className="space-y-1">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide">Overview</h4>
                <p className="text-xs text-slate-600 leading-relaxed bg-emerald-50/40 p-3 rounded-xl border border-emerald-100">
                  {selectedKbArticle.summary}
                </p>
              </div>

              {/* Body Content */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide">Standard Operating Procedure</h4>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 leading-relaxed whitespace-pre-line font-mono text-[11px]">
                  {selectedKbArticle.content}
                </div>
              </div>

              {/* Tags */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Tags:</span>
                {selectedKbArticle.tags.map(tag => (
                  <span key={tag} className="text-[10px] px-2 py-0.5 bg-slate-100 text-slate-600 rounded-md font-medium">
                    #{tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>Was this article helpful?</span>
                <button 
                  onClick={() => setDeleteSuccessToast('Thank you for your feedback!')}
                  className="px-2 py-1 bg-white border border-slate-200 rounded text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Yes
                </button>
                <button 
                  onClick={() => setDeleteSuccessToast('Thank you for your feedback!')}
                  className="px-2 py-1 bg-white border border-slate-200 rounded text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  No
                </button>
              </div>
              <button
                type="button"
                onClick={() => setSelectedKbArticle(null)}
                className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer"
              >
                Close Article
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* ENTERPRISE MODAL 2: KNOWLEDGE BASE FULL DIRECTORY */}
      {/* ------------------------------------------------------------- */}
      {showKbDirectoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="font-bold text-sm">Enterprise Knowledge Base Directory</h3>
                  <p className="text-[11px] text-slate-300">Standard operating procedures, ITIL runbooks & troubleshooting guides</p>
                </div>
              </div>
              <button
                onClick={() => setShowKbDirectoryModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              {/* Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search articles by title, ID, category or topic..."
                  value={kbSearchQuery}
                  onChange={(e) => setKbSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#22995B] focus:border-[#22995B]"
                />
              </div>

              {/* Category Pills */}
              <div className="flex items-center gap-2 flex-wrap text-xs">
                {['All', 'Identity & Access', 'Network & Security', 'Database & Infrastructure', 'Security Operations'].map(cat => (
                  <button
                    key={cat}
                    onClick={() => setKbSearchQuery(cat === 'All' ? '' : cat)}
                    className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition-colors cursor-pointer text-[11px]"
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Article Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                {ENTERPRISE_KB_ARTICLES
                  .filter(art =>
                    !kbSearchQuery ||
                    art.title.toLowerCase().includes(kbSearchQuery.toLowerCase()) ||
                    art.category.toLowerCase().includes(kbSearchQuery.toLowerCase()) ||
                    art.summary.toLowerCase().includes(kbSearchQuery.toLowerCase()) ||
                    art.id.toLowerCase().includes(kbSearchQuery.toLowerCase())
                  )
                  .map(art => (
                    <div
                      key={art.id}
                      onClick={() => {
                        setShowKbDirectoryModal(false);
                        setSelectedKbArticle(art);
                      }}
                      className="p-4 rounded-xl border border-slate-200 bg-white hover:border-emerald-400 hover:shadow-sm transition-all cursor-pointer space-y-2 group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-xs text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                          {art.id}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium">{art.category}</span>
                      </div>
                      <h4 className="font-bold text-xs text-slate-900 group-hover:text-[#22995B] transition-colors leading-snug">
                        {art.title}
                      </h4>
                      <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                        {art.summary}
                      </p>
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
                        <span>Author: {art.author}</span>
                        <span className="text-[#22995B] font-semibold group-hover:underline">Read Guide &rarr;</span>
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setShowKbDirectoryModal(false)}
                className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold text-xs rounded-lg transition-colors cursor-pointer"
              >
                Close Directory
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* ENTERPRISE MODAL 3: AUDIT HISTORY & ACTIVITY LOG */}
      {/* ------------------------------------------------------------- */}
      {showAuditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Shield className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="font-bold text-sm">System Audit History & Activity Logs</h3>
                  <p className="text-[11px] text-slate-300">Complete immutable record of ticket actions, escalations, updates and status changes</p>
                </div>
              </div>
              <button
                onClick={() => setShowAuditModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              <div className="flex items-center justify-between gap-4">
                <div className="text-xs text-slate-600 font-medium">
                  Showing <strong>{allAuditEntries.length}</strong> logged system events
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                    ITIL Compliance Active
                  </span>
                </div>
              </div>

              {/* Audit Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100/80 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                      <th className="py-2.5 px-3">Timestamp</th>
                      <th className="py-2.5 px-3">Ticket</th>
                      <th className="py-2.5 px-3">Event Type</th>
                      <th className="py-2.5 px-3">Actor / Author</th>
                      <th className="py-2.5 px-3">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {allAuditEntries.slice(0, 30).map((entry: any, index: number) => {
                      const badgeClass =
                        entry.type === 'escalation' ? 'bg-amber-100 text-amber-900 border-amber-300' :
                        entry.type === 'resolution' ? 'bg-emerald-100 text-emerald-900 border-emerald-300' :
                        entry.type === 'work_note' ? 'bg-indigo-100 text-indigo-900 border-indigo-300' :
                        'bg-slate-100 text-slate-800 border-slate-300';

                      return (
                        <tr key={entry.id || index} className="hover:bg-slate-50 transition-colors">
                          <td className="py-2.5 px-3 font-mono text-[10px] text-slate-500 whitespace-nowrap">
                            {entry.timestamp ? new Date(entry.timestamp).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : 'Recent'}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span 
                              onClick={() => {
                                const matched = dbIncidents.find((i: any) => (i.number || i.id) === entry.ticketNumber);
                                if (matched) {
                                  setShowAuditModal(false);
                                  handleOpenTicket(matched);
                                }
                              }}
                              className="font-mono font-bold text-xs text-[#22995B] hover:underline cursor-pointer"
                            >
                              {entry.ticketNumber}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded border text-[10px] font-bold capitalize ${badgeClass}`}>
                              {entry.type || 'Event'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-medium text-slate-700 whitespace-nowrap">
                            {entry.author || 'System'}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 text-[11px] max-w-xs truncate">
                            {entry.text || entry.details || entry.ticketShortDesc}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">All administrative events cryptographically retained</span>
              <button
                type="button"
                onClick={() => setShowAuditModal(false)}
                className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer"
              >
                Close Audit Log
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
