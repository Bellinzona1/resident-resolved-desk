import { cn } from "@/lib/utils";
import { STATUS_META, TONE_CLASSES, type ClaimStatus } from "@/lib/nexa";

export function StatusChip({ status, className }: { status: ClaimStatus; className?: string }) {
  const meta = STATUS_META[status];
  const tone = TONE_CLASSES[meta.tone];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium",
        tone.chip,
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", tone.dot)} />
      {meta.label}
    </span>
  );
}

export function StatusDot({ status }: { status: ClaimStatus }) {
  const meta = STATUS_META[status];
  const tone = TONE_CLASSES[meta.tone];
  return <span className={cn("size-3 shrink-0 rounded-full", tone.dot, tone.glow)} />;
}
