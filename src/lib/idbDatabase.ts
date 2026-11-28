// IndexedDB Local Database Layer for ServiceNow ITSM Application

export interface AccountRecord {
  id: string;
  accountType: 'employee' | 'user';
  fullName: string;
  employeeId?: string; // e.g. "EMP-9021"
  username?: string;   // e.g. "e.vance"
  phoneNumber: string;
  email: string;
  passwordHash: string;
  role: 'IT Administrator' | 'Service Desk Agent' | 'Enterprise Employee';
  department: string;
  createdAt: string;
  updatedAt: string;
}

export interface SessionRecord {
  id: string; // 'active_session'
  userId: string;
  rememberMe: boolean;
  createdAt: string;
  updatedAt: string;
}

const DB_NAME = 'ServiceNow_LocalDB';
const DB_VERSION = 1;
const ACCOUNTS_STORE = 'accounts';
const SESSIONS_STORE = 'sessions';
const TICKETS_STORE = 'tickets';

// Web Crypto SHA-256 password hashing
export async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password + '_servicenow_idb_salt_2026');
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// Open IndexedDB connection
export function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('IndexedDB is not supported in this browser environment.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
      const db = (event.target as IDBOpenDBRequest).result;

      // Accounts store
      if (!db.objectStoreNames.contains(ACCOUNTS_STORE)) {
        const accountsStore = db.createObjectStore(ACCOUNTS_STORE, { keyPath: 'id' });
        accountsStore.createIndex('email', 'email', { unique: true });
        accountsStore.createIndex('username', 'username', { unique: false });
        accountsStore.createIndex('employeeId', 'employeeId', { unique: false });
      }

      // Sessions store
      if (!db.objectStoreNames.contains(SESSIONS_STORE)) {
        db.createObjectStore(SESSIONS_STORE, { keyPath: 'id' });
      }

      // Tickets store
      if (!db.objectStoreNames.contains(TICKETS_STORE)) {
        db.createObjectStore(TICKETS_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error || new Error('Failed to open IndexedDB.'));
    };
  });
}

// Default baseline seed accounts to guarantee in IndexedDB (including EMP-668 credentials)
export const BASELINE_SEED_ACCOUNTS = [
  {
    id: 'emp-668',
    accountType: 'employee' as const,
    fullName: 'Jashmi KS',
    employeeId: 'EMP-668',
    username: 'jashmi',
    phoneNumber: '+1 555-0668',
    email: 'jashmiks29@gmail.com',
    defaultPassword: 'Jashmi@29',
    role: 'IT Administrator' as const,
    department: 'IT Service Management & Operations'
  },
  {
    id: 'emp-9021',
    accountType: 'employee' as const,
    fullName: 'Sarah Connor',
    employeeId: 'EMP-9021',
    username: 's.connor',
    phoneNumber: '+1 555-0199',
    email: 's.connor@servicenow.com',
    defaultPassword: 'Password@123',
    role: 'IT Administrator' as const,
    department: 'Cloud Infrastructure & Security'
  },
  {
    id: 'usr-1001',
    accountType: 'user' as const,
    fullName: 'Eli Vance',
    username: 'e.vance',
    phoneNumber: '+1 555-0188',
    email: 'e.vance@example.com',
    defaultPassword: 'Password@123',
    role: 'Enterprise Employee' as const,
    department: 'Global Operations'
  }
];

let isSeedingAccounts = false;

// Ensure default accounts exist and credentials match in IndexedDB
export async function ensureSeedAccountsInIDB(): Promise<void> {
  if (isSeedingAccounts) return;
  isSeedingAccounts = true;
  try {
    const db = await openDB();
    const existingAccounts: AccountRecord[] = await new Promise((resolve, reject) => {
      const transaction = db.transaction(ACCOUNTS_STORE, 'readonly');
      const store = transaction.objectStore(ACCOUNTS_STORE);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });

    const existingMap = new Map<string, AccountRecord>();
    for (const acc of existingAccounts) {
      if (acc.id) existingMap.set(acc.id, acc);
      if (acc.employeeId) existingMap.set(acc.employeeId.toUpperCase().replace(/\s+/g, ''), acc);
      if (acc.email) existingMap.set(acc.email.toLowerCase(), acc);
      if (acc.username) existingMap.set(acc.username.toLowerCase(), acc);
    }

    const now = new Date().toISOString();

    for (const seed of BASELINE_SEED_ACCOUNTS) {
      const existing = existingMap.get(seed.id) || 
        (seed.employeeId ? existingMap.get(seed.employeeId.toUpperCase().replace(/\s+/g, '')) : undefined) ||
        existingMap.get(seed.email.toLowerCase());

      const targetHash = await hashPassword(seed.defaultPassword);

      if (!existing) {
        const newRecord: AccountRecord = {
          id: seed.id,
          accountType: seed.accountType,
          fullName: seed.fullName,
          employeeId: seed.employeeId,
          username: seed.username,
          phoneNumber: seed.phoneNumber,
          email: seed.email,
          passwordHash: targetHash,
          role: seed.role,
          department: seed.department,
          createdAt: now,
          updatedAt: now
        };
        await saveAccount(newRecord);
      } else if (seed.id === 'emp-668' && existing.passwordHash !== targetHash) {
        // Ensure EMP-668 password matches Jashmi@29
        existing.passwordHash = targetHash;
        existing.updatedAt = now;
        await saveAccount(existing);
      }
    }
  } catch (err) {
    console.warn('Error ensuring seed accounts in IndexedDB:', err);
  } finally {
    isSeedingAccounts = false;
  }
}

// Get account by ID
export async function getAccountById(id: string): Promise<AccountRecord | null> {
  await ensureSeedAccountsInIDB();
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(ACCOUNTS_STORE, 'readonly');
    const store = transaction.objectStore(ACCOUNTS_STORE);
    const request = store.get(id);

    request.onsuccess = () => {
      resolve(request.result || null);
    };
    request.onerror = () => {
      reject(request.error);
    };
  });
}

// Get all accounts from IndexedDB
export async function getAllAccounts(): Promise<AccountRecord[]> {
  await ensureSeedAccountsInIDB();
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(ACCOUNTS_STORE, 'readonly');
    const store = transaction.objectStore(ACCOUNTS_STORE);
    const request = store.getAll();

    request.onsuccess = () => {
      resolve(request.result || []);
    };
    request.onerror = () => {
      reject(request.error);
    };
  });
}

