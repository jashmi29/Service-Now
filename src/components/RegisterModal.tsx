import React, { useState, useEffect } from 'react';
import { X, UserPlus, CheckCircle, Mail, User as UserIcon, Lock, Phone, BadgeCheck, Briefcase, ArrowRight, Eye, EyeOff, Shield } from 'lucide-react';
import { User } from '../types';
import { registerAccount } from '../lib/authStore';

interface RegisterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: User) => void;
  initialMode?: 'user' | 'employee';
}

export const RegisterModal: React.FC<RegisterModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialMode = 'user'
}) => {
  const [accountType, setAccountType] = useState<'user' | 'employee'>(initialMode);
  
  // Fields
  const [employeeId, setEmployeeId] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Role & Department selections
  const [role, setRole] = useState<'IT Administrator' | 'Service Desk Agent' | 'Enterprise Employee'>(
    initialMode === 'employee' ? 'Service Desk Agent' : 'Enterprise Employee'
  );
  const [department, setDepartment] = useState('Global Operations');

  // Password visibility
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Status state
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [rateLimitSeconds, setRateLimitSeconds] = useState(0);

  // Rate limit countdown effect
  useEffect(() => {
    if (rateLimitSeconds <= 0) return;
    const interval = setInterval(() => {
      setRateLimitSeconds((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [rateLimitSeconds]);

  // Sync initialMode when modal opens
  useEffect(() => {
    if (isOpen) {
      setAccountType(initialMode);
      setRole(initialMode === 'employee' ? 'Service Desk Agent' : 'Enterprise Employee');
      setDepartment(initialMode === 'employee' ? 'Cloud Infrastructure & Security' : 'Global Operations');
      setError('');
      setRateLimitSeconds(0);
    }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Validation for Employee ID when mode is employee
    if (accountType === 'employee' && !employeeId.trim()) {
      setError('Please enter your Employee ID (e.g., EMP-9021)');
      return;
    }

    // Common validations
    if (!username.trim()) {
      setError(`Please enter your ${accountType === 'employee' ? 'Employee Name' : 'User Name'}`);
      return;
    }

    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid Email ID');
      return;
    }

    if (!phone.trim()) {
      setError('Please enter your Phone No');
      return;
    }

    if (!password || password.length < 6) {
      setError('Password must be at least 6 characters long');
      return;
    }

    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match');
      return;
    }

    setIsSubmitting(true);

    const generatedEmpId = accountType === 'employee' 
      ? employeeId.trim().toUpperCase() 
      : `USR-${Math.floor(1000 + Math.random() * 9000)}`;

    const selectedRole = accountType === 'employee' 
      ? (role === 'IT Administrator' ? 'IT Administrator' : 'Service Desk Agent') 
      : 'Enterprise Employee';

    try {
      const createdAcc = await registerAccount({
        fullName: username.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        employeeId: generatedEmpId,
        role: selectedRole,
        department: department || (accountType === 'employee' ? 'IT Service Desk' : 'Global Operations'),
        accountType: accountType,
        password: password
      });

      setIsSubmitting(false);
      setSuccess(true);

      setTimeout(() => {
        setSuccess(false);
        onSuccess(createdAcc);
        onClose();
      }, 1200);
    } catch (err: any) {
      setIsSubmitting(false);
      const errMsg = err?.message || 'Failed to create account. Please try again.';
      setError(errMsg);
      if (errMsg.toLowerCase().includes('rate limit')) {
        setRateLimitSeconds(60);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-blue-600 via-indigo-600 to-slate-800 text-white">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-blue-200" />
            <h3 className="font-bold text-base tracking-tight">
              {accountType === 'employee' ? 'Employee Registration' : 'User Account Registration'}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full text-blue-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 space-y-4">
          
          {/* Account Type Selector Tabs */}
          {!success && (
            <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setAccountType('user');
                  setError('');
                }}
                className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  accountType === 'user'
                    ? 'bg-white text-blue-600 shadow-xs font-bold border border-slate-200/60'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserIcon className="w-3.5 h-3.5" />
                <span>Create User Account</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAccountType('employee');
                  setError('');
                }}
                className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  accountType === 'employee'
                    ? 'bg-white text-blue-600 shadow-xs font-bold border border-slate-200/60'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>Sign up as Employee</span>
              </button>
            </div>
          )}

          {success ? (
            <div className="py-8 text-center space-y-3 animate-in zoom-in-95 duration-200">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle className="w-7 h-7" />
              </div>
              <h4 className="text-lg font-bold text-slate-900">
                {accountType === 'employee' ? 'Employee Account Created!' : 'User Account Created!'}
              </h4>
              <p className="text-xs text-slate-600 max-w-xs mx-auto">
                Welcome to ServiceNow Enterprise Portal. Logging you in automatically...
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              {error && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium space-y-1">
                  <div className="flex items-start gap-1.5">
                    <span className="font-semibold">{error}</span>
                  </div>
                  {rateLimitSeconds > 0 && (
                    <div className="pt-1.5 border-t border-rose-200/80 text-[11px] text-rose-800 space-y-1">
                      <p className="font-bold text-amber-900 bg-amber-100/80 px-2 py-1 rounded inline-block">
                        ⏳ Retry available in: <span className="underline">{rateLimitSeconds} seconds</span>
                      </p>
                      <p className="text-[10px] text-slate-600 leading-snug">
                        <strong>Supabase Admin Tip:</strong> To adjust or disable email confirmation limits, open your Supabase Dashboard &rarr; <em>Authentication</em> &rarr; <em>Rate Limits</em> (or <em>Providers &rarr; Email</em> &rarr; disable "Confirm email" for testing).
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* EMPLOYEE ID (Only for Employee Account) */}
              {accountType === 'employee' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Employee ID <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      value={employeeId}
                      onChange={(e) => setEmployeeId(e.target.value)}
                      placeholder="e.g. EMP-9021"
                      className="w-full px-3.5 py-2 pl-9 rounded-lg border border-slate-200 text-xs text-slate-900 font-mono uppercase focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                    />
                    <BadgeCheck className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  </div>
                </div>
              )}

              {/* USER NAME / EMPLOYEE NAME */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {accountType === 'employee' ? 'Employee Name' : 'User Name'} <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={accountType === 'employee' ? 'e.g. Sarah Jenkins' : 'e.g. Alex Morgan'}
                    className="w-full px-3.5 py-2 pl-9 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                  />
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                </div>
              </div>

              {/* EMAIL ID */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email ID <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex.morgan@example.com"
                    className="w-full px-3.5 py-2 pl-9 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                  />
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                </div>
              </div>

              {/* ROLE & DEPARTMENT (Role-Based Access Control) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    System Role <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-900 bg-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                  >
                    {accountType === 'employee' ? (
                      <>
                        <option value="Service Desk Agent">Service Desk Agent</option>
                        <option value="IT Administrator">IT Administrator</option>
                      </>
                    ) : (
                      <option value="Enterprise Employee">Enterprise Employee (Portal User)</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Department <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-900 bg-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                  >
                    {accountType === 'employee' ? (
                      <>
                        <option value="Cloud Infrastructure & Security">Cloud Infrastructure & Security</option>
                        <option value="IT Service Desk">IT Service Desk</option>
                        <option value="Network Engineering">Network Engineering</option>
                        <option value="Database Reliability">Database Reliability</option>
                      </>
                    ) : (
                      <>
                        <option value="Global Operations">Global Operations</option>
                        <option value="Human Resources">Human Resources</option>
                        <option value="Finance & Accounting">Finance & Accounting</option>
                        <option value="Sales Operations">Sales Operations</option>
                      </>
                    )}
                  </select>
                </div>
              </div>

              {/* PHONE NO */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Phone No <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. +1 (555) 019-2834"
                    className="w-full px-3.5 py-2 pl-9 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                  />
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                </div>
              </div>

              {/* PASSWORD & CONFIRM PASSWORD */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3.5 py-2 pl-9 pr-8 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                    />
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Confirm Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3.5 py-2 pl-9 pr-8 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                    />
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-3">
                <button
                  type="submit"
                  disabled={isSubmitting || rateLimitSeconds > 0}
                  className="w-full py-2.5 bg-[#22995B] hover:bg-[#1C824C] active:bg-[#166B3E] text-white font-bold rounded-lg text-xs transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <span>Registering Account...</span>
                  ) : rateLimitSeconds > 0 ? (
                    <span>Please wait ({rateLimitSeconds}s)...</span>
                  ) : (
                    <>
                      <span>{accountType === 'employee' ? 'Register Employee Account' : 'Create User Account'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>

              <p className="text-[11px] text-center text-slate-500 pt-1">
                {accountType === 'employee' 
                  ? 'Employee account will be provisioned with IT Service Desk agent access.' 
                  : 'User account will be provisioned with standard ServiceNow portal privileges.'}
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
