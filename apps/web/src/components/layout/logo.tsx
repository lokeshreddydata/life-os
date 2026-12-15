export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="relative flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-accent to-accent-2 shadow-sm">
        <span className="h-3 w-3 rounded-full border-2 border-white/90" />
      </span>
      {compact ? null : <span className="text-[15px] font-semibold tracking-[0.12em]">LIFEOS</span>}
    </span>
  );
}