// Find account by any single identifier: email, username, or employeeId (supports EMP - 668, EMP-668, EMP668, 668)
export async function findAccountByIdentifier(identifier: string): Promise<AccountRecord | null> {
  const cleanId = identifier.trim().toLowerCase();
  if (!cleanId) return null;

  const accounts = await getAllAccounts();
  const normalizedInput = cleanId.replace(/[\s\-_]/g, '');

  const found = accounts.find(acc => {
    const email = (acc.email || '').toLowerCase();
    const username = (acc.username || '').toLowerCase();
    const empId = (acc.employeeId || '').toLowerCase();
    const fullName = (acc.fullName || '').toLowerCase();

    const normalizedEmpId = empId.replace(/[\s\-_]/g, '');
    const normalizedUsername = username.replace(/[\s\-_]/g, '');

    // 1. Direct matches
    if (email === cleanId) return true;
    if (username === cleanId) return true;
    if (empId === cleanId) return true;
    if (fullName === cleanId) return true;

    // 2. Normalized matches (handles "EMP - 668", "EMP-668", "EMP668", "emp 668", "emp-668")
    if (normalizedEmpId && (normalizedEmpId === normalizedInput || normalizedEmpId === `emp${normalizedInput}`)) return true;
    if (normalizedUsername && normalizedUsername === normalizedInput) return true;

    // 3. Numeric ID match (e.g. entering "668")
    if (normalizedInput === '668' && (normalizedEmpId === 'emp668' || empId.includes('668'))) return true;

    return false;
  });

  return found || null;
}

// Check duplicates in IndexedDB for Employee ID, Username, and Email
export async function checkDuplicates(options: {
  email?: string;
  username?: string;
  employeeId?: string;
  excludeUserId?: string;
}): Promise<{ emailExists: boolean; usernameExists: boolean; employeeIdExists: boolean }> {
  const accounts = await getAllAccounts();
  const filterAccounts = options.excludeUserId 
    ? accounts.filter(a => a.id !== options.excludeUserId) 
    : accounts;

  let emailExists = false;
  let usernameExists = false;
  let employeeIdExists = false;

  if (options.email) {
    const targetEmail = options.email.trim().toLowerCase();
    emailExists = filterAccounts.some(a => a.email && a.email.toLowerCase() === targetEmail);
  }

  if (options.username) {
    const targetUsername = options.username.trim().toLowerCase();
    usernameExists = filterAccounts.some(a => a.username && a.username.toLowerCase() === targetUsername);
  }

  if (options.employeeId) {
    const targetEmpId = options.employeeId.trim().toLowerCase();
    employeeIdExists = filterAccounts.some(a => a.employeeId && a.employeeId.toLowerCase() === targetEmpId);
  }

  return { emailExists, usernameExists, employeeIdExists };
}

// Save or Update Account in IndexedDB
export async function saveAccount(account: AccountRecord): Promise<AccountRecord> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(ACCOUNTS_STORE, 'readwrite');
    const store = transaction.objectStore(ACCOUNTS_STORE);
    const request = store.put(account);

    request.onsuccess = () => {
      resolve(account);
    };
    request.onerror = () => {
      reject(request.error || new Error('Failed to save account to IndexedDB.'));
    };
  });
}

// Update Account Profile fields in IndexedDB
export async function updateAccountProfile(
  userId: string, 
  updates: Partial<Omit<AccountRecord, 'id' | 'passwordHash' | 'createdAt'>>
): Promise<AccountRecord> {
  const existing = await getAccountById(userId);
  if (!existing) {
    throw new Error('Account record not found in IndexedDB.');
  }

  // If email, username, or employeeId are changing, check duplicates
  const dupChecks = await checkDuplicates({
    email: updates.email !== existing.email ? updates.email : undefined,
    username: updates.username !== existing.username ? updates.username : undefined,
    employeeId: updates.employeeId !== existing.employeeId ? updates.employeeId : undefined,
    excludeUserId: userId
  });

  if (dupChecks.emailExists) throw new Error('An account with this email already exists.');
  if (dupChecks.usernameExists) throw new Error('Username is already taken.');
  if (dupChecks.employeeIdExists) throw new Error('Employee ID is already registered.');

  const updatedRecord: AccountRecord = {
    ...existing,
    ...updates,
    updatedAt: new Date().toISOString()
  };

  await saveAccount(updatedRecord);
  return updatedRecord;
}

// Reset password for an account matched by identifier
export async function resetAccountPassword(identifier: string, newPassword: string): Promise<AccountRecord> {
  const account = await findAccountByIdentifier(identifier);
  if (!account) {
    throw new Error('No account found matching this identifier in IndexedDB.');
  }

  const passwordHash = await hashPassword(newPassword);
  const updatedRecord: AccountRecord = {
    ...account,
    passwordHash,
    updatedAt: new Date().toISOString()
  };

  await saveAccount(updatedRecord);
  return updatedRecord;
}

// Save active session in IndexedDB
export async function saveSession(userId: string, rememberMe: boolean): Promise<SessionRecord> {
  const db = await openDB();
  const session: SessionRecord = {
    id: 'active_session',
    userId,
    rememberMe,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  // If rememberMe is checked, persist in localStorage as fallback session flag
  if (rememberMe) {
    localStorage.setItem('sn_active_user_id', userId);
  } else {
    sessionStorage.setItem('sn_active_user_id', userId);
    localStorage.removeItem('sn_active_user_id');
  }

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(SESSIONS_STORE, 'readwrite');
    const store = transaction.objectStore(SESSIONS_STORE);
    const request = store.put(session);

    request.onsuccess = () => {
      resolve(session);
    };
    request.onerror = () => {
      reject(request.error || new Error('Failed to save session to IndexedDB.'));
    };
  });
}

// Get active session user from IndexedDB
export async function getActiveSessionUser(): Promise<AccountRecord | null> {
  try {
    const db = await openDB();
    const session: SessionRecord | null = await new Promise((resolve, reject) => {
      const transaction = db.transaction(SESSIONS_STORE, 'readonly');
      const store = transaction.objectStore(SESSIONS_STORE);
      const request = store.get('active_session');

      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });

    let userId = session?.userId;
    if (!userId) {
      // Check localStorage/sessionStorage fallback
      userId = localStorage.getItem('sn_active_user_id') || sessionStorage.getItem('sn_active_user_id') || undefined;
    }

    if (!userId) {
      userId = 'emp-668'; // Default active user is Jashmi KS
    }

    const account = await getAccountById(userId);
    if (!account && userId !== 'emp-668') {
      return await getAccountById('emp-668');
    }
    return account;
  } catch (err) {
    console.warn('Error reading active session from IndexedDB:', err);
    return null;
  }
}

