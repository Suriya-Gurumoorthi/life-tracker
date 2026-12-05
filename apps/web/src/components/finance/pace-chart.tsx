"use client";
import type { DailyPoint } from "@life/core/finance";
import { useTranslations } from "next-intl";
import * as React from "react";
import { money, moneyCompact, shortDate } from "@/lib/format";

/**
 * Cumulative spend this cycle (money green) against last cycle (neutral grey),
 * by day of cycle. One axis, two series, legend + crosshair tooltip.
 */
export function PaceChart({ current, previous, days }: { current: DailyPoint[]; previous: DailyPoint[]; days: number }) {
  const t = useTranslations("finance");
  const ref = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(600);
  const [hover, setHover] = React.useState<number | null>(null);
  const height = 220;
  const pad = { top: 12, right: 12, bottom: 24, left: 48 };

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setWidth(Math.max(280, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const maxY = Math.max(1, ...current.map((p) => p.cumulativeMinor), ...previous.map((p) => p.cumulativeMinor));
  const niceMax = niceCeil(maxY);
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const x = (i: number) => pad.left + (days <= 1 ? 0 : (i / (days - 1)) * innerW);
  const y = (v: number) => pad.top + innerH - (v / niceMax) * innerH;
  const path = (pts: DailyPoint[]) => pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.cumulativeMinor).toFixed(1)}`).join("");
  const ticks = [0, 0.5, 1].map((f) => f * niceMax);

  const last = current.length - 1;
  const hi = hover ?? last;
  const cur = current[hi];
  const prev = previous[hi];

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * width;
    const i = Math.round(((px - pad.left) / innerW) * (days - 1));
    setHover(Math.max(0, Math.min(Math.max(last, previous.length - 1), i)));
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-text-2">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full bg-money" />
          {t("thisCycle")}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full bg-text-3/60" />
          {t("lastCycle")}
        </span>
        <span className="ml-auto num text-text-3" aria-live="polite">
          {t("dayOfCycle", { day: hi + 1, days })}
          {cur && ` · ${shortDate(cur.date)}`}
        </span>
      </div>
      <div ref={ref} className="relative">
        <svg width="100%" viewBox={`0 0 ${width} ${height}`} className="block touch-none select-none" onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label={`${t("pace")}: ${money(current[last]?.cumulativeMinor ?? 0)} ${t("thisCycle")}, ${money(previous[last]?.cumulativeMinor ?? 0)} ${t("lastCycle")}`}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={pad.left} x2={width - pad.right} y1={y(v)} y2={y(v)} className="stroke-border" strokeWidth={1} strokeDasharray={v === 0 ? undefined : "2 4"} />
              <text x={pad.left - 8} y={y(v)} dy="0.32em" textAnchor="end" className="num fill-text-3 text-[11px]">
                {moneyCompact(v)}
              </text>
            </g>
          ))}
          {[0, Math.floor((days - 1) / 2), days - 1].map((i) => (
            <text key={i} x={x(i)} y={height - 6} textAnchor={i === 0 ? "start" : i === days - 1 ? "end" : "middle"} className="num fill-text-3 text-[11px]">
              {`Day ${i + 1}`}
            </text>
          ))}
          <path d={path(previous)} fill="none" className="stroke-text-3/50" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <path d={`${path(current)}L${x(last)},${y(0)}L${x(0)},${y(0)}Z`} className="fill-money/[0.07]" />
          <path d={path(current)} fill="none" className="stroke-money" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <line x1={x(hi)} x2={x(hi)} y1={pad.top} y2={pad.top + innerH} className="stroke-text-3/40" strokeWidth={1} />
          {prev && <circle cx={x(hi)} cy={y(prev.cumulativeMinor)} r={4} className="fill-text-3 stroke-surface" strokeWidth={2} />}
          {cur && <circle cx={x(hi)} cy={y(cur.cumulativeMinor)} r={4.5} className="fill-money stroke-surface" strokeWidth={2} />}
        </svg>
        <div className="pointer-events-none mt-2 grid grid-cols-2 gap-3 text-[12.5px]">
          <div>
            <p className="text-text-3">{t("thisCycle")}</p>
            <p className="num text-[15px] font-semibold text-text">{cur ? money(cur.cumulativeMinor) : "—"}</p>
          </div>
          <div>
            <p className="text-text-3">{t("lastCycle")}</p>
            <p className="num text-[15px] font-semibold text-text-2">{prev ? money(prev.cumulativeMinor) : "—"}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function niceCeil(v: number): number {
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / exp;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * exp;
}
