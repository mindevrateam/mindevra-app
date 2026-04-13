import { useState, useEffect } from "react";
import { useEVRA } from "@/hooks/use-evra";
import { EVRA_STATE_CONFIGS } from "@/types";
import type { EVRAState } from "@/types";
import { TrendingUp, Target, Zap } from "lucide-react";
import { cn } from "@/lib/utils";

/* ─── 30-day growth content: [action, insight, apply] ─── */
const DAILY_GROWTH: [string, string, string][] = [
  ["Make one clear decision you've been delaying.", "Clarity grows when action replaces hesitation.", "Move forward even if it's small."],
  ["Slow down and observe your thoughts.", "Awareness creates control.", "Notice without reacting."],
  ["Reach out to someone intentionally.", "Connection strengthens your state.", "Send a message or check in."],
  ["Organise one area of your life.", "Order reduces mental load.", "Start with something simple."],
  ["Pause before reacting today.", "Control builds confidence.", "Respond, don't rush."],
  ["Do something that builds your future self.", "Small effort compounds.", "Even 10 minutes matters."],
  ["Reflect on what worked this week.", "Progress comes from awareness.", "Adjust forward, not backward."],
  ["Simplify your priorities today.", "Focus creates power.", "Do less, but better."],
  ["Take a break without guilt.", "Recovery fuels performance.", "Rest is productive."],
  ["Say no to something unnecessary.", "Boundaries protect your energy.", "Choose what matters."],
  ["Act before overthinking.", "Momentum beats hesitation.", "Start imperfectly."],
  ["Notice your energy patterns.", "Awareness builds control.", "Track how you feel."],
  ["Do one thing with full attention.", "Presence sharpens your mind.", "No distractions."],
  ["Reset your environment.", "Space affects mindset.", "Clean, adjust, refresh."],
  ["Trust your current state.", "You are more stable than you think.", "Stay grounded."],
  ["Challenge one limiting thought.", "Growth requires disruption.", "Question your assumptions."],
  ["Recommit to your direction.", "Consistency builds identity.", "Keep going."],
  ["Slow your breathing intentionally.", "Calm is a skill.", "Return to your rhythm."],
  ["Take ownership of your actions.", "Responsibility builds strength.", "No excuses today."],
  ["Focus on what you can control.", "Control reduces stress.", "Let go of the rest."],
  ["Finish something you started.", "Completion builds confidence.", "Close the loop."],
  ["Be intentional with your time.", "Attention is your currency.", "Spend it wisely."],
  ["Do something uncomfortable.", "Growth lives outside comfort.", "Lean into it."],
  ["Recenter your thoughts.", "Stillness creates clarity.", "Pause and reset."],
  ["Strengthen your routine.", "Structure creates freedom.", "Repeat what works."],
  ["Let go of something draining.", "Release creates space.", "Drop unnecessary weight."],
  ["Focus on progress, not perfection.", "Perfection slows growth.", "Move forward."],
  ["Reconnect with your purpose.", "Meaning fuels energy.", "Why does this matter?"],
  ["Show up fully today.", "Presence creates impact.", "Be engaged."],
  ["Reset and begin again.", "Every cycle is a new start.", "Continue forward."],
];

/* ─── State-adaptive helpers per block type ─── */
const STATE_HELPERS: Record<EVRAState, [string, string, string]> = {
  balance: [
    "Let this flow naturally — no pressure.",
    "Notice how your clarity shifts with this thought.",
    "Try it gently, in your own rhythm.",
  ],
  push: [
    "Channel your energy into this one action.",
    "Use this momentum to deepen your awareness.",
    "Go for it — commit fully for 10 minutes.",
  ],
  recover: [
    "Take this slowly — even thinking about it counts.",
    "Be kind to yourself as you reflect.",
    "Only if it feels right — no obligation.",
  ],
  manage: [
    "Add this to your structure for today.",
    "Write this insight down if it resonates.",
    "Pick one small way to apply this now.",
  ],
  maintain: [
    "Keep it light — just acknowledge this.",
    "Let this thought settle without forcing it.",
    "A small gesture is enough.",
  ],
};

/* ─── State-adaptive completion messages ─── */
const COMPLETION_MESSAGES: Record<EVRAState, string> = {
  balance: "Strong work — your clarity is building.",
  push: "Great focus — your energy is being used well.",
  recover: "You're restoring your rhythm.",
  manage: "Solid progress — structure is paying off.",
  maintain: "Quiet consistency — you're holding your ground.",
};

/* ─── State tone ─── */
const STATE_TONE: Record<EVRAState, { prefix: string; label: string }> = {
  recover: { prefix: "Gently", label: "Take it slow today" },
  manage: { prefix: "Steadily", label: "Stay structured and grounded" },
  balance: { prefix: "Clearly", label: "Flow with intention" },
  maintain: { prefix: "Lightly", label: "Keep it simple" },
  push: { prefix: "Boldly", label: "Channel your energy" },
};

const BLOCK_LABELS = ["Action", "Insight", "Apply"];
const BLOCK_ICONS = [TrendingUp, Target, Zap];

