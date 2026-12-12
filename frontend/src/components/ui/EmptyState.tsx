import { ReactNode } from "react";

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="nexus-card p-10 flex flex-col items-center justify-center text-center">
      <div className="w-12 h-12 rounded-xl bg-[#1A2130] border border-[#283142] flex items-center justify-center text-[#94A3B8] mb-4">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-[#F8FAFC]">{title}</h3>
      <p className="text-sm text-[#94A3B8] mt-1 max-w-md">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
