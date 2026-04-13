/**
 * EVRA Intelligence Engine
 *
 * Transforms raw check-in data into trajectory-aware state,
 * coaching messages, structured narratives, and energy identity.
 *
 * This module is pure — no React, no side effects.
 */
import type { EVRAState } from "@/types";
import type { CheckinRow } from "@/lib/checkin-service";

/* ════════════════════════════════════════════════════════════════════
   1. CONTINUITY ENGINE — baseline, trend, volatility
   ════════════════════════════════════════════════════════════════════ */

export interface ContinuitySnapshot {
  baseline: number;       // avg of last 7 scores
  trend: "up" | "down" | "flat";  // slope of last 3 scores
  trendDelta: number;     // numeric change
  volatility: number;     // stddev of last 5 scores
  volatilityLevel: "low" | "moderate" | "high";
  dataPoints: number;     // how many rows used
}

/** Compute continuity metrics from raw history (assumed ascending by date) */
export function computeContinuity(rows: CheckinRow[]): ContinuitySnapshot {
  const scores = rows.map((r) => r.score);
  const n = scores.length;

  // Baseline: avg of last 7
  const baseSlice = scores.slice(-7);
  const baseline = baseSlice.length > 0
    ? Math.round((baseSlice.reduce((a, b) => a + b, 0) / baseSlice.length) * 10) / 10
    : 5;

  // Trend: slope of last 3
  let trend: "up" | "down" | "flat" = "flat";
  let trendDelta = 0;
  if (n >= 3) {
    const last3 = scores.slice(-3);
    trendDelta = Math.round((last3[2] - last3[0]) * 10) / 10;
    trend = trendDelta > 0.5 ? "up" : trendDelta < -0.5 ? "down" : "flat";
  } else if (n >= 2) {
    trendDelta = Math.round((scores[n - 1] - scores[n - 2]) * 10) / 10;
    trend = trendDelta > 0.5 ? "up" : trendDelta < -0.5 ? "down" : "flat";
  }

  // Volatility: stddev of last 5
  const volSlice = scores.slice(-5);
  let volatility = 0;
  if (volSlice.length >= 2) {
    const mean = volSlice.reduce((a, b) => a + b, 0) / volSlice.length;
    const variance = volSlice.reduce((sum, s) => sum + (s - mean) ** 2, 0) / volSlice.length;
    volatility = Math.round(Math.sqrt(variance) * 10) / 10;
  }
  const volatilityLevel: "low" | "moderate" | "high" =
    volatility < 1 ? "low" : volatility < 2 ? "moderate" : "high";

  return { baseline, trend, trendDelta, volatility, volatilityLevel, dataPoints: n };
}

/* ════════════════════════════════════════════════════════════════════
   2. TRAJECTORY-AWARE STATE — adjusts state based on continuity
   ════════════════════════════════════════════════════════════════════ */

const STATE_RANK: Record<EVRAState, number> = {
  recover: 0, manage: 1, balance: 2, maintain: 3, push: 4,
};
const RANK_STATE: EVRAState[] = ["recover", "manage", "balance", "maintain", "push"];

/**
 * Adjust raw scoreToState result using trajectory.
 * - High score + declining trend → downgrade one level
 * - Low score + improving trend → soften one level up
 */
export function trajectoryAwareState(
  rawState: EVRAState,
  continuity: ContinuitySnapshot
): EVRAState {
  if (continuity.dataPoints < 3) return rawState; // not enough data

  const rank = STATE_RANK[rawState];

  // High score but declining — downgrade
  if (rank >= 3 && continuity.trend === "down" && continuity.trendDelta < -1) {
    return RANK_STATE[Math.max(rank - 1, 0)];
  }

  // Low score but improving — soften
  if (rank <= 1 && continuity.trend === "up" && continuity.trendDelta > 1) {
    return RANK_STATE[Math.min(rank + 1, 4)];
  }

  return rawState;
}

/* ════════════════════════════════════════════════════════════════════
   3. ENERGY IDENTITY — classifies user pattern
   ════════════════════════════════════════════════════════════════════ */

export type EnergyIdentity =
  | "Consistent Builder"
  | "High Performer"
  | "Recovery Mode"
  | "Unstable Cycle"
  | null;

