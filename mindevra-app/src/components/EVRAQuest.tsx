import { useMemo, useState, useEffect, useCallback } from "react";
import { useEVRA } from "@/hooks/use-evra";
import { EVRA_STATE_CONFIGS } from "@/types";
import { cn } from "@/lib/utils";

/* ═══════════════════════════════════════════════════════════════════
   MIND TREE — STAGE DEFINITIONS
   ═══════════════════════════════════════════════════════════════════ */

type TreeStage = "seed" | "leaves" | "young" | "growing" | "full";

interface StageConfig {
  id: TreeStage;
  label: string;
  microText: string;
}

const STAGES: StageConfig[] = [
  { id: "seed",    label: "Seed",         microText: "Your growth has started" },
  { id: "leaves",  label: "Leaves",       microText: "Progress is taking shape" },
  { id: "young",   label: "Young Trunk",  microText: "You're building something steady" },
  { id: "growing", label: "Growing Tree", microText: "Consistency is shaping you" },
  { id: "full",    label: "Full Tree",    microText: "A cycle complete — you've grown" },
];

function getTreeStage(growthDay: number): TreeStage {
  if (growthDay <= 3) return "seed";
  if (growthDay <= 7) return "leaves";
  if (growthDay <= 14) return "young";
  if (growthDay <= 21) return "growing";
  return "full";
}

/* ═══════════════════════════════════════════════════════════════════
   SVG TREE VISUALS — sharp, modern, slightly stylised
   ═══════════════════════════════════════════════════════════════════ */