// Clear active session from IndexedDB
export async function clearSession(): Promise<void> {
  localStorage.removeItem('sn_active_user_id');
  sessionStorage.removeItem('sn_active_user_id');

  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(SESSIONS_STORE, 'readwrite');
      const store = transaction.objectStore(SESSIONS_STORE);
      const request = store.delete('active_session');

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.warn('Error clearing session from IndexedDB:', err);
  }
}

// ============================================================================
// PERSISTENT SEQUENTIAL INCIDENT NUMBERING SYSTEM
// ============================================================================

const INCIDENT_COUNTER_KEY = 'sn_last_incident_seq';
const REQUEST_COUNTER_KEY = 'sn_last_request_seq';
const CHANGE_COUNTER_KEY = 'sn_last_change_seq';
const PROBLEM_COUNTER_KEY = 'sn_last_problem_seq';

const DEFAULT_BASELINE_INCIDENT_NUM = 0; // Starts from first incident number: INC0000001
const DEFAULT_BASELINE_REQUEST_NUM = 0; // REQ0000001
const DEFAULT_BASELINE_CHANGE_NUM = 0; // CHG0000001
const DEFAULT_BASELINE_PROBLEM_NUM = 0; // PRB0000001

export function notifyTicketsUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('servicenow_tickets_updated'));
  }
}

export function formatTicketNumber(prefix: string, seq: number): string {
  return `${prefix}${seq.toString().padStart(7, '0')}`;
}

export function formatIncidentNumber(seq: number): string {
  return formatTicketNumber('INC', seq);
}

export function resetSequenceCounter(prefix: 'INC' | 'REQ' | 'CHG' | 'PRB', newSeq: number = 0): void {
  if (typeof window === 'undefined') return;
  let key = INCIDENT_COUNTER_KEY;
  if (prefix === 'REQ') key = REQUEST_COUNTER_KEY;
  else if (prefix === 'CHG') key = CHANGE_COUNTER_KEY;
  else if (prefix === 'PRB') key = PROBLEM_COUNTER_KEY;

  try {
    localStorage.setItem(key, String(newSeq));
  } catch (e) {
    console.warn('localStorage write error:', e);
  }
}

export function resetAllSequenceCounters(): void {
  resetSequenceCounter('INC', 0);
  resetSequenceCounter('REQ', 0);
  resetSequenceCounter('CHG', 0);
  resetSequenceCounter('PRB', 0);
}

export function getFirstTicketNumber(prefix: 'INC' | 'REQ' | 'CHG' | 'PRB'): string {
  resetSequenceCounter(prefix, 1);
  return formatTicketNumber(prefix, 1);
}

export function parseTicketNumber(numStr: string, prefix: string): number {
  if (!numStr || typeof numStr !== 'string') return 0;
  const clean = numStr.replace(new RegExp(`^${prefix}-?`, 'i'), '');
  const digits = clean.match(/\d+/);
  if (digits) {
    return parseInt(digits[0], 10);
  }
  return 0;
}

export function parseIncidentNumber(numStr: string): number {
  return parseTicketNumber(numStr, 'INC');
}