export function computeEnergyIdentity(
  rows: CheckinRow[],
  continuity: ContinuitySnapshot,
  streak: number
): EnergyIdentity {
  if (rows.length < 5) return null;

  // Consistent Builder: 5+ day streak + low volatility
  if (streak >= 5 && continuity.volatilityLevel === "low") return "Consistent Builder";

  // Count state frequencies in last 10 entries
  const recent = rows.slice(-10);
  const freq: Record<string, number> = {};
  for (const r of recent) {
    freq[r.evra_state] = (freq[r.evra_state] || 0) + 1;
  }

  // High Performer: push or maintain dominant (>= 50%)
  const highCount = (freq["push"] || 0) + (freq["maintain"] || 0);
  if (highCount >= recent.length * 0.5) return "High Performer";

  // Recovery Mode: recover or manage dominant (>= 50%)
  const lowCount = (freq["recover"] || 0) + (freq["manage"] || 0);
  if (lowCount >= recent.length * 0.5) return "Recovery Mode";

  // Unstable Cycle: high volatility
  if (continuity.volatilityLevel === "high") return "Unstable Cycle";

  return null;
}

/* ════════════════════════════════════════════════════════════════════
   4. MESSAGE ROTATION — no-repeat coaching content
   ════════════════════════════════════════════════════════════════════ */

interface CoachingMessage {
  identity: string;   // reinforcement sentence
  action: string;     // micro action
}

type MessageContext = "default" | "low_sleep" | "high_stress" | "improving" | "declining" | "volatile";

const COACHING: Record<EVRAState, Record<MessageContext, CoachingMessage[]>> = {
  recover: {
    default: [
      { identity: "Your system needs rest — honour that", action: "Reduce commitments by one today" },
      { identity: "Today is about rebuilding, not pushing", action: "Take 10 minutes of quiet stillness" },
      { identity: "Energy is asking for restoration", action: "Go to bed 30 minutes earlier tonight" },
    ],
    low_sleep: [
      { identity: "Sleep debt is pulling you down — address it first", action: "Set a firm wind-down alarm tonight" },
      { identity: "Recovery starts with rest, not effort", action: "Skip screens 1 hour before bed" },
    ],
    high_stress: [
      { identity: "Your nervous system is overloaded", action: "Do a 2-minute breathing reset right now" },
      { identity: "Stress is consuming your reserves", action: "Write down 3 things causing tension, then set one aside" },
    ],
    improving: [
      { identity: "You're climbing out — don't rush it", action: "Maintain your current pace, don't accelerate" },
    ],
    declining: [
      { identity: "A dip is information, not failure", action: "Identify one thing you can remove from today" },
    ],
    volatile: [
      { identity: "Your energy is swinging — stability is the goal", action: "Keep today's routine identical to yesterday" },
    ],
  },
  manage: {
    default: [
      { identity: "You're holding steady — that takes strength", action: "Pick one small win to complete today" },
      { identity: "Steady ground is being built", action: "Maintain your current rhythm, don't overcommit" },
      { identity: "Management mode is underrated", action: "Focus energy on your highest-priority task only" },
    ],
    low_sleep: [
      { identity: "Sleep is the leverage point right now", action: "Protect tonight's sleep above all else" },
    ],
    high_stress: [
      { identity: "Stress is manageable when you name it", action: "Take 5 minutes to journal what's weighing on you" },
    ],
    improving: [
      { identity: "Momentum is building quietly", action: "Keep doing what you did yesterday" },
    ],
    declining: [
      { identity: "A slight dip — catch it early", action: "Simplify today's plan to 3 essentials" },
    ],
    volatile: [
      { identity: "Seek consistency over intensity", action: "Mirror yesterday's routine exactly" },
    ],
  },
  balance: {
    default: [
      { identity: "You're stabilising — consistency is forming", action: "Keep effort moderate today, avoid overextension" },
      { identity: "Centred and aligned", action: "Protect this equilibrium — say no to one extra thing" },
      { identity: "Balance is your operating rhythm", action: "Do something you enjoy for 15 minutes today" },
    ],
    low_sleep: [
      { identity: "Balance wobbles without sleep", action: "Add 20 minutes to tonight's rest" },
    ],
    high_stress: [
      { identity: "Stress is testing your centre", action: "Take a walk — even 10 minutes recalibrates" },
    ],
    improving: [
      { identity: "You're trending up from a strong base", action: "Challenge yourself slightly today" },
    ],
    declining: [
      { identity: "A small dip from balance — easy to course-correct", action: "Revisit what worked 2 days ago" },
    ],
    volatile: [
      { identity: "Your centre is shifting — anchor it", action: "Pick one non-negotiable habit today" },
    ],
  },
  maintain: {
    default: [
      { identity: "Strong and steady — you've earned this", action: "Invest in something that compounds long-term" },
      { identity: "Your system is well-calibrated", action: "Use this clarity for a decision you've been delaying" },
      { identity: "Maintenance is mastery in action", action: "Help someone else today — your reserves allow it" },
    ],
    low_sleep: [
      { identity: "High energy despite low sleep — don't rely on adrenaline", action: "Nap if possible, or rest early" },
    ],
    high_stress: [
      { identity: "Performing well under pressure — manage the cost", action: "Schedule recovery for tomorrow" },
    ],
    improving: [
      { identity: "Ascending steadily — ride the wave", action: "Tackle your most ambitious task today" },
    ],
    declining: [
      { identity: "Slight fade from a high — prevention beats cure", action: "Protect your sleep and simplify tomorrow" },
    ],
    volatile: [
      { identity: "High output, but oscillating", action: "Stabilise before pushing further" },
    ],
  },
  push: {
    default: [
      { identity: "Peak energy — use it wisely", action: "Direct this into your most meaningful goal" },
      { identity: "You're in rare form", action: "Do the hard thing you've been avoiding" },
      { identity: "Maximum capacity — rare and powerful", action: "Create something that lasts beyond today" },
    ],
    low_sleep: [
      { identity: "Running hot despite low sleep — this won't sustain", action: "Plan tomorrow as recovery" },
    ],
    high_stress: [
      { identity: "High energy meets high stress — powerful but costly", action: "Channel into action, then decompress" },
    ],
    improving: [
      { identity: "Accelerating — magnificent", action: "Set a goal for today that makes you proud" },
    ],
    declining: [
      { identity: "Coming down from peak — honour the cycle", action: "Consolidate wins, don't chase more" },
    ],
    volatile: [
      { identity: "Peak is unstable — lock in consistency first", action: "Do less but do it perfectly today" },
    ],
  },
};

