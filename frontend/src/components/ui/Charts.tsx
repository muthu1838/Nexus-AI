interface SeriesPoint {
  label: string;
  value: number;
  secondary?: number;
}

export function SparkAreaChart({
  data,
  height = 170,
  primaryColor = "#8B5CF6",
  secondaryColor = "#22D3EE",
}: {
  data: SeriesPoint[];
  height?: number;
  primaryColor?: string;
  secondaryColor?: string;
}) {
  const width = 520;
  const padX = 24;
  const padY = 18;
  const maxVal = Math.max(...data.flatMap((d) => [d.value, d.secondary ?? 0]), 1);

  const toCoords = (vals: number[]) =>
    vals.map((v, idx) => {
      const x = padX + (idx / Math.max(vals.length - 1, 1)) * (width - padX * 2);
      const y = height - padY - (v / maxVal) * (height - padY * 2);
      return { x, y };
    });

  const p1 = toCoords(data.map((d) => d.value));
  const line1 = p1.map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x} ${pt.y}`).join(" ");
  const area1 = `${line1} L ${p1[p1.length - 1].x} ${height - padY} L ${p1[0].x} ${height - padY} Z`;

  const hasSecondary = data.some((d) => d.secondary !== undefined);
  const p2 = hasSecondary ? toCoords(data.map((d) => d.secondary ?? 0)) : [];
  const line2 = p2.map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x} ${pt.y}`).join(" ");

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
        <defs>
          <linearGradient id="nexusAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={primaryColor} stopOpacity="0.32" />
            <stop offset="100%" stopColor={primaryColor} stopOpacity="0.0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((ratio) => {
          const y = height - padY - ratio * (height - padY * 2);
          return (
            <line
              key={ratio}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="#283142"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
          );
        })}
        <path d={area1} fill="url(#nexusAreaGrad)" />
        <path d={line1} fill="none" stroke={primaryColor} strokeWidth="2.2" strokeLinecap="round" />
        {hasSecondary && (
          <path
            d={line2}
            fill="none"
            stroke={secondaryColor}
            strokeWidth="2"
            strokeDasharray="4 3"
            strokeLinecap="round"
          />
        )}
        {p1.map((pt, i) => (
          <g key={data[i].label}>
            <circle cx={pt.x} cy={pt.y} r="3" fill={primaryColor} />
            <text
              x={pt.x}
              y={height - 2}
              textAnchor="middle"
              className="fill-[#94A3B8] text-[10px]"
            >
              {data[i].label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function BarComparisonChart({
  data,
  color = "#22D3EE",
}: {
  data: { label: string; value: number }[];
  color?: string;
}) {
  const maxVal = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="space-y-3">
      {data.map((item) => (
        <div key={item.label} className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#F8FAFC] font-medium">{item.label}</span>
            <span className="text-[#94A3B8] font-mono">{item.value}%</span>
          </div>
          <div className="h-2 rounded-full bg-[#0B0D12] border border-[#283142] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${(item.value / maxVal) * 100}%`, backgroundColor: color }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