export function EVRAGrowth() {
  const { state, cycleDay, lifetimeDay } = useEVRA();
  const config = EVRA_STATE_CONFIGS[state];
  const tone = STATE_TONE[state];
  const helpers = STATE_HELPERS[state];

  const [visible, setVisible] = useState(false);
  const [completedBlocks, setCompletedBlocks] = useState<Set<number>>(new Set());

  useEffect(() => {
    requestAnimationFrame(() => setVisible(true));
  }, []);

  const dayIndex = (cycleDay - 1) % 30;  // 0-based index into DAILY_GROWTH
  const todayContent = DAILY_GROWTH[dayIndex];

  const toggleBlock = (idx: number) => {
    setCompletedBlocks((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const completionText = completedBlocks.size === 3
    ? COMPLETION_MESSAGES[state]
    : completedBlocks.size > 0
      ? `You've completed ${completedBlocks.size} of 3 steps`
      : "Tap each step as you complete it";

  return (
    <div
      className={cn(
        "flex flex-col items-center gap-5 py-4 px-4 max-w-md mx-auto transition-all duration-700",
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
      )}
    >
      {/* Header */}
      <div className="text-center space-y-1.5">
        <h2
          className="text-lg font-semibold tracking-wider uppercase"
          style={{ color: "#FFFFFF" }}
        >
          EVRA Growth
        </h2>
        <p className="text-[13px] leading-relaxed" style={{ color: "#FFFFFF" }}>
          Personalised growth based on your state
        </p>
      </div>

      {/* State badge */}
      <div className="flex flex-col items-center gap-2">
        <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.04] border border-white/[0.06]">
          <div className="w-2 h-2 rounded-full" style={{ background: config.color }} />
          <span className="text-[12px] font-medium" style={{ color: "#FFFFFF" }}>
            {tone.prefix} — <span style={{ color: config.color }}>{config.label}</span>
          </span>
        </div>
        <p className="text-[11px]" style={{ color: "rgba(255,255,255,0.75)" }}>
          {tone.label}
        </p>
      </div>

      {/* Day indicator + progression */}
      <div className="flex flex-col items-center gap-1">
        <div className="flex items-center gap-2 w-full max-w-sm">
          <div className="h-px flex-1 bg-white/[0.06]" />
          <span className="text-[10px] font-medium uppercase tracking-[0.2em]" style={{ color: "rgba(255,255,255,0.5)" }}>
            Day {dayIndex + 1} of 30
          </span>
          <div className="h-px flex-1 bg-white/[0.06]" />
        </div>
        <p className="text-[10px]" style={{ color: "rgba(255,255,255,0.4)" }}>
          Consistency Day {lifetimeDay}
        </p>
      </div>

      {/* 3 Growth blocks */}
      <div className="w-full max-w-sm space-y-3">
        {todayContent.map((text, i) => {
          const done = completedBlocks.has(i);
          const Icon = BLOCK_ICONS[i];

          return (
            <button
              key={i}
              onClick={() => toggleBlock(i)}
              className={cn(
                "w-full text-left p-4 rounded-xl border transition-all duration-150 active:scale-[1.012]",
                done
                  ? "border-white/[0.10]"
                  : "bg-white/[0.02] border-white/[0.06] hover:bg-white/[0.04]"
              )}
              style={
                done
                  ? {
                      background: config.color.replace("hsl", "hsla").replace(")", ", 0.07)"),
                      boxShadow: `0 0 20px ${config.color.replace("hsl", "hsla").replace(")", ", 0.06)")}`,
                    }
                  : undefined
              }
            >
              <div className="flex items-start gap-3">
                <div
                  className="mt-0.5 p-1.5 rounded-lg shrink-0 transition-all duration-200"
                  style={{
                    background: done
                      ? config.color.replace("hsl", "hsla").replace(")", ", 0.2)")
                      : "rgba(255,255,255,0.05)",
                  }}
                >
                  {done ? (
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                      <path
                        d="M3 7.5L5.5 10L11 4"
                        stroke={config.color}
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  ) : (
                    <Icon size={14} style={{ color: "rgba(255,255,255,0.4)" }} />
                  )}
                </div>
                <div className="space-y-1.5">
                  <span
                    className="text-[10px] font-semibold uppercase tracking-[0.15em] block"
                    style={{ color: done ? config.color : "rgba(255,255,255,0.45)" }}
                  >
                    {BLOCK_LABELS[i]}
                  </span>
                  <p className="text-[13px] leading-relaxed font-normal" style={{ color: "#FFFFFF" }}>
                    {text}
                  </p>
                  <p className="text-[11px] leading-relaxed" style={{ color: "rgba(255,255,255,0.5)" }}>
                    {helpers[i]}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Meaning line */}
      <p className="text-[11px] text-center max-w-[280px] leading-relaxed" style={{ color: "rgba(255,255,255,0.5)" }}>
        Small consistent actions shape your state over time.
      </p>

      {/* Progress */}
      <div className="w-full max-w-sm space-y-2">
        <div className="relative h-1 rounded-full bg-white/[0.06] overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 rounded-full transition-all duration-500"
            style={{
              width: `${(completedBlocks.size / 3) * 100}%`,
              background: config.color,
              opacity: 0.6,
            }}
          />
        </div>
        <p className="text-[12px] text-center" style={{ color: "#FFFFFF" }}>
          {completionText}
        </p>
      </div>

      {/* Cycle note */}
      <p className="text-[10px] text-center tracking-wider uppercase" style={{ color: "rgba(255,255,255,0.3)" }}>
        Content refreshes daily · Cycle {Math.ceil(lifetimeDay / 30) || 1}
      </p>

      <div className="h-6" />
    </div>
  );
}