function TreeSVG({ stage, color, pulse }: { stage: TreeStage; color: string; pulse: boolean }) {
  const base = "transition-all duration-300";
  const pulseClass = pulse ? "animate-tree-pulse" : "";

  return (
    <svg
      viewBox="0 0 200 260"
      width="180"
      height="234"
      className={cn(base, pulseClass)}
      style={{ filter: pulse ? `drop-shadow(0 0 8px ${color}40)` : "none" }}
    >
      {/* Ground line */}
      <line x1="40" y1="240" x2="160" y2="240" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />

      {/* Trunk — grows with stage */}
      {stage !== "seed" && (
        <rect
          x="95"
          y={stage === "leaves" ? 200 : stage === "young" ? 160 : stage === "growing" ? 120 : 100}
          width="10"
          rx="3"
          height={stage === "leaves" ? 40 : stage === "young" ? 80 : stage === "growing" ? 120 : 140}
          fill="rgba(255,255,255,0.12)"
          className="transition-all duration-500"
        />
      )}

      {/* Seed */}
      {stage === "seed" && (
        <g>
          <ellipse cx="100" cy="225" rx="12" ry="8" fill={color} opacity={0.25} />
          <ellipse cx="100" cy="222" rx="8" ry="6" fill={color} opacity={0.5} />
          <circle cx="100" cy="220" r="4" fill={color} opacity={0.8} />
        </g>
      )}

      {/* Leaves stage — small sprout */}
      {stage === "leaves" && (
        <g>
          <ellipse cx="100" cy="192" rx="18" ry="14" fill={color} opacity={0.2} />
          <ellipse cx="92" cy="195" rx="10" ry="8" fill={color} opacity={0.35} />
          <ellipse cx="108" cy="195" rx="10" ry="8" fill={color} opacity={0.35} />
          <ellipse cx="100" cy="188" rx="8" ry="6" fill={color} opacity={0.5} />
        </g>
      )}

      {/* Young trunk — small canopy */}
      {stage === "young" && (
        <g>
          <ellipse cx="100" cy="148" rx="32" ry="24" fill={color} opacity={0.12} />
          <ellipse cx="88" cy="155" rx="18" ry="14" fill={color} opacity={0.25} />
          <ellipse cx="112" cy="155" rx="18" ry="14" fill={color} opacity={0.25} />
          <ellipse cx="100" cy="142" rx="22" ry="16" fill={color} opacity={0.35} />
          <ellipse cx="100" cy="138" rx="14" ry="10" fill={color} opacity={0.5} />
        </g>
      )}

      {/* Growing tree — fuller canopy */}
      {stage === "growing" && (
        <g>
          <ellipse cx="100" cy="105" rx="48" ry="38" fill={color} opacity={0.08} />
          <ellipse cx="78" cy="118" rx="24" ry="18" fill={color} opacity={0.18} />
          <ellipse cx="122" cy="118" rx="24" ry="18" fill={color} opacity={0.18} />
          <ellipse cx="100" cy="100" rx="36" ry="28" fill={color} opacity={0.28} />
          <ellipse cx="88" cy="108" rx="20" ry="16" fill={color} opacity={0.35} />
          <ellipse cx="112" cy="108" rx="20" ry="16" fill={color} opacity={0.35} />
          <ellipse cx="100" cy="92" rx="24" ry="18" fill={color} opacity={0.45} />
        </g>
      )}

      {/* Full tree — complete canopy */}
      {stage === "full" && (
        <g>
          <ellipse cx="100" cy="80" rx="60" ry="50" fill={color} opacity={0.06} />
          <ellipse cx="70" cy="100" rx="28" ry="22" fill={color} opacity={0.14} />
          <ellipse cx="130" cy="100" rx="28" ry="22" fill={color} opacity={0.14} />
          <ellipse cx="100" cy="75" rx="44" ry="36" fill={color} opacity={0.22} />
          <ellipse cx="80" cy="88" rx="24" ry="18" fill={color} opacity={0.3} />
          <ellipse cx="120" cy="88" rx="24" ry="18" fill={color} opacity={0.3} />
          <ellipse cx="100" cy="68" rx="32" ry="24" fill={color} opacity={0.4} />
          <ellipse cx="100" cy="60" rx="20" ry="16" fill={color} opacity={0.55} />
        </g>
      )}
    </svg>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   MIND CIRCLE PLACEHOLDERS
   ═══════════════════════════════════════════════════════════════════ */

function MindCirclePlaceholders({ color }: { color: string }) {
  const circles = [
    { x: 50, y: 45, r: 20 },
    { x: 130, y: 35, r: 16 },
    { x: 90, y: 95, r: 18 },
    { x: 160, y: 80, r: 14 },
    { x: 30, y: 100, r: 15 },
  ];

  return (
    <svg viewBox="0 0 200 140" width="200" height="140" className="mx-auto">
      {/* Connection lines */}
      {circles.map((c, i) =>
        circles.slice(i + 1).map((c2, j) => (
          <line
            key={`${i}-${j}`}
            x1={c.x} y1={c.y} x2={c2.x} y2={c2.y}
            stroke={color}
            strokeWidth="0.5"
            opacity={0.08}
          />
        ))
      )}
      {/* Circles */}
      {circles.map((c, i) => (
        <g key={i}>
          <circle cx={c.x} cy={c.y} r={c.r} fill={color} opacity={0.06 + i * 0.02} />
          <circle cx={c.x} cy={c.y} r={c.r} fill="none" stroke={color} strokeWidth="0.8" opacity={0.15 + i * 0.03} />
          <circle cx={c.x} cy={c.y} r={c.r * 0.35} fill={color} opacity={0.2 + i * 0.04} />
        </g>
      ))}
    </svg>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   EVRA QUEST — MAIN COMPONENT
   ═══════════════════════════════════════════════════════════════════ */

export function EVRAQuest() {
  const { state, rawHistory, todayCheckin, uniqueCheckinDays } = useEVRA();
  const config = EVRA_STATE_CONFIGS[state];
  const [visible, setVisible] = useState(false);
  const [treePulse, setTreePulse] = useState(false);
  const [circleToast, setCircleToast] = useState(false);

  useEffect(() => {
    requestAnimationFrame(() => setVisible(true));
  }, []);

  /* ─── Mind Tree computation (unique check-in dates, NOT elapsed days) ─── */
  const treeData = useMemo(() => {
    if (uniqueCheckinDays === 0) {
      return { daysActive: 0, growthDay: 0, cycle: 0, stage: "seed" as TreeStage, progress: 0 };
    }

    const growthDay = uniqueCheckinDays % 30 === 0 ? 30 : uniqueCheckinDays % 30;
    const cycle = Math.floor((uniqueCheckinDays - 1) / 30);
    const stage = getTreeStage(growthDay);
    const progress = Math.round(((growthDay) / 30) * 100);

    return { daysActive: uniqueCheckinDays, growthDay, cycle, stage, progress };
  }, [uniqueCheckinDays]);

  const stageConfig = STAGES.find((s) => s.id === treeData.stage) ?? STAGES[0];

  // Pulse tree after check-in (detect todayCheckin change)
  const triggerPulse = useCallback(() => {
    setTreePulse(true);
    setTimeout(() => setTreePulse(false), 300);
  }, []);

  useEffect(() => {
    if (todayCheckin) triggerPulse();
  }, [todayCheckin, triggerPulse]);

  return (
    <div
      className={cn(
        "flex flex-col gap-6 py-4 px-4 max-w-md mx-auto transition-all duration-700 antialiased",
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
      )}
      style={{ WebkitFontSmoothing: "antialiased", MozOsxFontSmoothing: "grayscale" } as React.CSSProperties}
    >
      {/* Header */}
      <div className="text-center space-y-2">
        <h1 className="text-[22px] font-semibold tracking-tight text-white">
          EVRA Quest
        </h1>
        <p className="text-[12px] leading-relaxed max-w-[280px] mx-auto text-white/60">
          This is your growth journey. Every check-in shapes how you evolve over time.
        </p>
      </div>

      {/* ═══ SECTION 1: MIND TREE ═══ */}
      <section
        className="rounded-2xl border border-white/[0.08] p-5 space-y-5"
        style={{ background: "rgba(0,0,0,0.45)" }}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[13px] font-semibold uppercase tracking-[0.15em] text-white">
            Mind Tree
          </h3>
          {treeData.cycle > 0 && (
            <span
              className="text-[10px] font-semibold uppercase tracking-widest px-2 py-0.5 rounded-full border"
              style={{
                color: config.color,
                borderColor: `${config.color}33`,
                background: `${config.color}11`,
              }}
            >
              Cycle {treeData.cycle + 1}
            </span>
          )}
        </div>

        {/* Tree visual */}
        <div className="flex justify-center py-2">
          <TreeSVG stage={treeData.stage} color={config.color} pulse={treePulse} />
        </div>

        {/* Stage label + micro text */}
        <div className="text-center space-y-1">
          <p className="text-[12px] font-semibold uppercase tracking-[0.12em]" style={{ color: config.color }}>
            {stageConfig.label}
          </p>
          <p className="text-[11px] leading-relaxed text-white/60">
            {treeData.daysActive === 0
              ? "Check in to plant your first seed"
              : treeData.growthDay === 30
              ? "A new cycle begins"
              : stageConfig.microText}
          </p>
        </div>

        {/* Progress bar */}
        <div className="space-y-2">
          <div className="relative h-[3px] rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.08)" }}>
            <div
              className="absolute inset-y-0 left-0 rounded-full transition-all duration-500 ease-out"
              style={{
                width: `${Math.max(treeData.progress, rawHistory.length > 0 ? 3 : 0)}%`,
                background: `linear-gradient(90deg, ${config.color}88, ${config.color})`,
              }}
            />
            {treeData.progress > 5 && (
              <div
                className="absolute top-0 h-full w-[2px] rounded-full transition-all duration-500"
                style={{
                  left: `${treeData.progress}%`,
                  background: config.color,
                  boxShadow: `0 0 4px ${config.color}60`,
                }}
              />
            )}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[10px] tabular-nums text-white/40">
              Day {treeData.growthDay} of 30
            </span>
            <span className="text-[10px] tabular-nums font-semibold" style={{ color: config.color }}>
              {treeData.progress}%
            </span>
          </div>
        </div>

        {/* Cycle complete notice */}
        {treeData.growthDay === 30 && treeData.cycle >= 1 && (
          <div
            className="rounded-xl border border-white/[0.08] px-4 py-3 text-center"
            style={{ background: "rgba(0,0,0,0.3)" }}
          >
            <p className="text-[11px] leading-relaxed text-white/70">
              Cycle complete. A new cycle begins.
            </p>
          </div>
        )}
      </section>

      {/* ═══ SECTION 2: MIND CIRCLE (TEASER) ═══ */}
      <section
        className="rounded-2xl border border-white/[0.08] p-5 space-y-5"
        style={{ background: "rgba(0,0,0,0.45)" }}
      >
        <div className="text-center space-y-1.5">
          <h3 className="text-[13px] font-semibold uppercase tracking-[0.15em] text-white">
            Mind Circle
          </h3>
          <p className="text-[11px] leading-relaxed text-white/55">
            Grow together, stay aligned
          </p>
        </div>

        {/* Placeholders visual */}
        <div className="py-1">
          <MindCirclePlaceholders color={config.color} />
        </div>

        {/* How it works */}
        <div className="space-y-2">
          {[
            "Invite trusted people",
            "See their growth progress",
            "Stay consistent together",
          ].map((text, i) => (
            <div key={i} className="flex items-center gap-3 px-1">
              <div
                className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                style={{ background: `${config.color}15`, border: `1px solid ${config.color}25` }}
              >
                <span className="text-[9px] font-bold" style={{ color: config.color }}>{i + 1}</span>
              </div>
              <p className="text-[11px] text-white/65">{text}</p>
            </div>
          ))}
        </div>

        {/* Status badge */}
        <div className="flex justify-center">
          <span className="text-[9px] font-semibold uppercase tracking-[0.2em] px-3 py-1 rounded-full border border-white/[0.1] text-white/40" style={{ background: "rgba(255,255,255,0.03)" }}>
            Coming Soon · Premium
          </span>
        </div>

        {/* CTA button (disabled) */}
        <button
          onClick={() => {
            setCircleToast(true);
            setTimeout(() => setCircleToast(false), 3000);
          }}
          className="w-full py-2.5 rounded-xl text-[12px] font-semibold uppercase tracking-[0.15em] transition-all duration-300 border border-white/[0.1] text-white hover:bg-white/[0.06]"
          style={{ background: "rgba(255,255,255,0.04)" }}
        >
          Invite Your Circle
        </button>

        {/* Toast */}
        {circleToast && (
          <div
            className="rounded-xl border border-white/[0.1] px-4 py-3 text-center animate-in fade-in slide-in-from-bottom-1 duration-300"
            style={{ background: "rgba(0,0,0,0.4)" }}
          >
            <p className="text-[11px] leading-relaxed text-white/75">
              Mind Circle is coming soon. We're building a better way to grow together.
            </p>
          </div>
        )}
      </section>

      <div className="h-6" />
    </div>
  );
}
