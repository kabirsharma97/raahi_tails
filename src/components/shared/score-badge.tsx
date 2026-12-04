import { StatusBadge } from "./status-badge";

/** Screening score badge. Always shows coverage so a provisional score isn't mistaken for a full assessment. */
export function ScoreBadge({ score, coveragePct }: { score: string | null; coveragePct: string }) {
  if (score === null) return <span className="text-muted-foreground">Not scored</span>;
  const n = Number(score);
  const tone = n >= 70 ? "good" : n >= 50 ? "warn" : "bad";
  const partial = Number(coveragePct) < 100;
  return (
    <span className="inline-flex items-center gap-1.5">
      <StatusBadge tone={tone}>{score}/100</StatusBadge>
      {partial && <span className="text-xs text-muted-foreground">{Number(coveragePct).toFixed(0)}% scored</span>}
    </span>
  );
}
