import { ServiceNowIncident, ActivityItem, getTicketModuleCategory } from '../types';
import { saveTicketToIDB, getNextSequentialNumberSync } from './idbDatabase';

export interface IncidentCluster {
  id: string;
  title: string;
  category: string;
  subcategory: string;
  sharedKeywords: string[];
  similarityScore: number; // 0-100
  incidents: ServiceNowIncident[];
  linkedProblemNumber?: string;
}

export interface ProblemKBArticle {
  id: string;
  number: string;
  problemNumber: string;
  title: string;
  category: string;
  subcategory: string;
  problemStatement: string;
  rootCause: string;
  rootCauseAnalysis: string;
  workaround: string;
  permanentFix: string;
  resolutionNotes: string;
  status: 'Published' | 'Known Error';
  author: string;
  publishedAt: string;
  updatedAt: string;
}

export interface ProblemAnalysisSummary {
  totalProblems: number;
  openCount: number;
  inProgressCount: number;
  onHoldCount: number;
  resolvedCount: number;
  closedCount: number;
  rcaCompletedCount: number;
  permanentFixCount: number;
  knownErrorsCount: number;
  kbArticlesCount: number;
  linkedIncidentsTotal: number;
  changeRequestsRaisedCount: number;
  similarClustersCount: number;
  avgResolutionHours: number | null;
  byState: Record<string, number>;
  byPriority: Record<string, number>;
  byCategory: Record<string, number>;
  byApprovalStatus: Record<string, number>;
}

const KB_STORAGE_KEY = 'sn_problem_kb_articles_v1';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were',
  'have', 'has', 'had', 'not', 'but', 'into', 'onto', 'upon', 'about', 'after',
  'before', 'when', 'where', 'while', 'which', 'their', 'there', 'they', 'them',
  'some', 'many', 'more', 'most', 'very', 'just', 'also', 'unable', 'issue',
  'issues', 'problem', 'problems', 'incident', 'user', 'users', 'staff', 'member',
  'members', 'multiple', 'several', 'reporting', 'report', 'getting', 'seeing',
  'working', 'work', 'help', 'please', 'need', 'ticket', 'none', 'during', 'since'
]);

const formatNow = (date: Date = new Date()): string => {
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

const tokenize = (text: string): string[] => {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s/-]/g, ' ')
    .split(/[\s/-]+/)
    .map(t => t.trim())
    .filter(t => t.length >= 3 && !STOP_WORDS.has(t));
};

/**
 * Requirement 2: System identifies incidents with similar descriptions.
 * Groups IT incidents with overlapping description/shortDescription terms and categories
 * into recurring clusters so Admins can create Problem records from them.
 */
