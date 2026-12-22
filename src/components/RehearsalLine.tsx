/**
 * The hold line in the rehearsal: one horizontal line, one segment per turn.
 * Steady segments are straight; as trust drops and defensiveness rises the
 * segment frays (zig-zags). An ended call breaks the line. Purely visual; the
 * text summary next to it carries the same information.
 */
export function RehearsalLine({ steadiness, ended }: { steadiness: number[]; ended: boolean }) {
  const pts = steadiness.length ? steadiness : [0.5];
  const W = 600;
  const H = 40;
  const seg = W / Math.max(pts.length, 1);
  let d = `M 0 ${H / 2}`;
  pts.forEach((s, i) => {
    const amp = Math.round((1 - s) * 14);
    const x0 = i * seg;
    const steps = 6;
    for (let k = 1; k <= steps; k++) {
      const x = x0 + (seg * k) / steps;
      const y = H / 2 + (k === steps ? 0 : (k % 2 ? -amp : amp));
      if (ended && i === pts.length - 1 && k > steps / 2) break;
      d += ` L ${x.toFixed(1)} ${y}`;
    }
  });
  const last = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-10 w-full" preserveAspectRatio="none" aria-hidden="true">
      <path d={d} fill="none" stroke={last < 0.35 ? "var(--differ)" : "var(--ink)"} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