// Initial baseline tickets to populate when IndexedDB is first initialized
export const BASELINE_SEED_TICKETS = [
  {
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
        comments: 'Assigned to: Alex Mercer'
      }
    ],
    workLocation: 'Office',
    issueType: 'New Issue',
    slaDuration: '4 hours',
    slaStartAt: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
    slaTargetAt: new Date(Date.now() + 215 * 60 * 1000).toISOString(),
    slaTargetMinutes: 240,
    slaDueAt: new Date(Date.now() + 215 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19),
    slaStatus: 'Within SLA',
    isEscalated: false,
    attachments: [
      {
        id: 'att-inc0000001-vpn-log',
        ticket_id: 'inc-0000001',
        ticket_number: 'INC0000001',
        file_name: 'vpn_gateway_auth_timeout.log',
        file_type: 'text/plain',
        file_size: 14200,
        file_url: '',
        text_content: `2026-09-20 22:15:02.104 [ERROR] [auth-worker-04] SAML handshake timeout on gateway gw-vpn-ingress-02.corp.local:443
2026-09-20 22:15:05.412 [WARN]  [auth-worker-04] IdP entity descriptor response delayed (> 5000ms)
2026-09-20 22:15:08.981 [ERROR] [auth-worker-04] Certificate validation warning: secondary TLS intermediate cert expiring in 48 hours
2026-09-20 22:16:12.330 [INFO]  [session-mgr] Dispatched keepalive to upstream ingress proxies
2026-09-20 22:17:45.892 [ERROR] [auth-worker-07] User EMP-668 authentication reset triggered by client timeout.`,
        uploaded_by: 'Jashmi KS',
        created_at: new Date(Date.now() - 22 * 60 * 1000).toISOString()
      }
    ],
    createdAt: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 25 * 60 * 1000).toISOString()
  },
  {
    id: 'inc-0000002',
    number: 'INC0000002',
    caller: 'Jashmi KS',
    callerEmployeeId: 'EMP-668',
    altContactNumber: '+1 555-0668',
    location: 'Grand Rapids HQ',
    category: 'Incident',
    subcategory: 'Database',
    cmdbCi: 'sap-hana-cluster-prod',
    impact: '1 - Critical',
    urgency: '1 - Critical',
    priority: '1 - Critical',
    shortDescription: 'Production SAP ERP inventory database latency spiking above SLA threshold.',
    description: 'Automated telemetry flagged high read-latency spikes and deadlocks on primary transactional inventory database.',
    openedAt: new Date(Date.now() - 45 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19),
    openedBy: 'Jashmi KS',
    contactType: 'Monitoring',
    state: 'In Progress',
    assignmentGroup: 'Database Operations',
    assignedTo: 'Sarah Jenkins',
    watchList: [],
    workNotesList: [],
    additionalComments: 'Query thread pool saturated; failover readiness initiated.',
    workNotes: 'DBA investigating locked transactions on warehouse schema.',
    activityHistory: [
      {
        id: 'act-inc-0000002-1',
        timestamp: new Date(Date.now() - 45 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19),
        user: 'Jashmi KS',
        actionSummary: 'Created Incident INC0000002',
        comments: 'Assigned to: Sarah Jenkins'
      }
    ],
    workLocation: 'Office',
    issueType: 'New Issue',
    slaDuration: '2 hours',
    slaStartAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    slaTargetAt: new Date(Date.now() + 75 * 60 * 1000).toISOString(),
    slaTargetMinutes: 120,
    slaDueAt: new Date(Date.now() + 75 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19),
    slaStatus: 'Within SLA',
    isEscalated: false,
    createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 45 * 60 * 1000).toISOString()
  },
  {
    id: 'inc-0000003',
    number: 'INC0000003',
    caller: 'Jashmi KS',
    callerEmployeeId: 'EMP-668',
    altContactNumber: '+1 555-0668',
    location: 'Grand Rapids HQ',
    category: 'Incident',
    subcategory: 'Software',
    cmdbCi: 'okta-idp-connector',
    impact: '3 - Moderate',
    urgency: '3 - Moderate',
    priority: '3 - Moderate',
    shortDescription: 'Corporate SSO multi-factor token synchronization loop on mobile devices.',
    description: 'Several staff members on iOS 18 devices report repetitive authentication prompts when launching corporate suite apps.',
    openedAt: new Date(Date.now() - 90 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19),
    openedBy: 'Jashmi KS',
    contactType: 'Self-service',
    state: 'Open',
    assignmentGroup: 'Identity & Access Management',
    assignedTo: 'David Miller',
    watchList: [],
    workNotesList: [],
    additionalComments: 'Token refresh cycle cache cleared on IdP proxy.',
    workNotes: 'Requested sample session logs from affected users.',
    activityHistory: [
      {
        id: 'act-inc-0000003-1',
        timestamp: new Date(Date.now() - 90 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19),
        user: 'Jashmi KS',
        actionSummary: 'Created Incident INC0000003',
        comments: 'Assigned to: David Miller'
      }
    ],
    workLocation: 'Office',
    issueType: 'New Issue',
    slaDuration: '8 hours',
    slaStartAt: new Date(Date.now() - 90 * 60 * 1000).toISOString(),
    slaTargetAt: new Date(Date.now() + 390 * 60 * 1000).toISOString(),
    slaTargetMinutes: 480,
    slaDueAt: new Date(Date.now() + 390 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19),
    slaStatus: 'Within SLA',
    isEscalated: false,
    createdAt: new Date(Date.now() - 90 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 90 * 60 * 1000).toISOString()
  },
  {
    id: 'req-0000001',
    number: 'REQ0000001',
    caller: 'Jashmi KS',
    callerEmployeeId: 'EMP-668',
    altContactNumber: '+1 555-0668',
    location: 'Grand Rapids HQ',
    category: 'Request',
    subcategory: 'Hardware',
    cmdbCi: 'workplace-hardware-provisioning',
    impact: '3 - Moderate',
    urgency: '3 - Moderate',
    priority: '3 - Moderate',
    shortDescription: 'Developer workstation provisioning - Apple MacBook Pro M3 Max (64GB RAM).',
    description: 'Hardware requisition for standard engineering workstation setup with developer tooling and VPN profile installed.',
    openedAt: new Date(Date.now() - 120 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19),
    openedBy: 'Jashmi KS',
    contactType: 'Self-service',
    state: 'Open',
    assignmentGroup: 'IT Workplace Support',
    assignedTo: 'Marcus Vance',
    watchList: [],
    workNotesList: [],
    additionalComments: 'Order dispatched from enterprise vendor stock.',
    workNotes: 'Provisioning checklist in progress; OS image applied.',
    activityHistory: [
      {
        id: 'act-req-0000001-1',
        timestamp: new Date(Date.now() - 120 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19),
        user: 'Jashmi KS',
        actionSummary: 'Created Service Request REQ0000001',
        comments: 'Assigned to: Marcus Vance'
      }
    ],
    workLocation: 'Office',
    issueType: 'Service Request',
    slaDuration: '24 hours',
    slaStartAt: new Date(Date.now() - 120 * 60 * 1000).toISOString(),
    slaTargetAt: new Date(Date.now() + 1320 * 60 * 1000).toISOString(),
    slaTargetMinutes: 1440,
    slaDueAt: new Date(Date.now() + 1320 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19),
    slaStatus: 'Within SLA',
    isEscalated: false,
    createdAt: new Date(Date.now() - 120 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 120 * 60 * 1000).toISOString()
  },
  {
    id: 'chg-0000001',
    number: 'CHG0000001',
    caller: 'Jashmi KS',
    callerEmployeeId: 'EMP-668',
    altContactNumber: '+1 555-0668',
    location: 'Grand Rapids HQ',
    category: 'Change',
    subcategory: 'Network',
    cmdbCi: 'palo-alto-edge-cluster',
    impact: '2 - High',
    urgency: '2 - High',
    priority: '2 - High',
    shortDescription: 'Upgrade Core Palo Alto perimeter firewall cluster firmware to v11.2.',
    description: 'Scheduled maintenance change to patch critical security advisories on primary and secondary border firewalls.',
    openedAt: new Date(Date.now() - 180 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19),
    openedBy: 'Jashmi KS',
    contactType: 'Change Management',
    state: 'Open',
    assignmentGroup: 'Security Operations',
    assignedTo: 'Elena Rostova',
    watchList: [],
    workNotesList: [],
    additionalComments: 'CAB approval completed; roll-back snapshots verified.',
    workNotes: 'Pre-flight checks passing cleanly.',
    activityHistory: [
      {
        id: 'act-chg-0000001-1',
        timestamp: new Date(Date.now() - 180 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19),
        user: 'Jashmi KS',
        actionSummary: 'Created Change Request CHG0000001',
        comments: 'Assigned to: Elena Rostova'
      }
    ],
    workLocation: 'Office',
    issueType: 'Change Request',
    slaDuration: '48 hours',
    slaStartAt: new Date(Date.now() - 180 * 60 * 1000).toISOString(),
    slaTargetAt: new Date(Date.now() + 2700 * 60 * 1000).toISOString(),
    slaTargetMinutes: 2880,
    slaDueAt: new Date(Date.now() + 2700 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19),
    slaStatus: 'Within SLA',
    isEscalated: false,
    createdAt: new Date(Date.now() - 180 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 180 * 60 * 1000).toISOString()
  }
];

// Memory and localStorage cache for instant synchronous access across components
let memoryTicketsCache: any[] = [];
const TICKETS_CACHE_KEY = 'sn_cached_tickets_v1';

