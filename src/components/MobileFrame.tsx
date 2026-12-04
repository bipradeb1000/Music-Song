import React from "react";

interface MobileFrameProps {
  children: React.ReactNode;
}

export const MobileFrame: React.FC<MobileFrameProps> = ({ children }) => {
  return (
    <div className="w-full h-screen bg-slate-950 flex flex-col font-sans text-slate-100 selection:bg-blue-600 selection:text-white overflow-hidden">
      {/* Responsive Shell: Full-screen DAW workstation on desktop/laptop, clean mobile container on phones */}
      <div 
        id="studio-wrapper-shell"
        className="w-full h-full flex flex-col relative bg-slate-950 overflow-hidden"
      >
        {children}
      </div>
    </div>
  );
};

