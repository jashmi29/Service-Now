import React, { useState, useEffect } from 'react';
import { X, KeyRound, ArrowLeft, CheckCircle2, Lock, ShieldAlert, Eye, EyeOff, UserCheck } from 'lucide-react';
import { findAccountByIdentifier, AccountRecord } from '../lib/idbDatabase';
import { resetPasswordInIDB } from '../lib/authStore';

interface ForgotPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultIdentifier?: string;
}

export const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({
  isOpen,
  onClose,
  defaultIdentifier = ''
}) => {
  const [step, setStep] = useState<'verify' | 'newPassword' | 'success'>('verify');
  const [identifier, setIdentifier] = useState(defaultIdentifier);
  const [matchedAccount, setMatchedAccount] = useState<AccountRecord | null>(null);
  
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setIdentifier(defaultIdentifier);
      setStep('verify');
      setMatchedAccount(null);
      setNewPassword('');
      setConfirmPassword('');
      setError('');
      setSuccessMsg('');
    }
  }, [isOpen, defaultIdentifier]);

  if (!isOpen) return null;

  const handleVerifyAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = identifier.trim();
    if (!cleanId) {
      setError('Please enter your Email, Username, or Employee ID.');
      return;
    }

    setError('');
    setIsSubmitting(true);

    try {
      const account = await findAccountByIdentifier(cleanId);
      setIsSubmitting(false);

      if (account) {
        setMatchedAccount(account);
        setStep('newPassword');
      } else {
        setError(`No account found matching "${cleanId}" in IndexedDB. Please check your inputs or create a new account.`);
      }
    } catch (err: any) {
      setIsSubmitting(false);
      setError(err?.message || 'Error searching database.');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedAccount) return;

    if (!newPassword) {
      setError('Please enter a new password.');
      return;
    }

    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match. Please re-enter.');
      return;
    }

    setError('');
    setIsSubmitting(true);

    try {
      const res = await resetPasswordInIDB(matchedAccount.email || matchedAccount.username || matchedAccount.employeeId || '', newPassword);
      setIsSubmitting(false);

      if (res.success) {
        setSuccessMsg(res.message);
        setStep('success');
      } else {
        setError(res.message);
      }
    } catch (err: any) {
      setIsSubmitting(false);
      setError(err?.message || 'Failed to update password.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs transition-opacity animate-in fade-in duration-200">
      <div 
        className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-100 p-6 sm:p-8 overflow-hidden transform transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" />
        </button>

        {step === 'verify' && (
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#22995B] flex items-center justify-center">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Forgot Password</h3>
                <p className="text-xs text-slate-500">IndexedDB Local Credential Recovery</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 mt-3 mb-5 leading-relaxed">
              Enter your Email address, Username, or Employee ID (e.g. <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded text-slate-700">EMP-9021</span> or <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded text-slate-700">e.vance</span>) to verify your account.
            </p>

            <form onSubmit={handleVerifyAccount} className="space-y-4">
              <div>
                <label htmlFor="reset-identifier" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email / Username / Employee ID
                </label>
                <div className="relative">
                  <input
                    id="reset-identifier"
                    type="text"
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Enter Email, Username, or Employee ID"
                    className="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#22995B] focus:border-[#22995B] transition-all font-medium"
                    autoFocus
                  />
                </div>
                {error && (
                  <p className="flex items-center gap-1.5 text-xs text-rose-600 font-medium mt-2">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 h-10 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 h-10 bg-[#22995B] hover:bg-[#1C824C] text-white rounded-xl text-xs font-semibold transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? 'Searching IndexedDB...' : 'Verify Account'}
                </button>
              </div>
            </form>
          </div>
        )}

        {step === 'newPassword' && matchedAccount && (
          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#22995B] flex items-center justify-center">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Set New Password</h3>
                <p className="text-xs text-emerald-600 font-medium">Account Verified: {matchedAccount.fullName}</p>
              </div>
            </div>

            <p className="text-xs text-slate-500 mb-4">
              Enter your new password below. It will be hashed and updated directly in IndexedDB.
            </p>

            <form onSubmit={handleResetPassword} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  New Password
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => { setNewPassword(e.target.value); if (error) setError(''); }}
                    placeholder="Enter at least 6 characters"
                    className="w-full pl-10 pr-10 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 bg-white focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B] transition-colors shadow-2xs font-medium"
                    autoFocus
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer p-0.5"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirm New Password
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => { setConfirmPassword(e.target.value); if (error) setError(''); }}
                    placeholder="Re-enter new password"
                    className="w-full pl-10 pr-10 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 bg-white focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B] transition-colors shadow-2xs font-medium"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {error && (
                <p className="flex items-center gap-1.5 text-xs text-rose-600 font-medium mt-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </p>
              )}

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep('verify')}
                  className="px-4 h-10 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 transition-all cursor-pointer flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 h-10 bg-[#22995B] hover:bg-[#1C824C] text-white rounded-xl text-xs font-semibold transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? 'Updating...' : 'Save New Password'}
                </button>
              </div>
            </form>
          </div>
        )}

        {step === 'success' && (
          <div className="text-center py-4">
            <div className="w-12 h-12 bg-emerald-100 text-[#22995B] rounded-full flex items-center justify-center mx-auto mb-3">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1">Password Updated</h3>
            <p className="text-xs text-slate-600 mb-6 leading-relaxed">
              {successMsg || 'Your password hash has been updated in IndexedDB. You can now log in with your new credentials.'}
            </p>
            <button
              onClick={onClose}
              className="w-full h-10 bg-[#22995B] hover:bg-[#1C824C] text-white rounded-xl text-xs font-semibold transition-all shadow-xs cursor-pointer"
            >
              Back to Login
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
