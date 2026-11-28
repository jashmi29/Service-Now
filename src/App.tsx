import React, { useState, useEffect } from 'react';
import { Eye, EyeOff, Lock, Mail, ArrowRight, ShieldCheck, Check, User as UserIcon, Briefcase, BadgeCheck, KeyRound, Phone, UserPlus, Building, ShieldAlert } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { CompanyLogo } from './components/CompanyLogo';
import { ForgotPasswordModal } from './components/ForgotPasswordModal';
import { SupportModal } from './components/SupportModal';
import { LegalModal } from './components/LegalModal';
import { AuthenticatedDashboardPreview } from './components/AuthenticatedDashboardPreview';
import { User, ModalType } from './types';
import { 
  authenticateUser, 
  registerAccount, 
  getActiveUser, 
  signOutUser,
  isValidEmail,
  isValidPhone
} from './lib/authStore';
import { saveSession, ensureSeedAccountsInIDB } from './lib/idbDatabase';

export default function App() {
  // Navigation / View State
  const [viewMode, setViewMode] = useState<'login' | 'register'>('login');
  const [registerType, setRegisterType] = useState<'user' | 'employee'>('employee');
  const [currentPath, setCurrentPath] = useState<string>(window.location.pathname);

  // Common Login form fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Register form fields
  const [regFullName, setRegFullName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmpId, setRegEmpId] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirmPassword, setShowRegConfirmPassword] = useState(false);

  // States
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [modalType, setModalType] = useState<ModalType>(null);
  const [authenticatedUser, setAuthenticatedUser] = useState<User | null>(null);
  const [showSuccessToast, setShowSuccessToast] = useState(false);

  // Helper to update browser URL safely
  const navigateTo = (path: string) => {
    setCurrentPath(path);
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
  };

  // Load active session from IndexedDB & protect routes
  useEffect(() => {
    const initAuth = async () => {
      setIsLoading(true);
      try {
        await ensureSeedAccountsInIDB();
        let activeUser = await getActiveUser();
        const wasSignedOut = localStorage.getItem('user_signed_out') === 'true';

        if (!activeUser && !wasSignedOut) {
          // Default initial workspace admin session for Jashmi KS
          activeUser = {
            id: 'emp-668',
            name: 'Jashmi KS',
            email: 'jashmiks29@gmail.com',
            phone: '+1 555-0668',
            employeeId: 'EMP-668',
            role: 'IT Administrator',
            department: 'IT Service Management & Operations'
          };
          try {
            await saveSession('emp-668', true);
          } catch (sErr) {
            console.warn('Session save warning:', sErr);
          }
        }
        
        if (activeUser) {
          setAuthenticatedUser(activeUser);
          const isEmp = activeUser.role === 'Service Desk Agent' || activeUser.role === 'IT Administrator';
          const targetPath = isEmp ? '/employee' : '/user';
          if (currentPath === '/' || currentPath === '/login') {
            navigateTo(targetPath);
          }
        } else {
          setAuthenticatedUser(null);
          if (currentPath === '/employee' || currentPath === '/user') {
            navigateTo('/login');
          }
        }
      } catch (err) {
        console.warn('Error checking active session:', err);
      } finally {
        setIsLoading(false);
      }
    };

    initAuth();

    // Listen to browser Back/Forward navigation
    const handlePopState = () => {
      const path = window.location.pathname;
      setCurrentPath(path);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Handle protected routes redirection based on current state
  useEffect(() => {
    if (!authenticatedUser) {
      if (currentPath === '/employee' || currentPath === '/user') {
        navigateTo('/login');
      }
    } else {
      const isEmp = authenticatedUser.role === 'Service Desk Agent' || authenticatedUser.role === 'IT Administrator' || authenticatedUser.role === 'Manager' || authenticatedUser.role === 'Admin';
      if (isEmp && currentPath === '/user') {
        navigateTo('/employee');
      } else if (!isEmp && currentPath === '/employee') {
        navigateTo('/user');
      } else if (currentPath === '/login' || currentPath === '/') {
        navigateTo(isEmp ? '/employee' : '/user');
      }
    }
  }, [authenticatedUser, currentPath]);

  // Common Login Handler
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanId = identifier.trim();
    if (!cleanId) {
      setError('Please enter your Email, Username, or Employee ID.');
      return;
    }

    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setIsLoading(true);

    try {
      const res = await authenticateUser(cleanId, password, rememberMe);
      setIsLoading(false);

      if (res.success && res.user) {
        localStorage.removeItem('user_signed_out');
        const userObj: User = {
          id: res.user.id,
          name: res.user.fullName,
          email: res.user.email,
          phone: res.user.phoneNumber,
          employeeId: res.user.employeeId || 'USR-1001',
          role: res.user.role,
          department: res.user.department
        };

        setAuthenticatedUser(userObj);
        setShowSuccessToast(true);
        setTimeout(() => setShowSuccessToast(false), 4000);

        const isEmp = res.user.accountType === 'employee' || res.user.role === 'Service Desk Agent' || res.user.role === 'IT Administrator';
        navigateTo(isEmp ? '/employee' : '/user');
      } else {
        setError(res.error || 'Invalid credentials. Please try again.');
      }
    } catch (err: any) {
      setIsLoading(false);
      setError(err?.message || 'Authentication error. Please try again.');
    }
  };

  // Create Account Handler
  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (registerType === 'employee') {
      if (!regFullName.trim()) { setError('Please enter your full name.'); return; }
      if (!regEmpId.trim()) { setError('Please enter your Employee ID.'); return; }
      if (!regEmail.trim()) { setError('Please enter your work email address.'); return; }
      if (!isValidEmail(regEmail)) { setError('Please enter a valid work email address.'); return; }
      if (!regPhone.trim()) { setError('Please enter your phone number.'); return; }
      if (!isValidPhone(regPhone)) { setError('Please enter a valid phone number (at least 7 digits).'); return; }
    } else {
      if (!regUsername.trim()) { setError('Please enter a username.'); return; }
      if (regUsername.trim().length < 3) { setError('Username must be at least 3 characters long.'); return; }
      if (!regPhone.trim()) { setError('Please enter your phone number.'); return; }
      if (!isValidPhone(regPhone)) { setError('Please enter a valid phone number (at least 7 digits).'); return; }
      if (regEmail.trim() && !isValidEmail(regEmail)) { setError('Please enter a valid email address.'); return; }
    }

    if (!regPassword) { setError('Please enter a password.'); return; }
    if (regPassword.length < 6) { setError('Password must be at least 6 characters long.'); return; }
    if (regPassword !== regConfirmPassword) { setError('Passwords do not match. Please re-enter.'); return; }

    setIsLoading(true);

    try {
      const createdAccount = await registerAccount({
        accountType: registerType,
        fullName: registerType === 'employee' ? regFullName.trim() : (regFullName.trim() || regUsername.trim()),
        username: registerType === 'user' ? regUsername.trim() : undefined,
        employeeId: registerType === 'employee' ? regEmpId.trim() : undefined,
        email: regEmail.trim(),
        phone: regPhone.trim(),
        password: regPassword,
        confirmPassword: regConfirmPassword,
        role: registerType === 'employee' ? 'Service Desk Agent' : 'Enterprise Employee',
        department: registerType === 'employee' ? 'Cloud Infrastructure & Security' : 'Global Operations'
      });

      setIsLoading(false);
      localStorage.removeItem('user_signed_out');

      const userObj: User = {
        id: createdAccount.id,
        name: createdAccount.fullName,
        email: createdAccount.email,
        phone: createdAccount.phoneNumber,
        employeeId: createdAccount.employeeId || 'USR-1001',
        role: createdAccount.role,
        department: createdAccount.department
      };

      setAuthenticatedUser(userObj);
      setShowSuccessToast(true);
      setTimeout(() => setShowSuccessToast(false), 4000);

      navigateTo(registerType === 'employee' ? '/employee' : '/user');
    } catch (err: any) {
      setIsLoading(false);
      setError(err?.message || 'Registration failed. Please verify your details.');
    }
  };

  // Sign Out Handler
  const handleSignOut = async () => {
    localStorage.setItem('user_signed_out', 'true');
    await signOutUser();
    setAuthenticatedUser(null);
    navigateTo('/login');
  };

  // If authenticated and on protected route, show the ServiceNow Portal
  if (authenticatedUser && (currentPath === '/employee' || currentPath === '/user')) {
    return (
      <AuthenticatedDashboardPreview
        user={authenticatedUser}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-slate-800 flex flex-col justify-between font-sans selection:bg-emerald-100 selection:text-emerald-900">
      
      {/* Top Header Bar */}
      <header className="w-full bg-white border-b border-slate-200/80 px-6 py-3 flex items-center justify-between">
        <CompanyLogo portalSubtitle="" />
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span>ServiceNow Enterprise Cloud • Washington DC</span>
        </div>
      </header>

      {/* Main Centered Auth Card */}
      <main className="w-full flex-1 flex items-center justify-center p-4 sm:p-6 my-6">
        <div className="w-full max-w-[440px] bg-white rounded-2xl shadow-sm border border-slate-200/90 p-8 transition-all">
          
          {/* Logo & Header Text */}
          <div className="text-center mb-6">
            <div className="flex justify-center mb-3">
              <CompanyLogo portalSubtitle="" />
            </div>
            <p className="text-xs text-slate-500 font-medium">
              {viewMode === 'login' && 'Sign in using your Email, Username, or Employee ID.'}
              {viewMode === 'register' && (registerType === 'employee' ? 'Create Employee Account' : 'Create User Account')}
            </p>
          </div>

          {/* Error Alert Box */}
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Sliding Login / Register View */}
          <AnimatePresence mode="wait">
            {viewMode === 'login' ? (
              <motion.div
                key="common-login-section"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.15 }}
              >
                {/* Segmented Switcher Tabs for Login Type */}
                <div className="p-1 bg-[#F1F5F9] rounded-xl mb-5 flex items-center border border-slate-200/60 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => { setRegisterType('employee'); setError(''); }}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      registerType === 'employee' 
                        ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80' 
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#22995B]" />
                    <span>Employee Login</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setRegisterType('user'); setError(''); }}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      registerType === 'user' 
                        ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80' 
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <UserIcon className="w-3.5 h-3.5 text-[#22995B]" />
                    <span>User Login</span>
                  </button>
                </div>

                {/* Single Login Form */}
                <form onSubmit={handleSignIn} className="space-y-4">
                  {/* Common Identifier Field */}
                  <div>
                    <label 
                      htmlFor="identifier" 
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      {registerType === 'employee' ? 'Work Email / Employee ID' : 'Username / Email'}
                    </label>
                    <div className="relative">
                      <input
                        id="identifier"
                        type="text"
                        required
                        value={identifier}
                        onChange={(e) => {
                          setIdentifier(e.target.value);
                          if (error) setError('');
                        }}
                        placeholder={registerType === 'employee' ? "e.g. EMP-668, jashmiks29@gmail.com, or EMP-9021" : "e.g. jashmi, e.vance, or user@example.com"}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 bg-white focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B] transition-colors shadow-2xs font-medium"
                        autoComplete="username"
                        autoFocus
                      />
                      {registerType === 'employee' ? (
                        <Building className="w-4 h-4 text-[#22995B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      ) : (
                        <UserIcon className="w-4 h-4 text-[#22995B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      )}
                    </div>
                  </div>

                  {/* Password Field */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label 
                        htmlFor="password" 
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => setModalType('forgotPassword')}
                        className="text-xs font-medium text-[#22995B] hover:underline cursor-pointer"
                      >
                        Forgot Password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (error) setError('');
                        }}
                        placeholder="Enter your password"
                        className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 bg-white focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B] transition-colors shadow-2xs font-medium"
                        autoComplete="current-password"
                      />
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer p-0.5"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Remember Me Checkbox */}
                  <div className="flex items-center pt-1">
                    <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-slate-600">
                      <input
                        type="checkbox"
                        id="remember"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-[#22995B] focus:ring-[#22995B]/20 cursor-pointer"
                      />
                      <span>Remember Me</span>
                    </label>
                  </div>

                  {/* Primary Sign In Button */}
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full py-2.5 bg-[#22995B] hover:bg-[#1C824C] active:bg-[#166B3E] text-white font-semibold rounded-xl text-sm transition-colors shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed mt-2"
                  >
                    {isLoading ? (
                      <span className="flex items-center gap-2">
                        <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        Authenticating...
                      </span>
                    ) : (
                      <span className="flex items-center gap-1.5">
                        <span>Sign In</span>
                        <ArrowRight className="w-4 h-4" />
                      </span>
                    )}
                  </button>
                </form>

                {/* Create Account Link */}
                <div className="mt-6 pt-4 border-t border-slate-100 text-center">
                  <p className="text-xs text-slate-600">
                    Don't have an account?{' '}
                    <button
                      type="button"
                      onClick={() => { setViewMode('register'); setError(''); }}
                      className="font-bold text-[#22995B] hover:underline cursor-pointer"
                    >
                      Create Account
                    </button>
                  </p>
                </div>
              </motion.div>
            ) : (
              /* IN-PAGE REGISTER FORM FOR EMPLOYEE & USER ACCOUNTS */
              <motion.div
                key="register-section"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.15 }}
              >
                {/* Segmented Switcher Tabs for Account Type */}
                <div className="p-1 bg-[#F1F5F9] rounded-xl mb-5 flex items-center border border-slate-200/60 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => { setRegisterType('employee'); setError(''); }}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      registerType === 'employee' 
                        ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80' 
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#22995B]" />
                    <span>Employee</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setRegisterType('user'); setError(''); }}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      registerType === 'user' 
                        ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80' 
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <UserIcon className="w-3.5 h-3.5 text-[#22995B]" />
                    <span>User</span>
                  </button>
                </div>

                <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                  {/* EMPLOYEE REGISTRATION FIELDS */}
                  {registerType === 'employee' ? (
                    <>
                      {/* Full Name */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Full Name
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            required
                            value={regFullName}
                            onChange={(e) => { setRegFullName(e.target.value); if (error) setError(''); }}
                            placeholder="Enter full name"
                            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 bg-white focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B] transition-colors shadow-2xs font-medium"
                          />
                          <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      </div>

                      {/* Employee ID */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Employee ID
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            required
                            value={regEmpId}
                            onChange={(e) => { setRegEmpId(e.target.value); if (error) setError(''); }}
                            placeholder="e.g. EMP-9021"
                            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 bg-white focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B] transition-colors shadow-2xs font-medium"
                          />
                          <Building className="w-4 h-4 text-[#22995B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      </div>

                      {/* Work Email */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Work Email
                        </label>
                        <div className="relative">
                          <input
                            type="email"
                            required
                            value={regEmail}
                            onChange={(e) => { setRegEmail(e.target.value); if (error) setError(''); }}
                            placeholder="name@servicenow.com"
                            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 bg-white focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B] transition-colors shadow-2xs font-medium"
                          />
                          <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      </div>

                      {/* Phone Number */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Phone Number
                        </label>
                        <div className="relative">
                          <input
                            type="tel"
                            required
                            value={regPhone}
                            onChange={(e) => { setRegPhone(e.target.value); if (error) setError(''); }}
                            placeholder="+1 (555) 000-0000"
                            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 bg-white focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B] transition-colors shadow-2xs font-medium"
                          />
                          <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      </div>
                    </>
                  ) : (
                    /* USER REGISTRATION FIELDS */
                    <>
                      {/* Username */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Username
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            required
                            value={regUsername}
                            onChange={(e) => { setRegUsername(e.target.value); if (error) setError(''); }}
                            placeholder="Choose a username"
                            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 bg-white focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B] transition-colors shadow-2xs font-medium"
                          />
                          <UserIcon className="w-4 h-4 text-[#22995B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      </div>

                      {/* Phone Number */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Phone Number
                        </label>
                        <div className="relative">
                          <input
                            type="tel"
                            required
                            value={regPhone}
                            onChange={(e) => { setRegPhone(e.target.value); if (error) setError(''); }}
                            placeholder="+1 (555) 000-0000"
                            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 bg-white focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B] transition-colors shadow-2xs font-medium"
                          />
                          <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      </div>

                      {/* Email Address (Optional) */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Email Address (Optional)
                        </label>
                        <div className="relative">
                          <input
                            type="email"
                            value={regEmail}
                            onChange={(e) => { setRegEmail(e.target.value); if (error) setError(''); }}
                            placeholder="Enter email address"
                            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 bg-white focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B] transition-colors shadow-2xs font-medium"
                          />
                          <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      </div>
                    </>
                  )}

                  {/* Password Field */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        type={showRegPassword ? 'text' : 'password'}
                        required
                        value={regPassword}
                        onChange={(e) => { setRegPassword(e.target.value); if (error) setError(''); }}
                        placeholder="At least 6 characters"
                        className="w-full pl-10 pr-10 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 bg-white focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B] transition-colors shadow-2xs font-medium"
                      />
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword(!showRegPassword)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer p-0.5"
                      >
                        {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Confirm Password Field */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <input
                        type={showRegConfirmPassword ? 'text' : 'password'}
                        required
                        value={regConfirmPassword}
                        onChange={(e) => { setRegConfirmPassword(e.target.value); if (error) setError(''); }}
                        placeholder="Re-enter password"
                        className="w-full pl-10 pr-10 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 bg-white focus:outline-none focus:border-[#22995B] focus:ring-1 focus:ring-[#22995B] transition-colors shadow-2xs font-medium"
                      />
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <button
                        type="button"
                        onClick={() => setShowRegConfirmPassword(!showRegConfirmPassword)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer p-0.5"
                      >
                        {showRegConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Create Account Button */}
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full py-2.5 bg-[#22995B] hover:bg-[#1C824C] active:bg-[#166B3E] text-white font-bold rounded-xl text-xs transition-colors shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed mt-3"
                  >
                    {isLoading ? (
                      <span className="flex items-center gap-2">
                        <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        Creating Account...
                      </span>
                    ) : (
                      <span className="flex items-center gap-1.5">
                        <UserPlus className="w-4 h-4" />
                        <span>Create Account</span>
                      </span>
                    )}
                  </button>

                  {/* Back to Login link */}
                  <div className="mt-4 pt-3 border-t border-slate-100 text-center">
                    <p className="text-xs text-slate-600">
                      Already have an account?{' '}
                      <button
                        type="button"
                        onClick={() => { setViewMode('login'); setError(''); }}
                        className="font-bold text-[#22995B] hover:underline cursor-pointer"
                      >
                        Back to Login
                      </button>
                    </p>
                  </div>
                </form>
              </motion.div>
            )}
          </AnimatePresence>

        </div>
      </main>

      {/* Footer */}
      <footer className="w-full border-t border-slate-200/80 bg-white py-4 px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
        <div>
          © 2026 ServiceNow, Inc. All rights reserved.
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={() => setModalType('privacy')}
            className="hover:text-slate-800 transition-colors cursor-pointer"
          >
            Privacy Policy
          </button>
          <span>•</span>
          <button
            onClick={() => setModalType('terms')}
            className="hover:text-slate-800 transition-colors cursor-pointer"
          >
            Terms of Use
          </button>
        </div>
      </footer>

      {/* Modals */}
      <ForgotPasswordModal
        isOpen={modalType === 'forgotPassword'}
        onClose={() => setModalType(null)}
        defaultIdentifier={identifier}
      />

      <SupportModal
        isOpen={modalType === 'support'}
        onClose={() => setModalType(null)}
      />

      <LegalModal
        isOpen={modalType === 'privacy' || modalType === 'terms'}
        type={modalType === 'privacy' ? 'privacy' : modalType === 'terms' ? 'terms' : null}
        onClose={() => setModalType(null)}
      />
    </div>
  );
}
