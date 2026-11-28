import React, { useState, useMemo, useEffect } from 'react';
import {
  ChevronLeft,
  Menu,
  Layers,
  GitBranch,
  BookOpen,
  BarChart3,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Search,
  Download,
  FileText,
  Printer,
  Trash2,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  Link2,
  Send
} from 'lucide-react';
import { User, ServiceNowIncident, getTicketModuleCategory } from '../types';
import { saveTicketToIDB, getNextSequentialNumberSync } from '../lib/idbDatabase';
import {
  IncidentCluster,
  ProblemKBArticle,
  detectSimilarIncidentClusters,
  getProblemKBArticles,
  deleteProblemKBArticle,
  publishProblemToKB,
  syncProblemToRelatedIncidents,
  createChangeRequestFromProblem,
  buildProblemAnalysisReport,
  exportProblemReportCSV,
  exportProblemReportText
} from '../lib/problemOperations';

export type ProblemHubView = 'similar' | 'operations' | 'kb' | 'reports';

interface ProblemManagementHubProps {
  view: ProblemHubView;
  user: User;
  incidentsList: ServiceNowIncident[];
  setIncidentsList: React.Dispatch<React.SetStateAction<ServiceNowIncident[]>>;
  problemRecords: ServiceNowIncident[];
  currentPrbNumber: string;
  onToggleSidebar: () => void;
  onReturnToForm: () => void;
  onOpenProblem: (problem: ServiceNowIncident) => void;
  onProblemUpdated?: (updatedProblem: ServiceNowIncident) => void;
  onKBCountChange?: (count: number) => void;
  notify: (msg: string) => void;
}

const ADMIN_ROLES = [
  'IT Administrator',
  'Problem Manager',
  'IT Manager',
  'Change Manager',
  'Manager',
  'Admin'
];

