import { useState, useEffect, useMemo, useCallback } from "react";
import { Orb } from "@/components/Orb";
import { useEVRA, scoreToState, computeScore, getRelativeTime, getGreeting } from "@/hooks/use-evra";
import { useAudio } from "@/hooks/use-audio";
import { EVRA_STATE_CONFIGS } from "@/types";
import { Slider } from "@/components/ui/slider";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { generateNarrativeInsights, computeWeeklySnapshot, getTierMessage } from "@/lib/evra-intelligence";

/* ─── localStorage for check-in slider data + self-care (user-scoped) ─── */
const lsDashKey = (uid: string | null, suffix: string) =>
  uid ? `evra_${suffix}_${uid}` : null;

interface CheckInData {
  mood: number;
  energy: number;
  activity: number;
  sleep: number;
  date: string;
}

interface SelfCareData {
  items: boolean[];
  date: string;
}

function loadCheckin(uid: string | null): CheckInData | null {
  try {
    const k = lsDashKey(uid, "checkin");
    if (!k) return null;
    const raw = localStorage.getItem(k);
    if (!raw) return null;
    const d = JSON.parse(raw) as CheckInData;
    if (d.date === new Date().toDateString()) return d;
    return null;
  } catch {
    return null;
  }
}

function loadSelfCare(uid: string | null): boolean[] {
  try {
    const k = lsDashKey(uid, "selfcare");
    if (!k) return [false, false, false, false, false];
    const raw = localStorage.getItem(k);
    if (!raw) return [false, false, false, false, false];
    const d = JSON.parse(raw) as SelfCareData;
    if (d.date === new Date().toDateString()) return d.items;
    return [false, false, false, false, false];
  } catch {
    return [false, false, false, false, false];
  }
}

const REFLECTIONS = [
  "What made you smile today?",
  "What's one thing you're grateful for right now?",
  "How did your body feel when you woke up?",
  "What drained your energy today — and what restored it?",
  "Name one boundary you held today.",
  "What emotion visited you most today?",
  "Did you take a moment for yourself today?",
  "What would you tell your younger self right now?",
  "What small win are you overlooking?",
  "How are you really doing — not the polite answer?",
  "What's one thing you'd do differently today?",
  "Who made a positive impact on you this week?",
  "What are you avoiding — and why?",
  "What does rest look like for you today?",
  "What would 'enough' feel like right now?",
  "What part of your routine serves you best?",
  "What would you do if you weren't afraid?",
  "What's the kindest thing you did for yourself today?",
  "What thought keeps coming back?",
  "How connected do you feel to the people around you?",
  "What does your ideal tomorrow look like?",
  "What's one habit you want to strengthen?",
  "What's weighing on your mind?",
  "When did you last feel truly at ease?",
  "What's one thing you need to let go of?",
  "What are you looking forward to?",
  "How did you handle stress today?",
  "What does success mean to you this week?",
  "What would you like to forgive yourself for?",
  "What made today different from yesterday?",
];

const SELFCARE_ITEMS = ["Showered", "Brushed teeth", "Dressed well", "Used deodorant", "Feeling confident"];

const SLIDER_META: { key: keyof Omit<CheckInData, "date">; label: string; emoji: string }[] = [
  { key: "mood", label: "Mood", emoji: "🧠" },
  { key: "energy", label: "Energy", emoji: "⚡" },
  { key: "activity", label: "Activity", emoji: "🏃" },
  { key: "sleep", label: "Sleep", emoji: "😴" },
];

const RANGE_OPTIONS = [7, 14, 30] as const;

