import React from 'react';

interface SSOButtonsProps {
  onSelectSSO: (provider: 'microsoft' | 'google') => void;
  isLoading?: boolean;
}

export const SSOButtons: React.FC<SSOButtonsProps> = ({ onSelectSSO, isLoading = false }) => {
  return (
    <div className="space-y-3 w-full">
      {/* Microsoft Button */}
      <button
        type="button"
        disabled={isLoading}
        onClick={() => onSelectSSO('microsoft')}
        className="w-full p-2.5 bg-white/70 backdrop-blur-md border border-white/80 rounded-[10px] flex items-center justify-center gap-3 font-medium text-[14px] text-slate-700 hover:bg-white/90 hover:border-blue-200 hover:shadow-md active:bg-white transition-all duration-200 cursor-pointer shadow-xs disabled:opacity-60 disabled:cursor-not-allowed group"
      >
        {/* Official Microsoft 4-Color Tile SVG */}
        <svg className="w-[18px] h-[18px] flex-shrink-0 transition-transform group-hover:scale-105" viewBox="0 0 18 18">
          <path fill="#F25022" d="M0 0h8.5v8.5H0z" />
          <path fill="#7FBA00" d="M9.5 0H18v8.5H9.5z" />
          <path fill="#00A4EF" d="M0 9.5h8.5V18H0z" />
          <path fill="#FFB900" d="M9.5 9.5H18V18H9.5z" />
        </svg>
        <span>Continue with Microsoft</span>
      </button>

      {/* Google Button */}
      <button
        type="button"
        disabled={isLoading}
        onClick={() => onSelectSSO('google')}
        className="w-full p-2.5 bg-white/70 backdrop-blur-md border border-white/80 rounded-[10px] flex items-center justify-center gap-3 font-medium text-[14px] text-slate-700 hover:bg-white/90 hover:border-blue-200 hover:shadow-md active:bg-white transition-all duration-200 cursor-pointer shadow-xs disabled:opacity-60 disabled:cursor-not-allowed group"
      >
        {/* Official Google G Logo SVG */}
        <svg className="w-[18px] h-[18px] flex-shrink-0 transition-transform group-hover:scale-105" viewBox="0 0 18 18">
          <path d="M17.64 9.2c0-.63-.06-1.25-.16-1.84H9v3.47h4.84a4.14 4.14 0 0 1-1.8 2.71v2.26h2.91a8.78 8.78 0 0 0 2.69-6.6z" fill="#4285F4" />
          <path d="M9 18a8.64 8.64 0 0 0 5.97-2.2l-2.91-2.26c-.8.54-1.83.86-3.06.86-2.35 0-4.34-1.59-5.05-3.73H.95v2.33A9 9 0 0 0 9 18z" fill="#34A853" />
          <path d="M3.95 10.67A5.4 5.4 0 0 1 3.68 9c0-.58.1-1.15.27-1.67V5.01H.95A9 9 0 0 0 .95 12.99l3-2.32z" fill="#FBBC05" />
          <path d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .95 5.01L3.95 7.33C4.66 5.18 6.65 3.58 9 3.58z" fill="#EA4335" />
        </svg>
        <span>Continue with Google</span>
      </button>
    </div>
  );
};
