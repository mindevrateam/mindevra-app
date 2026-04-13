import { useState, useMemo, useRef, useEffect } from "react";
import { useEVRA, getRelativeTime } from "@/hooks/use-evra";
import { EVRA_STATE_CONFIGS } from "@/types";
import type { EVRAState } from "@/types";
import type { CheckinHistoryEntry } from "@/hooks/use-evra";
import { cn } from "@/lib/utils";

/* ─── Constants ─── */

const TXT: React.CSSProperties = {
  color: "#FFFFFF",
};

const STATE_COLORS: Record<EVRAState, string> = {
  recover: EVRA_STATE_CONFIGS.recover.color,
  manage: EVRA_STATE_CONFIGS.manage.color,
  balance: EVRA_STATE_CONFIGS.balance.color,
  push: EVRA_STATE_CONFIGS.push.color,
  maintain: EVRA_STATE_CONFIGS.maintain.color,
};

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const STATE_ACTIONS: Record<EVRAState, string> = {
  recover: "Slow down and allow recovery.",
  manage: "Stay structured and keep steady progress.",
  balance: "Maintain flow and act with clarity.",
  push: "Use your energy with focused intention.",
  maintain: "Stay present and hold your rhythm.",
};

const STATE_EXPLANATIONS: Record<EVRAState, string> = {
  recover: "Your inputs suggest low energy — your body and mind are asking for rest.",
  manage: "Your inputs are moderate — you're holding steady but could use structure.",
  balance: "Your inputs show alignment — mood, energy, activity and sleep are balanced.",
  push: "Your inputs show high energy — you're in a strong position to take action.",
  maintain: "Your inputs suggest a neutral pattern — stay aware and gently present.",
};

/* ─── Helpers ─── */

function computeTrend(weekData: (CheckinHistoryEntry | null)[]): "rising" | "stable" | "dropping" {
  const scores = weekData.filter(Boolean).map(e => e!.score);
  if (scores.length < 2) return "stable";
  const first = scores.slice(0, Math.ceil(scores.length / 2));
  const second = scores.slice(Math.ceil(scores.length / 2));
  const avgFirst = first.reduce((a, b) => a + b, 0) / first.length;
  const avgSecond = second.reduce((a, b) => a + b, 0) / second.length;
  const diff = avgSecond - avgFirst;
  if (diff > 0.8) return "rising";
  if (diff < -0.8) return "dropping";
  return "stable";
}

const TREND_LABELS = {
  rising: { text: "Trending up", icon: "↑" },
  stable: { text: "Stable", icon: "→" },
  dropping: { text: "Trending down", icon: "↓" },
};

/* ─── Donut Ring (SVG) ─── */

function DonutRing({ state, label }: { state: EVRAState; label: string }) {
  const color = STATE_COLORS[state];
  const radius = 58;
  const stroke = 10;

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative" style={{ width: 148, height: 148 }}>
        <svg width={148} height={148} viewBox="0 0 148 148">
          <circle
            cx={74} cy={74} r={radius}
            fill="none" stroke="rgba(255,255,255,0.06)"
            strokeWidth={stroke}
          />
          <circle
            cx={74} cy={74} r={radius}
            fill="none" stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            transform="rotate(-90 74 74)"
            style={{
              filter: `drop-shadow(0 0 8px ${color})`,
              transition: "stroke 0.6s ease",
            }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span
            className="text-lg font-semibold uppercase tracking-widest"
            style={{ ...TXT, color }}
          >
            {label}
          </span>
        </div>
      </div>
    </div>
  );
}

/* ─── 7-Day Graph ─── */

