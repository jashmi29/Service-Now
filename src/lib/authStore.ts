import { User } from '../types';
import { 
  openDB,
  hashPassword,
  getAccountById,
  getAllAccounts,
  findAccountByIdentifier,
  checkDuplicates,
  saveAccount,
  updateAccountProfile,
  resetAccountPassword,
  saveSession,
  getActiveSessionUser as getIDBSessionUser,
  clearSession,
  AccountRecord
} from './idbDatabase';

export type { AccountRecord };

// Email validation helper
export function isValidEmail(email: string): boolean {
  if (!email) return false;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email.trim());
}

// Phone number validation helper
export function isValidPhone(phone: string): boolean {
  if (!phone) return false;
  // Allows formats like +1 555-123-4567, 10-digit numbers, etc.
  const cleaned = phone.replace(/[\s\-\(\)\+]/g, '');
  return cleaned.length >= 7 && /^\d+$/.test(cleaned);
}

// Register a new user or employee account directly into IndexedDB
export async function registerAccount(accountData: {
  fullName: string;
  email?: string;
  phone: string;
  employeeId?: string;
  username?: string;
  role?: User['role'];
  department?: string;
  accountType: 'user' | 'employee';
  password: string;
  confirmPassword?: string;
}): Promise<AccountRecord> {
  const cleanType = accountData.accountType;
  const cleanName = accountData.fullName.trim();
  const cleanEmail = (accountData.email || '').trim().toLowerCase();
  const cleanPhone = accountData.phone.trim();
  const cleanEmpId = (accountData.employeeId || '').trim().toUpperCase();
  const cleanUsername = (accountData.username || '').trim().toLowerCase();
  const rawPassword = accountData.password || '';

  // 1. Mandatory Field Validations
  if (cleanType === 'employee') {
    if (!cleanName) throw new Error('Full Name is required.');
    if (!cleanEmpId) throw new Error('Employee ID is required.');
    if (!cleanEmail) throw new Error('Work Email is required.');
    if (!isValidEmail(cleanEmail)) throw new Error('Please enter a valid work email address (e.g. name@company.com).');
    if (!cleanPhone) throw new Error('Phone Number is required.');
    if (!isValidPhone(cleanPhone)) throw new Error('Please enter a valid phone number (at least 7 digits).');
  } else {
    if (!cleanUsername) throw new Error('Username is required.');
    if (cleanUsername.length < 3) throw new Error('Username must be at least 3 characters long.');
    if (!cleanPhone) throw new Error('Phone Number is required.');
    if (!isValidPhone(cleanPhone)) throw new Error('Please enter a valid phone number (at least 7 digits).');
    if (cleanEmail && !isValidEmail(cleanEmail)) throw new Error('Please enter a valid email address.');
  }

  // Password Strength & Confirmation
  if (!rawPassword) throw new Error('Password is required.');
  if (rawPassword.length < 6) throw new Error('Password must be at least 6 characters long for security.');
  if (accountData.confirmPassword && rawPassword !== accountData.confirmPassword) {
    throw new Error('Passwords do not match. Please re-enter.');
  }

  // 2. IndexedDB Duplicate Checks
  const dupChecks = await checkDuplicates({
    email: cleanEmail || undefined,
    username: cleanUsername || undefined,
    employeeId: cleanEmpId || undefined
  });

  if (cleanType === 'employee' && dupChecks.employeeIdExists) {
    throw new Error(`Employee ID "${cleanEmpId}" is already registered in IndexedDB.`);
  }

  if (cleanType === 'user' && dupChecks.usernameExists) {
    throw new Error(`Username "${cleanUsername}" is already taken. Please choose another.`);
  }

  if (cleanEmail && dupChecks.emailExists) {
    throw new Error(`An account with email "${cleanEmail}" is already registered.`);
  }

  // 3. Hash Password & Construct Record
  const passwordHash = await hashPassword(rawPassword);
  const now = new Date().toISOString();
  const newId = cleanType === 'employee' 
    ? `emp-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`
    : `usr-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

  const newAccount: AccountRecord = {
    id: newId,
    accountType: cleanType,
    fullName: cleanName || cleanUsername,
    employeeId: cleanType === 'employee' ? cleanEmpId : undefined,
    username: cleanUsername || (cleanEmail ? cleanEmail.split('@')[0] : cleanName.toLowerCase().replace(/\s+/g, '.')),
    phoneNumber: cleanPhone,
    email: cleanEmail || `${cleanUsername}@servicenow.local`,
    passwordHash,
    role: accountData.role || (cleanType === 'employee' ? 'Service Desk Agent' : 'Enterprise Employee'),
    department: accountData.department || (cleanType === 'employee' ? 'Cloud Infrastructure & Security' : 'Global Operations'),
    createdAt: now,
    updatedAt: now
  };

  // 4. Save to IndexedDB
  await saveAccount(newAccount);

  // 5. Establish Active Session in IndexedDB
  await saveSession(newAccount.id, true);

  return newAccount;
}

// Common Login Authentication against IndexedDB
export async function authenticateUser(
  identifier: string,
  password: string,
  rememberMe: boolean = true
): Promise<{ success: boolean; user?: AccountRecord; error?: string }> {
  const cleanId = identifier.trim().toLowerCase();

  if (!cleanId) {
    return { success: false, error: 'Please enter your Email, Username, or Employee ID.' };
  }

  if (!password) {
    return { success: false, error: 'Please enter your password.' };
  }

  // 1. Search IndexedDB for matching account
  const account = await findAccountByIdentifier(cleanId);
  if (!account) {
    return { 
      success: false, 
      error: 'Invalid credentials. No account found matching that Email, Username, or Employee ID.' 
    };
  }

  // 2. Hash input password and verify against stored passwordHash
  const inputHash = await hashPassword(password);
  if (inputHash !== account.passwordHash) {
    return { 
      success: false, 
      error: 'Incorrect password. Please verify your password and try again.' 
    };
  }

  // 3. Save session to IndexedDB
  await saveSession(account.id, rememberMe);

  return {
    success: true,
    user: account
  };
}

// Fetch active session user from IndexedDB
export async function getActiveUser(): Promise<User | null> {
  const account = await getIDBSessionUser();
  if (!account) return null;

  return {
    id: account.id,
    name: account.fullName,
    email: account.email,
    phone: account.phoneNumber,
    employeeId: account.employeeId || 'USR-1001',
    role: account.role,
    department: account.department
  };
}

// Backward-compatible alias
export const getActiveSupabaseUser = getActiveUser;

// Sign Out User and clear IndexedDB session
export async function signOutUser(): Promise<void> {
  await clearSession();
}

// Update User Profile in IndexedDB
export async function updateUserProfileInIDB(
  userId: string,
  updates: {
    fullName?: string;
    email?: string;
    phoneNumber?: string;
    department?: string;
    role?: User['role'];
  }
): Promise<AccountRecord> {
  return await updateAccountProfile(userId, updates);
}

// Reset Password in IndexedDB
export async function resetPasswordInIDB(
  identifier: string,
  newPassword: string
): Promise<{ success: boolean; message: string }> {
  try {
    if (!newPassword || newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters long.');
    }

    const updatedAccount = await resetAccountPassword(identifier, newPassword);
    return {
      success: true,
      message: `Password updated successfully for ${updatedAccount.fullName}. You can now log in with your new password.`
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Failed to reset password. Account not found.'
    };
  }
}
