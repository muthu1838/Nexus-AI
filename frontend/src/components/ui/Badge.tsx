import { ReactNode } from "react";

type BadgeVariant = "neutral" | "primary" | "cyan" | "success" | "warning" | "error";

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: "bg-[#1A2130] text-[#94A3B8] border-[#283142]",
  primary: "bg-[#8B5CF6]/15 text-[#A78BFA] border-[#8B5CF6]/30",
  cyan: "bg-[#22D3EE]/15 text-[#22D3EE] border-[#22D3EE]/30",
  success: "bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30",
  warning: "bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30",
  error: "bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30",
};

interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
  dot?: boolean;
}

export function Badge({ children, variant = "neutral", className = "", dot = false }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {dot && <span className="w-1.5 h-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}