function WeekGraph({
  weekDates,
  weekData,
  todayKey,
  trend,
}: {
  weekDates: string[];
  weekData: (CheckinHistoryEntry | null)[];
  todayKey: string;
  trend: "rising" | "stable" | "dropping";
}) {
  const barHeight = 120;

  return (
    <div>
      <div className="flex items-end justify-between gap-2" style={{ height: barHeight + 28 }}>
        {weekDates.map((dateKey, i) => {
          const entry = weekData[i];
          const isToday = dateKey === todayKey;
          const color = entry ? STATE_COLORS[entry.state] : "rgba(255,255,255,0.08)";
          const h = entry ? Math.max(12, (entry.score / 10) * barHeight) : 12;

          return (
            <div key={dateKey} className="flex flex-col items-center gap-1.5 flex-1">
              <span className="text-[10px] font-medium" style={{ ...TXT, opacity: entry ? 1 : 0.3 }}>
                {entry ? entry.score.toFixed(1) : "–"}
              </span>
              <div
                className="w-full max-w-[28px] rounded-t-md transition-all duration-500"
                style={{
                  height: h,
                  background: entry
                    ? `linear-gradient(to top, ${color}, ${color}dd)`
                    : "rgba(255,255,255,0.06)",
                  boxShadow: entry && isToday ? `0 0 12px ${color}60` : "none",
                  border: isToday ? `1.5px solid ${entry ? color : "rgba(255,255,255,0.2)"}` : "1px solid transparent",
                }}
              />
              <span
                className={cn("text-[10px] font-medium", isToday && "font-bold")}
                style={{ ...TXT, opacity: isToday ? 1 : 0.5 }}
              >
                {DAY_LABELS[i]}
              </span>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-center gap-2 mt-4">
        <span className="text-xs" style={TXT}>
          {TREND_LABELS[trend].icon}
        </span>
        <span className="text-xs font-medium" style={{ ...TXT, opacity: 0.7 }}>
          {TREND_LABELS[trend].text} this week
        </span>
      </div>
    </div>
  );
}

/* ─── Calendar Row ─── */

function WeekCalendar({
  weekDates,
  weekData,
  todayKey,
  selectedDay,
  onSelect,
}: {
  weekDates: string[];
  weekData: (CheckinHistoryEntry | null)[];
  todayKey: string;
  selectedDay: string | null;
  onSelect: (dateKey: string) => void;
}) {
  return (
    <div className="flex gap-2">
      {weekDates.map((dateKey, i) => {
        const entry = weekData[i];
        const isToday = dateKey === todayKey;
        const isSelected = selectedDay === dateKey;
        const color = entry ? STATE_COLORS[entry.state] : "rgba(255,255,255,0.1)";
        const dayNum = new Date(dateKey + "T12:00:00").getDate();

        return (
          <button
            key={dateKey}
            onClick={() => onSelect(dateKey)}
            className={cn(
              "flex-1 flex flex-col items-center gap-1.5 py-3 rounded-xl transition-all duration-300",
              isSelected
                ? "bg-white/[0.08] scale-[1.04]"
                : "bg-white/[0.02] hover:bg-white/[0.05] active:scale-[0.97]"
            )}
            style={{
              border: isSelected ? `1.5px solid ${color}` : "1px solid rgba(255,255,255,0.04)",
              boxShadow: isSelected ? `0 0 16px ${color}30` : "none",
            }}
          >
            <span className="text-[10px] font-medium" style={{ ...TXT, opacity: 0.5 }}>
              {DAY_LABELS[i]}
            </span>
            <span
              className={cn("text-sm font-semibold", isToday && "font-bold")}
              style={TXT}
            >
              {dayNum}
            </span>
            <div
              className="w-2 h-2 rounded-full transition-colors duration-300"
              style={{
                background: color,
                boxShadow: entry ? `0 0 6px ${color}60` : "none",
              }}
            />
          </button>
        );
      })}
    </div>
  );
}

/* ─── Day Detail Panel ─── */

function DayDetail({
  dateKey,
  entry,
  fallbackState,
}: {
  dateKey: string;
  entry: CheckinHistoryEntry | null;
  fallbackState: EVRAState;
}) {
  const displayState = entry ? entry.state : fallbackState;
  const config = EVRA_STATE_CONFIGS[displayState];
  const color = STATE_COLORS[displayState];
  const d = new Date(dateKey + "T12:00:00");
  const dateLabel = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

  const [visible, setVisible] = useState(false);
  useEffect(() => {
    setVisible(false);
    const t = setTimeout(() => setVisible(true), 30);
    return () => clearTimeout(t);
  }, [dateKey]);

  return (
    <div
      className={cn(
        "rounded-2xl p-5 space-y-4 transition-all duration-400",
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
      )}
      style={{
        background: `linear-gradient(135deg, ${color}12, ${color}06)`,
        border: `1px solid ${color}20`,
      }}
    >
      <p className="text-xs font-medium" style={{ ...TXT, opacity: 0.6 }}>
        {dateLabel}
      </p>

      <div className="flex items-center gap-3">
        <div
          className="w-3 h-3 rounded-full"
          style={{ background: color, boxShadow: `0 0 8px ${color}50` }}
        />
        <span className="text-base font-semibold uppercase tracking-wide" style={{ ...TXT, color }}>
          {config.label}
        </span>
        {entry && (
          <span className="text-sm font-medium ml-auto" style={{ ...TXT, opacity: 0.7 }}>
            Score: {entry.score.toFixed(1)}
          </span>
        )}
      </div>

      <p className="text-sm leading-relaxed" style={{ ...TXT, opacity: 0.8 }}>
        {entry
          ? "Your state is based on your mood, energy, activity, and sleep."
          : "No check-in recorded for this day."}
      </p>

      {entry && (
        <p className="text-sm leading-relaxed" style={{ ...TXT, opacity: 0.7 }}>
          {STATE_EXPLANATIONS[displayState]}
        </p>
      )}

      <div
        className="rounded-xl px-4 py-3"
        style={{
          background: `${color}10`,
          border: `1px solid ${color}15`,
        }}
      >
        <p className="text-xs font-semibold uppercase tracking-wider mb-1.5" style={{ ...TXT, color }}>
          Action
        </p>
        <p className="text-sm font-medium leading-relaxed" style={TXT}>
          {STATE_ACTIONS[displayState]}
        </p>
      </div>
    </div>
  );
}

/* ─── Section Header ─── */

function SectionHeader({ title, helper }: { title: string; helper: string }) {
  return (
    <div className="space-y-1">
      <h3 className="text-sm font-semibold uppercase tracking-wider" style={TXT}>
        {title}
      </h3>
      <p className="text-xs leading-relaxed" style={{ ...TXT, opacity: 0.5 }}>
        {helper}
      </p>
    </div>
  );
}

/* ─── Main Component ─── */

export function EVRAEnergy() {
  /* All data from single source of truth */
  const {
    state, lastCheckin,
    formattedDate, todayKey,
    weekDates, weekData,
  } = useEVRA();
  const config = EVRA_STATE_CONFIGS[state];

  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const trend = useMemo(() => computeTrend(weekData), [weekData]);

  const selectedEntry = useMemo(() => {
    if (!selectedDay) return null;
    return weekData[weekDates.indexOf(selectedDay)] ?? null;
  }, [selectedDay, weekData, weekDates]);

  const [visible, setVisible] = useState(false);
  useEffect(() => {
    requestAnimationFrame(() => setVisible(true));
  }, []);

  return (
    <div
      className={cn(
        "px-5 py-6 space-y-8 transition-all duration-700 w-full lg:max-w-[520px] lg:mx-auto",
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
      )}
    >
      {/* ─── Header ─── */}
      <div className="text-center space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight" style={TXT}>
          EVRA ENERGY
        </h1>
        <p className="text-xs leading-relaxed max-w-[280px] mx-auto" style={{ ...TXT, opacity: 0.55 }}>
          Understand your energy patterns over time based on your daily check-ins.
        </p>
      </div>

      {/* ─── Today Donut ─── */}
      <div className="flex flex-col items-center gap-2">
        <DonutRing state={state} label={config.label} />
        <p className="text-sm font-medium" style={TXT}>
          {formattedDate}
        </p>
        <p className="text-xs" style={{ ...TXT, opacity: 0.5 }}>
          {getRelativeTime(lastCheckin)}
        </p>
      </div>

      {/* ─── 7-Day Graph ─── */}
      <div className="space-y-4">
        <SectionHeader
          title="7-Day Energy Graph"
          helper="This shows your energy state across the current week."
        />
        <div
          className="rounded-2xl p-4"
          style={{
            background: "rgba(255,255,255,0.02)",
            border: "1px solid rgba(255,255,255,0.04)",
          }}
        >
          <WeekGraph
            weekDates={weekDates}
            weekData={weekData}
            todayKey={todayKey}
            trend={trend}
          />
        </div>
      </div>

      {/* ─── Calendar ─── */}
      <div className="space-y-4">
        <SectionHeader
          title="Weekly Calendar"
          helper="Tap a day to understand your state and what to do."
        />
        <WeekCalendar
          weekDates={weekDates}
          weekData={weekData}
          todayKey={todayKey}
          selectedDay={selectedDay}
          onSelect={setSelectedDay}
        />
      </div>

      {/* ─── Day Detail ─── */}
      {selectedDay && (
        <DayDetail
          dateKey={selectedDay}
          entry={selectedEntry}
          fallbackState={state}
        />
      )}

      <div className="h-4" />
    </div>
  );
}
