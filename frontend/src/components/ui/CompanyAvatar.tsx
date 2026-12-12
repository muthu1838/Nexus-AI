interface CompanyAvatarProps {
  name: string;
  code: string;
  color: string;
  size?: "sm" | "md" | "lg";
}

const SIZES = {
  sm: "w-8 h-8 text-xs rounded-lg",
  md: "w-10 h-10 text-sm rounded-xl",
  lg: "w-12 h-12 text-base rounded-xl",
};

export function CompanyAvatar({ name, code, color, size = "md" }: CompanyAvatarProps) {
  return (
    <div
      title={name}
      className={`${SIZES[size]} flex items-center justify-center font-semibold text-white shrink-0 border border-white/10 shadow-sm`}
      style={{ backgroundColor: color }}
    >
      {code}
    </div>
  );
}
