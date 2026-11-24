export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-label="JARD" className="text-foreground">
      <rect x="1" y="1" width="30" height="30" rx="7" fill="currentColor" />
      <g className="text-background" fill="currentColor">
        <rect x="7" y="9" width="2" height="14" /><rect x="11" y="9" width="1" height="14" />
        <rect x="14" y="9" width="3" height="14" /><rect x="19" y="9" width="1" height="14" />
        <rect x="22" y="9" width="3" height="10" />
      </g>
    </svg>
  );
}