// Unify duplicate tickets sharing the same number or ID without losing any data
export function deduplicateTicketsList(tickets: any[]): any[] {
  if (!Array.isArray(tickets)) return [];
  const map = new Map<string, any>();

  for (const t of tickets) {
    if (!t) continue;
    const numKey = t.number ? String(t.number).trim().toUpperCase() : '';
    const idKey = t.id ? String(t.id).trim().toLowerCase() : '';
    const lookupKey = numKey || idKey;
    if (!lookupKey) continue;

    if (!map.has(lookupKey)) {
      map.set(lookupKey, t);
    } else {
      const existing = map.get(lookupKey);
      const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
      const newTime = new Date(t.updatedAt || t.createdAt || 0).getTime();

      // Ensure no fields, attachments, or activity history are erased
      const primary = newTime >= existingTime ? t : existing;
      const secondary = newTime >= existingTime ? existing : t;

      // Intelligently merge attachments so no uploaded file is ever lost
      const primaryAtts = Array.isArray(primary.attachments) ? primary.attachments : [];
      const secondaryAtts = Array.isArray(secondary.attachments) ? secondary.attachments : [];
      const combinedAtts = [...secondaryAtts, ...primaryAtts];
      const attMap = new Map<string, any>();
      for (const a of combinedAtts) {
        if (!a) continue;
        const aKey = String(a.id || a.file_name || `${a.file_size}_${a.created_at}`);
        const existingAtt = attMap.get(aKey);
        if (!existingAtt) {
          attMap.set(aKey, a);
        } else {
          attMap.set(aKey, {
            ...existingAtt,
            ...a,
            file_url: a.file_url || existingAtt.file_url,
            data_url: a.data_url || existingAtt.data_url,
            text_content: a.text_content || existingAtt.text_content
          });
        }
      }
      const mergedAttachments = Array.from(attMap.values());

      const merged = {
        ...secondary,
        ...primary,
        id: primary.id || secondary.id,
        number: primary.number || secondary.number,
        shortDescription: primary.shortDescription || secondary.shortDescription || primary.short_description || secondary.short_description || '',
        short_description: primary.short_description || secondary.short_description || primary.shortDescription || secondary.shortDescription || '',
        description: primary.description || secondary.description || '',
        activityHistory: Array.isArray(primary.activityHistory) && primary.activityHistory.length > 0 
          ? primary.activityHistory 
          : (secondary.activityHistory || []),
        attachments: mergedAttachments,
        workNotesList: Array.isArray(primary.workNotesList) && primary.workNotesList.length > 0
          ? primary.workNotesList
          : (secondary.workNotesList || []),
        watchList: Array.isArray(primary.watchList) && primary.watchList.length > 0
          ? primary.watchList
          : (secondary.watchList || [])
      };
      map.set(lookupKey, merged);
    }
  }

  return Array.from(map.values());
}

export function getCachedTicketsFromIDB(): any[] {
  if (memoryTicketsCache.length > 0) return deduplicateTicketsList(memoryTicketsCache);
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(TICKETS_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const deduped = deduplicateTicketsList(parsed);
          memoryTicketsCache = deduped;
          return deduped;
        }
      }
    } catch {
      // ignore
    }
  }
  return deduplicateTicketsList(BASELINE_SEED_TICKETS);
}

export function updateTicketsCache(tickets: any[]) {
  if (Array.isArray(tickets)) {
    const deduped = deduplicateTicketsList(tickets);
    memoryTicketsCache = deduped;
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(TICKETS_CACHE_KEY, JSON.stringify(deduped));
      } catch {
        // ignore
      }
    }
  }
}

// Tracking deleted ticket IDs and numbers in localStorage so deleted baseline items don't resurrect
const DELETED_STORAGE_KEY = 'sn_user_deleted_tickets_v1';

export function unmarkTicketAsDeleted(ticketIdOrNum: string) {
  if (typeof window === 'undefined' || !ticketIdOrNum) return;
  try {
    const current = getDeletedTicketsSet();
    const clean = String(ticketIdOrNum).toLowerCase().trim();
    if (current.has(clean)) {
      current.delete(clean);
      localStorage.setItem(DELETED_STORAGE_KEY, JSON.stringify(Array.from(current)));
    }
  } catch (e) {
    console.warn('Error unmarking deleted ticket:', e);
  }
}

function getDeletedTicketsSet(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(DELETED_STORAGE_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      return new Set(Array.isArray(arr) ? arr.map(x => String(x).toLowerCase().trim()) : []);
    }
  } catch (e) {
    console.warn('Error reading deleted tickets from localStorage:', e);
  }
  return new Set();
}

function markTicketAsDeleted(ticketIdOrNum: string, additionalKeys: string[] = []) {
  if (typeof window === 'undefined' || !ticketIdOrNum) return;
  try {
    const current = getDeletedTicketsSet();
    const clean = String(ticketIdOrNum).toLowerCase().trim();
    if (clean && clean !== 'undefined' && clean !== 'null' && clean !== '[object object]') {
      current.add(clean);
    }
    for (const k of additionalKeys) {
      if (k) {
        const cleanK = String(k).toLowerCase().trim();
        if (cleanK && cleanK !== 'undefined' && cleanK !== 'null' && cleanK !== '[object object]') {
          current.add(cleanK);
        }
      }
    }
    localStorage.setItem(DELETED_STORAGE_KEY, JSON.stringify(Array.from(current)));
  } catch (e) {
    console.warn('Error saving deleted tickets to localStorage:', e);
  }
}

export function resetDeletedTicketsSet() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(DELETED_STORAGE_KEY);
  } catch (e) {
    console.warn('Error resetting deleted tickets set:', e);
  }
}

// Restore sample baseline tickets into IndexedDB and refresh active work queue
export async function restoreSampleTicketsToIDB(): Promise<any[]> {
  resetDeletedTicketsSet();
  for (const item of BASELINE_SEED_TICKETS) {
    await saveTicketToIDB(item);
  }
  updateTicketsCache(BASELINE_SEED_TICKETS);
  notifyTicketsUpdated();
  return BASELINE_SEED_TICKETS;
}