export function Dashboard() {
  /* ─── Global state (single source of truth) ─── */
  const {
    state, lastCheckin, setCheckin,
    formattedDate, cycleDay, greeting,
    todayCheckin,
    historyRange, setHistoryRange, score, rawHistory,
    continuity, energyIdentity, intelligenceTier, coaching,
  } = useEVRA();
  const { isAudioOn } = useAudio();
  const { userId } = useAuth();
  const config = EVRA_STATE_CONFIGS[state];

  /* ─── Intelligence layer ─── */
  const narrativeInsights = useMemo(
    () => generateNarrativeInsights(rawHistory, continuity),
    [rawHistory, continuity]
  );
  const weeklySnapshot = useMemo(() => computeWeeklySnapshot(rawHistory), [rawHistory]);
  const tierMessage = useMemo(
    () => getTierMessage(intelligenceTier, rawHistory.length),
    [intelligenceTier, rawHistory.length]
  );

  /* ─── Local slider values (seeded from Supabase todayCheckin, fallback to localStorage) ─── */
  const savedLocal = loadCheckin(userId);
  const initialMood = todayCheckin?.mood ?? savedLocal?.mood ?? 5;
  const initialEnergy = todayCheckin?.stress ?? savedLocal?.energy ?? 5;
  const initialActivity = todayCheckin?.activity ?? savedLocal?.activity ?? 5;
  const initialSleep = todayCheckin?.sleep ?? savedLocal?.sleep ?? 5;
  const [mood, setMood] = useState(initialMood);
  const [energy, setEnergy] = useState(initialEnergy);
  const [activity, setActivity] = useState(initialActivity);
  const [sleep, setSleep] = useState(initialSleep);
  const [hasCheckedIn, setHasCheckedIn] = useState(!!todayCheckin || !!savedLocal);
  const [selfCare, setSelfCare] = useState<boolean[]>(() => loadSelfCare(userId));
  const [visible, setVisible] = useState(false);
  const [showCoaching, setShowCoaching] = useState(false);

  // Sync sliders when Supabase todayCheckin arrives after initial render
  useEffect(() => {
    if (todayCheckin) {
      setMood(todayCheckin.mood);
      setEnergy(todayCheckin.stress);
      setActivity(todayCheckin.activity);
      setSleep(todayCheckin.sleep);
      setHasCheckedIn(true);
    }
  }, [todayCheckin]);

  useEffect(() => {
    requestAnimationFrame(() => setVisible(true));
  }, []);

  const sliderValues = useMemo(() => ({ mood, energy, activity, sleep }), [mood, energy, activity, sleep]);
  const avg = useMemo(() => computeScore({ mood, sleep, activity, stress: energy }), [mood, energy, activity, sleep]);
  const derivedState = useMemo(() => scoreToState(avg), [avg]);

  const reflection = REFLECTIONS[cycleDay <= 0 ? 0 : (cycleDay - 1) % REFLECTIONS.length];

  const handleSaveCheckin = useCallback(() => {
    const data: CheckInData = { mood, energy, activity, sleep, date: new Date().toDateString() };
    const k = lsDashKey(userId, "checkin");
    if (k) localStorage.setItem(k, JSON.stringify(data));
    setHasCheckedIn(true);
    setShowCoaching(false);
    setCheckin({ mood, energy, activity, sleep });
    // Delayed coaching reveal (400ms)
    setTimeout(() => setShowCoaching(true), 400);
  }, [mood, energy, activity, sleep, setCheckin, userId]);

  const toggleSelfCare = useCallback(
    (i: number) => {
      const next = [...selfCare];
      next[i] = !next[i];
      setSelfCare(next);
      const k = lsDashKey(userId, "selfcare");
      if (k) localStorage.setItem(k, JSON.stringify({ items: next, date: new Date().toDateString() }));
    },
    [selfCare, userId]
  );

  const selfCareCount = selfCare.filter(Boolean).length;
  const setters: Record<string, (v: number) => void> = { mood: setMood, energy: setEnergy, activity: setActivity, sleep: setSleep };

  return (
    <div
      className={cn(
        "flex flex-col gap-6 py-4 px-4 max-w-md mx-auto transition-all duration-700",
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
      )}
    >
      {/* Header */}
      <div className="space-y-1">
        <h1 className="text-[26px] font-semibold tracking-tight leading-tight" style={{ color: "#FFFFFF" }}>
          {greeting}
        </h1>
        <p className="text-[13px] font-normal tracking-wide" style={{ color: "#FFFFFF" }}>
          {formattedDate}
          {lastCheckin && (
            <span style={{ color: "#FFFFFF" }}> · Last check-in {getRelativeTime(lastCheckin)}</span>
          )}
        </p>
      </div>

      {/* Orb + State */}
      <div className="flex flex-col items-center gap-3 py-2">
        <Orb state={state} size={180} />
        <div className="text-center mt-1 space-y-1.5">
          <span className="text-xs font-semibold uppercase tracking-[0.2em] block" style={{ color: config.color }}>
            {config.label}
          </span>
          <p className="text-[12px] max-w-[240px] leading-relaxed" style={{ color: "#FFFFFF" }}>
            {config.description}
          </p>
          {energyIdentity && (
            <p className="text-[10px] font-semibold uppercase tracking-[0.15em]" style={{ color: config.color, opacity: 0.7 }}>
              {energyIdentity}
            </p>
          )}
          {continuity.dataPoints >= 3 && continuity.trend !== "flat" && (
            <p className="text-[10px] max-w-[260px] leading-relaxed" style={{ color: "#FFFFFF", opacity: 0.6 }}>
              Trajectory: {continuity.trend === "up" ? "↑ Improving" : "↓ Declining"} ({continuity.trendDelta > 0 ? "+" : ""}{continuity.trendDelta})
            </p>
          )}
        </div>
      </div>

      {/* Audio note */}
      {isAudioOn && (
        <p className="text-[10px] text-center tracking-wider uppercase" style={{ color: "#FFFFFF" }}>
          ♪ Sound follows your breathing rhythm
        </p>
      )}

      {/* Daily Check-in */}
      <section className="rounded-2xl border border-white/[0.08] p-5 space-y-4" style={{ background: "rgba(0,0,0,0.45)" }}>
        <div className="flex items-center justify-between">
          <h3 className="text-[13px] font-semibold uppercase tracking-[0.15em]" style={{ color: "#FFFFFF" }}>
            Daily Check-in
          </h3>
          <span className="text-[12px] font-semibold tabular-nums" style={{ color: "#FFFFFF" }}>
            Energy Level · {avg.toFixed(1)}
          </span>
        </div>
        <p className="text-[11px] leading-relaxed -mt-1" style={{ color: "#FFFFFF" }}>
          Rate each from 0–10 based on how you feel right now.
        </p>

        <div className="space-y-4">
          {SLIDER_META.map(({ key, label, emoji }) => (
            <div key={key} className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-normal" style={{ color: "#FFFFFF" }}>
                  {emoji} {label}
                </span>
                <span className="text-[12px] font-semibold tabular-nums min-w-[24px] text-right" style={{ color: config.color }}>
                  {sliderValues[key]}
                </span>
              </div>
              <div style={{ "--state-color": config.color } as React.CSSProperties}>
                <Slider
                  value={[sliderValues[key]]}
                  min={0}
                  max={10}
                  step={1}
                  onValueChange={(v) => setters[key](v[0])}
                  className="[&_[role=slider]]:h-3 [&_[role=slider]]:w-3 [&_[role=slider]]:border-0 evra-slider"
                />
              </div>
            </div>
          ))}
        </div>

        <p className="text-[10px] leading-relaxed" style={{ color: "#FFFFFF" }}>
          0 = low, 10 = strong. Be honest — this guides your state.
        </p>

        {/* Score bar */}
        <div className="relative h-1 rounded-full bg-white/[0.06] overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 rounded-full transition-all duration-500"
            style={{ width: `${(avg / 10) * 100}%`, background: EVRA_STATE_CONFIGS[derivedState].color, opacity: 0.7 }}
          />
        </div>

        <button
          onClick={handleSaveCheckin}
          className={cn(
            "w-full py-2.5 rounded-xl text-[12px] font-semibold uppercase tracking-[0.15em] transition-all duration-300 border",
            hasCheckedIn ? "bg-white/[0.04] border-white/[0.06]" : "border-white/[0.12]"
          )}
          style={{
            color: "#FFFFFF",
            ...(!hasCheckedIn ? { background: `${EVRA_STATE_CONFIGS[derivedState].color}22` } : {}),
          }}
        >
          {hasCheckedIn ? "✓ Checked in" : "Save Check-in"}
        </button>
      </section>

      {/* Self-care */}
      <section className="rounded-2xl border border-white/[0.08] p-5 space-y-3" style={{ background: "rgba(0,0,0,0.45)" }}>
        <div className="flex items-center justify-between">
          <h3 className="text-[13px] font-semibold uppercase tracking-[0.15em]" style={{ color: "#FFFFFF" }}>
            Self-care
          </h3>
          <span className="text-[12px] font-semibold tabular-nums" style={{ color: "#FFFFFF" }}>
            {selfCareCount}/{SELFCARE_ITEMS.length}
          </span>
        </div>
        <p className="text-[11px] leading-relaxed" style={{ color: "#FFFFFF" }}>
          Complete small habits to reset your presence and confidence.
        </p>

        <div className="space-y-2.5">
          {SELFCARE_ITEMS.map((item, i) => (
            <label
              key={item}
              className={cn(
                "flex items-center gap-3 py-2 px-3 rounded-xl cursor-pointer transition-all duration-200",
                selfCare[i] ? "bg-white/[0.04]" : "bg-transparent hover:bg-white/[0.02]"
              )}
            >
              <Checkbox
                checked={selfCare[i]}
                onCheckedChange={() => toggleSelfCare(i)}
                className="h-4 w-4 rounded-md border-white/25 data-[state=checked]:border-transparent"
                style={selfCare[i] ? { backgroundColor: config.color, borderColor: config.color } : undefined}
              />
              <span className="text-[13px] font-normal" style={{ color: "#FFFFFF" }}>
                {item}
              </span>
            </label>
          ))}
        </div>

        <div className="relative h-1 rounded-full bg-white/[0.06] overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 rounded-full transition-all duration-500"
            style={{ width: `${(selfCareCount / SELFCARE_ITEMS.length) * 100}%`, background: config.color, opacity: 0.5 }}
          />
        </div>

        <p className="text-[10px] leading-relaxed" style={{ color: "#FFFFFF" }}>
          Simple actions improve how you feel and show up.
        </p>
      </section>

      {/* Post Check-in Coaching Moment */}
      {hasCheckedIn && showCoaching && coaching && (
        <section className="rounded-2xl border border-white/[0.08] p-5 space-y-3 transition-all duration-500 animate-in fade-in slide-in-from-bottom-2" style={{ background: "rgba(0,0,0,0.45)" }}>
          <p className="text-[10px] uppercase tracking-[0.2em] font-semibold" style={{ color: config.color }}>
            Your moment
          </p>
          <p className="text-[14px] leading-relaxed font-medium" style={{ color: "#FFFFFF" }}>
            {coaching.identity}
          </p>
          <div className="rounded-xl bg-white/[0.04] border border-white/[0.06] px-4 py-3">
            <p className="text-[11px] leading-relaxed" style={{ color: "#FFFFFF", opacity: 0.85 }}>
              → {coaching.action}
            </p>
          </div>
        </section>
      )}

      {/* Guided Intelligence */}
      {rawHistory.length >= 1 && (
        <section className="rounded-2xl border border-white/[0.08] p-5 space-y-4" style={{ background: "rgba(0,0,0,0.45)" }}>
          <div className="flex items-center justify-between">
            <h3 className="text-[13px] font-semibold uppercase tracking-[0.15em]" style={{ color: "#FFFFFF" }}>
              Intelligence
            </h3>
            {intelligenceTier === "full" && (
              <div className="flex gap-1">
                {RANGE_OPTIONS.map((d) => (
                  <button
                    key={d}
                    onClick={() => setHistoryRange(d)}
                    className={cn(
                      "px-2 py-0.5 rounded-md text-[10px] font-semibold tracking-wide transition-all duration-200 border",
                      historyRange === d
                        ? "border-white/20 bg-white/[0.08]"
                        : "border-transparent bg-transparent hover:bg-white/[0.04]"
                    )}
                    style={{ color: "#FFFFFF" }}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Tier message for non-full tiers */}
          {intelligenceTier !== "full" && (
            <div className="rounded-xl bg-white/[0.04] border border-white/[0.06] px-4 py-4 space-y-1.5 text-center">
              <p className="text-[12px] font-medium leading-relaxed" style={{ color: "#FFFFFF" }}>
                {tierMessage.headline}
              </p>
              <p className="text-[10px] tracking-wide" style={{ color: "#FFFFFF", opacity: 0.5 }}>
                {tierMessage.subtitle}
              </p>
            </div>
          )}

          {/* Energy Level + Baseline (show if >= 2 check-ins) */}
          {rawHistory.length >= 2 && (
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-white/[0.04] border border-white/[0.06] p-3 text-center space-y-0.5">
                <p className="text-[10px] uppercase tracking-widest" style={{ color: "#FFFFFF", opacity: 0.6 }}>Energy Level</p>
                <p className="text-[18px] font-bold tabular-nums" style={{ color: config.color }}>{continuity.baseline.toFixed(1)}</p>
                <p className="text-[10px] capitalize" style={{ color: "#FFFFFF", opacity: 0.5 }}>{scoreToState(continuity.baseline)}</p>
              </div>
              <div className="rounded-xl bg-white/[0.04] border border-white/[0.06] p-3 text-center space-y-0.5">
                <p className="text-[10px] uppercase tracking-widest" style={{ color: "#FFFFFF", opacity: 0.6 }}>Trend</p>
                <p className="text-[18px] font-bold tabular-nums" style={{ color: config.color }}>
                  {continuity.trend === "up" ? "↑" : continuity.trend === "down" ? "↓" : "→"}
                </p>
                <p className="text-[10px]" style={{ color: "#FFFFFF", opacity: 0.5 }}>
                  {continuity.trendDelta > 0 ? "+" : ""}{continuity.trendDelta}
                </p>
              </div>
            </div>
          )}

          {/* Full tier: Narrative Insights */}
          {intelligenceTier === "full" && narrativeInsights.length > 0 && (
            <div className="space-y-2.5 pt-1">
              {narrativeInsights.map((insight, i) => (
                <div
                  key={i}
                  className={cn(
                    "px-4 py-3 rounded-xl border space-y-1.5",
                    insight.sentiment === "positive" && "bg-emerald-500/[0.06] border-emerald-500/[0.12]",
                    insight.sentiment === "negative" && "bg-red-400/[0.06] border-red-400/[0.12]",
                    insight.sentiment === "neutral" && "bg-white/[0.04] border-white/[0.08]"
                  )}
                >
                  <p className="text-[11px] font-medium leading-relaxed" style={{ color: "#FFFFFF", opacity: 0.9 }}>
                    {insight.pattern}
                  </p>
                  <p className="text-[10px] leading-relaxed" style={{ color: "#FFFFFF", opacity: 0.6 }}>
                    {insight.meaning}
                  </p>
                  <p className="text-[10px] font-medium leading-relaxed" style={{ color: config.color, opacity: 0.8 }}>
                    → {insight.action}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Full tier: Weekly Snapshot */}
          {intelligenceTier === "full" && weeklySnapshot && (
            <div className="space-y-2 pt-1">
              <p className="text-[10px] uppercase tracking-widest" style={{ color: "#FFFFFF", opacity: 0.5 }}>
                Weekly snapshot
              </p>
              <div className="rounded-xl bg-white/[0.04] border border-white/[0.06] px-4 py-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px]" style={{ color: "#FFFFFF", opacity: 0.7 }}>Dominant state</span>
                  <span
                    className="text-[11px] font-semibold uppercase tracking-[0.1em]"
                    style={{ color: EVRA_STATE_CONFIGS[weeklySnapshot.dominantState]?.color ?? "#fff" }}
                  >
                    {weeklySnapshot.dominantState}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px]" style={{ color: "#FFFFFF", opacity: 0.7 }}>Direction</span>
                  <span className="text-[11px] font-semibold" style={{ color: "#FFFFFF" }}>
                    {weeklySnapshot.direction === "up" ? "↑ Improving" : weeklySnapshot.direction === "down" ? "↓ Declining" : "→ Steady"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px]" style={{ color: "#FFFFFF", opacity: 0.7 }}>Disruptor</span>
                  <span className="text-[11px] font-semibold" style={{ color: "#FFFFFF" }}>
                    {weeklySnapshot.disruptor} ({weeklySnapshot.disruptorAvg.toFixed(1)})
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px]" style={{ color: "#FFFFFF", opacity: 0.7 }}>Avg energy</span>
                  <span className="text-[11px] font-semibold tabular-nums" style={{ color: config.color }}>
                    {weeklySnapshot.avgScore.toFixed(1)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Sparkline: show for active+ tiers */}
          {(intelligenceTier === "active" || intelligenceTier === "full") && rawHistory.length >= 5 && (
            <div className="space-y-1.5">
              <p className="text-[10px] uppercase tracking-widest" style={{ color: "#FFFFFF", opacity: 0.5 }}>
                Energy rhythm ({rawHistory.length} days)
              </p>
              <div className="flex items-end gap-[2px] h-10">
                {rawHistory.slice(-30).map((r, i) => (
                  <div
                    key={i}
                    className="flex-1 rounded-sm transition-all duration-300"
                    style={{
                      height: `${Math.max((r.score / 10) * 100, 8)}%`,
                      background: EVRA_STATE_CONFIGS[r.evra_state as keyof typeof EVRA_STATE_CONFIGS]?.color ?? config.color,
                      opacity: 0.7,
                    }}
                  />
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Reflection */}
      <section className="rounded-2xl border border-white/[0.08] p-5 space-y-3" style={{ background: "rgba(0,0,0,0.45)" }}>
        <h3 className="text-[13px] font-semibold uppercase tracking-[0.15em]" style={{ color: "#FFFFFF" }}>
          Reflect
        </h3>
        <p className="text-[11px] leading-relaxed" style={{ color: "#FFFFFF" }}>
          Take a moment to reflect — one thought per day.
        </p>
        <p className="text-[15px] font-normal leading-relaxed italic" style={{ color: "#FFFFFF" }}>
          "{reflection}"
        </p>
        <p className="text-[10px] uppercase tracking-widest" style={{ color: "#FFFFFF" }}>
          Day {cycleDay || 1} of 30 · Prompt {(cycleDay <= 0 ? 0 : (cycleDay - 1) % REFLECTIONS.length) + 1} of {REFLECTIONS.length}
        </p>
      </section>

      <div className="h-6" />
    </div>
  );
}
