import React from 'react';

interface CompanyLogoProps {
  companyName?: string;
  portalSubtitle?: string;
}

export const CompanyLogo: React.FC<CompanyLogoProps> = ({
  companyName = 'ServiceNow',
  portalSubtitle = 'ITSM Ticketing Portal',
}) => {
  return (
    <div className="flex items-center gap-2.5">
      {/* ServiceNow Green Box Logo Icon */}
      <div className="w-8 h-8 rounded-lg bg-[#22995B] text-white flex items-center justify-center font-black text-lg shadow-xs tracking-tighter select-none">
        S
      </div>
      
      <div className="flex items-center gap-2">
        <span className="font-bold text-slate-900 text-xl tracking-tight">
          Service<span className="text-[#22995B]">Now</span>
        </span>
        {portalSubtitle && (
          <span className="text-xs text-slate-500 border-l border-slate-300 pl-2 font-normal hidden sm:inline">
            {portalSubtitle}
          </span>
        )}
      </div>
    </div>
  );
};