// Save ticket record to IndexedDB
export async function saveTicketToIDB(ticket: any): Promise<any> {
  try {
    const db = await openDB();
    const canonicalNum = ticket.number ? String(ticket.number).trim().toUpperCase() : '';
    
    // Ensure consistent stable ID
    let stableId = ticket.id;
    if (!stableId || stableId.startsWith('draft-') || stableId === 'draft-new') {
      if (canonicalNum) {
        stableId = `inc-${canonicalNum.toLowerCase()}`;
      } else {
        stableId = `inc-${Date.now()}`;
      }
    }

    // Look for existing ticket to preserve attachments if updatedTicket has none
    const existingTicket = memoryTicketsCache.find(t => 
      (canonicalNum && t.number && String(t.number).trim().toUpperCase() === canonicalNum) ||
      (t.id && String(t.id).trim().toLowerCase() === stableId.toLowerCase())
    );

    let finalAttachments = Array.isArray(ticket.attachments) ? ticket.attachments : [];
    if (finalAttachments.length === 0 && existingTicket?.attachments && Array.isArray(existingTicket.attachments) && existingTicket.attachments.length > 0) {
      finalAttachments = existingTicket.attachments;
    }

    const updatedTicket = {
      ...ticket,
      id: stableId,
      number: canonicalNum || ticket.number,
      attachments: finalAttachments,
      updatedAt: ticket.updatedAt || new Date().toISOString(),
      createdAt: ticket.createdAt || ticket.openedAt || new Date().toISOString()
    };

    if (updatedTicket.id) unmarkTicketAsDeleted(updatedTicket.id);
    if (updatedTicket.number) unmarkTicketAsDeleted(updatedTicket.number);

    // Save each attachment to backup storage
    if (Array.isArray(updatedTicket.attachments)) {
      for (const att of updatedTicket.attachments) {
        if (att && att.id) {
          saveAttachmentToStorage({
            ...att,
            ticket_id: updatedTicket.id,
            ticket_number: updatedTicket.number
          });
        }
      }
    }

    // Update memory & localStorage cache immediately without duplicates
    const prunedCache = memoryTicketsCache.filter(t => {
      if (!t) return false;
      const tNum = t.number ? String(t.number).trim().toUpperCase() : '';
      const tId = t.id ? String(t.id).trim().toLowerCase() : '';
      return (canonicalNum && tNum === canonicalNum) || (tId && tId === updatedTicket.id.toLowerCase()) ? false : true;
    });
    memoryTicketsCache = deduplicateTicketsList([updatedTicket, ...prunedCache]);
    updateTicketsCache(memoryTicketsCache);

    return new Promise((resolve, reject) => {
      const transaction = db.transaction(TICKETS_STORE, 'readwrite');
      const store = transaction.objectStore(TICKETS_STORE);

      // Check all existing items in store to prune any records matching this number under an old ID
      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const existingAll = getAllReq.result || [];
        for (const item of existingAll) {
          if (!item) continue;
          const itemNum = item.number ? String(item.number).trim().toUpperCase() : '';
          const itemId = item.id ? String(item.id).trim().toLowerCase() : '';
          const matchesNum = canonicalNum && itemNum === canonicalNum;
          const matchesId = itemId && itemId === updatedTicket.id.toLowerCase();
          if ((matchesNum || matchesId) && item.id !== updatedTicket.id) {
            store.delete(item.id);
          }
        }

        const putReq = store.put(updatedTicket);
        putReq.onsuccess = () => {
          notifyTicketsUpdated();
          resolve(updatedTicket);
        };
        putReq.onerror = () => reject(putReq.error || new Error('Failed to save ticket to IndexedDB.'));
      };
      getAllReq.onerror = () => {
        const fallbackPut = store.put(updatedTicket);
        fallbackPut.onsuccess = () => {
          notifyTicketsUpdated();
          resolve(updatedTicket);
        };
        fallbackPut.onerror = () => reject(fallbackPut.error);
      };
    });
  } catch (err) {
    console.warn('Error saving ticket to IndexedDB:', err);
    notifyTicketsUpdated();
    return ticket;
  }
}

// Delete ticket record from IndexedDB (strictly matches by id or ticket number only)
export async function deleteTicketFromIDB(ticketIdOrNum: string): Promise<boolean> {
  if (!ticketIdOrNum) return false;
  const cleanTarget = String(ticketIdOrNum).trim();
  if (!cleanTarget || cleanTarget === 'undefined' || cleanTarget === 'null') return false;
  const lowerTarget = cleanTarget.toLowerCase();

  try {
    const db = await openDB();
    const allTickets = await getAllTicketsFromIDB();
    
    // Strictly isolate ONLY the specific ticket to delete
    const toDelete = allTickets.filter((t: any) => {
      if (!t) return false;
      const tId = t.id ? String(t.id).trim().toLowerCase() : '';
      const tNum = t.number ? String(t.number).trim().toLowerCase() : '';
      return (tId && tId === lowerTarget) || (tNum && tNum === lowerTarget);
    });

    const keysToMark: string[] = [cleanTarget];
    toDelete.forEach((t: any) => {
      if (t.id && typeof t.id === 'string' && t.id.trim()) keysToMark.push(t.id.trim());
      if (t.number && typeof t.number === 'string' && t.number.trim()) keysToMark.push(t.number.trim());
    });
    markTicketAsDeleted(cleanTarget, keysToMark);

    const deleteSet = new Set(keysToMark.map(k => k.toLowerCase()));

    // Memory cache prune: ONLY remove tickets matching this exact target!
    memoryTicketsCache = memoryTicketsCache.filter((t: any) => {
      if (!t) return false;
      const tId = t.id ? String(t.id).trim().toLowerCase() : '';
      const tNum = t.number ? String(t.number).trim().toLowerCase() : '';
      const isTarget = (tId && deleteSet.has(tId)) || (tNum && deleteSet.has(tNum));
      return !isTarget;
    });
    updateTicketsCache(memoryTicketsCache);

    return new Promise((resolve, reject) => {
      const transaction = db.transaction(TICKETS_STORE, 'readwrite');
      const store = transaction.objectStore(TICKETS_STORE);

      if (toDelete.length > 0) {
        for (const item of toDelete) {
          if (item.id) store.delete(item.id);
          if (item.number && item.number !== item.id) store.delete(item.number);
        }
      }
      store.delete(cleanTarget);

      transaction.oncomplete = () => {
        notifyTicketsUpdated();
        resolve(true);
      };
      transaction.onerror = () => reject(transaction.error || new Error('Failed to delete ticket from IndexedDB.'));
    });
  } catch (err) {
    console.warn('Error deleting ticket from IndexedDB:', err);
    markTicketAsDeleted(cleanTarget);
    notifyTicketsUpdated();
    return false;
  }
}