export function detectSimilarIncidentClusters(allTickets: ServiceNowIncident[]): IncidentCluster[] {
  const incidents = allTickets.filter(t => getTicketModuleCategory(t) === 'Incident');
  const problems = allTickets.filter(t => getTicketModuleCategory(t) === 'Problem Management');

  if (incidents.length < 2) return [];

  const tokenSets = incidents.map(inc => {
    const combined = `${inc.shortDescription || ''} ${inc.description || ''} ${inc.subcategory && inc.subcategory !== '-- None --' ? inc.subcategory : ''} ${inc.cmdbCi || ''}`;
    return new Set(tokenize(combined));
  });

  // Union-Find clustering for incidents sharing meaningful textual similarity
  const parent = incidents.map((_, idx) => idx);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const pairScores = new Map<string, number>();

  for (let i = 0; i < incidents.length; i++) {
    for (let j = i + 1; j < incidents.length; j++) {
      const setA = tokenSets[i];
      const setB = tokenSets[j];
      if (setA.size === 0 || setB.size === 0) continue;

      let intersection = 0;
      setA.forEach(tok => {
        if (setB.has(tok)) intersection++;
      });

      const unionSize = new Set([...setA, ...setB]).size;
      const jaccard = unionSize > 0 ? intersection / unionSize : 0;

      const sameSubcat =
        Boolean(incidents[i].subcategory) &&
        incidents[i].subcategory !== '-- None --' &&
        incidents[i].subcategory?.toLowerCase() === incidents[j].subcategory?.toLowerCase();

      const score = Math.min(1, jaccard + (sameSubcat && intersection >= 1 ? 0.15 : 0));

      if (intersection >= 2 || score >= 0.25) {
        union(i, j);
        pairScores.set(`${i}-${j}`, score);
      }
    }
  }

  const groupMap = new Map<number, number[]>();
  incidents.forEach((_, idx) => {
    const root = find(idx);
    const arr = groupMap.get(root) || [];
    arr.push(idx);
    groupMap.set(root, arr);
  });

  const clusters: IncidentCluster[] = [];

  groupMap.forEach((indices, rootIdx) => {
    if (indices.length < 2) return;

    const clusterIncidents = indices.map(i => incidents[i]);

    // Frequency of keywords across incidents in this cluster
    const keywordFreq = new Map<string, number>();
    indices.forEach(idx => {
      tokenSets[idx].forEach(tok => {
        keywordFreq.set(tok, (keywordFreq.get(tok) || 0) + 1);
      });
    });

    const sharedKeywords = Array.from(keywordFreq.entries())
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([word]) => word);

    // Average pairwise similarity within cluster
    let totalScore = 0;
    let pairs = 0;
    for (let a = 0; a < indices.length; a++) {
      for (let b = a + 1; b < indices.length; b++) {
        const key1 = `${Math.min(indices[a], indices[b])}-${Math.max(indices[a], indices[b])}`;
        const s = pairScores.get(key1);
        if (s !== undefined) {
          totalScore += s;
          pairs++;
        }
      }
    }
    const avgScore = pairs > 0 ? Math.round((totalScore / pairs) * 100) : 55;
    const clampedScore = Math.max(35, Math.min(99, avgScore));

    // Check if an existing Problem already links any incident in this cluster
    const clusterNums = new Set(clusterIncidents.map(i => (i.number || '').toUpperCase()));
    const matchedProblem = problems.find(prb =>
      Array.isArray(prb.relatedIncidents) &&
      prb.relatedIncidents.some(num => clusterNums.has(String(num).toUpperCase()))
    );

    const primary = clusterIncidents[0];
    const inferredCategory = primary.subcategory && primary.subcategory !== '-- None --'
      ? primary.subcategory
      : 'Infrastructure';

    const titleKeywords = sharedKeywords.slice(0, 3).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' / ');
    const title = titleKeywords
      ? `Recurring ${titleKeywords} Incident Pattern`
      : primary.shortDescription || `Similar ${inferredCategory} Incidents`;

    clusters.push({
      id: `cluster-${rootIdx}-${clusterIncidents.map(i => i.number).join('-')}`,
      title,
      category: inferredCategory,
      subcategory: primary.subcategory && primary.subcategory !== '-- None --' ? primary.subcategory : 'Application',
      sharedKeywords,
      similarityScore: clampedScore,
      incidents: clusterIncidents,
      linkedProblemNumber: matchedProblem?.number
    });
  });

  return clusters.sort((a, b) => b.incidents.length - a.incidents.length || b.similarityScore - a.similarityScore);
}

/**
 * Requirement 8: Persistent Problem Knowledge Base store.
 */
const DEFAULT_SEED_KB: ProblemKBArticle[] = [
  {
    id: 'kb-seed-001',
    number: 'KB0020101',
    problemNumber: 'PRB-BASELINE',
    title: 'Exchange Online / Outlook Intermittent Sync Disruption — OWA Workaround & Connectivity Fix',
    category: 'Email',
    subcategory: 'Outlook',
    problemStatement: 'Recurring Outlook desktop synchronization delays affecting multiple enterprise users.',
    rootCause: 'Transient Exchange Online hybrid connector throttling and cached autodiscover token mismatch.',
    rootCauseAnalysis: 'Mail flow telemetry and service health diagnostics identified intermittent TLS handshake drops on the hybrid mail connector.',
    workaround: 'Use Outlook Web Access (OWA) to send and receive emails while desktop sync reconnects, or restart Outlook in cached mode.',
    permanentFix: 'Rebalanced hybrid connector pools with Microsoft support and applied updated autodiscover token lifetime policy.',
    resolutionNotes: 'Verified clean mail sync across all affected mailboxes for 48 consecutive hours.',
    status: 'Known Error',
    author: 'Sarah Jenkins',
    publishedAt: '2026-11-20 15:00:00',
    updatedAt: '2026-11-20 15:00:00'
  }
];