const LS_RECENT_MESSAGES = "evra_recent_msg_ids";

function getRecentMessageIds(): string[] {
  try {
    const raw = localStorage.getItem(LS_RECENT_MESSAGES);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function saveRecentMessageId(id: string) {
  const recent = getRecentMessageIds();
  const updated = [id, ...recent].slice(0, 6); // keep last 6
  localStorage.setItem(LS_RECENT_MESSAGES, JSON.stringify(updated));
}

function messageId(state: EVRAState, context: MessageContext, index: number): string {
  return `${state}:${context}:${index}`;
}

/** Determine the context for message selection */
function detectContext(
  todayRow: CheckinRow | null,
  continuity: ContinuitySnapshot
): MessageContext {
  if (continuity.volatilityLevel === "high") return "volatile";
  if (continuity.trend === "up" && continuity.trendDelta > 0.5) return "improving";
  if (continuity.trend === "down" && continuity.trendDelta < -0.5) return "declining";
  if (todayRow) {
    if (todayRow.sleep <= 3) return "low_sleep";
    if (todayRow.stress >= 7) return "high_stress";
  }
  return "default";
}

/** Select a coaching message, avoiding recent repeats */
export function selectCoaching(
  state: EVRAState,
  todayRow: CheckinRow | null,
  continuity: ContinuitySnapshot
): CoachingMessage {
  const context = detectContext(todayRow, continuity);
  const pool = COACHING[state][context] ?? COACHING[state]["default"];
  const recent = new Set(getRecentMessageIds());

  // Find a non-repeated message
  let chosen: CoachingMessage | null = null;
  let chosenId = "";
  for (let i = 0; i < pool.length; i++) {
    const id = messageId(state, context, i);
    if (!recent.has(id)) {
      chosen = pool[i];
      chosenId = id;
      break;
    }
  }

  // Fallback: pick random from pool if all were recent
  if (!chosen) {
    const idx = Math.floor(Math.random() * pool.length);
    chosen = pool[idx];
    chosenId = messageId(state, context, idx);
  }

  saveRecentMessageId(chosenId);
  return chosen;
}

/* ════════════════════════════════════════════════════════════════════
   5. STRUCTURED NARRATIVES — pattern / meaning / action
   ════════════════════════════════════════════════════════════════════ */

export interface StructuredInsight {
  pattern: string;
  meaning: string;
  action: string;
  sentiment: "positive" | "negative" | "neutral";
}

const FACTOR_LABEL: Record<string, string> = {
  mood: "Mood", sleep: "Sleep", stress: "Stress", activity: "Activity",
};

/** Generate max 2 structured narrative insights from raw history */
export function generateNarrativeInsights(
  rows: CheckinRow[],
  continuity: ContinuitySnapshot
): StructuredInsight[] {
  if (rows.length < 3) return [];
  const insights: StructuredInsight[] = [];

  // Per-factor averages
  const factors = ["mood", "sleep", "stress", "activity"] as const;
  const avgs: Record<string, number> = {};
  for (const f of factors) {
    const vals = rows.map((r) => r[f]);
    avgs[f] = vals.reduce((a, b) => a + b, 0) / vals.length;
  }

  // Factor with worst effective score
  const effective = factors.map((f) => ({
    factor: f,
    score: f === "stress" ? 10 - avgs[f] : avgs[f],
    rawAvg: avgs[f],
  }));
  effective.sort((a, b) => a.score - b.score);
  const weakest = effective[0];

  // Compare recent 7 vs prior per-factor
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const recentN = Math.min(7, Math.floor(sorted.length / 2));
  const recent = sorted.slice(-recentN);
  const prior = sorted.slice(0, sorted.length - recentN);

  // Insight 1: Disruptor pattern
  if (weakest.score < 5) {
    const isStress = weakest.factor === "stress";
    // Check if it correlates with low overall scores
    const lowDays = rows.filter((r) => {
      const val = r[weakest.factor as keyof CheckinRow] as number;
      return isStress ? val >= 7 : val <= 4;
    });
    const correlationDays = Math.min(lowDays.length, rows.length);

    insights.push({
      pattern: isStress
        ? `Stress is elevated (avg ${weakest.rawAvg.toFixed(1)}/10) on ${correlationDays} of your last ${rows.length} days`
        : `${FACTOR_LABEL[weakest.factor]} dips below 5 on ${correlationDays} of your last ${rows.length} days`,
      meaning: isStress
        ? "Recovery gaps are lowering your baseline energy"
        : `Low ${FACTOR_LABEL[weakest.factor].toLowerCase()} is dragging your overall state down`,
      action: isStress
        ? "Add a 5-minute decompression break before your busiest period today"
        : weakest.factor === "sleep"
          ? "Add +1 hour sleep tonight to stabilise tomorrow"
          : `Prioritise ${FACTOR_LABEL[weakest.factor].toLowerCase()} — even a small improvement shifts your trajectory`,
      sentiment: "negative",
    });
  }

  // Insight 2: Trend-based narrative
  if (prior.length >= 2 && insights.length < 2) {
    let biggestShift = { factor: "", delta: 0, direction: "" };
    for (const f of factors) {
      const recentAvg = recent.reduce((s, r) => s + (r[f] as number), 0) / recent.length;
      const priorAvg = prior.reduce((s, r) => s + (r[f] as number), 0) / prior.length;
      const delta = f === "stress" ? priorAvg - recentAvg : recentAvg - priorAvg;
      if (Math.abs(delta) > Math.abs(biggestShift.delta)) {
        biggestShift = { factor: f, delta, direction: delta > 0.3 ? "improving" : delta < -0.3 ? "declining" : "stable" };
      }
    }

    if (biggestShift.direction === "improving") {
      const label = FACTOR_LABEL[biggestShift.factor];
      insights.push({
        pattern: `${label} has improved by ${biggestShift.delta.toFixed(1)} points over the last ${recentN} days`,
        meaning: "This positive shift is strengthening your overall energy pattern",
        action: `Continue what's working for ${label.toLowerCase()} — consistency locks in the gain`,
        sentiment: "positive",
      });
    } else if (biggestShift.direction === "declining") {
      const label = FACTOR_LABEL[biggestShift.factor];
      const verb = biggestShift.factor === "stress" ? "rising" : "declining";
      insights.push({
        pattern: `${label} is ${verb} (${biggestShift.delta.toFixed(1)} shift over ${recentN} days)`,
        meaning: "This trend will lower your baseline if it continues",
        action: biggestShift.factor === "stress"
          ? "Identify one stressor you can reduce or delegate this week"
          : `Focus on one concrete ${label.toLowerCase()} improvement today`,
        sentiment: "negative",
      });
    }
  }

  // Volatility insight (if nothing else and volatility is high)
  if (insights.length < 2 && continuity.volatilityLevel === "high") {
    insights.push({
      pattern: `Your energy varies by ${continuity.volatility.toFixed(1)} points day-to-day`,
      meaning: "Unpredictable energy makes it hard to build momentum",
      action: "Anchor one fixed routine (sleep time or morning habit) to reduce swings",
      sentiment: "neutral",
    });
  }

  return insights.slice(0, 2);
}

/* ════════════════════════════════════════════════════════════════════
   6. WEEKLY SNAPSHOT
   ════════════════════════════════════════════════════════════════════ */

export interface WeeklySnapshot {
  dominantState: EVRAState;
  direction: "up" | "down" | "steady";
  disruptor: string;            // factor label
  disruptorAvg: number;
  avgScore: number;
  checkinCount: number;
}

export function computeWeeklySnapshot(rows: CheckinRow[]): WeeklySnapshot | null {
  if (rows.length === 0) return null;

  // Use last 7 entries
  const week = rows.slice(-7);

  // Dominant state
  const freq: Record<string, number> = {};
  for (const r of week) freq[r.evra_state] = (freq[r.evra_state] || 0) + 1;
  const dominantState = (Object.entries(freq).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "balance") as EVRAState;

  // Direction: compare last 3 vs previous 3
  let direction: "up" | "down" | "steady" = "steady";
  if (week.length >= 6) {
    const recent3 = week.slice(-3);
    const prev3 = week.slice(-6, -3);
    const recentAvg = recent3.reduce((s, r) => s + r.score, 0) / 3;
    const prevAvg = prev3.reduce((s, r) => s + r.score, 0) / 3;
    const diff = recentAvg - prevAvg;
    direction = diff > 0.3 ? "up" : diff < -0.3 ? "down" : "steady";
  }

  // Disruptor: lowest effective factor
  const factors = ["mood", "sleep", "stress", "activity"] as const;
  const avgs = factors.map((f) => {
    const avg = week.reduce((s, r) => s + (r[f] as number), 0) / week.length;
    return { factor: f, effective: f === "stress" ? 10 - avg : avg, rawAvg: avg };
  });
  avgs.sort((a, b) => a.effective - b.effective);

  const avgScore = Math.round((week.reduce((s, r) => s + r.score, 0) / week.length) * 10) / 10;

  return {
    dominantState,
    direction,
    disruptor: FACTOR_LABEL[avgs[0].factor],
    disruptorAvg: Math.round(avgs[0].rawAvg * 10) / 10,
    avgScore,
    checkinCount: week.length,
  };
}

/* ════════════════════════════════════════════════════════════════════
   7. FALLBACK INTELLIGENCE TIERS
   ════════════════════════════════════════════════════════════════════ */

export type IntelligenceTier = "onboarding" | "emerging" | "active" | "full";

export function getIntelligenceTier(dataPoints: number): IntelligenceTier {
  if (dataPoints <= 2) return "onboarding";
  if (dataPoints <= 5) return "emerging";
  if (dataPoints < 7) return "active";
  return "full";
}

export interface TierMessage {
  headline: string;
  subtitle: string;
}

export function getTierMessage(tier: IntelligenceTier, dataPoints: number): TierMessage {
  switch (tier) {
    case "onboarding":
      return {
        headline: "We're learning your pattern",
        subtitle: dataPoints === 0
          ? "Your first check-in builds the foundation"
          : `${dataPoints} check-in${dataPoints > 1 ? "s" : ""} recorded — rhythm forming`,
      };
    case "emerging":
      return {
        headline: "Your pattern is taking shape",
        subtitle: "A few more days unlocks full intelligence",
      };
    case "active":
      return {
        headline: "Insights are building",
        subtitle: "Full pattern analysis unlocks at day 7",
      };
    case "full":
      return { headline: "", subtitle: "" }; // not shown — full insights replace it
  }
}