const formatDateTime = (date: Date = new Date()): string => {
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

export const ProblemManagementHub: React.FC<ProblemManagementHubProps> = ({
  view,
  user,
  incidentsList,
  setIncidentsList,
  problemRecords,
  currentPrbNumber,
  onToggleSidebar,
  onReturnToForm,
  onOpenProblem,
  onProblemUpdated,
  onKBCountChange,
  notify
}) => {
  const isAdmin = useMemo(() => {
    const role = (user?.role || '').trim().toLowerCase();
    return ADMIN_ROLES.some(r => r.toLowerCase() === role || role.includes('admin') || role.includes('manager'));
  }, [user?.role]);

  // Shared derived data
  const clusters: IncidentCluster[] = useMemo(
    () => detectSimilarIncidentClusters(incidentsList),
    [incidentsList]
  );

  const allIncidents = useMemo(
    () => incidentsList.filter(t => getTicketModuleCategory(t) === 'Incident'),
    [incidentsList]
  );

  const [kbArticles, setKbArticles] = useState<ProblemKBArticle[]>(() => getProblemKBArticles());

  useEffect(() => {
    const fresh = getProblemKBArticles();
    setKbArticles(fresh);
    onKBCountChange?.(fresh.length);
  }, [view, problemRecords.length]);

  // --- SIMILAR INCIDENTS VIEW STATE ---
  const [creatingClusterId, setCreatingClusterId] = useState<string | null>(null);

  const handleCreateProblemFromCluster = async (cluster: IncidentCluster) => {
    if (!isAdmin) {
      notify('Only Administrators or Problem Managers can create Problem records from detected clusters.');
      return;
    }
    setCreatingClusterId(cluster.id);
    try {
      const nowStr = formatDateTime(new Date());
      const nextPrb = getNextSequentialNumberSync('PRB', incidentsList);
      const incidentNums = cluster.incidents.map(i => i.number).filter(Boolean);
      const sampleSummary = cluster.incidents
        .map(i => `• ${i.number}: ${i.shortDescription} (${i.priority || '3 - Moderate'})`)
        .join('\n');

      const highestPriority =
        cluster.incidents.find(i => i.priority?.startsWith('1'))?.priority ||
        cluster.incidents.find(i => i.priority?.startsWith('2'))?.priority ||
        '2 - High';

      const newProblem: ServiceNowIncident = {
        id: `prb-${nextPrb.toLowerCase()}`,
        number: nextPrb,
        caller: user?.name || 'Jashmi KS',
        callerEmployeeId: user?.employeeId || 'EMP-668',
        location: cluster.incidents[0]?.location || 'Grand Rapids HQ',
        category: 'Problem Management',
        problemCategory: cluster.category || 'Infrastructure',
        subcategory: cluster.subcategory || 'General',
        cmdbCi: cluster.incidents[0]?.cmdbCi || cluster.subcategory || 'Enterprise Service',
        impact: highestPriority.startsWith('1') ? '1 - High' : '2 - Medium',
        urgency: highestPriority.startsWith('1') ? '1 - High' : '2 - Medium',
        priority: highestPriority,
        shortDescription: cluster.title,
        description: `Automatically grouped from ${cluster.incidents.length} similar IT incidents (${cluster.similarityScore}% textual similarity).\n\nRelated Incidents:\n${sampleSummary}`,
        problemStatement: `Recurring ${cluster.category} pattern detected across ${cluster.incidents.length} incidents matching keywords: ${cluster.sharedKeywords.join(', ') || cluster.category}.`,
        openedAt: nowStr,
        openedBy: user?.name || 'Jashmi KS',
        contactType: 'Problem Detection',
        state: 'Open',
        assignmentGroup: 'Problem Management',
        assignedTo: '',
        watchList: [],
        workNotesList: [],
        additionalComments: '',
        workNotes: `Created by ${user?.name || 'Admin'} from similar incident cluster (${incidentNums.join(', ')}).`,
        relatedIncidents: incidentNums,
        knownError: false,
        knownErrorStatus: 'RCA In Progress',
        approvalStatus: 'Requested',
        approver: 'Sarah Jenkins',
        activityHistory: [
          {
            id: `act-cluster-${Date.now()}`,
            timestamp: nowStr,
            user: user?.name || 'IT Administrator',
            actionSummary: `Created Problem ${nextPrb} from ${cluster.incidents.length} similar incidents (${incidentNums.join(', ')})`
          }
        ],
        createdAt: nowStr,
        updatedAt: nowStr
      };

      await saveTicketToIDB(newProblem);
      setIncidentsList(prev => [newProblem, ...prev.filter(t => t.number?.toUpperCase() !== nextPrb.toUpperCase())]);
      notify(`Created Problem ${nextPrb} linked to ${incidentNums.length} similar incidents.`);
      onOpenProblem(newProblem);
    } finally {
      setCreatingClusterId(null);
    }
  };

  // --- OPERATIONS (RFC & RELATED INCIDENTS SYNC) STATE ---
  const [selectedProblemNum, setSelectedProblemNum] = useState<string>(
    () => currentPrbNumber || problemRecords[0]?.number || ''
  );

  useEffect(() => {
    if (!selectedProblemNum && problemRecords.length > 0) {
      setSelectedProblemNum(currentPrbNumber || problemRecords[0].number);
    } else if (
      selectedProblemNum &&
      problemRecords.length > 0 &&
      !problemRecords.some(p => p.number === selectedProblemNum)
    ) {
      setSelectedProblemNum(problemRecords[0].number);
    }
  }, [problemRecords, currentPrbNumber, selectedProblemNum]);

  const activeProblem = useMemo(
    () => problemRecords.find(p => p.number === selectedProblemNum) || problemRecords[0] || null,
    [problemRecords, selectedProblemNum]
  );

  const [changeType, setChangeType] = useState<string>('Normal Change');
  const [riskLevel, setRiskLevel] = useState<string>('2 - Moderate Risk');
  const [implementationPlan, setImplementationPlan] = useState<string>('');
  const [raisingRfc, setRaisingRfc] = useState<boolean>(false);

  const [syncNote, setSyncNote] = useState<string>('');
  const [resolveLinked, setResolveLinked] = useState<boolean>(false);
  const [syncingIncidents, setSyncingIncidents] = useState<boolean>(false);

  useEffect(() => {
    if (activeProblem) {
      setImplementationPlan(
        activeProblem.permanentFix
          ? `Deploy permanent fix for ${activeProblem.number}: ${activeProblem.permanentFix}`
          : ''
      );
    }
  }, [activeProblem?.number]);

  const linkedIncidentObjects = useMemo(() => {
    if (!activeProblem || !Array.isArray(activeProblem.relatedIncidents)) return [];
    const set = new Set(activeProblem.relatedIncidents.map(n => String(n).toUpperCase()));
    return allIncidents.filter(inc => set.has(String(inc.number || '').toUpperCase()));
  }, [activeProblem, allIncidents]);

  const handleRaiseChangeRequest = async () => {
    if (!activeProblem) return;
    setRaisingRfc(true);
    try {
      const { changeTicket, updatedProblem } = await createChangeRequestFromProblem({
        problem: activeProblem,
        allTickets: incidentsList,
        actorName: user?.name || 'Jashmi KS',
        actorEmployeeId: user?.employeeId,
        changeType,
        riskLevel,
        implementationPlan: implementationPlan.trim()
      });

      setIncidentsList(prev => {
        const mapped = prev.map(t =>
          t.number?.toUpperCase() === updatedProblem.number?.toUpperCase() ? updatedProblem : t
        );
        return [changeTicket, ...mapped.filter(t => t.number?.toUpperCase() !== changeTicket.number?.toUpperCase())];
      });
      onProblemUpdated?.(updatedProblem);
      notify(`Raised Change Request ${changeTicket.number} and linked it to ${updatedProblem.number}.`);
    } finally {
      setRaisingRfc(false);
    }
  };

  const handleManualSyncIncidents = async () => {
    if (!activeProblem) return;
    if (!Array.isArray(activeProblem.relatedIncidents) || activeProblem.relatedIncidents.length === 0) {
      notify(`No related incidents are linked to ${activeProblem.number}.`);
      return;
    }
    setSyncingIncidents(true);
    try {
      const { updatedCount, updatedIncidents } = await syncProblemToRelatedIncidents({
        problem: activeProblem,
        allTickets: incidentsList,
        actorName: user?.name || 'Jashmi KS',
        customNote: syncNote.trim() || undefined,
        resolveLinkedIncidents: resolveLinked
      });

      if (updatedCount > 0) {
        const updatedByNum = new Map(updatedIncidents.map(u => [u.number.toUpperCase(), u]));
        setIncidentsList(prev =>
          prev.map(t => updatedByNum.get(String(t.number || '').toUpperCase()) || t)
        );
        setSyncNote('');
        notify(
          resolveLinked
            ? `Updated and resolved ${updatedCount} related incident(s) from ${activeProblem.number}.`
            : `Synchronized Problem ${activeProblem.number} updates to ${updatedCount} related incident(s).`
        );
      } else {
        notify('Linked incident numbers were not found in the active Incident queue.');
      }
    } finally {
      setSyncingIncidents(false);
    }
  };

  // --- KNOWLEDGE BASE STATE ---
  const [kbSearch, setKbSearch] = useState<string>('');
  const [kbCategoryFilter, setKbCategoryFilter] = useState<string>('All');
  const [kbPublishPrbNum, setKbPublishPrbNum] = useState<string>(
    () => currentPrbNumber || problemRecords[0]?.number || ''
  );
  const [selectedKbId, setSelectedKbId] = useState<string | null>(null);

  useEffect(() => {
    if (!kbPublishPrbNum && problemRecords.length > 0) {
      setKbPublishPrbNum(currentPrbNumber || problemRecords[0].number);
    }
  }, [problemRecords, currentPrbNumber, kbPublishPrbNum]);

  const kbCategories = useMemo(() => {
    const set = new Set<string>(['All']);
    kbArticles.forEach(a => {
      if (a.category) set.add(a.category);
    });
    return Array.from(set);
  }, [kbArticles]);

  const filteredKbArticles = useMemo(() => {
    return kbArticles.filter(art => {
      if (kbCategoryFilter !== 'All' && art.category !== kbCategoryFilter) return false;
      if (!kbSearch.trim()) return true;
      const q = kbSearch.toLowerCase();
      return (
        art.number.toLowerCase().includes(q) ||
        art.problemNumber.toLowerCase().includes(q) ||
        art.title.toLowerCase().includes(q) ||
        art.rootCause.toLowerCase().includes(q) ||
        art.workaround.toLowerCase().includes(q) ||
        art.permanentFix.toLowerCase().includes(q)
      );
    });
  }, [kbArticles, kbCategoryFilter, kbSearch]);

  const handlePublishToKB = () => {
    const target = problemRecords.find(p => p.number === kbPublishPrbNum);
    if (!target) {
      notify('Select a saved Problem record to publish into the Knowledge Base.');
      return;
    }
    const { article, allArticles, isUpdate } = publishProblemToKB(target, user?.name || 'Problem Management');
    setKbArticles(allArticles);
    onKBCountChange?.(allArticles.length);
    setSelectedKbId(article.id);
    notify(
      isUpdate
        ? `Updated Knowledge Base article ${article.number} from ${target.number}.`
        : `Published ${article.number} to the Knowledge Base from ${target.number}.`
    );
  };

  const handleDeleteKBArticle = (id: string, number: string) => {
    const next = deleteProblemKBArticle(id);
    setKbArticles(next);
    onKBCountChange?.(next.length);
    if (selectedKbId === id) setSelectedKbId(null);
    notify(`Removed Knowledge Base article ${number}.`);
  };

  // --- REPORTS STATE ---
  const [reportStateFilter, setReportStateFilter] = useState<string>('All');
  const [reportPriorityFilter, setReportPriorityFilter] = useState<string>('All');
  const [reportCategoryFilter, setReportCategoryFilter] = useState<string>('All');

  const reportCategories = useMemo(() => {
    const set = new Set<string>(['All']);
    problemRecords.forEach(p => set.add(p.problemCategory || 'Email'));
    return Array.from(set);
  }, [problemRecords]);

  const filteredReportProblems = useMemo(() => {
    return problemRecords.filter(p => {
      if (reportStateFilter !== 'All' && (p.state || 'In Progress') !== reportStateFilter) return false;
      if (reportPriorityFilter !== 'All' && (p.priority || '2 - High') !== reportPriorityFilter) return false;
      if (reportCategoryFilter !== 'All' && (p.problemCategory || 'Email') !== reportCategoryFilter) return false;
      return true;
    });
  }, [problemRecords, reportStateFilter, reportPriorityFilter, reportCategoryFilter]);

  const reportSummary = useMemo(
    () => buildProblemAnalysisReport(filteredReportProblems, kbArticles, clusters),
    [filteredReportProblems, kbArticles, clusters]
  );

  // Header metadata per view
  const viewHeader = useMemo(() => {
    switch (view) {
      case 'similar':
        return {
          title: 'Similar Incidents Detection',
          subtitle: 'Automatically identifies recurring IT incidents with similar descriptions to escalate into Problem records',
          icon: Layers
        };
      case 'operations':
        return {
          title: 'Change Requests (RFC) & Related Incident Sync',
          subtitle: 'Raise Change Requests from Problem records and propagate solutions/status updates to linked incidents',
          icon: GitBranch
        };
      case 'kb':
        return {
          title: 'Problem Knowledge Base',
          subtitle: 'Documented workarounds, root causes, known errors, and permanent fixes from Problem Management',
          icon: BookOpen
        };
      case 'reports':
        return {
          title: 'Problem Analysis Reports',
          subtitle: 'Administrative analytics, root cause tracking, approval metrics, and exportable Problem reports',
          icon: BarChart3
        };
    }
  }, [view]);

  const HeaderIcon = viewHeader.icon;

  return (
    <div className="flex-1 flex flex-col bg-[#F8FAFC] min-w-0">
      {/* Shared Top Bar matching Problem List & Form Header */}
      <div className="bg-white border-b border-slate-200 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-2xs sticky top-0 z-20">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onReturnToForm}
            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#137333] hover:bg-[#E6F4EA] hover:border-emerald-300 flex items-center justify-center cursor-pointer transition-colors"
            title="Return to Problem Form"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleSidebar}
            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
            title="Toggle Navigator Sidebar"
          >
            <Menu className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#E6F4EA] text-[#137333] border border-emerald-200 flex items-center justify-center shrink-0">
              <HeaderIcon className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[13px] font-bold text-slate-900 leading-tight">{viewHeader.title}</div>
              <div className="text-[11px] text-slate-500">{viewHeader.subtitle}</div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onReturnToForm}
          className="px-3 py-1.5 bg-white hover:bg-[#E6F4EA] text-slate-700 hover:text-[#137333] border border-slate-300 hover:border-emerald-300 rounded text-[11px] font-semibold cursor-pointer transition-colors"
        >
          Back to Problem Form
        </button>
      </div>

      {/* =====================================================================
          VIEW 1: SIMILAR INCIDENTS DETECTION (Req 2 & Req 3)
      ===================================================================== */}
      {view === 'similar' && (
        <div className="p-5 space-y-5 max-w-6xl w-full mx-auto">
          {/* Summary Banner */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Incidents Monitored
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1">{allIncidents.length}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Reported IT incidents scanned for similarity
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Similar Clusters Detected
              </div>
              <div className="text-2xl font-bold text-[#137333] mt-1">{clusters.length}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Recurring patterns with matching descriptions
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Action Role Status
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-[13px] font-bold text-slate-900">
                <ShieldCheck className="w-4 h-4 text-[#22995B]" />
                <span>{user?.role || 'IT Administrator'}</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {isAdmin
                  ? 'Authorized to convert clusters into Problem records'
                  : 'View-only: Admin role required to create Problem records'}
              </div>
            </div>
          </div>

          {clusters.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center shadow-2xs space-y-2">
              <Layers className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-[13px] font-bold text-slate-800">
                No Recurring Similar Incident Clusters Detected Yet
              </div>
              <p className="text-[12px] text-slate-500 max-w-lg mx-auto">
                The detection engine automatically groups IT incidents that share keywords across their short descriptions,
                descriptions, or subcategories. When two or more employees report similar issues, they will appear here
                for one-click Problem creation.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {clusters.map(cluster => {
                const linkedPrbObj = cluster.linkedProblemNumber
                  ? problemRecords.find(
                      p => p.number?.toUpperCase() === cluster.linkedProblemNumber?.toUpperCase()
                    )
                  : undefined;

                return (
                  <div
                    key={cluster.id}
                    className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden"
                  >
                    <div className="px-4 py-3 bg-[#FAFCFD] border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-[#E6F4EA] text-[#137333] border border-emerald-200 text-[10px] font-bold uppercase">
                            {cluster.incidents.length} Similar Incidents
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold">
                            {cluster.similarityScore}% Description Match
                          </span>
                          <span className="text-[13px] font-bold text-slate-900">{cluster.title}</span>
                        </div>
                        {cluster.sharedKeywords.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                            <span>Matched terms:</span>
                            {cluster.sharedKeywords.map(kw => (
                              <span
                                key={kw}
                                className="px-1.5 py-0.5 bg-white border border-slate-200 rounded font-mono text-[10px] text-slate-700"
                              >
                                {kw}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {linkedPrbObj ? (
                          <button
                            type="button"
                            onClick={() => onOpenProblem(linkedPrbObj)}
                            className="px-3 py-1.5 bg-[#E6F4EA] hover:bg-emerald-100 text-[#137333] border border-emerald-300 rounded text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Open Linked {linkedPrbObj.number}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!isAdmin || creatingClusterId === cluster.id}
                            onClick={() => handleCreateProblemFromCluster(cluster)}
                            className={`px-3 py-1.5 rounded text-[11px] font-bold flex items-center gap-1.5 transition-colors ${
                              isAdmin
                                ? 'bg-[#22995B] hover:bg-[#1C824C] text-white cursor-pointer shadow-2xs'
                                : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>
                              {creatingClusterId === cluster.id
                                ? 'Creating Problem...'
                                : 'Create Problem Record'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-[12px]">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                            <th className="py-2 px-4">Incident #</th>
                            <th className="py-2 px-4">Short Description</th>
                            <th className="py-2 px-4">Caller</th>
                            <th className="py-2 px-4">Priority</th>
                            <th className="py-2 px-4">State</th>
                            <th className="py-2 px-4">Opened</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {cluster.incidents.map(inc => (
                            <tr key={inc.id || inc.number} className="hover:bg-emerald-50/30">
                              <td className="py-2 px-4 font-mono font-bold text-[#137333] whitespace-nowrap">
                                {inc.number}
                              </td>
                              <td className="py-2 px-4 text-slate-800">
                                <div className="font-medium">{inc.shortDescription}</div>
                                {inc.description && (
                                  <div className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                                    {inc.description}
                                  </div>
                                )}
                              </td>
                              <td className="py-2 px-4 text-slate-600 whitespace-nowrap">{inc.caller}</td>
                              <td className="py-2 px-4 whitespace-nowrap text-slate-700">{inc.priority}</td>
                              <td className="py-2 px-4 whitespace-nowrap">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                    inc.state === 'Resolved' || inc.state === 'Closed'
                                      ? 'bg-[#E6F4EA] text-[#137333] border-emerald-200'
                                      : 'bg-amber-50 text-amber-800 border-amber-200'
                                  }`}
                                >
                                  {inc.state}
                                </span>
                              </td>
                              <td className="py-2 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                                {inc.openedAt || inc.createdAt}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          VIEW 2: RFC CREATION & RELATED INCIDENTS SYNC (Req 7 & Req 9)
      ===================================================================== */}
      {view === 'operations' && (
        <div className="p-5 space-y-5 max-w-6xl w-full mx-auto">
          {/* Problem Selector Bar */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
              <label className="text-[12px] font-bold text-slate-700 whitespace-nowrap">
                Select Problem Record:
              </label>
              <select
                value={activeProblem?.number || ''}
                onChange={e => setSelectedProblemNum(e.target.value)}
                className="flex-1 max-w-md px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-800 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
              >
                {problemRecords.length === 0 ? (
                  <option value="">No saved Problem records yet</option>
                ) : (
                  problemRecords.map(prb => (
                    <option key={prb.number} value={prb.number}>
                      {prb.number} — {prb.shortDescription || '(Untitled)'} [{prb.state}]
                    </option>
                  ))
                )}
              </select>
            </div>
            {activeProblem && (
              <button
                type="button"
                onClick={() => onOpenProblem(activeProblem)}
                className="px-3 py-1.5 bg-[#E6F4EA] hover:bg-emerald-100 text-[#137333] border border-emerald-200 rounded text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open {activeProblem.number} in Form</span>
              </button>
            )}
          </div>

          {!activeProblem ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-slate-500">
              Save a Problem record first to raise a Change Request (RFC) or synchronize linked Incidents.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* PANEL A: RAISE CHANGE REQUEST (RFC) */}
              <div className="bg-white border border-slate-200 rounded-lg shadow-2xs flex flex-col">
                <div className="px-4 py-3 border-b border-slate-200 bg-[#FAFCFD] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <GitBranch className="w-4 h-4 text-[#22995B]" />
                    <h3 className="text-[13px] font-bold text-slate-900">
                      Raise Change Request (RFC)
                    </h3>
                  </div>
                  {activeProblem.relatedChangeNumber && (
                    <span className="px-2 py-0.5 rounded bg-[#E6F4EA] text-[#137333] border border-emerald-200 font-mono text-[11px] font-bold">
                      Linked: {activeProblem.relatedChangeNumber}
                    </span>
                  )}
                </div>

                <div className="p-4 space-y-3.5 flex-1">
                  <div className="p-3 rounded bg-slate-50 border border-slate-200 text-[11px] space-y-1">
                    <div className="font-bold text-slate-800">
                      {activeProblem.number}: {activeProblem.shortDescription}
                    </div>
                    <div className="text-slate-600">
                      <span className="font-semibold">Root Cause:</span>{' '}
                      {activeProblem.rootCause || 'Not yet documented'}
                    </div>
                    <div className="text-slate-600">
                      <span className="font-semibold">Permanent Fix:</span>{' '}
                      {activeProblem.permanentFix || 'Not yet documented'}
                    </div>
                  </div>

                  {activeProblem.relatedChangeNumber && (
                    <div className="p-3 rounded bg-[#E6F4EA] border border-emerald-200 text-[#137333] text-[11px] flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        Change Request <strong className="font-mono">{activeProblem.relatedChangeNumber}</strong> is
                        already linked to this Problem. You can still raise an additional RFC below if required.
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Change Type
                      </label>
                      <select
                        value={changeType}
                        onChange={e => setChangeType(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-800 focus:outline-none focus:border-[#22995B]"
                      >
                        <option value="Normal Change">Normal Change</option>
                        <option value="Standard Change">Standard Change</option>
                        <option value="Emergency Change">Emergency Change</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Risk Assessment
                      </label>
                      <select
                        value={riskLevel}
                        onChange={e => setRiskLevel(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-800 focus:outline-none focus:border-[#22995B]"
                      >
                        <option value="1 - High Risk">1 - High Risk</option>
                        <option value="2 - Moderate Risk">2 - Moderate Risk</option>
                        <option value="3 - Low Risk">3 - Low Risk</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Implementation & Rollback Plan
                    </label>
                    <textarea
                      rows={4}
                      value={implementationPlan}
                      onChange={e => setImplementationPlan(e.target.value)}
                      placeholder="Describe the production change steps, maintenance window, and rollback verification..."
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded text-[12px] text-slate-800 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                    />
                  </div>

                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      disabled={raisingRfc}
                      onClick={handleRaiseChangeRequest}
                      className="px-4 py-2 bg-[#22995B] hover:bg-[#1C824C] text-white rounded text-[12px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs disabled:opacity-60"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{raisingRfc ? 'Raising RFC...' : 'Raise Change Request (RFC)'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* PANEL B: UPDATE RELATED INCIDENTS */}
              <div className="bg-white border border-slate-200 rounded-lg shadow-2xs flex flex-col">
                <div className="px-4 py-3 border-b border-slate-200 bg-[#FAFCFD] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-[#22995B]" />
                    <h3 className="text-[13px] font-bold text-slate-900">
                      Update Related Incidents
                    </h3>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-mono text-[11px] font-bold">
                    {activeProblem.relatedIncidents?.length || 0} Linked
                  </span>
                </div>

                <div className="p-4 space-y-3.5 flex-1">
                  <p className="text-[11px] text-slate-600">
                    Push root cause findings, workarounds, permanent fixes, or resolution status directly to every
                    Incident linked to <strong className="font-mono">{activeProblem.number}</strong>. Note: Resolving
                    or Closing a Problem also updates linked Incidents automatically in the background.
                  </p>

                  {linkedIncidentObjects.length === 0 ? (
                    <div className="p-4 rounded bg-slate-50 border border-dashed border-slate-300 text-center text-[11px] text-slate-500">
                      No matching Incidents are currently linked to {activeProblem.number}. Link incidents in the
                      Problem Form&apos;s Related Records tab or create a Problem from Similar Incidents Detection.
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded overflow-hidden max-h-48 overflow-y-auto">
                      <table className="w-full text-left text-[11px] border-collapse">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                          <tr>
                            <th className="py-1.5 px-3">Incident #</th>
                            <th className="py-1.5 px-3">Short Description</th>
                            <th className="py-1.5 px-3">State</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {linkedIncidentObjects.map(inc => (
                            <tr key={inc.number}>
                              <td className="py-1.5 px-3 font-mono font-bold text-[#137333] whitespace-nowrap">
                                {inc.number}
                              </td>
                              <td className="py-1.5 px-3 text-slate-700 truncate max-w-[220px]">
                                {inc.shortDescription}
                              </td>
                              <td className="py-1.5 px-3 whitespace-nowrap">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                    inc.state === 'Resolved' || inc.state === 'Closed'
                                      ? 'bg-[#E6F4EA] text-[#137333] border-emerald-200'
                                      : 'bg-amber-50 text-amber-800 border-amber-200'
                                  }`}
                                >
                                  {inc.state}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Broadcast Note to Linked Incidents (Optional)
                    </label>
                    <textarea
                      rows={3}
                      value={syncNote}
                      onChange={e => setSyncNote(e.target.value)}
                      placeholder="Add an update message (Root Cause, Workaround, and Permanent Fix from the Problem record are automatically included)..."
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded text-[12px] text-slate-800 focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B]/30"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-[12px] text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={resolveLinked}
                      onChange={e => setResolveLinked(e.target.checked)}
                      className="rounded border-slate-300 text-[#22995B] focus:ring-[#22995B]"
                    />
                    <span>Also mark open linked Incidents as <strong>Resolved</strong></span>
                  </label>

                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      disabled={syncingIncidents || linkedIncidentObjects.length === 0}
                      onClick={handleManualSyncIncidents}
                      className="px-4 py-2 bg-[#22995B] hover:bg-[#1C824C] text-white rounded text-[12px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        {syncingIncidents
                          ? 'Updating Incidents...'
                          : `Update ${linkedIncidentObjects.length} Related Incident(s)`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          VIEW 3: PROBLEM KNOWLEDGE BASE (Req 8)
      ===================================================================== */}
      {view === 'kb' && (
        <div className="p-5 space-y-5 max-w-6xl w-full mx-auto">
          {/* Publish Solution Bar */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
              <div className="flex items-center gap-1.5 text-[12px] font-bold text-slate-800 whitespace-nowrap">
                <Sparkles className="w-4 h-4 text-[#22995B]" />
                <span>Document Problem Solution in KB:</span>
              </div>
              <select
                value={kbPublishPrbNum}
                onChange={e => setKbPublishPrbNum(e.target.value)}
                className="flex-1 max-w-md px-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-800 focus:outline-none focus:border-[#22995B]"
              >
                {problemRecords.length === 0 ? (
                  <option value="">No saved Problem records available</option>
                ) : (
                  problemRecords.map(p => (
                    <option key={p.number} value={p.number}>
                      {p.number} — {p.shortDescription || '(Untitled)'} ({p.state})
                    </option>
                  ))
                )}
              </select>
            </div>
            <button
              type="button"
              disabled={problemRecords.length === 0}
              onClick={handlePublishToKB}
              className="px-3.5 py-1.5 bg-[#22995B] hover:bg-[#1C824C] text-white rounded text-[12px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs disabled:opacity-50"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Publish Solution to Knowledge Base</span>
            </button>
          </div>

          {/* Search & Category Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={kbSearch}
                onChange={e => setKbSearch(e.target.value)}
                placeholder="Search KB articles by number, root cause, workaround, or permanent fix..."
                className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-800 focus:outline-none focus:border-[#22995B]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {kbCategories.map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setKbCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer transition-colors ${
                    kbCategoryFilter === cat
                      ? 'bg-[#E6F4EA] text-[#137333] border-emerald-300'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Articles List */}
          {filteredKbArticles.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-slate-500">
              No Knowledge Base articles match your current filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredKbArticles.map(art => {
                const isExpanded = selectedKbId === art.id || filteredKbArticles.length === 1;
                const matchedPrb = problemRecords.find(
                  p => p.number?.toUpperCase() === art.problemNumber?.toUpperCase()
                );

                return (
                  <div
                    key={art.id}
                    className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden"
                  >
                    <div
                      onClick={() => setSelectedKbId(prev => (prev === art.id ? null : art.id))}
                      className="px-4 py-3 bg-[#FAFCFD] hover:bg-emerald-50/40 cursor-pointer flex flex-wrap items-center justify-between gap-3 transition-colors"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-[#137333] text-[12px]">{art.number}</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              art.status === 'Known Error'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-[#E6F4EA] text-[#137333] border-emerald-200'
                            }`}
                          >
                            {art.status}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-mono font-semibold">
                            {art.problemNumber}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {art.category} / {art.subcategory}
                          </span>
                        </div>
                        <div className="text-[13px] font-bold text-slate-900">{art.title}</div>
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        <span>By {art.author}</span>
                        <span>•</span>
                        <span className="font-mono">{art.updatedAt}</span>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="p-4 border-t border-slate-200 space-y-3 text-[12px]">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-2.5">
                            <div>
                              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                Problem Statement
                              </div>
                              <p className="text-slate-800 mt-0.5">
                                {art.problemStatement || 'Not documented'}
                              </p>
                            </div>
                            <div>
                              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                Root Cause
                              </div>
                              <p className="text-slate-800 mt-0.5">{art.rootCause || 'Not documented'}</p>
                            </div>
                            {art.rootCauseAnalysis && (
                              <div>
                                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                  Root Cause Analysis
                                </div>
                                <p className="text-slate-700 mt-0.5">{art.rootCauseAnalysis}</p>
                              </div>
                            )}
                          </div>

                          <div className="space-y-2.5">
                            <div className="p-3 rounded bg-amber-50/70 border border-amber-200">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                                Documented Workaround
                              </div>
                              <p className="text-slate-800 mt-0.5">
                                {art.workaround || 'No workaround documented'}
                              </p>
                            </div>
                            <div className="p-3 rounded bg-[#E6F4EA]/70 border border-emerald-200">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-[#137333]">
                                Permanent Fix / Solution
                              </div>
                              <p className="text-slate-800 mt-0.5">
                                {art.permanentFix || art.resolutionNotes || 'Permanent fix pending'}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                          <div>
                            {matchedPrb && (
                              <button
                                type="button"
                                onClick={() => onOpenProblem(matchedPrb)}
                                className="px-2.5 py-1 bg-white hover:bg-[#E6F4EA] text-[#137333] border border-emerald-200 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>View Source {matchedPrb.number}</span>
                              </button>
                            )}
                          </div>
                          {art.id !== 'kb-seed-001' && (
                            <button
                              type="button"
                              onClick={() => handleDeleteKBArticle(art.id, art.number)}
                              className="px-2.5 py-1 text-red-600 hover:bg-red-50 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove Article</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          VIEW 4: PROBLEM ANALYSIS REPORTS (Req 10)
      ===================================================================== */}
      {view === 'reports' && (
        <div className="p-5 space-y-5 max-w-6xl w-full mx-auto">
          {/* Filter & Admin Export Toolbar */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={reportStateFilter}
                onChange={e => setReportStateFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-800 focus:outline-none focus:border-[#22995B]"
              >
                <option value="All">All States</option>
                <option value="Open">Open</option>
                <option value="In Progress">In Progress</option>
                <option value="On Hold">On Hold</option>
                <option value="Resolved">Resolved</option>
                <option value="Closed">Closed</option>
              </select>

              <select
                value={reportPriorityFilter}
                onChange={e => setReportPriorityFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-800 focus:outline-none focus:border-[#22995B]"
              >
                <option value="All">All Priorities</option>
                <option value="1 - Critical">1 - Critical</option>
                <option value="2 - High">2 - High</option>
                <option value="3 - Moderate">3 - Moderate</option>
                <option value="4 - Low">4 - Low</option>
              </select>

              <select
                value={reportCategoryFilter}
                onChange={e => setReportCategoryFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-slate-300 rounded text-[12px] text-slate-800 focus:outline-none focus:border-[#22995B]"
              >
                {reportCategories.map(cat => (
                  <option key={cat} value={cat}>
                    {cat === 'All' ? 'All Categories' : cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  exportProblemReportCSV(filteredReportProblems);
                  notify('Exported Problem Analysis Report as CSV.');
                }}
                className="px-3 py-1.5 bg-[#22995B] hover:bg-[#1C824C] text-white rounded text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  exportProblemReportText(
                    filteredReportProblems,
                    reportSummary,
                    user?.name || 'IT Administrator'
                  );
                  notify('Downloaded formatted Problem Analysis Report (.txt).');
                }}
                className="px-3 py-1.5 bg-[#E6F4EA] hover:bg-emerald-100 text-[#137333] border border-emerald-300 rounded text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Download Report (.txt)</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
            </div>
          </div>

          {/* KPI Metric Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-2xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Total Problems
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1">{reportSummary.totalProblems}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {reportSummary.openCount + reportSummary.inProgressCount + reportSummary.onHoldCount} Active •{' '}
                {reportSummary.resolvedCount + reportSummary.closedCount} Resolved/Closed
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-2xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                RCA & Permanent Fix
              </div>
              <div className="text-2xl font-bold text-[#137333] mt-1">
                {reportSummary.rcaCompletedCount} / {reportSummary.totalProblems}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {reportSummary.permanentFixCount} permanent fixes documented
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-2xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Impacted Incidents & RFCs
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                {reportSummary.linkedIncidentsTotal}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {reportSummary.changeRequestsRaisedCount} Change Requests raised
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-2xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Knowledge Base & MTTR
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                {reportSummary.kbArticlesCount} KB
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Avg Resolution:{' '}
                {reportSummary.avgResolutionHours !== null
                  ? `${reportSummary.avgResolutionHours} hrs`
                  : 'Pending'}
              </div>
            </div>
          </div>

          {/* Breakdown Bars */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { title: 'Problems by State', data: reportSummary.byState },
              { title: 'Problems by Priority', data: reportSummary.byPriority },
              { title: 'Approval Status Breakdown', data: reportSummary.byApprovalStatus }
            ].map(section => {
              const entries = Object.entries(section.data) as Array<[string, number]>;
              const maxVal = Math.max(1, ...entries.map(([, v]) => Number(v) || 0));
              return (
                <div
                  key={section.title}
                  className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs space-y-2.5"
                >
                  <div className="text-[12px] font-bold text-slate-800 border-b border-slate-100 pb-2">
                    {section.title}
                  </div>
                  {entries.length === 0 ? (
                    <div className="text-[11px] text-slate-400 py-2">No data</div>
                  ) : (
                    entries.map(([label, count]) => (
                      <div key={label} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-700 font-medium">{label}</span>
                          <span className="font-mono font-bold text-slate-900">{count}</span>
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#22995B] rounded-full transition-all"
                            style={{ width: `${Math.round((count / maxVal) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              );
            })}
          </div>

          {/* Detailed Problem Analysis Table */}
          <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
            <div className="px-4 py-3 bg-[#FAFCFD] border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-[13px] font-bold text-slate-900">
                Detailed Problem Analysis Matrix ({filteredReportProblems.length})
              </h3>
              <span className="text-[11px] text-slate-500">Click any row to open in Problem Form</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                    <th className="py-2.5 px-4">Number</th>
                    <th className="py-2.5 px-4">Short Description</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">State</th>
                    <th className="py-2.5 px-4">RCA</th>
                    <th className="py-2.5 px-4">Incidents</th>
                    <th className="py-2.5 px-4">RFC</th>
                    <th className="py-2.5 px-4">Approval</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredReportProblems.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        No Problem records match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredReportProblems.map(prb => {
                      const hasRca = Boolean(prb.rootCause?.trim() || prb.rootCauseAnalysis?.trim());
                      return (
                        <tr
                          key={prb.id || prb.number}
                          onClick={() => onOpenProblem(prb)}
                          className="hover:bg-emerald-50/40 cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-4 font-mono font-bold text-[#137333] whitespace-nowrap">
                            {prb.number}
                          </td>
                          <td className="py-2.5 px-4 text-slate-800 max-w-xs truncate">
                            {prb.shortDescription}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                            {prb.problemCategory || 'Email'}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold">
                              {prb.state}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            {hasRca ? (
                              <span className="text-[#137333] font-semibold text-[11px] flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Documented
                              </span>
                            ) : (
                              <span className="text-amber-700 font-medium text-[11px] flex items-center gap-1">
                                <AlertTriangle className="w-3.5 h-3.5" /> Pending
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                            {prb.relatedIncidents?.length || 0}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                            {prb.relatedChangeNumber || '—'}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                prb.approvalStatus === 'Approved'
                                  ? 'bg-[#E6F4EA] text-[#137333] border-emerald-200'
                                  : prb.approvalStatus === 'Rejected'
                                  ? 'bg-red-50 text-red-700 border-red-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {prb.approvalStatus || 'Requested'}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
