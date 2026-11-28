import React from 'react';
import { X, ShieldCheck, FileText, Lock } from 'lucide-react';

interface LegalModalProps {
  isOpen: boolean;
  type: 'privacy' | 'terms' | null;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({ isOpen, type, onClose }) => {
  if (!isOpen || !type) return null;

  const isPrivacy = type === 'privacy';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs transition-opacity animate-in fade-in duration-200">
      <div 
        className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-100 p-6 sm:p-8 overflow-hidden max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              {isPrivacy ? <ShieldCheck className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {isPrivacy ? 'Enterprise Privacy Policy' : 'Terms of Service & Usage Policy'}
              </h3>
              <p className="text-xs text-slate-500">ServiceNow ITSM Access Standard v4.2</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto pr-2 space-y-4 text-xs text-slate-600 leading-relaxed custom-scrollbar flex-1">
          {isPrivacy ? (
            <>
              <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl text-blue-900 flex items-center gap-2">
                <Lock className="w-4 h-4 text-blue-600 flex-shrink-0" />
                <span>
                  <strong>SOC 2 Type II & GDPR Compliant:</strong> All authentication sessions are encrypted in transit via TLS 1.3 and stored using AES-256 zero-trust protocols.
                </span>
              </div>

              <h4 className="font-semibold text-slate-900 text-sm">1. Data Collection & Telemetry</h4>
              <p>
                When authenticating into the Apex ITSM Service Portal, enterprise security agents automatically record login timestamps, source IP addresses, browser user-agents, and SAML token claims for audit and regulatory compliance.
              </p>

              <h4 className="font-semibold text-slate-900 text-sm">2. Employee Data Protection</h4>
              <p>
                Employee profile metrics (Employee ID, Department, Single Sign-On attributes) are synchronized exclusively from your organization’s identity directory (Microsoft Entra ID / Google Workspace / Okta).
              </p>

              <h4 className="font-semibold text-slate-900 text-sm">3. Cookie & Session Policy</h4>
              <p>
                Strictly necessary HTTP-only authentication cookies are deployed to maintain continuous secure session authorization across Service Desk catalog requests and incident ticket views.
              </p>
            </>
          ) : (
            <>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium">
                Authorized Enterprise Personnel Only. Unauthorized access attempts are monitored and logged.
              </div>

              <h4 className="font-semibold text-slate-900 text-sm">1. Acceptable Use Policy</h4>
              <p>
                By accessing this Service Desk platform, you agree to comply with your organization’s Information Security & Acceptable Use guidelines. All actions performed within this portal are subject to security logging.
              </p>

              <h4 className="font-semibold text-slate-900 text-sm">2. Credential Security</h4>
              <p>
                You are responsible for keeping your multi-factor authentication hardware keys and passwords confidential. Never share password recovery tokens or OTP push authorizations with third parties.
              </p>

              <h4 className="font-semibold text-slate-900 text-sm">3. System Availability</h4>
              <p>
                Scheduled maintenance windows occur bi-weekly on Sundays between 02:00 and 04:00 UTC. Emergency hotfixes are communicated via internal IT announcements.
              </p>
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="pt-4 border-t border-slate-100 mt-4 flex justify-end flex-shrink-0">
          <button
            onClick={onClose}
            className="px-6 h-10 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl text-xs transition-all cursor-pointer"
          >
            I Understand
          </button>
        </div>
      </div>
    </div>
  );
};