export function getProblemKBArticles(): ProblemKBArticle[] {
  if (typeof window === 'undefined') return DEFAULT_SEED_KB;
  try {
    const raw = localStorage.getItem(KB_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(KB_STORAGE_KEY, JSON.stringify(DEFAULT_SEED_KB));
      return DEFAULT_SEED_KB;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_SEED_KB;
  } catch {
    return DEFAULT_SEED_KB;
  }
}

export function saveProblemKBArticle(article: ProblemKBArticle): ProblemKBArticle[] {
  const current = getProblemKBArticles();
  const exists = current.some(
    a => a.id === article.id || (article.problemNumber && a.problemNumber === article.problemNumber && article.problemNumber !== 'PRB-BASELINE')
  );
  const next = exists
    ? current.map(a =>
        a.id === article.id || (article.problemNumber && a.problemNumber === article.problemNumber && article.problemNumber !== 'PRB-BASELINE')
          ? article
          : a
      )
    : [article, ...current];
  try {
    localStorage.setItem(KB_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function deleteProblemKBArticle(id: string): ProblemKBArticle[] {
  const next = getProblemKBArticles().filter(a => a.id !== id);
  try {
    localStorage.setItem(KB_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function getNextKBNumber(existing: ProblemKBArticle[]): string {
  let maxSeq = 20101;
  existing.forEach(a => {
    const match = (a.number || '').match(/\d+/);
    if (match) {
      const n = parseInt(match[0], 10);
      if (!isNaN(n) && n > maxSeq) maxSeq = n;
    }
  });
  return `KB${String(maxSeq + 1).padStart(7, '0')}`;
}

export function publishProblemToKB(
  problem: ServiceNowIncident,
  authorName: string
): { article: ProblemKBArticle; allArticles: ProblemKBArticle[]; isUpdate: boolean } {
  const existing = getProblemKBArticles();
  const prevMatch = existing.find(
    a => a.problemNumber && a.problemNumber.toUpperCase() === (problem.number || '').toUpperCase()
  );
  const nowStr = formatNow();

  const article: ProblemKBArticle = {
    id: prevMatch?.id || `kb-${(problem.number || Date.now()).toString().toLowerCase()}`,
    number: prevMatch?.number || getNextKBNumber(existing),
    problemNumber: problem.number,
    title: problem.shortDescription || problem.problemStatement || `Solution for ${problem.number}`,
    category: problem.problemCategory || 'Infrastructure',
    subcategory: problem.subcategory && problem.subcategory !== '-- None --' ? problem.subcategory : 'General',
    problemStatement: problem.problemStatement || problem.shortDescription || '',
    rootCause: problem.rootCause || problem.rcaSummary || '',
    rootCauseAnalysis: problem.rootCauseAnalysis || '',
    workaround: problem.workaround || '',
    permanentFix: problem.permanentFix || '',
    resolutionNotes: problem.resolutionNotes || '',
    status: problem.knownError ? 'Known Error' : 'Published',
    author: authorName || problem.resolvedBy || problem.assignedTo || 'Problem Management',
    publishedAt: prevMatch?.publishedAt || nowStr,
    updatedAt: nowStr
  };

  const allArticles = saveProblemKBArticle(article);
  return { article, allArticles, isUpdate: Boolean(prevMatch) };
}

/**
 * Requirement 9: Propagate Problem updates/workarounds/resolution to all linked Incidents.
 */
export async function syncProblemToRelatedIncidents(params: {
  problem: ServiceNowIncident;
  allTickets: ServiceNowIncident[];
  actorName: string;
  customNote?: string;
  resolveLinkedIncidents?: boolean;
}): Promise<{ updatedCount: number; updatedIncidents: ServiceNowIncident[] }> {
  const { problem, allTickets, actorName, customNote, resolveLinkedIncidents = false } = params;
  const linkedNums = Array.isArray(problem.relatedIncidents) ? problem.relatedIncidents : [];
  if (linkedNums.length === 0) return { updatedCount: 0, updatedIncidents: [] };

  const linkedSet = new Set(linkedNums.map(n => String(n).trim().toUpperCase()));
  const matchingIncidents = allTickets.filter(
    t => getTicketModuleCategory(t) === 'Incident' && linkedSet.has(String(t.number || '').trim().toUpperCase())
  );

  if (matchingIncidents.length === 0) return { updatedCount: 0, updatedIncidents: [] };

  const nowStr = formatNow();
  const summaryLines: string[] = [];
  if (customNote?.trim()) summaryLines.push(customNote.trim());
  if (problem.rootCause?.trim()) summaryLines.push(`Root Cause: ${problem.rootCause.trim()}`);
  if (problem.workaround?.trim()) summaryLines.push(`Workaround: ${problem.workaround.trim()}`);
  if (problem.permanentFix?.trim()) summaryLines.push(`Permanent Fix: ${problem.permanentFix.trim()}`);
  if (problem.resolutionNotes?.trim()) summaryLines.push(`Resolution Notes: ${problem.resolutionNotes.trim()}`);

  const noteBody =
    summaryLines.length > 0
      ? summaryLines.join('\n')
      : `Synchronized from Problem ${problem.number} (State: ${problem.state}).`;

  const updatedIncidents: ServiceNowIncident[] = [];

  for (const inc of matchingIncidents) {
    const shouldResolve = resolveLinkedIncidents && inc.state !== 'Closed' && inc.state !== 'Resolved';
    const activityEntry: ActivityItem = {
      id: `act-prb-sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowStr,
      user: actorName || 'Problem Management',
      actionSummary: shouldResolve
        ? `Resolved via linked Problem ${problem.number}`
        : `Updated from linked Problem ${problem.number} (${problem.state})`,
      workNotes: noteBody
    };

    const updatedInc: ServiceNowIncident = {
      ...inc,
      state: shouldResolve ? 'Resolved' : inc.state,
      resolvedAt: shouldResolve ? nowStr : inc.resolvedAt,
      resolvedBy: shouldResolve ? (actorName || 'Problem Management') : inc.resolvedBy,
      resolutionCode: shouldResolve ? (inc.resolutionCode || 'Solved (Permanently)') : inc.resolutionCode,
      resolutionNotes: shouldResolve
        ? `Resolved via Problem ${problem.number}. ${problem.permanentFix || problem.resolutionNotes || noteBody}`
        : inc.resolutionNotes,
      workNotes: noteBody,
      activityHistory: [activityEntry, ...(inc.activityHistory || [])],
      updatedAt: nowStr
    };

    try {
      await saveTicketToIDB(updatedInc);
    } catch {}
    updatedIncidents.push(updatedInc);
  }

  return { updatedCount: updatedIncidents.length, updatedIncidents };
}

/**
 * Requirement 7: Raise a Change Request (RFC) directly from a Problem record when needed.
 */
export async function createChangeRequestFromProblem(params: {
  problem: ServiceNowIncident;
  allTickets: ServiceNowIncident[];
  actorName: string;
  actorEmployeeId?: string;
  changeType: string;
  riskLevel: string;
  implementationPlan: string;
}): Promise<{ changeTicket: ServiceNowIncident; updatedProblem: ServiceNowIncident }> {
  const { problem, allTickets, actorName, actorEmployeeId, changeType, riskLevel, implementationPlan } = params;
  const nowStr = formatNow();
  const nextChgNum = getNextSequentialNumberSync('CHG', allTickets);

  const changeTicket: ServiceNowIncident = {
    id: `chg-${nextChgNum.toLowerCase()}`,
    number: nextChgNum,
    caller: actorName || 'Jashmi KS',
    callerEmployeeId: actorEmployeeId || 'EMP-668',
    location: problem.location || 'Grand Rapids HQ',
    category: 'Change Management',
    subcategory: changeType,
    cmdbCi: problem.cmdbCi || problem.subcategory || 'Enterprise Infrastructure',
    impact: problem.impact || '2 - Medium',
    urgency: problem.urgency || '2 - Medium',
    priority: problem.priority || '2 - High',
    shortDescription: `RFC for ${problem.number}: ${problem.shortDescription || problem.problemStatement || 'Permanent Fix Implementation'}`,
    description: [
      `Raised from Problem Record: ${problem.number}`,
      problem.rootCause ? `Root Cause: ${problem.rootCause}` : '',
      problem.permanentFix ? `Permanent Fix: ${problem.permanentFix}` : '',
      implementationPlan ? `Implementation Plan: ${implementationPlan}` : ''
    ]
      .filter(Boolean)
      .join('\n'),
    openedAt: nowStr,
    openedBy: actorName || 'Jashmi KS',
    contactType: 'Problem Management',
    state: 'Open',
    assignmentGroup: problem.assignmentGroup || 'Change Advisory Board',
    assignedTo: problem.assignedTo || actorName || 'Unassigned',
    watchList: [],
    workNotesList: [],
    additionalComments: '',
    workNotes: `Linked Problem: ${problem.number} | Change Type: ${changeType} | Risk: ${riskLevel}`,
    changeType,
    riskLevel,
    activityHistory: [
      {
        id: `act-chg-${Date.now()}`,
        timestamp: nowStr,
        user: actorName || 'Jashmi KS',
        actionSummary: `Raised Change Request ${nextChgNum} from Problem ${problem.number}`,
        workNotes: implementationPlan || problem.permanentFix || undefined
      }
    ],
    createdAt: nowStr,
    updatedAt: nowStr
  };

  await saveTicketToIDB(changeTicket);

  const updatedProblem: ServiceNowIncident = {
    ...problem,
    relatedChangeNumber: nextChgNum,
    activityHistory: [
      {
        id: `act-prb-chg-${Date.now()}`,
        timestamp: nowStr,
        user: actorName || 'Jashmi KS',
        actionSummary: `Raised and linked Change Request ${nextChgNum} (${changeType}, ${riskLevel})`,
        workNotes: implementationPlan || undefined
      },
      ...(problem.activityHistory || [])
    ],
    updatedAt: nowStr
  };

  await saveTicketToIDB(updatedProblem);
  return { changeTicket, updatedProblem };
}

/**
 * Requirement 10: Admin Problem Analysis Reports computation & exports.
 */
export function buildProblemAnalysisReport(
  problems: ServiceNowIncident[],
  kbArticles: ProblemKBArticle[],
  clusters: IncidentCluster[]
): ProblemAnalysisSummary {
  const byState: Record<string, number> = {};
  const byPriority: Record<string, number> = {};
  const byCategory: Record<string, number> = {};
  const byApprovalStatus: Record<string, number> = {
    Requested: 0,
    Approved: 0,
    Rejected: 0
  };

  let openCount = 0;
  let inProgressCount = 0;
  let onHoldCount = 0;
  let resolvedCount = 0;
  let closedCount = 0;
  let rcaCompletedCount = 0;
  let permanentFixCount = 0;
  let knownErrorsCount = 0;
  let linkedIncidentsTotal = 0;
  let changeRequestsRaisedCount = 0;
  let resolutionHoursSum = 0;
  let resolutionHoursSamples = 0;

  for (const p of problems) {
    const st = p.state || 'In Progress';
    byState[st] = (byState[st] || 0) + 1;
    if (st === 'Resolved') resolvedCount++;
    else if (st === 'Closed') closedCount++;
    else if (st === 'On Hold') onHoldCount++;
    else if (st === 'In Progress') inProgressCount++;
    else openCount++;

    const pri = p.priority || '2 - High';
    byPriority[pri] = (byPriority[pri] || 0) + 1;

    const cat = p.problemCategory || 'Email';
    byCategory[cat] = (byCategory[cat] || 0) + 1;

    const app = p.approvalStatus || 'Requested';
    byApprovalStatus[app] = (byApprovalStatus[app] || 0) + 1;

    if ((p.rootCause && p.rootCause.trim()) || (p.rootCauseAnalysis && p.rootCauseAnalysis.trim())) {
      rcaCompletedCount++;
    }
    if (p.permanentFix && p.permanentFix.trim()) {
      permanentFixCount++;
    }
    if (p.knownError) {
      knownErrorsCount++;
    }
    if (Array.isArray(p.relatedIncidents)) {
      linkedIncidentsTotal += p.relatedIncidents.length;
    }
    if (p.relatedChangeNumber && p.relatedChangeNumber.trim()) {
      changeRequestsRaisedCount++;
    }

    if (p.openedAt && (p.resolvedAt || p.closedAt)) {
      const start = new Date(p.openedAt.replace(' ', 'T')).getTime();
      const end = new Date((p.resolvedAt || p.closedAt || '').replace(' ', 'T')).getTime();
      if (!isNaN(start) && !isNaN(end) && end >= start) {
        resolutionHoursSum += (end - start) / (1000 * 60 * 60);
        resolutionHoursSamples++;
      }
    }
  }

  return {
    totalProblems: problems.length,
    openCount,
    inProgressCount,
    onHoldCount,
    resolvedCount,
    closedCount,
    rcaCompletedCount,
    permanentFixCount,
    knownErrorsCount,
    kbArticlesCount: kbArticles.length,
    linkedIncidentsTotal,
    changeRequestsRaisedCount,
    similarClustersCount: clusters.length,
    avgResolutionHours: resolutionHoursSamples > 0 ? Number((resolutionHoursSum / resolutionHoursSamples).toFixed(1)) : null,
    byState,
    byPriority,
    byCategory,
    byApprovalStatus
  };
}

export function exportProblemReportCSV(problems: ServiceNowIncident[]): void {
  const headers = [
    'Number',
    'Short Description',
    'Category',
    'Subcategory',
    'State',
    'Priority',
    'Assigned To',
    'Assignment Group',
    'Root Cause',
    'Workaround',
    'Permanent Fix',
    'Related Incidents',
    'Related RFC',
    'Approval Status',
    'Approver',
    'Known Error',
    'Opened',
    'Resolved',
    'Closed'
  ];

  const escapeCsv = (val: any) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = problems.map(p =>
    [
      p.number,
      p.shortDescription,
      p.problemCategory || 'Email',
      p.subcategory || '',
      p.state || '',
      p.priority || '',
      p.assignedTo || '',
      p.assignmentGroup || '',
      p.rootCause || '',
      p.workaround || '',
      p.permanentFix || '',
      Array.isArray(p.relatedIncidents) ? p.relatedIncidents.join('; ') : '',
      p.relatedChangeNumber || '',
      p.approvalStatus || 'Requested',
      p.approver || '',
      p.knownError ? 'Yes' : 'No',
      p.openedAt || '',
      p.resolvedAt || '',
      p.closedAt || ''
    ]
      .map(escapeCsv)
      .join(',')
  );

  const csvContent = [headers.map(escapeCsv).join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Problem_Analysis_Report_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportProblemReportText(
  problems: ServiceNowIncident[],
  summary: ProblemAnalysisSummary,
  generatedBy: string
): void {
  const lines: string[] = [
    '====================================================================',
    'SERVICENOW ITSM — PROBLEM MANAGEMENT ANALYSIS REPORT',
    '====================================================================',
    `Generated At : ${formatNow()}`,
    `Generated By : ${generatedBy}`,
    '',
    '1. EXECUTIVE SUMMARY',
    '--------------------------------------------------------------------',
    `Total Problem Records        : ${summary.totalProblems}`,
    `Active (Open/In Progress/Hold): ${summary.openCount + summary.inProgressCount + summary.onHoldCount}`,
    `Resolved / Closed            : ${summary.resolvedCount + summary.closedCount}`,
    `RCA Documented               : ${summary.rcaCompletedCount} / ${summary.totalProblems}`,
    `Permanent Fix Identified     : ${summary.permanentFixCount} / ${summary.totalProblems}`,
    `Known Errors Marked          : ${summary.knownErrorsCount}`,
    `Knowledge Base Articles      : ${summary.kbArticlesCount}`,
    `Linked Incidents Impacted    : ${summary.linkedIncidentsTotal}`,
    `Change Requests (RFC) Raised : ${summary.changeRequestsRaisedCount}`,
    `Detected Incident Clusters   : ${summary.similarClustersCount}`,
    `Avg Resolution Time (Hours)  : ${summary.avgResolutionHours !== null ? `${summary.avgResolutionHours} hrs` : 'N/A'}`,
    '',
    '2. BREAKDOWN BY APPROVAL STATUS',
    '--------------------------------------------------------------------',
    ...Object.entries(summary.byApprovalStatus).map(([k, v]) => `  - ${k}: ${v}`),
    '',
    '3. BREAKDOWN BY PRIORITY',
    '--------------------------------------------------------------------',
    ...Object.entries(summary.byPriority).map(([k, v]) => `  - ${k}: ${v}`),
    '',
    '4. DETAILED PROBLEM RECORDS',
    '--------------------------------------------------------------------'
  ];

  if (problems.length === 0) {
    lines.push('No problem records matched the selected report filters.');
  } else {
    problems.forEach(p => {
      lines.push(`[${p.number}] ${p.shortDescription || '(Untitled Problem)'}`);
      lines.push(`  State: ${p.state} | Priority: ${p.priority} | Category: ${p.problemCategory || 'Email'} / ${p.subcategory || ''}`);
      lines.push(`  Assigned To: ${p.assignedTo || 'Unassigned'} | Approval: ${p.approvalStatus || 'Requested'} (${p.approver || 'N/A'})`);
      lines.push(`  Root Cause: ${p.rootCause || 'Pending investigation'}`);
      lines.push(`  Workaround: ${p.workaround || 'N/A'}`);
      lines.push(`  Permanent Fix: ${p.permanentFix || 'N/A'}`);
      lines.push(`  Linked Incidents: ${(p.relatedIncidents || []).join(', ') || 'None'} | Related RFC: ${p.relatedChangeNumber || 'None'}`);
      lines.push('');
    });
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Problem_Analysis_Report_${new Date().toISOString().slice(0, 10)}.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