// Disallowed or deleted test numbers/IDs to automatically prune
const DELETED_NUMBERS_OR_PATTERNS = [
  'INC0011212',
  'inc-0011212',
  'INC0011211',
  'inc-0011211',
  'INC0011210',
  'inc-0011210',
  'REQ0040192',
  'req-0040192',
  'CHG0030104',
  'chg-0030104',
  'PRB0020088',
  'prb-0020088'
];

// Get all stored tickets from IndexedDB (with automatic baseline seed if empty or missing)
export async function getAllTicketsFromIDB(): Promise<any[]> {
  try {
    const db = await openDB();
    const deletedSet = getDeletedTicketsSet();
    let tickets: any[] = await new Promise((resolve, reject) => {
      const transaction = db.transaction(TICKETS_STORE, 'readonly');
      const store = transaction.objectStore(TICKETS_STORE);
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error || new Error('Failed to fetch tickets from IndexedDB.'));
    });

    // Prune deleted / unwanted tickets matching CPU threshold alerts, deleted keys, or old sample data
    const filteredTickets: any[] = [];
    const idsToPrune: string[] = [];

    for (const t of tickets) {
      if (!t) continue;
      const num = (t.number || '').toString().trim();
      const id = (t.id || '').toString().trim();
      const desc = ((t.shortDescription || '') + ' ' + (t.short_description || '') + ' ' + (t.description || '')).toLowerCase();

      const isDeletedByUser = 
        (id && deletedSet.has(id.toLowerCase())) || 
        (num && deletedSet.has(num.toLowerCase()));

      const isUnwanted = 
        isDeletedByUser ||
        DELETED_NUMBERS_OR_PATTERNS.includes(num) ||
        DELETED_NUMBERS_OR_PATTERNS.includes(id) ||
        num.startsWith('INCreq-') ||
        id.startsWith('INCreq-') ||
        num.startsWith('INC-17866') ||
        id.startsWith('inc-17866') ||
        desc.includes('cpu utilization for 1 is 19.409%') ||
        desc.includes('recurring infrastructure outage - memory leak in exchange connector') ||
        desc.includes('adobe creative cloud for enterprise design') ||
        (num === 'REQ0040192' || id === 'req-0040192') ||
        (num === 'PRB0020088' || id === 'prb-0020088');

      if (isUnwanted) {
        if (t.id) idsToPrune.push(t.id);
      } else {
        const normalized = {
          ...t,
          caller: (t.caller === 'David L. Miller' || !t.caller) ? 'Jashmi KS' : t.caller,
          openedBy: (t.openedBy === 'David L. Miller' || !t.openedBy) ? 'Jashmi KS' : t.openedBy,
          opened_by: (t.opened_by === 'David L. Miller' || !t.opened_by) ? 'Jashmi KS' : t.opened_by
        };
        filteredTickets.push(normalized);
      }
    }

    if (idsToPrune.length > 0) {
      try {
        const pruneTx = db.transaction(TICKETS_STORE, 'readwrite');
        const pruneStore = pruneTx.objectStore(TICKETS_STORE);
        for (const pruneId of idsToPrune) {
          pruneStore.delete(pruneId);
        }
      } catch (pruneErr) {
        console.warn('Error during auto-prune:', pruneErr);
      }
    }

    // Deduplicate tickets preserving latest edits, activity history, and attachments
    const deduplicated = deduplicateTicketsList(filteredTickets);

    // If there were duplicates in the store, permanently clean up duplicate records in IndexedDB
    if (filteredTickets.length > deduplicated.length) {
      try {
        const cleanupTx = db.transaction(TICKETS_STORE, 'readwrite');
        const cleanupStore = cleanupTx.objectStore(TICKETS_STORE);
        // Clean out any conflicting keys and store only unique records
        for (const rawItem of filteredTickets) {
          if (rawItem && rawItem.id) {
            cleanupStore.delete(rawItem.id);
          }
        }
        for (const item of deduplicated) {
          cleanupStore.put(item);
        }
      } catch (cleanErr) {
        console.warn('Error healing duplicates in IDB store:', cleanErr);
      }
    }

    tickets = deduplicated;
    updateTicketsCache(deduplicated);

    // If no tickets in DB, seed any baseline tickets that were NOT deleted by the user
    if (tickets.length === 0) {
      const undeletedBaselines = BASELINE_SEED_TICKETS.filter(b => {
        const bId = (b.id || '').toLowerCase().trim();
        const bNum = (b.number || '').toLowerCase().trim();
        const isDel = (bId && deletedSet.has(bId)) || (bNum && deletedSet.has(bNum));
        return !isDel;
      });

      if (undeletedBaselines.length > 0) {
        for (const item of undeletedBaselines) {
          await saveTicketToIDB(item);
        }
        const finalBaselines = deduplicateTicketsList(undeletedBaselines);
        updateTicketsCache(finalBaselines);
        return finalBaselines;
      }
    }

    return tickets;
  } catch (err) {
    console.warn('Error fetching tickets from IndexedDB:', err);
    return [];
  }
}

// Get single ticket by ID or Number from IndexedDB
export async function getTicketByIdFromIDB(ticketIdOrNum: string): Promise<any | null> {
  if (!ticketIdOrNum) return null;
  try {
    const tickets = await getAllTicketsFromIDB();
    const cleanQuery = ticketIdOrNum.trim().toLowerCase();
    const cleanNumOnly = cleanQuery.replace(/[^a-z0-9]/g, '');

    const found = tickets.find((t: any) => {
      if (!t) return false;
      const tId = (t.id || '').toString().toLowerCase();
      const tNum = (t.number || '').toString().toLowerCase();
      const tIdClean = tId.replace(/[^a-z0-9]/g, '');
      const tNumClean = tNum.replace(/[^a-z0-9]/g, '');

      return (
        t.id === ticketIdOrNum ||
        t.number === ticketIdOrNum ||
        tId === cleanQuery ||
        tNum === cleanQuery ||
        tIdClean === cleanNumOnly ||
        tNumClean === cleanNumOnly
      );
    });

    return found || null;
  } catch (err) {
    console.warn('Error fetching ticket by ID from IndexedDB:', err);
    return null;
  }
}

