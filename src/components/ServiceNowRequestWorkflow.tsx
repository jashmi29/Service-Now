import React, { useState, useEffect } from 'react';
import { 
  Paperclip, 
  Search, 
  Info, 
  User as UserIcon, 
  Trash2, 
  ChevronLeft, 
  Menu, 
  MoreHorizontal, 
  Link as LinkIcon, 
  Star, 
  X, 
  CheckCircle2, 
  AlertCircle, 
  Share2,
  ChevronRight,
  Filter,
  ArrowLeft,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  FileText,
  CheckSquare,
  Pencil,
  Check,
  Clock,
  RotateCcw,
  Sparkles,
  Plus,
  Eye,
  Download,
  Upload,
  Save
} from 'lucide-react';
import { User, ServiceNowIncident, TicketAttachment } from '../types';
import { AttachmentViewerModal } from './AttachmentViewerModal';
import { 
  saveTicketToIDB, 
  deleteTicketFromIDB, 
  getNextSequentialNumberSync, 
  resetSequenceCounter,
  saveAttachmentToStorage,
  getAttachmentsForTicketFromStorage
} from '../lib/idbDatabase';
import { supabase } from '../lib/supabase';

// Real-time date formatters
const formatDateTime = (date: Date = new Date()) => {
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

const getRelativeTimeString = (dateStr: string, now: Date) => {
  try {
    const d = new Date(dateStr.replace(' ', 'T'));
    const diffMs = now.getTime() - d.getTime();
    if (isNaN(diffMs) || diffMs < 0) return 'Just now';
    const diffSec = Math.floor(diffMs / 1000);
    if (diffSec < 60) return `${diffSec}s ago`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ${diffMin % 60}m ago`;
    const diffDays = Math.floor(diffHr / 24);
    return `${diffDays}d ago`;
  } catch {
    return 'Just now';
  }
};

const getRemainingTimeString = (dueStr: string, now: Date) => {
  try {
    const d = new Date(dueStr.replace(' ', 'T'));
    const diffMs = d.getTime() - now.getTime();
    if (isNaN(diffMs)) return 'Pending';
    if (diffMs <= 0) return 'Overdue';
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHr = Math.floor(diffMin / 60);
    const diffDays = Math.floor(diffHr / 24);
    if (diffDays > 0) return `${diffDays}d ${diffHr % 24}h left`;
    if (diffHr > 0) return `${diffHr}h ${diffMin % 60}m left`;
    return `${diffMin}m left`;
  } catch {
    return 'Active';
  }
};

interface ServiceNowRequestWorkflowProps {
  user: User;
  initialData?: any;
  showToast: (msg: string) => void;
  incidentsList: ServiceNowIncident[];
  setIncidentsList: React.Dispatch<React.SetStateAction<ServiceNowIncident[]>>;
  onBackToPortal?: () => void;
  onSwitchCategory?: (cat: string) => void;
}

export type RequestActiveTab = 'REQ' | 'RITM' | 'SCTASK';

export const ServiceNowRequestWorkflow: React.FC<ServiceNowRequestWorkflowProps> = ({
  user,
  initialData,
  showToast,
  incidentsList,
  setIncidentsList,
  onBackToPortal,
  onSwitchCategory
}) => {
  const [activeTab, setActiveTab] = useState<RequestActiveTab>('REQ');
  const [showSidebar, setShowSidebar] = useState<boolean>(true);
  const [sidebarFilter, setSidebarFilter] = useState<string>('');
  const [selfServiceExpanded, setSelfServiceExpanded] = useState<boolean>(true);
  const [requestsExpanded, setRequestsExpanded] = useState<boolean>(true);
  const [catalogExpanded, setCatalogExpanded] = useState<boolean>(true);
  const [isItemStarred, setIsItemStarred] = useState<boolean>(false);

  // Keyboard shortcut: Ctrl+B or Cmd+B to toggle sidebar collapse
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

  // Live Real-Time Clock Ticker (updated every second)
  const [liveClock, setLiveClock] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setLiveClock(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Confirmation Modals
  const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [activeLookupField, setActiveLookupField] = useState<string | null>(null);

  // 1. REQ (Request) State
  const [reqNumber, setReqNumber] = useState<string>(() => {
    if (initialData?.number?.startsWith('REQ')) return initialData.number;
    return getNextSequentialNumberSync('REQ');
  });
  const [reqOpened, setReqOpened] = useState<string>(() => {
    if (initialData?.openedAt) return initialData.openedAt;
    if (initialData?.opened_at) return initialData.opened_at;
    if (initialData?.createdAt) return initialData.createdAt.replace('T', ' ').substring(0, 19);
    return formatDateTime(new Date());
  });
  const [reqOpenedBy, setReqOpenedBy] = useState<string>(() => initialData?.openedBy || initialData?.opened_by || user?.name || 'Jashmi KS');
  const [reqRequestTitle, setReqRequestTitle] = useState<string>(() => {
    return initialData?.shortDescription || initialData?.short_description || '';
  });
  const [reqDescription, setReqDescription] = useState<string>(() => {
    return initialData?.description || '';
  });
  const [reqState, setReqState] = useState<string>(() => initialData?.state || 'Open');
  const [reqAssignmentGroup, setReqAssignmentGroup] = useState<string>(() => initialData?.assignmentGroup || initialData?.assignment_group || 'IT Service Desk');
  const [reqAssignedTo, setReqAssignedTo] = useState<string>(() => initialData?.assignedTo || initialData?.assigned_to || 'IT Agent');
  const [reqDueDate, setReqDueDate] = useState<string>(() => {
    if (initialData?.dueDate) return initialData.dueDate;
    if (initialData?.due_date) return initialData.due_date;
    // Standard SLA: 7 days from now in real time
    return formatDateTime(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
  });
  const [reqPriority, setReqPriority] = useState<string>(() => initialData?.priority || '4 - Low');

  // Request Information side panel
  const [reqRequestedFor, setReqRequestedFor] = useState<string>(() => initialData?.caller || initialData?.requestedFor || user?.name || 'Jashmi KS');
  const [reqCustomer, setReqCustomer] = useState<string>(() => initialData?.caller || initialData?.customer || user?.name || 'Jashmi KS');
  const [reqEmail, setReqEmail] = useState<string>(() => initialData?.email || user?.email || 'jashmiks29@gmail.com');
  const [reqPhone, setReqPhone] = useState<string>(() => initialData?.altContactNumber || initialData?.phone || user?.phone || '+1 555-0668');

  // Request Information edit mode state
  const [isEditingReqInfo, setIsEditingReqInfo] = useState<boolean>(false);
  const [editReqRequestedFor, setEditReqRequestedFor] = useState<string>(reqRequestedFor);
  const [editReqCustomer, setEditReqCustomer] = useState<string>(reqCustomer);
  const [editReqEmail, setEditReqEmail] = useState<string>(reqEmail);
  const [editReqPhone, setEditReqPhone] = useState<string>(reqPhone);
  const [editReqOpened, setEditReqOpened] = useState<string>(reqOpened);
  const [editReqDueDate, setEditReqDueDate] = useState<string>(reqDueDate);

  useEffect(() => {
    if (!initialData) return;
    if (initialData.number?.startsWith('REQ')) setReqNumber(initialData.number);
    const opened = initialData.openedAt || initialData.opened_at || (initialData.createdAt ? initialData.createdAt.replace('T', ' ').substring(0, 19) : null);
    if (opened) {
      setReqOpened(opened);
      setEditReqOpened(opened);
    }
    if (initialData.shortDescription || initialData.short_description) {
      setReqRequestTitle(initialData.shortDescription || initialData.short_description);
    }
    if (initialData.description) {
      setReqDescription(initialData.description);
    }
    if (initialData.state) {
      setReqState(initialData.state);
    }
    if (initialData.assignmentGroup || initialData.assignment_group) {
      setReqAssignmentGroup(initialData.assignmentGroup || initialData.assignment_group);
    }
    if (initialData.assignedTo || initialData.assigned_to) {
      setReqAssignedTo(initialData.assignedTo || initialData.assigned_to);
    }
    if (initialData.priority) {
      setReqPriority(initialData.priority);
    }
    const callerName = initialData.caller || initialData.requestedFor;
    if (callerName) {
      setReqRequestedFor(callerName);
      setReqCustomer(callerName);
      setEditReqRequestedFor(callerName);
      setEditReqCustomer(callerName);
    }
    if (initialData.email) {
      setReqEmail(initialData.email);
      setEditReqEmail(initialData.email);
    }
    if (initialData.altContactNumber || initialData.phone) {
      const p = initialData.altContactNumber || initialData.phone;
      setReqPhone(p);
      setEditReqPhone(p);
    }
  }, [initialData]);

  // 2. RITM (Requested Item) State
  const [ritmNumber, setRitmNumber] = useState<string>('RITM0000001');
  const [ritmItem, setRitmItem] = useState<string>('');
  const [ritmOpened, setRitmOpened] = useState<string>(() => {
    return initialData?.openedAt || formatDateTime(new Date());
  });
  const [ritmRequested, setRitmRequested] = useState<string>(() => {
    return initialData?.openedAt || formatDateTime(new Date());
  });
  const [ritmRequestedFor, setRitmRequestedFor] = useState<string>(() => user?.name || 'Jashmi KS');
  const [ritmState, setRitmState] = useState<string>('Open');
  const [ritmRequestRef, setRitmRequestRef] = useState<string>(reqNumber);
  const [ritmOpenedBy, setRitmOpenedBy] = useState<string>(() => user?.name || 'Jashmi KS');
  const [ritmQuantity, setRitmQuantity] = useState<string | number>('1');
  const [ritmPrice, setRitmPrice] = useState<string>('1200.00');
  const [ritmDueDate, setRitmDueDate] = useState<string>(() => {
    return formatDateTime(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
  });
  const [ritmStage, setRitmStage] = useState<string>('Requested');

  // Item Information side panel
  const [ritmCategory, setRitmCategory] = useState<string>('Hardware');
  const [ritmModel, setRitmModel] = useState<string>('');

  // 3. SCTASK (Service Catalog Task) State
  const [sctaskNumber, setSctaskNumber] = useState<string>('SCTASK0000001');
  const [sctaskShortDesc, setSctaskShortDesc] = useState<string>('');
  const [sctaskDescription, setSctaskDescription] = useState<string>('');
  const [sctaskState, setSctaskState] = useState<string>('Open');
  const [sctaskPriority, setSctaskPriority] = useState<string>('4 - Low');
  const [sctaskRitmRef, setSctaskRitmRef] = useState<string>(ritmNumber);
  const [sctaskReqRef, setSctaskReqRef] = useState<string>(reqNumber);
  const [sctaskAssignmentGroup, setSctaskAssignmentGroup] = useState<string>('IT Service Desk');
  const [sctaskAssignedTo, setSctaskAssignedTo] = useState<string>('IT Agent');
  const [sctaskDueDate, setSctaskDueDate] = useState<string>(() => {
    return formatDateTime(new Date(Date.now() + 4 * 24 * 60 * 60 * 1000));
  });

  // Task Information side panel
  const [sctaskType, setSctaskType] = useState<string>('Task');
  const [sctaskStage, setSctaskStage] = useState<string>('Fulfillment');
  const [sctaskOpened, setSctaskOpened] = useState<string>(() => {
    return formatDateTime(new Date());
  });
  const [sctaskOpenedBy, setSctaskOpenedBy] = useState<string>(() => user?.name || 'Jashmi KS');

  // Reset and Fresh creation handlers
  const handleResetReqNumber = (toFirst: boolean = false) => {
    let nextNum: string;
    if (toFirst) {
      resetSequenceCounter('REQ', 1);
      nextNum = 'REQ0000001';
    } else {
      nextNum = getNextSequentialNumberSync('REQ');
    }
    setReqNumber(nextNum);
    setRitmRequestRef(nextNum);
    setSctaskReqRef(nextNum);
    showToast(`🔄 Request Number reset to ${nextNum}`);
  };

  const handleResetRitmNumber = (toFirst: boolean = false) => {
    const nextNum = toFirst ? 'RITM0000001' : `RITM${String(Date.now()).slice(-7)}`;
    setRitmNumber(nextNum);
    setSctaskRitmRef(nextNum);
    showToast(`🔄 Requested Item Number reset to ${nextNum}`);
  };

  const handleResetSctaskNumber = (toFirst: boolean = false) => {
    const nextNum = toFirst ? 'SCTASK0000001' : `SCTASK${String(Date.now()).slice(-7)}`;
    setSctaskNumber(nextNum);
    showToast(`🔄 Catalog Task Number reset to ${nextNum}`);
  };

  const handleResetFormFresh = () => {
    resetSequenceCounter('REQ', 1);
    const freshReq = 'REQ0000001';
    const freshRitm = 'RITM0000001';
    const freshSctask = 'SCTASK0000001';
    const now = formatDateTime(new Date());

    setReqNumber(freshReq);
    setReqRequestTitle('');
    setReqDescription('');
    setReqState('Open');
    setReqOpened(now);
    setEditReqOpened(now);

    setRitmNumber(freshRitm);
    setRitmItem('');
    setRitmState('Open');
    setRitmRequestRef(freshReq);
    setRitmOpened(now);
    setRitmRequested(now);

    setSctaskNumber(freshSctask);
    setSctaskShortDesc('');
    setSctaskDescription('');
    setSctaskState('Open');
    setSctaskReqRef(freshReq);
    setSctaskRitmRef(freshRitm);
    setSctaskOpened(now);

    showToast(`✨ Service Request form and numbers reset fresh to ${freshReq}!`);
  };

  // Attachments State for Service Requests
  const [showAttachmentsModal, setShowAttachmentsModal] = useState<boolean>(false);
  const [reqAttachments, setReqAttachments] = useState<TicketAttachment[]>([]);
  const [uploadingAttachment, setUploadingAttachment] = useState<boolean>(false);
  const [viewingAttachment, setViewingAttachment] = useState<TicketAttachment | null>(null);

  useEffect(() => {
    const list: TicketAttachment[] = [];
    if (initialData?.attachments && Array.isArray(initialData.attachments)) {
      list.push(...initialData.attachments);
    }
    const ticketNum = reqNumber || initialData?.number;
    if (ticketNum) {
      const backupAtts = getAttachmentsForTicketFromStorage(ticketNum);
      backupAtts.forEach(b => {
        if (!list.some(existing => existing.id === b.id)) {
          list.push(b);
        }
      });
    }
    if (list.length > 0) {
      setReqAttachments(list);
    }
  }, [initialData, reqNumber]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingAttachment(true);
    try {
      const fileExt = file.name.split('.').pop()?.toLowerCase() || 'file';
      const fileName = `${Date.now()}_${Math.random().toString(36).substring(2, 6)}.${fileExt}`;
      const ticketNum = activeTab === 'REQ' ? reqNumber : (activeTab === 'RITM' ? ritmNumber : sctaskNumber);
      const filePath = `${ticketNum}/${fileName}`;

      let dataUrl = '';
      try {
        dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => resolve('');
          reader.readAsDataURL(file);
        });
      } catch (err) {
        console.warn('Data URL error:', err);
      }

      let textContent: string | undefined = undefined;
      const isText = file.type.startsWith('text/') || ['txt', 'log', 'json', 'csv', 'xml', 'md', 'js', 'ts', 'sql', 'sh', 'env', 'yml'].includes(fileExt);
      if (isText) {
        try {
          textContent = await file.text();
        } catch {}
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
        } catch {}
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
        ticket_id: `req-${reqNumber.toLowerCase()}`,
        ticket_number: ticketNum,
        file_name: file.name,
        file_type: file.type || fileExt,
        file_size: file.size,
        file_url: publicUrl,
        data_url: dataUrl,
        text_content: textContent,
        uploaded_by: user.name || 'Jashmi KS',
        created_at: new Date().toISOString()
      };

      // Save attachment immediately to storage backup
      saveAttachmentToStorage(newAtt);

      try {
        await supabase.from('attachments').insert([newAtt]);
      } catch {}

      const updated = [newAtt, ...reqAttachments.filter(a => a.id !== newAtt.id)];
      setReqAttachments(updated);
      showToast(`✅ Saved attachment '${file.name}' to ${ticketNum}!`);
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
      await supabase.from('attachments').delete().eq('id', attId);
    } catch {}
    setReqAttachments(prev => prev.filter(a => a.id !== attId));
    if (viewingAttachment?.id === attId) setViewingAttachment(null);
    showToast(`Removed attachment '${fileName}'.`);
  };

  // Keep references synced
  React.useEffect(() => {
    setRitmRequestRef(reqNumber);
    setSctaskReqRef(reqNumber);
    setSctaskRitmRef(ritmNumber);
  }, [reqNumber, ritmNumber]);

  // Persist Current Request to IDB / Supabase
  const persistRequestData = async (statusMsg: string) => {
    const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const reqTicket: ServiceNowIncident = {
      id: `req-${reqNumber.toLowerCase()}`,
      number: reqNumber,
      caller: reqRequestedFor,
      callerEmployeeId: user.employeeId || 'EMP-7719',
      location: 'Grand Rapids HQ',
      category: 'Request',
      subcategory: ritmCategory || 'Hardware',
      cmdbCi: 'Service-Catalog-Order',
      impact: '3 - Medium',
      urgency: '3 - Medium',
      priority: reqPriority,
      shortDescription: reqRequestTitle,
      description: reqDescription,
      openedAt: reqOpened,
      openedBy: reqOpenedBy,
      contactType: 'Self-service',
      state: reqState as any,
      assignmentGroup: reqAssignmentGroup,
      assignedTo: reqAssignedTo,
      watchList: [],
      workNotesList: [],
      additionalComments: '',
      workNotes: `RITM Ref: ${ritmNumber}, Item: ${ritmItem}, Quantity: ${ritmQuantity}, SCTASK: ${sctaskNumber}`,
      attachments: reqAttachments,

      activityHistory: [
        {
          id: `act-${Date.now()}`,
          timestamp,
          user: user?.name || 'Jashmi KS',
          actionSummary: `Updated Request ${reqNumber}`
        }
      ],
      requestItem: ritmItem,
      requestQty: Number(ritmQuantity) || 1,
      requestJustification: reqDescription
    };

    try {
      await saveTicketToIDB(reqTicket);
      setIncidentsList(prev => {
        const exists = prev.some(x => x.number === reqTicket.number || x.id === reqTicket.id);
        return exists ? prev.map(x => (x.number === reqTicket.number || x.id === reqTicket.id ? reqTicket : x)) : [reqTicket, ...prev];
      });
      try {
        await supabase.from('incidents').upsert([
          {
            id: reqTicket.id,
            number: reqTicket.number,
            caller: reqTicket.caller,
            category: 'Request',
            short_description: reqTicket.shortDescription,
            description: reqTicket.description,
            state: reqTicket.state,
            priority: reqTicket.priority,
            assignment_group: reqTicket.assignmentGroup,
            assigned_to: reqTicket.assignedTo,
            opened_at: reqTicket.openedAt,
            opened_by: reqTicket.openedBy
          }
        ]);
      } catch (err) {
        console.warn('Supabase sync skipped:', err);
      }
      showToast(statusMsg);
    } catch (err) {
      console.warn('Error saving request ticket:', err);
      showToast(statusMsg);
    }
  };

  // Handlers for REQ
  const handleUpdateReq = () => {
    persistRequestData(`✅ Request ${reqNumber} updated successfully.`);
  };

  const handleCancelReq = () => {
    setReqState('Cancelled');
    setRitmState('Closed Incomplete');
    setSctaskState('Closed Incomplete');
    persistRequestData(`⚠️ Request ${reqNumber} has been cancelled.`);
  };

  // Handlers for RITM
  const handleUpdateRitm = () => {
    persistRequestData(`✅ Requested Item ${ritmNumber} updated.`);
  };

  const handleCancelRitm = () => {
    setRitmState('Closed Incomplete');
    showToast(`⚠️ Requested Item ${ritmNumber} marked as Closed Incomplete.`);
  };

  // Handlers for SCTASK
  const handleUpdateSctask = () => {
    persistRequestData(`✅ Catalog Task ${sctaskNumber} updated.`);
  };

  const handleSaveSctask = () => {
    persistRequestData(`✅ Catalog Task ${sctaskNumber} saved successfully.`);
  };

  // Delete handler
  const confirmDelete = async () => {
    setIsDeleting(true);
    const targetNum = reqNumber ? String(reqNumber).trim().toLowerCase() : '';
    const targetId = `req-${targetNum}`;
    try {
      if (reqNumber) await deleteTicketFromIDB(reqNumber.trim());
      setIncidentsList(prev => prev.filter(x => {
        if (!x) return false;
        const xId = x.id ? String(x.id).trim().toLowerCase() : '';
        const xNum = x.number ? String(x.number).trim().toLowerCase() : '';
        const isMatch = (targetId && xId && xId === targetId) || (targetNum && xNum && xNum === targetNum);
        return !isMatch;
      }));
      showToast(`🗑️ Ticket ${reqNumber} deleted permanently.`);
      if (onBackToPortal) onBackToPortal();
    } catch (err) {
      console.warn('Delete error:', err);
    } finally {
      setIsDeleting(false);
      setShowDeleteModal(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#F0F3F6] text-slate-800 text-[12px] selection:bg-emerald-100 selection:text-emerald-900 font-sans">
      
      {/* TAB NAVIGATION BAR - Green & White Theme */}
      <div className="bg-[#F1F5F9] border-b border-slate-200 px-4 pt-2 flex items-center justify-between gap-3 overflow-x-auto select-none shadow-2xs">
        <div className="flex items-center gap-1">
          {onBackToPortal && (
            <button
              onClick={onBackToPortal}
              className="mr-2 px-2.5 py-1.5 bg-white hover:bg-emerald-50 text-[#137333] border border-slate-200 hover:border-emerald-300 rounded-md font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
              title="Return to Main Portal Dashboard"
            >
              <LayoutDashboard className="w-3.5 h-3.5 text-[#137333]" />
              <span className="hidden sm:inline">Dashboard</span>
            </button>
          )}

          {/* TAB 1: REQ */}
          <button
            type="button"
            onClick={() => setActiveTab('REQ')}
            className={`px-4 py-2 rounded-t-lg font-bold text-xs flex items-center gap-2 border-t-2 transition-all cursor-pointer ${
              activeTab === 'REQ'
                ? 'bg-white text-slate-900 border-t-[#22995B] border-x border-slate-200 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 border-t-transparent'
            }`}
          >
            <span>Request (REQ)</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 bg-emerald-50 text-[#137333] rounded border border-emerald-200 font-semibold">{reqNumber}</span>
          </button>

          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />

          {/* TAB 2: RITM */}
          <button
            type="button"
            onClick={() => setActiveTab('RITM')}
            className={`px-4 py-2 rounded-t-lg font-bold text-xs flex items-center gap-2 border-t-2 transition-all cursor-pointer ${
              activeTab === 'RITM'
                ? 'bg-white text-slate-900 border-t-[#22995B] border-x border-slate-200 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 border-t-transparent'
            }`}
          >
            <span>Requested Item (RITM)</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 bg-emerald-50 text-[#137333] rounded border border-emerald-200 font-semibold">{ritmNumber}</span>
          </button>

          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />

          {/* TAB 3: SCTASK */}
          <button
            type="button"
            onClick={() => setActiveTab('SCTASK')}
            className={`px-4 py-2 rounded-t-lg font-bold text-xs flex items-center gap-2 border-t-2 transition-all cursor-pointer ${
              activeTab === 'SCTASK'
                ? 'bg-white text-slate-900 border-t-[#22995B] border-x border-slate-200 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 border-t-transparent'
            }`}
          >
            <span>Service Catalog Task (SCTASK)</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 bg-emerald-50 text-[#137333] rounded border border-emerald-200 font-semibold">{sctaskNumber}</span>
          </button>
        </div>

        <div className="text-[11px] text-slate-600 pb-1.5 hidden md:flex items-center gap-2">
          <span className="text-slate-500 font-medium">Active Workflow:</span>
          <span className="font-mono font-bold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200 shadow-2xs">
            {activeTab === 'REQ' && `${reqNumber} (Parent Request)`}
            {activeTab === 'RITM' && `${ritmNumber} (Catalog Item: ${ritmItem})`}
            {activeTab === 'SCTASK' && `${sctaskNumber} (Task: ${sctaskShortDesc})`}
          </span>
        </div>
      </div>

      {/* 3. MAIN HORIZONTAL LAYOUT WITH SIDEBAR + FORM AREA */}
      <div className="flex flex-1 overflow-hidden">
        
        {/* SERVICENOW LEFT NAVIGATION SIDEBAR WITH DEDICATED COLLAPSE BAR (Green & White Theme) */}
        {showSidebar ? (
          <aside className="w-56 bg-white text-slate-700 border-r border-slate-200 flex flex-col shrink-0 select-none relative transition-all duration-150 z-10 shadow-xs">
            {/* Filter navigator input header */}
            <div className="p-2 border-b border-slate-200 flex items-center gap-1.5 bg-[#FAFCFD]">
              <div className="relative flex-1">
                <Filter className="w-3 h-3 text-[#22995B] absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter navigator"
                  value={sidebarFilter}
                  onChange={(e) => setSidebarFilter(e.target.value)}
                  className="w-full pl-7 pr-5 py-1 bg-white border border-slate-200 rounded text-[11px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B] transition-all"
                />
                {sidebarFilter && (
                  <button
                    type="button"
                    onClick={() => setSidebarFilter('')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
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
            <div className="flex-1 overflow-y-auto p-2 space-y-3 text-[11px] bg-white">
              
              {/* Self-Service Section */}
              {(!sidebarFilter || 'self-service homepage service catalog'.includes(sidebarFilter.toLowerCase())) && (
                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => setSelfServiceExpanded(!selfServiceExpanded)}
                    className="w-full text-slate-500 hover:text-slate-900 font-bold uppercase tracking-wider text-[10px] px-2 py-1 flex items-center justify-between transition-colors cursor-pointer text-left"
                  >
                    <span>Self-Service</span>
                    <span className="text-[10px] text-slate-400">{selfServiceExpanded ? '▾' : '▸'}</span>
                  </button>
                  {selfServiceExpanded && (
                    <div className="space-y-0.5">
                      <div 
                        onClick={onBackToPortal}
                        className="px-3 py-1.5 text-slate-600 hover:text-[#137333] hover:bg-emerald-50/70 rounded cursor-pointer transition-colors font-medium"
                      >
                        Homepage
                      </div>
                      <div 
                        onClick={() => setActiveTab('REQ')}
                        className="px-3 py-1.5 text-slate-600 hover:text-[#137333] hover:bg-emerald-50/70 rounded cursor-pointer transition-colors font-medium"
                      >
                        Service Catalog
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Requests Section (matches user screenshot with Green & White Theme) */}
              {(!sidebarFilter || 'requests my requests requested items watched'.includes(sidebarFilter.toLowerCase())) && (
                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => setRequestsExpanded(!requestsExpanded)}
                    className="w-full text-slate-500 hover:text-slate-900 font-bold uppercase tracking-wider text-[10px] px-2 py-1 flex items-center justify-between transition-colors cursor-pointer text-left"
                  >
                    <span>Requests</span>
                    <span className="text-[10px] text-slate-400">{requestsExpanded ? '▾' : '▸'}</span>
                  </button>
                  
                  {requestsExpanded && (
                    <div className="space-y-0.5">
                      {/* My Requests - Matches image with green accent bar and dot */}
                      <div
                        onClick={() => setActiveTab('REQ')}
                        className={`px-3 py-1.5 rounded cursor-pointer transition-colors flex items-center justify-between relative ${
                          activeTab === 'REQ' 
                            ? 'bg-[#E6F4EA] text-[#137333] font-bold shadow-2xs' 
                            : 'text-slate-600 hover:text-[#137333] hover:bg-emerald-50/70 font-medium'
                        }`}
                      >
                        {activeTab === 'REQ' && (
                          <span className="absolute left-0 top-1 bottom-1 w-[3.5px] bg-[#22995B] rounded-r" />
                        )}
                        <span className={activeTab === 'REQ' ? 'pl-1.5' : ''}>My Requests</span>
                        {activeTab === 'REQ' && (
                          <span className="w-2 h-2 rounded-full bg-[#22995B] inline-block ring-2 ring-emerald-200" />
                        )}
                      </div>

                      {/* Requested Items - Matches image with star */}
                      <div
                        onClick={() => setActiveTab('RITM')}
                        className={`px-3 py-1.5 rounded cursor-pointer transition-colors flex items-center justify-between relative ${
                          activeTab === 'RITM' 
                            ? 'bg-[#E6F4EA] text-[#137333] font-bold shadow-2xs' 
                            : 'text-slate-600 hover:text-[#137333] hover:bg-emerald-50/70 font-medium'
                        }`}
                      >
                        {activeTab === 'RITM' && (
                          <span className="absolute left-0 top-1 bottom-1 w-[3.5px] bg-[#22995B] rounded-r" />
                        )}
                        <span className={activeTab === 'RITM' ? 'pl-1.5' : ''}>Requested Items</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsItemStarred(!isItemStarred);
                            showToast(isItemStarred ? 'Removed from favorites' : 'Added to favorites');
                          }}
                          className="p-0.5 hover:scale-110 transition-transform"
                          title={isItemStarred ? "Starred" : "Add to favorites"}
                        >
                          <Star className={`w-3.5 h-3.5 ${isItemStarred || activeTab === 'RITM' ? 'text-amber-500 fill-amber-400' : 'text-slate-400 hover:text-amber-500'}`} />
                        </button>
                      </div>

                      {/* Watched Requested Items */}
                      <div className="px-3 py-1.5 text-slate-600 hover:text-[#137333] hover:bg-emerald-50/70 rounded cursor-pointer transition-colors font-medium">
                        Watched Requested Items
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Service Catalog / Catalog Tasks Section */}
              {(!sidebarFilter || 'service catalog catalog tasks fulfillment status'.includes(sidebarFilter.toLowerCase())) && (
                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => setCatalogExpanded(!catalogExpanded)}
                    className="w-full text-slate-500 hover:text-slate-900 font-bold uppercase tracking-wider text-[10px] px-2 py-1 flex items-center justify-between transition-colors cursor-pointer text-left"
                  >
                    <span>Service Catalog</span>
                    <span className="text-[10px] text-slate-400">{catalogExpanded ? '▾' : '▸'}</span>
                  </button>
                  
                  {catalogExpanded && (
                    <div className="space-y-0.5">
                      <div
                        onClick={() => setActiveTab('SCTASK')}
                        className={`px-3 py-1.5 rounded cursor-pointer transition-colors flex items-center justify-between relative ${
                          activeTab === 'SCTASK' 
                            ? 'bg-[#E6F4EA] text-[#137333] font-bold shadow-2xs' 
                            : 'text-slate-600 hover:text-[#137333] hover:bg-emerald-50/70 font-medium'
                        }`}
                      >
                        {activeTab === 'SCTASK' && (
                          <span className="absolute left-0 top-1 bottom-1 w-[3.5px] bg-[#22995B] rounded-r" />
                        )}
                        <span className={activeTab === 'SCTASK' ? 'pl-1.5' : ''}>Catalog Tasks</span>
                        {activeTab === 'SCTASK' && (
                          <span className="w-2 h-2 rounded-full bg-[#22995B] inline-block ring-2 ring-emerald-200" />
                        )}
                      </div>

                      <div 
                        onClick={() => setActiveTab('SCTASK')}
                        className="px-3 py-1.5 text-slate-600 hover:text-[#137333] hover:bg-emerald-50/70 rounded cursor-pointer transition-colors font-medium"
                      >
                        Catalog Task - Fulfillment
                      </div>

                      <div 
                        onClick={() => setActiveTab('SCTASK')}
                        className="px-3 py-1.5 text-slate-600 hover:text-[#137333] hover:bg-emerald-50/70 rounded cursor-pointer transition-colors font-medium"
                      >
                        Catalog Task - Status
                      </div>
                    </div>
                  )}
                </div>
              )}

            </div>

            {/* DEDICATED BOTTOM COLLAPSE BAR (Aligned with Green & White Theme) */}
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

            {/* VERTICAL COLLAPSE BAR HANDLE ON RIGHT EDGE (Green & White Theme) */}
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
          /* COLLAPSED SLIM VERTICAL RAIL / COLLAPSE BAR (Aligned with Green & White Theme) */
          <div className="w-11 bg-white text-slate-700 border-r border-slate-200 flex flex-col items-center py-2 shrink-0 select-none relative z-10 transition-all duration-150 shadow-xs">
            {/* Top Expand button */}
            <button
              type="button"
              onClick={() => setShowSidebar(true)}
              className="p-1.5 text-slate-500 hover:text-[#22995B] hover:bg-[#E6F4EA] rounded-md transition-colors cursor-pointer"
              title="Expand navigator (Ctrl+B)"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>

            <div className="w-6 h-px bg-slate-200 my-1.5" />

            {/* Mini quick icons */}
            <button
              type="button"
              onClick={() => setShowSidebar(true)}
              className="p-1.5 text-slate-500 hover:text-[#22995B] hover:bg-[#E6F4EA] rounded-md transition-colors cursor-pointer"
              title="Search Filter Navigator"
            >
              <Filter className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('REQ');
                setShowSidebar(true);
              }}
              className={`p-1.5 rounded-md transition-colors cursor-pointer relative ${
                activeTab === 'REQ' 
                  ? 'bg-[#E6F4EA] text-[#137333] border border-emerald-300' 
                  : 'text-slate-500 hover:text-[#22995B] hover:bg-[#E6F4EA]'
              }`}
              title="My Requests (REQ)"
            >
              <FileText className="w-3.5 h-3.5" />
              {activeTab === 'REQ' && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#22995B] absolute top-1 right-1" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('RITM');
                setShowSidebar(true);
              }}
              className={`p-1.5 rounded-md transition-colors cursor-pointer relative ${
                activeTab === 'RITM' 
                  ? 'bg-[#E6F4EA] text-[#137333] border border-emerald-300' 
                  : 'text-slate-500 hover:text-[#22995B] hover:bg-[#E6F4EA]'
              }`}
              title="Requested Items (RITM)"
            >
              <Star className={`w-3.5 h-3.5 ${activeTab === 'RITM' ? 'text-amber-500 fill-amber-400' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('SCTASK');
                setShowSidebar(true);
              }}
              className={`p-1.5 rounded-md transition-colors cursor-pointer relative ${
                activeTab === 'SCTASK' 
                  ? 'bg-[#E6F4EA] text-[#137333] border border-emerald-300' 
                  : 'text-slate-500 hover:text-[#22995B] hover:bg-[#E6F4EA]'
              }`}
              title="Catalog Tasks (SCTASK)"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              {activeTab === 'SCTASK' && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#22995B] absolute top-1 right-1" />
              )}
            </button>

            <div className="flex-1" />

            {/* Bottom expand bar handle */}
            <button
              type="button"
              onClick={() => setShowSidebar(true)}
              className="w-full py-2.5 border-t border-slate-200 flex items-center justify-center text-slate-500 hover:text-[#22995B] hover:bg-[#E6F4EA] cursor-pointer transition-colors"
              title="Expand navigator (Ctrl+B)"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>

            {/* Vertical floating tab on right edge */}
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

        {/* RIGHT WORKSPACE AREA */}
        <div className="flex-1 flex flex-col overflow-y-auto">
          
          {/* SUBHEADER WITH RECORD TITLE & ACTIONS (Matches Image 1, 2, 3) */}
          <div className="bg-white border-b border-slate-300 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-2xs sticky top-0 z-20">
            
            {/* Left: Back button, Hamburger menu, Title and Record Number */}
            <div className="flex items-center gap-2.5">
              <button 
                type="button"
                onClick={() => {
                  if (activeTab === 'SCTASK') setActiveTab('RITM');
                  else if (activeTab === 'RITM') setActiveTab('REQ');
                  else if (onBackToPortal) onBackToPortal();
                }}
                className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                title="Go Back"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button 
                type="button"
                onClick={() => setShowSidebar(!showSidebar)}
                className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                title={showSidebar ? "Collapse navigator (Ctrl+B)" : "Expand navigator (Ctrl+B)"}
              >
                <Menu className="w-4 h-4" />
              </button>

              <div className="flex items-baseline gap-2">
                <span className="text-[12px] text-slate-600 font-medium">
                  {activeTab === 'REQ' && 'Request'}
                  {activeTab === 'RITM' && 'Requested Item'}
                  {activeTab === 'SCTASK' && 'Service Catalog Task'}
                </span>
                <h1 className="text-sm font-bold text-slate-900 font-mono tracking-tight">
                  {activeTab === 'REQ' && reqNumber}
                  {activeTab === 'RITM' && ritmNumber}
                  {activeTab === 'SCTASK' && sctaskNumber}
                </h1>
              </div>
            </div>

            {/* Right Action Icons & Primary Buttons matching image */}
            <div className="flex items-center gap-2">
              {/* Action Icons */}
              <div className="flex items-center gap-1 text-slate-500 pr-2 border-r border-slate-300">
                <button 
                  type="button" 
                  onClick={() => setShowAttachmentsModal(true)}
                  className="p-1.5 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors cursor-pointer relative" 
                  title={`Manage Attachments (${reqAttachments.length})`}
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  {reqAttachments.length > 0 && (
                    <span className="absolute -top-1 -right-1 bg-blue-600 text-white text-[9px] w-3.5 h-3.5 rounded-full flex items-center justify-center font-bold">
                      {reqAttachments.length}
                    </span>
                  )}
                </button>
                <button type="button" className="p-1.5 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors cursor-pointer" title="Record Link">
                  <LinkIcon className="w-3.5 h-3.5" />
                </button>
                <button type="button" className="p-1.5 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors cursor-pointer" title="Hierarchy">
                  <Share2 className="w-3.5 h-3.5" />
                </button>
                <button type="button" className="p-1.5 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors cursor-pointer" title="More Actions">
                  <MoreHorizontal className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Action Buttons for REQ */}
              {activeTab === 'REQ' && (
                <>
                  <button
                    type="button"
                    onClick={handleResetFormFresh}
                    className="px-3 py-1 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold text-xs rounded transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
                    title="Reset request form and start fresh with REQ0000001"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                    <span>Reset Form</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleUpdateReq}
                    className="px-3.5 py-1 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-medium text-xs rounded transition-colors shadow-2xs cursor-pointer"
                  >
                    Update
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelReq}
                    className="px-3.5 py-1 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-medium text-xs rounded transition-colors shadow-2xs cursor-pointer"
                  >
                    Cancel Request
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDeleteModal(true)}
                    className="px-3.5 py-1 bg-white hover:bg-rose-50 border border-slate-300 hover:border-rose-300 text-rose-700 font-medium text-xs rounded transition-colors shadow-2xs cursor-pointer"
                  >
                    Delete
                  </button>
                </>
              )}

              {/* Action Buttons for RITM */}
              {activeTab === 'RITM' && (
                <>
                  <button
                    type="button"
                    onClick={handleResetFormFresh}
                    className="px-3 py-1 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold text-xs rounded transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
                    title="Reset request workflow and start fresh"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                    <span>Reset Form</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleUpdateRitm}
                    className="px-3.5 py-1 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-medium text-xs rounded transition-colors shadow-2xs cursor-pointer"
                  >
                    Update
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelRitm}
                    className="px-3.5 py-1 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-medium text-xs rounded transition-colors shadow-2xs cursor-pointer"
                  >
                    Cancel Item
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDeleteModal(true)}
                    className="px-3.5 py-1 bg-white hover:bg-rose-50 border border-slate-300 hover:border-rose-300 text-rose-700 font-medium text-xs rounded transition-colors shadow-2xs cursor-pointer"
                  >
                    Delete
                  </button>
                </>
              )}

              {/* Action Buttons for SCTASK */}
              {activeTab === 'SCTASK' && (
                <>
                  <button
                    type="button"
                    onClick={handleResetFormFresh}
                    className="px-3 py-1 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold text-xs rounded transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
                    title="Reset task workflow and start fresh"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                    <span>Reset Form</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleUpdateSctask}
                    className="px-3.5 py-1 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-medium text-xs rounded transition-colors shadow-2xs cursor-pointer"
                  >
                    Update
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveSctask}
                    className="px-3.5 py-1 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-medium text-xs rounded transition-colors shadow-2xs cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDeleteModal(true)}
                    className="px-3.5 py-1 bg-white hover:bg-rose-50 border border-slate-300 hover:border-rose-300 text-rose-700 font-medium text-xs rounded transition-colors shadow-2xs cursor-pointer"
                  >
                    Delete
                  </button>
                </>
              )}
            </div>
          </div>

          {/* MAIN FORM CONTENT AREA */}
          <main className="p-6">
            <div className="max-w-6xl mx-auto space-y-4">

              {/* ATTACHMENTS STRIP (Click to View Attached Files / Images) */}
              {reqAttachments.length > 0 && (
                <div className="bg-white border border-slate-300 rounded-lg p-2.5 sm:p-3 shadow-2xs flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <div className="flex items-center gap-1.5 font-bold text-slate-700 text-xs shrink-0">
                      <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                      <span>Attachments ({reqAttachments.length}):</span>
                    </div>
                    {reqAttachments.map((att) => {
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
              
              <div className="bg-white border border-slate-300 rounded-lg shadow-2xs p-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  
                  {/* LEFT & CENTER FORM FIELDS (9 cols) */}
                  <div className="lg:col-span-9 space-y-6">
                    
                    {/* ========================================================= */}
                    {/* SCREEN 1: REQ (REQUEST) VIEW */}
                    {/* ========================================================= */}
                    {activeTab === 'REQ' && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5">
                        
                        {/* REQ Left Column */}
                        <div className="space-y-3">
                          {/* Number */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0 font-medium">Number</label>
                            <div className="flex-1 flex items-center gap-1.5">
                              <input
                                type="text"
                                value={reqNumber}
                                onChange={(e) => {
                                  const val = e.target.value.toUpperCase().trim();
                                  setReqNumber(val);
                                  setRitmRequestRef(val);
                                  setSctaskReqRef(val);
                                }}
                                placeholder="e.g. REQ0000001"
                                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-900 font-mono font-bold text-[12px] focus:outline-none focus:border-slate-500 shadow-2xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleResetReqNumber(true)}
                                className="px-2 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shadow-2xs"
                                title="Reset request number back to sequence 1 (REQ0000001)"
                              >
                                <RotateCcw className="w-3 h-3 text-[#22995B]" />
                                <span>Reset #</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleResetReqNumber(false)}
                                className="p-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded text-slate-600 cursor-pointer transition-colors shadow-2xs"
                                title="Generate next sequential request number"
                              >
                                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                              </button>
                            </div>
                          </div>

                          {/* Opened */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Opened</label>
                            <div className="flex-1 flex items-center">
                              <input
                                type="text"
                                value={reqOpened}
                                onChange={(e) => setReqOpened(e.target.value)}
                                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-l text-slate-800 font-mono text-[12px] focus:outline-none focus:border-slate-500"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const now = formatDateTime(new Date());
                                  setReqOpened(now);
                                  setEditReqOpened(now);
                                  setRitmOpened(now);
                                  setRitmRequested(now);
                                  setSctaskOpened(now);
                                  showToast('Set Opened to current real-time timestamp');
                                }}
                                title="Sync to real-time (Now)"
                                className="px-2 py-1.5 bg-slate-100 hover:bg-slate-200 border-y border-r border-slate-300 rounded-r text-slate-700 text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <Clock className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Now</span>
                              </button>
                            </div>
                          </div>

                          {/* Opened by */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Opened by</label>
                            <div className="flex-1 flex items-center">
                              <input
                                type="text"
                                value={reqOpenedBy}
                                onChange={(e) => setReqOpenedBy(e.target.value)}
                                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-l text-slate-800 text-[12px] focus:outline-none focus:border-slate-500"
                              />
                              <button
                                type="button"
                                onClick={() => setActiveLookupField('Opened By')}
                                className="px-2 py-1.5 bg-slate-100 border-y border-r border-slate-300 text-slate-600 hover:bg-slate-200 transition-colors"
                              >
                                <Search className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => showToast(`User Details: ${reqOpenedBy} (Administrator)`)}
                                className="px-2 py-1.5 bg-slate-100 border-y border-r border-slate-300 rounded-r text-slate-600 hover:bg-slate-200 transition-colors"
                              >
                                <Info className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Request */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Request</label>
                            <input
                              type="text"
                              value={reqRequestTitle}
                              onChange={(e) => setReqRequestTitle(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-800 text-[12px] focus:outline-none focus:border-slate-500"
                            />
                          </div>

                          {/* Description */}
                          <div className="flex items-start">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0 pt-1.5">Description</label>
                            <textarea
                              rows={3}
                              value={reqDescription}
                              onChange={(e) => setReqDescription(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-800 text-[12px] focus:outline-none focus:border-slate-500 resize-y"
                            />
                          </div>
                        </div>

                        {/* REQ Right Column */}
                        <div className="space-y-3">
                          {/* State */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">State</label>
                            <select
                              value={reqState}
                              onChange={(e) => setReqState(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-800 text-[12px] focus:outline-none focus:border-slate-500 cursor-pointer"
                            >
                              <option value="Open">Open</option>
                              <option value="Work in Progress">Work in Progress</option>
                              <option value="Pending">Pending</option>
                              <option value="Closed Complete">Closed Complete</option>
                              <option value="Closed Incomplete">Closed Incomplete</option>
                              <option value="Cancelled">Cancelled</option>
                            </select>
                          </div>

                          {/* Assignment group */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Assignment group</label>
                            <div className="flex-1 flex items-center">
                              <input
                                type="text"
                                value={reqAssignmentGroup}
                                onChange={(e) => setReqAssignmentGroup(e.target.value)}
                                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-l text-slate-800 text-[12px] focus:outline-none focus:border-slate-500"
                              />
                              <button
                                type="button"
                                onClick={() => showToast(`Assignment Group: ${reqAssignmentGroup}`)}
                                className="px-2 py-1.5 bg-slate-100 border-y border-r border-slate-300 rounded-r text-slate-600 hover:bg-slate-200 transition-colors"
                              >
                                <Info className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Assigned to */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Assigned to</label>
                            <div className="flex-1 flex items-center">
                              <input
                                type="text"
                                value={reqAssignedTo}
                                onChange={(e) => setReqAssignedTo(e.target.value)}
                                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-l text-slate-800 text-[12px] focus:outline-none focus:border-slate-500"
                              />
                              <button
                                type="button"
                                onClick={() => setActiveLookupField('Assigned To')}
                                className="px-2 py-1.5 bg-slate-100 border-y border-r border-slate-300 text-slate-600 hover:bg-slate-200 transition-colors"
                              >
                                <Search className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => showToast(`Assigned Agent: ${reqAssignedTo}`)}
                                className="px-2 py-1.5 bg-slate-100 border-y border-r border-slate-300 rounded-r text-slate-600 hover:bg-slate-200 transition-colors"
                              >
                                <UserIcon className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Due date */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Due date</label>
                            <input
                              type="text"
                              value={reqDueDate}
                              onChange={(e) => setReqDueDate(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-800 text-[12px] focus:outline-none focus:border-slate-500"
                            />
                          </div>

                          {/* Priority */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Priority</label>
                            <select
                              value={reqPriority}
                              onChange={(e) => setReqPriority(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-800 text-[12px] focus:outline-none focus:border-slate-500 cursor-pointer"
                            >
                              <option value="1 - Critical">1 - Critical</option>
                              <option value="2 - High">2 - High</option>
                              <option value="3 - Moderate">3 - Moderate</option>
                              <option value="4 - Low">4 - Low</option>
                              <option value="5 - Planning">5 - Planning</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* ========================================================= */}
                    {/* SCREEN 2: RITM (REQUESTED ITEM) VIEW */}
                    {/* ========================================================= */}
                    {activeTab === 'RITM' && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5">
                        
                        {/* RITM Left Column */}
                        <div className="space-y-3">
                          {/* Number */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0 font-medium">Number</label>
                            <div className="flex-1 flex items-center gap-1.5">
                              <input
                                type="text"
                                value={ritmNumber}
                                onChange={(e) => {
                                  const val = e.target.value.toUpperCase().trim();
                                  setRitmNumber(val);
                                  setSctaskRitmRef(val);
                                }}
                                placeholder="e.g. RITM0000001"
                                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-900 font-mono font-bold text-[12px] focus:outline-none focus:border-slate-500 shadow-2xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleResetRitmNumber(true)}
                                className="px-2 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shadow-2xs"
                                title="Reset requested item number back to sequence 1 (RITM0000001)"
                              >
                                <RotateCcw className="w-3 h-3 text-[#22995B]" />
                                <span>Reset #</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleResetRitmNumber(false)}
                                className="p-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded text-slate-600 cursor-pointer transition-colors shadow-2xs"
                                title="Generate next sequential requested item number"
                              >
                                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                              </button>
                            </div>
                          </div>

                          {/* Item */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Item</label>
                            <div className="flex-1 flex items-center">
                              <input
                                type="text"
                                value={ritmItem}
                                onChange={(e) => setRitmItem(e.target.value)}
                                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-l text-slate-800 text-[12px] focus:outline-none focus:border-slate-500"
                              />
                              <button
                                type="button"
                                onClick={() => setActiveLookupField('Catalog Item')}
                                className="px-2 py-1.5 bg-slate-100 border-y border-r border-slate-300 rounded-r text-slate-600 hover:bg-slate-200 transition-colors"
                              >
                                <Search className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Opened */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Opened</label>
                            <div className="flex-1 flex items-center">
                              <input
                                type="text"
                                value={ritmOpened}
                                onChange={(e) => setRitmOpened(e.target.value)}
                                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-l text-slate-800 font-mono text-[12px] focus:outline-none focus:border-slate-500"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const now = formatDateTime(new Date());
                                  setRitmOpened(now);
                                  setRitmRequested(now);
                                  showToast('Set RITM Opened to current real-time timestamp');
                                }}
                                title="Sync to real-time (Now)"
                                className="px-2 py-1.5 bg-slate-100 hover:bg-slate-200 border-y border-r border-slate-300 rounded-r text-slate-700 text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <Clock className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Now</span>
                              </button>
                            </div>
                          </div>

                          {/* Requested */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Requested</label>
                            <input
                              type="text"
                              value={ritmRequested}
                              onChange={(e) => setRitmRequested(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-800 text-[12px] focus:outline-none focus:border-slate-500"
                            />
                          </div>

                          {/* Requested for */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Requested for</label>
                            <div className="flex-1 flex items-center">
                              <input
                                type="text"
                                value={ritmRequestedFor}
                                onChange={(e) => setRitmRequestedFor(e.target.value)}
                                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-l text-slate-800 text-[12px] focus:outline-none focus:border-slate-500"
                              />
                              <button
                                type="button"
                                onClick={() => setActiveLookupField('Requested For')}
                                className="px-2 py-1.5 bg-slate-100 border-y border-r border-slate-300 rounded-r text-slate-600 hover:bg-slate-200 transition-colors"
                              >
                                <Search className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* State */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">State</label>
                            <select
                              value={ritmState}
                              onChange={(e) => setRitmState(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-800 text-[12px] focus:outline-none focus:border-slate-500 cursor-pointer"
                            >
                              <option value="Open">Open</option>
                              <option value="Work in Progress">Work in Progress</option>
                              <option value="Pending">Pending</option>
                              <option value="Closed Complete">Closed Complete</option>
                              <option value="Closed Incomplete">Closed Incomplete</option>
                            </select>
                          </div>
                        </div>

                        {/* RITM Right Column */}
                        <div className="space-y-3">
                          {/* Request (references REQ) */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Request</label>
                            <div className="flex-1 flex items-center">
                              <input
                                type="text"
                                value={ritmRequestRef}
                                onChange={(e) => setRitmRequestRef(e.target.value)}
                                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-l text-slate-800 font-mono text-[12px] focus:outline-none focus:border-slate-500"
                              />
                              <button
                                type="button"
                                onClick={() => setActiveTab('REQ')}
                                className="px-2.5 py-1.5 bg-slate-100 border-y border-r border-slate-300 rounded-r text-blue-600 hover:bg-slate-200 transition-colors cursor-pointer flex items-center gap-1"
                                title="Click to open Parent Request (REQ)"
                              >
                                <Search className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Opened by */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Opened by</label>
                            <div className="flex-1 flex items-center">
                              <input
                                type="text"
                                value={ritmOpenedBy}
                                onChange={(e) => setRitmOpenedBy(e.target.value)}
                                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-l text-slate-800 text-[12px] focus:outline-none focus:border-slate-500"
                              />
                              <button
                                type="button"
                                onClick={() => showToast(`Opened by: ${ritmOpenedBy}`)}
                                className="px-2 py-1.5 bg-slate-100 border-y border-r border-slate-300 rounded-r text-slate-600 hover:bg-slate-200 transition-colors"
                              >
                                <Info className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Quantity */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Quantity</label>
                            <input
                              type="number"
                              value={ritmQuantity}
                              onChange={(e) => setRitmQuantity(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-800 text-[12px] focus:outline-none focus:border-slate-500"
                            />
                          </div>

                          {/* Price */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Price</label>
                            <input
                              type="text"
                              value={ritmPrice}
                              onChange={(e) => setRitmPrice(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-800 text-[12px] focus:outline-none focus:border-slate-500"
                            />
                          </div>

                          {/* Due date */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Due date</label>
                            <input
                              type="text"
                              value={ritmDueDate}
                              onChange={(e) => setRitmDueDate(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-800 text-[12px] focus:outline-none focus:border-slate-500"
                            />
                          </div>

                          {/* Stage */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Stage</label>
                            <input
                              type="text"
                              value={ritmStage}
                              onChange={(e) => setRitmStage(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-800 text-[12px] focus:outline-none focus:border-slate-500"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* ========================================================= */}
                    {/* SCREEN 3: SCTASK (SERVICE CATALOG TASK) VIEW */}
                    {/* ========================================================= */}
                    {activeTab === 'SCTASK' && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5">
                        
                        {/* SCTASK Left Column */}
                        <div className="space-y-3">
                          {/* Number */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0 font-medium">Number</label>
                            <div className="flex-1 flex items-center gap-1.5">
                              <input
                                type="text"
                                value={sctaskNumber}
                                onChange={(e) => setSctaskNumber(e.target.value.toUpperCase().trim())}
                                placeholder="e.g. SCTASK0000001"
                                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-900 font-mono font-bold text-[12px] focus:outline-none focus:border-slate-500 shadow-2xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleResetSctaskNumber(true)}
                                className="px-2 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shadow-2xs"
                                title="Reset catalog task number back to sequence 1 (SCTASK0000001)"
                              >
                                <RotateCcw className="w-3 h-3 text-[#22995B]" />
                                <span>Reset #</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleResetSctaskNumber(false)}
                                className="p-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded text-slate-600 cursor-pointer transition-colors shadow-2xs"
                                title="Generate next sequential catalog task number"
                              >
                                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                              </button>
                            </div>
                          </div>

                          {/* Short description */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Short description</label>
                            <input
                              type="text"
                              value={sctaskShortDesc}
                              onChange={(e) => setSctaskShortDesc(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-800 text-[12px] focus:outline-none focus:border-slate-500"
                            />
                          </div>

                          {/* Description */}
                          <div className="flex items-start">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0 pt-1.5">Description</label>
                            <textarea
                              rows={3}
                              value={sctaskDescription}
                              onChange={(e) => setSctaskDescription(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-800 text-[12px] focus:outline-none focus:border-slate-500 resize-y"
                            />
                          </div>

                          {/* State */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">State</label>
                            <select
                              value={sctaskState}
                              onChange={(e) => setSctaskState(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-800 text-[12px] focus:outline-none focus:border-slate-500 cursor-pointer"
                            >
                              <option value="Open">Open</option>
                              <option value="Work in Progress">Work in Progress</option>
                              <option value="Pending">Pending</option>
                              <option value="Closed Complete">Closed Complete</option>
                              <option value="Closed Incomplete">Closed Incomplete</option>
                            </select>
                          </div>

                          {/* Priority */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Priority</label>
                            <select
                              value={sctaskPriority}
                              onChange={(e) => setSctaskPriority(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-800 text-[12px] focus:outline-none focus:border-slate-500 cursor-pointer"
                            >
                              <option value="1 - Critical">1 - Critical</option>
                              <option value="2 - High">2 - High</option>
                              <option value="3 - Moderate">3 - Moderate</option>
                              <option value="4 - Low">4 - Low</option>
                              <option value="5 - Planning">5 - Planning</option>
                            </select>
                          </div>
                        </div>

                        {/* SCTASK Right Column */}
                        <div className="space-y-3">
                          {/* Requested Item (references RITM) */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Requested Item</label>
                            <div className="flex-1 flex items-center">
                              <input
                                type="text"
                                value={sctaskRitmRef}
                                onChange={(e) => setSctaskRitmRef(e.target.value)}
                                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-l text-slate-800 font-mono text-[12px] focus:outline-none focus:border-slate-500"
                              />
                              <button
                                type="button"
                                onClick={() => setActiveTab('RITM')}
                                className="px-2.5 py-1.5 bg-slate-100 border-y border-r border-slate-300 rounded-r text-blue-600 hover:bg-slate-200 transition-colors cursor-pointer flex items-center gap-1"
                                title="Click to open Requested Item (RITM)"
                              >
                                <Search className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Request (references REQ) */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Request</label>
                            <div className="flex-1 flex items-center">
                              <input
                                type="text"
                                value={sctaskReqRef}
                                onChange={(e) => setSctaskReqRef(e.target.value)}
                                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-l text-slate-800 font-mono text-[12px] focus:outline-none focus:border-slate-500"
                              />
                              <button
                                type="button"
                                onClick={() => setActiveTab('REQ')}
                                className="px-2.5 py-1.5 bg-slate-100 border-y border-r border-slate-300 rounded-r text-blue-600 hover:bg-slate-200 transition-colors cursor-pointer flex items-center gap-1"
                                title="Click to open Parent Request (REQ)"
                              >
                                <Search className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Assignment group */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Assignment group</label>
                            <div className="flex-1 flex items-center">
                              <input
                                type="text"
                                value={sctaskAssignmentGroup}
                                onChange={(e) => setSctaskAssignmentGroup(e.target.value)}
                                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-l text-slate-800 text-[12px] focus:outline-none focus:border-slate-500"
                              />
                              <button
                                type="button"
                                onClick={() => showToast(`Assignment group: ${sctaskAssignmentGroup}`)}
                                className="px-2 py-1.5 bg-slate-100 border-y border-r border-slate-300 rounded-r text-slate-600 hover:bg-slate-200 transition-colors"
                              >
                                <Info className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Assigned to */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Assigned to</label>
                            <div className="flex-1 flex items-center">
                              <input
                                type="text"
                                value={sctaskAssignedTo}
                                onChange={(e) => setSctaskAssignedTo(e.target.value)}
                                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-l text-slate-800 text-[12px] focus:outline-none focus:border-slate-500"
                              />
                              <button
                                type="button"
                                onClick={() => setActiveLookupField('Assigned To')}
                                className="px-2 py-1.5 bg-slate-100 border-y border-r border-slate-300 rounded-r text-slate-600 hover:bg-slate-200 transition-colors"
                              >
                                <Search className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Due date */}
                          <div className="flex items-center">
                            <label className="w-28 text-right pr-3 text-slate-700 text-[11px] shrink-0">Due date</label>
                            <input
                              type="text"
                              value={sctaskDueDate}
                              onChange={(e) => setSctaskDueDate(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded text-slate-800 text-[12px] focus:outline-none focus:border-slate-500"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                  </div>

                  {/* RIGHT PANEL: RELATED LINKS & INFORMATION BOX (3 cols) */}
                  <div className="lg:col-span-3 space-y-5">
                    
                    {/* Related Links Box */}
                    <div className="space-y-2">
                      <h3 className="font-bold text-xs text-slate-900">Related Links</h3>
                      
                      {activeTab === 'REQ' && (
                        <div className="space-y-1.5 text-[11px]">
                          <div>
                            <button
                              type="button"
                              onClick={() => setActiveTab('RITM')}
                              className="text-blue-600 hover:text-blue-800 hover:underline font-medium text-left cursor-pointer flex items-center gap-1"
                            >
                              <span>Items Requested (1)</span>
                              <span className="text-[10px] text-blue-500">→</span>
                            </button>
                          </div>
                          <div className="text-blue-600 hover:text-blue-800 hover:underline cursor-pointer">
                            Open Activities (0)
                          </div>
                          <div className="text-blue-600 hover:text-blue-800 hover:underline cursor-pointer">
                            Activity Log (1)
                          </div>
                        </div>
                      )}

                      {activeTab === 'RITM' && (
                        <div className="space-y-1.5 text-[11px]">
                          <div>
                            <button
                              type="button"
                              onClick={() => setActiveTab('SCTASK')}
                              className="text-blue-600 hover:text-blue-800 hover:underline font-medium text-left cursor-pointer flex items-center gap-1"
                            >
                              <span>Tasks (1)</span>
                              <span className="text-[10px] text-blue-500">→</span>
                            </button>
                          </div>
                          <div>
                            <button
                              type="button"
                              onClick={() => setActiveTab('REQ')}
                              className="text-blue-600 hover:text-blue-800 hover:underline font-medium text-left cursor-pointer flex items-center gap-1"
                            >
                              <span>Request ({reqNumber})</span>
                              <span className="text-[10px] text-blue-500">←</span>
                            </button>
                          </div>
                          <div className="text-blue-600 hover:text-blue-800 hover:underline cursor-pointer">
                            Item Catalog
                          </div>
                        </div>
                      )}

                      {activeTab === 'SCTASK' && (
                        <div className="space-y-1.5 text-[11px]">
                          <div>
                            <button
                              type="button"
                              onClick={() => setActiveTab('RITM')}
                              className="text-blue-600 hover:text-blue-800 hover:underline font-medium text-left cursor-pointer flex items-center gap-1"
                            >
                              <span>Requested Item ({ritmNumber})</span>
                              <span className="text-[10px] text-blue-500">←</span>
                            </button>
                          </div>
                          <div>
                            <button
                              type="button"
                              onClick={() => setActiveTab('REQ')}
                              className="text-blue-600 hover:text-blue-800 hover:underline font-medium text-left cursor-pointer flex items-center gap-1"
                            >
                              <span>Request ({reqNumber})</span>
                              <span className="text-[10px] text-blue-500">←</span>
                            </button>
                          </div>
                          <div className="text-blue-600 hover:text-blue-800 hover:underline cursor-pointer">
                            Catalog Task - Parent
                          </div>
                        </div>
                      )}
                    </div>

                    {/* RED/CORAL OUTLINED INFORMATION BOX (Matches Ref Image with red border) */}
                    {activeTab === 'REQ' && (
                      <div className="border border-rose-400 bg-white rounded-lg p-3 space-y-2 text-[11px] shadow-2xs">
                        <div className="flex items-center justify-between pb-1 border-b border-rose-100">
                          <div className="flex items-center gap-1.5">
                            <h4 className="font-bold text-xs text-slate-900">Request Information</h4>
                            <span className="flex items-center gap-1 text-[9.5px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                              <span className="relative flex h-1.5 w-1.5">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                              </span>
                              <span className="font-mono font-semibold">{liveClock.toLocaleTimeString([], { hour12: false })}</span>
                            </span>
                          </div>
                          {!isEditingReqInfo ? (
                            <button
                              type="button"
                              onClick={() => {
                                setEditReqRequestedFor(reqRequestedFor);
                                setEditReqCustomer(reqCustomer);
                                setEditReqEmail(reqEmail);
                                setEditReqPhone(reqPhone);
                                setEditReqOpened(reqOpened);
                                setEditReqDueDate(reqDueDate);
                                setIsEditingReqInfo(true);
                              }}
                              className="px-2 py-0.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded flex items-center gap-1 transition-colors cursor-pointer"
                              title="Edit Request Information & Timing"
                            >
                              <Pencil className="w-2.5 h-2.5" />
                              <span>Edit</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setIsEditingReqInfo(false)}
                              className="text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                              title="Cancel editing"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {!isEditingReqInfo ? (
                          <div className="space-y-1.5 text-slate-700 pt-0.5">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-slate-500">Requested for</span>
                              <span
                                onClick={() => {
                                  setEditReqRequestedFor(reqRequestedFor);
                                  setEditReqCustomer(reqCustomer);
                                  setEditReqEmail(reqEmail);
                                  setEditReqPhone(reqPhone);
                                  setEditReqOpened(reqOpened);
                                  setEditReqDueDate(reqDueDate);
                                  setIsEditingReqInfo(true);
                                }}
                                className="text-blue-600 hover:underline cursor-pointer font-medium text-right"
                                title="Click to edit"
                              >
                                {reqRequestedFor}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-slate-500">Customer</span>
                              <span
                                onClick={() => {
                                  setEditReqRequestedFor(reqRequestedFor);
                                  setEditReqCustomer(reqCustomer);
                                  setEditReqEmail(reqEmail);
                                  setEditReqPhone(reqPhone);
                                  setEditReqOpened(reqOpened);
                                  setEditReqDueDate(reqDueDate);
                                  setIsEditingReqInfo(true);
                                }}
                                className="text-blue-600 hover:underline cursor-pointer font-medium text-right"
                                title="Click to edit"
                              >
                                {reqCustomer}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-slate-500">Email</span>
                              <span
                                onClick={() => {
                                  setEditReqRequestedFor(reqRequestedFor);
                                  setEditReqCustomer(reqCustomer);
                                  setEditReqEmail(reqEmail);
                                  setEditReqPhone(reqPhone);
                                  setEditReqOpened(reqOpened);
                                  setEditReqDueDate(reqDueDate);
                                  setIsEditingReqInfo(true);
                                }}
                                className="text-blue-600 hover:underline cursor-pointer truncate max-w-[140px] font-mono text-[10px] text-right"
                                title="Click to edit"
                              >
                                {reqEmail}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-slate-500">Phone</span>
                              <span
                                onClick={() => {
                                  setEditReqRequestedFor(reqRequestedFor);
                                  setEditReqCustomer(reqCustomer);
                                  setEditReqEmail(reqEmail);
                                  setEditReqPhone(reqPhone);
                                  setEditReqOpened(reqOpened);
                                  setEditReqDueDate(reqDueDate);
                                  setIsEditingReqInfo(true);
                                }}
                                className="text-blue-600 hover:underline cursor-pointer font-mono text-right"
                                title="Click to edit"
                              >
                                {reqPhone}
                              </span>
                            </div>

                            {/* Real-Time Timing Section */}
                            <div className="pt-2 mt-1.5 border-t border-rose-100 space-y-1.5">
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-slate-500 flex items-center gap-1">
                                  <Clock className="w-3 h-3 text-slate-400" />
                                  <span>Opened</span>
                                </span>
                                <div className="text-right">
                                  <span className="font-medium font-mono text-[10.5px] text-slate-800 block">
                                    {reqOpened}
                                  </span>
                                  <span className="text-[9.5px] font-semibold text-emerald-600">
                                    {getRelativeTimeString(reqOpened, liveClock)}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-1">
                                <span className="text-slate-500 flex items-center gap-1">
                                  <span className="text-blue-500 font-bold text-[10px]">SLA</span>
                                  <span>Due date</span>
                                </span>
                                <div className="text-right">
                                  <span className="font-medium font-mono text-[10.5px] text-slate-800 block">
                                    {reqDueDate}
                                  </span>
                                  <span className="text-[9.5px] font-semibold text-blue-600">
                                    {getRemainingTimeString(reqDueDate, liveClock)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const newRequestedFor = editReqRequestedFor.trim() || 'Jashmi KS';
                              const newCustomer = editReqCustomer.trim() || 'Jashmi KS';
                              const newEmail = editReqEmail.trim() || 'jashmiks29@gmail.com';
                              const newPhone = editReqPhone.trim() || '+1 555-0668';
                              const newOpened = editReqOpened.trim() || formatDateTime(new Date());
                              const newDueDate = editReqDueDate.trim() || formatDateTime(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));

                              setReqRequestedFor(newRequestedFor);
                              setReqCustomer(newCustomer);
                              setReqEmail(newEmail);
                              setReqPhone(newPhone);
                              setReqOpened(newOpened);
                              setReqDueDate(newDueDate);
                              setRitmRequestedFor(newRequestedFor);
                              setRitmOpened(newOpened);
                              setRitmRequested(newOpened);
                              setRitmDueDate(newDueDate);
                              setIsEditingReqInfo(false);
                              showToast('Request Information and real-time timing updated successfully');
                            }}
                            className="space-y-2 pt-1"
                          >
                            <div>
                              <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Requested for</label>
                              <input
                                type="text"
                                value={editReqRequestedFor}
                                onChange={(e) => setEditReqRequestedFor(e.target.value)}
                                className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-slate-800 text-[11px] focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
                                placeholder="Requested for name..."
                                required
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Customer</label>
                              <input
                                type="text"
                                value={editReqCustomer}
                                onChange={(e) => setEditReqCustomer(e.target.value)}
                                className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-slate-800 text-[11px] focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
                                placeholder="Customer name..."
                                required
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Email</label>
                              <input
                                type="email"
                                value={editReqEmail}
                                onChange={(e) => setEditReqEmail(e.target.value)}
                                className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-slate-800 text-[11px] focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 font-mono"
                                placeholder="Email address..."
                                required
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Phone</label>
                              <input
                                type="text"
                                value={editReqPhone}
                                onChange={(e) => setEditReqPhone(e.target.value)}
                                className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-slate-800 text-[11px] focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 font-mono"
                                placeholder="Phone number..."
                                required
                              />
                            </div>
                            
                            {/* Editable Timing */}
                            <div className="pt-1.5 border-t border-slate-200 space-y-1.5">
                              <div>
                                <div className="flex items-center justify-between mb-0.5">
                                  <label className="text-[10px] font-medium text-slate-500">Opened (Real-Time)</label>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const now = formatDateTime(new Date());
                                      setEditReqOpened(now);
                                      setEditReqDueDate(formatDateTime(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)));
                                      showToast('Updated to current real-time timestamp');
                                    }}
                                    className="text-[9.5px] font-semibold text-emerald-700 hover:underline flex items-center gap-0.5 cursor-pointer"
                                  >
                                    <Clock className="w-2.5 h-2.5 text-emerald-600" />
                                    <span>Now</span>
                                  </button>
                                </div>
                                <input
                                  type="text"
                                  value={editReqOpened}
                                  onChange={(e) => setEditReqOpened(e.target.value)}
                                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-slate-800 text-[11px] font-mono focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
                                  required
                                />
                              </div>

                              <div>
                                <div className="flex items-center justify-between mb-0.5">
                                  <label className="text-[10px] font-medium text-slate-500">Due date (SLA Target)</label>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const openedDate = new Date(editReqOpened.replace(' ', 'T'));
                                      const baseTime = !isNaN(openedDate.getTime()) ? openedDate.getTime() : Date.now();
                                      setEditReqDueDate(formatDateTime(new Date(baseTime + 7 * 24 * 60 * 60 * 1000)));
                                    }}
                                    className="text-[9.5px] text-blue-700 hover:underline cursor-pointer"
                                  >
                                    +7 Days
                                  </button>
                                </div>
                                <input
                                  type="text"
                                  value={editReqDueDate}
                                  onChange={(e) => setEditReqDueDate(e.target.value)}
                                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-slate-800 text-[11px] font-mono focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
                                  required
                                />
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 pt-1.5">
                              <button
                                type="submit"
                                className="flex-1 py-1 bg-[#22995B] hover:bg-[#1b7e4a] text-white rounded font-semibold text-[11px] flex items-center justify-center gap-1 transition-colors cursor-pointer shadow-2xs"
                              >
                                <Check className="w-3 h-3" />
                                <span>Save</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setIsEditingReqInfo(false)}
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded text-[11px] font-medium transition-colors cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    )}

                    {activeTab === 'RITM' && (
                      <div className="border border-rose-400 bg-white rounded-lg p-3 space-y-2 text-[11px] shadow-2xs">
                        <div className="flex items-center justify-between pb-1 border-b border-rose-100">
                          <h4 className="font-bold text-xs text-slate-900">Item Information</h4>
                          <span className="flex items-center gap-1 text-[9.5px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                            <span className="relative flex h-1.5 w-1.5">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                            </span>
                            <span className="font-mono font-semibold">{liveClock.toLocaleTimeString([], { hour12: false })}</span>
                          </span>
                        </div>
                        <div className="space-y-1 text-slate-700">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-slate-500">Category</span>
                            <span className="font-medium text-slate-800">{ritmCategory}</span>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-slate-500">Item</span>
                            <span className="font-medium text-slate-800">{ritmItem}</span>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-slate-500">Model</span>
                            <span className="font-medium text-slate-800">{ritmModel}</span>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-slate-500">Price</span>
                            <span className="font-medium font-mono text-slate-800">{ritmPrice}</span>
                          </div>
                          <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100">
                            <span className="text-slate-500">Opened</span>
                            <span className="font-medium text-[10px] text-slate-800 font-mono">
                              {ritmOpened} <span className="text-emerald-600 font-sans">({getRelativeTimeString(ritmOpened, liveClock)})</span>
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-slate-500">Due date</span>
                            <span className="font-medium text-[10px] text-slate-800 font-mono">
                              {ritmDueDate} <span className="text-blue-600 font-sans">({getRemainingTimeString(ritmDueDate, liveClock)})</span>
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {activeTab === 'SCTASK' && (
                      <div className="border border-rose-400 bg-white rounded-lg p-3 space-y-2 text-[11px] shadow-2xs">
                        <div className="flex items-center justify-between pb-1 border-b border-rose-100">
                          <h4 className="font-bold text-xs text-slate-900">Task Information</h4>
                          <span className="flex items-center gap-1 text-[9.5px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                            <span className="relative flex h-1.5 w-1.5">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                            </span>
                            <span className="font-mono font-semibold">{liveClock.toLocaleTimeString([], { hour12: false })}</span>
                          </span>
                        </div>
                        <div className="space-y-1 text-slate-700">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-slate-500">Type</span>
                            <span className="font-medium text-slate-800">{sctaskType}</span>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-slate-500">Stage</span>
                            <span className="font-medium text-slate-800">{sctaskStage}</span>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-slate-500">Opened</span>
                            <span className="font-medium text-[10px] text-slate-800 font-mono">
                              {sctaskOpened} <span className="text-emerald-600 font-sans">({getRelativeTimeString(sctaskOpened, liveClock)})</span>
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-slate-500">Due date</span>
                            <span className="font-medium text-[10px] text-slate-800 font-mono">
                              {sctaskDueDate} <span className="text-blue-600 font-sans">({getRemainingTimeString(sctaskDueDate, liveClock)})</span>
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-slate-500">Opened by</span>
                            <span className="font-medium text-slate-800">{sctaskOpenedBy}</span>
                          </div>
                        </div>
                      </div>
                    )}

                  </div>

                </div>
              </div>

            </div>
          </main>

        </div>
      </div>

      {/* Lookup Helper Modal */}
      {activeLookupField && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-300 w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <span className="font-bold text-xs">Select {activeLookupField}</span>
              <button 
                type="button" 
                onClick={() => setActiveLookupField(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2 text-xs">
              <p className="text-[11px] text-slate-500">Choose from available directory records:</p>
              {Array.from(new Set([user?.name || 'Jashmi KS', 'Jashmi KS', 'System Administrator', 'IT Agent', 'Sarah Jenkins', 'David L. Miller'])).map((val) => (
                <div
                  key={val}
                  onClick={() => {
                    if (activeLookupField === 'Opened By') setReqOpenedBy(val);
                    if (activeLookupField === 'Assigned To') {
                      setReqAssignedTo(val);
                      setSctaskAssignedTo(val);
                    }
                    if (activeLookupField === 'Requested For') {
                      setReqRequestedFor(val);
                      setReqCustomer(val);
                      setRitmRequestedFor(val);
                    }
                    setActiveLookupField(null);
                    showToast(`Updated ${activeLookupField} to ${val}`);
                  }}
                  className="p-2 rounded bg-slate-50 hover:bg-emerald-50 hover:text-emerald-900 border border-slate-200 cursor-pointer font-medium transition-colors"
                >
                  {val}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-300 w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="px-5 py-3.5 bg-rose-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                <span className="font-bold text-sm">Delete Ticket ({reqNumber})</span>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                disabled={isDeleting}
                className="text-white/80 hover:text-white p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs text-slate-700">
              <div className="bg-rose-50 border border-rose-200 p-3 rounded-xl text-rose-900">
                <p className="font-bold text-xs text-rose-950 flex items-center gap-1.5 mb-1">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>Permanent Removal</span>
                </p>
                <p className="text-[11px] text-rose-800">
                  Are you sure you want to delete Request <strong className="font-mono text-rose-950 font-bold">{reqNumber}</strong> along with child Requested Item ({ritmNumber}) and Task ({sctaskNumber})? This operation cannot be undone.
                </p>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                disabled={isDeleting}
                className="px-3.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-xs rounded transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={isDeleting}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeleting ? 'Deleting...' : 'Confirm Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Attachments Modal for Service Requests */}
      {showAttachmentsModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-lg shadow-2xl border border-slate-300 max-w-lg w-full overflow-hidden text-slate-800">
            <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Paperclip className="w-4 h-4 text-blue-400" />
                <span>Ticket Attachments — {activeTab === 'REQ' ? reqNumber : (activeTab === 'RITM' ? ritmNumber : sctaskNumber)}</span>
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
                    {uploadingAttachment ? 'Attaching file...' : 'Click or drop files here to attach'}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Supports images, logs, screenshots, PDFs, documents
                  </span>
                </div>
              </div>

              {/* Attachments List */}
              <div className="space-y-2">
                <div className="font-bold text-slate-700 text-[11px] flex items-center justify-between">
                  <span>Attached Files ({reqAttachments.length})</span>
                </div>

                {reqAttachments.length === 0 ? (
                  <div className="p-4 text-center text-slate-400 italic bg-slate-50 rounded border border-slate-200">
                    No files attached to this request yet.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                    {reqAttachments.map((att) => {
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
                  Files are saved with {reqNumber}.
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await persistRequestData(`Saved ${reqAttachments.length} attachment(s)`);
                    setShowAttachmentsModal(false);
                    showToast(`✅ Saved ${reqAttachments.length} attachment(s) to ${reqNumber}!`);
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

      {/* Interactive Attachment Viewer Modal */}
      {viewingAttachment && (
        <AttachmentViewerModal
          attachment={viewingAttachment}
          attachmentsList={reqAttachments}
          onClose={() => setViewingAttachment(null)}
          onSelectAttachment={(att) => setViewingAttachment(att)}
          onDeleteAttachment={handleDeleteAttachment}
        />
      )}

    </div>
  );
};