// Synchronous generator for next sequential record number based on category
export function getNextSequentialNumberSync(prefix: 'INC' | 'REQ' | 'CHG' | 'PRB', knownTickets: any[] = []): string {
  let defaultBase = DEFAULT_BASELINE_INCIDENT_NUM;
  let key = INCIDENT_COUNTER_KEY;

  if (prefix === 'REQ') {
    defaultBase = DEFAULT_BASELINE_REQUEST_NUM;
    key = REQUEST_COUNTER_KEY;
  } else if (prefix === 'CHG') {
    defaultBase = DEFAULT_BASELINE_CHANGE_NUM;
    key = CHANGE_COUNTER_KEY;
  } else if (prefix === 'PRB') {
    defaultBase = DEFAULT_BASELINE_PROBLEM_NUM;
    key = PROBLEM_COUNTER_KEY;
  }

  let highestSeq = defaultBase;

  const candidatePool = [
    ...(Array.isArray(knownTickets) ? knownTickets : []),
    ...getCachedTicketsFromIDB()
  ];

  for (const t of candidatePool) {
    if (t && t.number) {
      const parsed = parseTicketNumber(t.number, prefix);
      // Exclude pruned test numbers like 11211, 11212
      if (parsed > highestSeq && parsed < 100000) {
        highestSeq = parsed;
      } else if (parsed > highestSeq && highestSeq === 0) {
        highestSeq = parsed;
      }
    }
  }

  try {
    const storedSeq = parseInt(localStorage.getItem(key) || '0', 10);
    if (!isNaN(storedSeq) && storedSeq > highestSeq && storedSeq < 100000) {
      highestSeq = storedSeq;
    }
  } catch (e) {
    console.warn('localStorage read error:', e);
  }

  const nextSeq = highestSeq + 1;

  try {
    localStorage.setItem(key, String(nextSeq));
  } catch (e) {
    console.warn('localStorage write error:', e);
  }

  return formatTicketNumber(prefix, nextSeq);
}

export function getNextSequentialIncidentNumberSync(knownIncidents: any[] = []): string {
  return getNextSequentialNumberSync('INC', knownIncidents);
}

// Async generator for next sequential record number
export async function generateNextSequentialNumber(prefix: 'INC' | 'REQ' | 'CHG' | 'PRB', knownTickets: any[] = []): Promise<string> {
  let defaultBase = DEFAULT_BASELINE_INCIDENT_NUM;
  let key = INCIDENT_COUNTER_KEY;

  if (prefix === 'REQ') {
    defaultBase = DEFAULT_BASELINE_REQUEST_NUM;
    key = REQUEST_COUNTER_KEY;
  } else if (prefix === 'CHG') {
    defaultBase = DEFAULT_BASELINE_CHANGE_NUM;
    key = CHANGE_COUNTER_KEY;
  } else if (prefix === 'PRB') {
    defaultBase = DEFAULT_BASELINE_PROBLEM_NUM;
    key = PROBLEM_COUNTER_KEY;
  }

  let highestSeq = defaultBase;

  try {
    const idbTickets = await getAllTicketsFromIDB();
    for (const t of idbTickets) {
      if (t && t.number) {
        const parsed = parseTicketNumber(t.number, prefix);
        if (parsed > highestSeq && parsed < 10000) {
          highestSeq = parsed;
        } else if (parsed > highestSeq && highestSeq === 0) {
          highestSeq = parsed;
        }
      }
    }
  } catch (e) {
    console.warn('IndexedDB tickets check error:', e);
  }

  if (Array.isArray(knownTickets)) {
    for (const t of knownTickets) {
      if (t && t.number) {
        const parsed = parseTicketNumber(t.number, prefix);
        if (parsed > highestSeq && parsed < 10000) {
          highestSeq = parsed;
        } else if (parsed > highestSeq && highestSeq === 0) {
          highestSeq = parsed;
        }
      }
    }
  }

  try {
    const storedSeq = parseInt(localStorage.getItem(key) || '0', 10);
    if (!isNaN(storedSeq) && storedSeq > highestSeq && storedSeq < 10000) {
      highestSeq = storedSeq;
    }
  } catch (e) {
    console.warn('localStorage read error:', e);
  }

  const nextSeq = highestSeq + 1;

  try {
    localStorage.setItem(key, String(nextSeq));
  } catch (e) {
    console.warn('localStorage write error:', e);
  }

  return formatTicketNumber(prefix, nextSeq);
}

export async function generateNextSequentialIncidentNumber(knownIncidents: any[] = []): Promise<string> {
  return generateNextSequentialNumber('INC', knownIncidents);
}

// Persistent Attachment Backup Storage
const ATTACHMENTS_BACKUP_KEY = 'sn_attachments_backup_v1';

export function saveAttachmentToStorage(attachment: any) {
  if (typeof window === 'undefined' || !attachment || !attachment.id) return;
  try {
    const raw = localStorage.getItem(ATTACHMENTS_BACKUP_KEY);
    const list: any[] = raw ? JSON.parse(raw) : [];
    const filtered = list.filter((a: any) => a.id !== attachment.id);
    
    // Safely store attachment (if data_url is extremely large, keep it or fallback gracefully)
    const attToStore = { ...attachment };
    if (attToStore.data_url && attToStore.data_url.length > 800000) {
      // Very large payload: keep metadata, IDB has full record
      try {
        filtered.unshift(attToStore);
        localStorage.setItem(ATTACHMENTS_BACKUP_KEY, JSON.stringify(filtered.slice(0, 50)));
      } catch {
        // LocalStorage quota hit: store with trimmed data_url but preserved metadata
        attToStore.data_url = '';
        filtered.unshift(attToStore);
        localStorage.setItem(ATTACHMENTS_BACKUP_KEY, JSON.stringify(filtered.slice(0, 50)));
      }
      return;
    }

    filtered.unshift(attToStore);
    localStorage.setItem(ATTACHMENTS_BACKUP_KEY, JSON.stringify(filtered.slice(0, 50)));
  } catch (err) {
    console.warn('Could not cache attachment in localStorage backup:', err);
  }
}

export function getAttachmentsForTicketFromStorage(ticketIdOrNumber: string): any[] {
  if (typeof window === 'undefined' || !ticketIdOrNumber) return [];
  try {
    const raw = localStorage.getItem(ATTACHMENTS_BACKUP_KEY);
    if (!raw) return [];
    const list: any[] = JSON.parse(raw);
    const target = String(ticketIdOrNumber).trim().toLowerCase();
    return list.filter((a: any) => {
      const matchId = a.ticket_id && String(a.ticket_id).trim().toLowerCase() === target;
      const matchNum = a.ticket_number && String(a.ticket_number).trim().toLowerCase() === target;
      return matchId || matchNum;
    });
  } catch {
    return [];
  }
}
