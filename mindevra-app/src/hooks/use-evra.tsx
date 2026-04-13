import { createContext, useContext, useState, useCallback, useMemo, useEffect } from "react";
import type { ReactNode } from "react";
import type { EVRAState } from "@/types";
import { useAuth } from "@/hooks/use-auth";
import { upsertCheckin, fetchCheckinByDate, fetchCheckinHistory } from "@/lib/checkin-service";
import type { CheckinRow } from "@/lib/checkin-service";
import { computeContinuity, trajectoryAwareState, computeEnergyIdentity, selectCoaching, getIntelligenceTier } from "@/lib/evra-intelligence";
import type { ContinuitySnapshot, EnergyIdentity, IntelligenceTier } from "@/lib/evra-intelligence";

/* ─── localStorage keys (scoped per user) ─── */
const lsKey = (uid: string | null, suffix: string) =>
  uid ? `evra_${suffix}_${uid}` : null;
const LS_STATE_SUFFIX = "state";
const LS_SCORE_SUFFIX = "score";
const LS_LAST_CHECKIN_SUFFIX = "last_checkin";
const LS_HISTORY_SUFFIX = "history";

/** All localStorage prefixes we use — for cleanup on logout */
const EVRA_LS_PREFIXES = ["evra_state_", "evra_score_", "evra_last_checkin_", "evra_history_", "evra_checkin_", "evra_selfcare_"];

/* ─── History entry (exported for tabs) ─── */
export interface CheckinHistoryEntry {
  date: string;       // YYYY-MM-DD
  state: EVRAState;
  score: number;
  timestamp: string;  // ISO string
}

/* ─── Pure utility functions (exported so tabs can use them without duplicating) ─── */

/**
 * Weighted EVRA score from individual slider values.
 * Mood & sleep weigh most (30% each), activity 20%, stress is inverted (lower = better) 20%.
 */
export function computeScore(sliders: { mood: number; sleep: number; activity: number; stress: number }): number {
  const s = sliders;
  const raw = s.mood * 0.3 + s.sleep * 0.3 + s.activity * 0.2 + (10 - s.stress) * 0.2;
  return Math.round(raw * 10) / 10; // one decimal
}

/**
 * Derive EVRA state from score — 5-tier system.
 * Score 0–10 maps to: recover → manage → balance → maintain → push.
 */
export function scoreToState(score: number): EVRAState {
  if (score <= 2.5) return "recover";
  if (score <= 4.5) return "manage";
  if (score <= 6.5) return "balance";
  if (score <= 8)   return "maintain";
  return "push";
}

export function getRelativeTime(iso: string | null): string {
  if (!iso) return "No check-in yet";
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function formatDateLong(d: Date): string {
  return d.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 6) return "Rest well";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  if (h < 21) return "Good evening";
  return "Wind down";
}

/** Returns YYYY-MM-DD for a Date in local timezone */
export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Monday of the week containing `d` */
function getMonday(d: Date): Date {
  const copy = new Date(d);
  const day = copy.getDay();
  const diff = copy.getDate() - day + (day === 0 ? -6 : 1);
  copy.setDate(diff);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

/** 7 YYYY-MM-DD strings Mon → Sun for the week of `d` */
export function getWeekDates(d: Date): string[] {
  const mon = getMonday(d);
  return Array.from({ length: 7 }, (_, i) => {
    const copy = new Date(mon);
    copy.setDate(mon.getDate() + i);
    return toDateKey(copy);
  });
}

/** Day of year (1-based) */
function getDayOfYear(d: Date): number {
  const start = new Date(d.getFullYear(), 0, 0);
  return Math.floor((d.getTime() - start.getTime()) / 86400000);
}

/* ─── localStorage loaders (user-scoped) ─── */

function loadScore(uid: string | null): number {
  try {
    const k = lsKey(uid, LS_SCORE_SUFFIX);
    if (!k) return 5;
    const raw = localStorage.getItem(k);
    if (raw) return parseFloat(raw);
  } catch { /* noop */ }
  return 5;
}

function loadLastCheckin(uid: string | null): string | null {
  try {
    const k = lsKey(uid, LS_LAST_CHECKIN_SUFFIX);
    if (!k) return null;
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}

function loadHistory(uid: string | null): CheckinHistoryEntry[] {
  try {
    const k = lsKey(uid, LS_HISTORY_SUFFIX);
    if (!k) return [];
    const raw = localStorage.getItem(k);
    if (raw) return JSON.parse(raw) as CheckinHistoryEntry[];
  } catch { /* noop */ }
  return [];
}

function saveHistory(uid: string | null, history: CheckinHistoryEntry[]) {
  const k = lsKey(uid, LS_HISTORY_SUFFIX);
  if (!k) return;
  const trimmed = history.slice(-60);
  localStorage.setItem(k, JSON.stringify(trimmed));
}

/* ─── Derived global state object (the single source of truth) ─── */
export interface EVRAGlobalState {
  /* Core state */
  state: EVRAState;
  score: number;
  lastCheckin: string | null;
  history: CheckinHistoryEntry[];

  /* Derived dates — computed once, shared by all tabs */
  currentDate: Date;
  todayKey: string;              // YYYY-MM-DD
  formattedDate: string;         // "Sunday 12 April"
  greeting: string;              // "Good morning" etc.
  dayOfYear: number;             // 1–366
  cycleDay: number;              // 1–30 (loops), based on unique check-in dates
  lifetimeDay: number;           // total unique check-in dates
  uniqueCheckinDays: number;     // same as lifetimeDay — unique dates count

  /* Weekly data — Mon-aligned, shared by Energy + Home */
  weekDates: string[];           // 7 YYYY-MM-DD strings
  weekData: (CheckinHistoryEntry | null)[];  // matched entries

  /* Today's Supabase check-in (null if not yet checked in today) */
  todayCheckin: CheckinRow | null;

  /* History range control */
  historyRange: number;             // 7, 14, or 30 days
  setHistoryRange: (days: number) => void;

  /* Raw check-in rows from Supabase (includes per-factor data) */
  rawHistory: CheckinRow[];

  /* Intelligence layer */
  continuity: ContinuitySnapshot;
  energyIdentity: EnergyIdentity;
  intelligenceTier: IntelligenceTier;
  coaching: { identity: string; action: string } | null;

  /* Actions */
  setState: (s: EVRAState) => void;
  setCheckin: (sliders: { mood: number; energy: number; activity: number; sleep: number }) => void;
  isPremium: boolean;
  refreshPremium: () => void;
}

const EVRAContext = createContext<EVRAGlobalState | null>(null);

export function EVRAProvider({ children }: { children: ReactNode }) {
  const { userId } = useAuth();

  const [score, setScore] = useState<number>(5);
  const [lastCheckin, setLastCheckin] = useState<string | null>(null);
  const [history, setHistory] = useState<CheckinHistoryEntry[]>([]);
  const [isPremium, setIsPremium] = useState(false);
  const [todayCheckin, setTodayCheckin] = useState<CheckinRow | null>(null);
  const [historyRange, setHistoryRange] = useState<number>(30);
  const [rawHistory, setRawHistory] = useState<CheckinRow[]>([]);
  const [coaching, setCoaching] = useState<{ identity: string; action: string } | null>(null);

  /* ─── Reset ALL state when userId changes (login / logout / switch) ─── */
  useEffect(() => {
    // Load user-scoped localStorage or defaults
    setScore(loadScore(userId));
    setLastCheckin(loadLastCheckin(userId));
    setHistory(loadHistory(userId));
    setIsPremium(false);
    setTodayCheckin(null);
    setRawHistory([]);
    setCoaching(null);
    setHistoryRange(30);
  }, [userId]);

  /* ─── Fetch premium status from backend ─── */
  const refreshPremium = useCallback(() => {
    if (!userId) return;
    fetch(`/api/subscription-status?user_id=${encodeURIComponent(userId)}`)
      .then(r => r.json())
      .then(data => setIsPremium(!!data.is_premium))
      .catch(() => { /* silently fail */ });
  }, [userId]);

  useEffect(() => {
    refreshPremium();
  }, [refreshPremium]);

  /* ─── Day counts derived from unique check-in dates (authoritative) ─── */
  const uniqueCheckinDays = useMemo(() => {
    const dates = new Set(rawHistory.map(r => r.date));
    return dates.size;
  }, [rawHistory]);
  const cycleDay = useMemo(() => {
    if (uniqueCheckinDays === 0) return 0;
    const mod = uniqueCheckinDays % 30;
    return mod === 0 ? 30 : mod; // day 30 shows before reset
  }, [uniqueCheckinDays]);
  const lifetimeDay = uniqueCheckinDays;

  /* ─── Derived state (trajectory-aware — adjusts based on continuity) ─── */
  const continuity = useMemo(() => computeContinuity(rawHistory), [rawHistory]);
  const rawState = useMemo(() => scoreToState(score), [score]);
  const state = useMemo(() => trajectoryAwareState(rawState, continuity), [rawState, continuity]);
  const intelligenceTier = useMemo(() => getIntelligenceTier(rawHistory.length), [rawHistory.length]);

  /* ─── Energy Identity (derived from history + continuity) ─── */
  const streak = useMemo(() => {
    if (rawHistory.length === 0) return 0;
    const sorted = [...rawHistory].sort((a, b) => b.date.localeCompare(a.date));
    const today = new Date();
    let s = 0;
    for (let i = 0; i < sorted.length; i++) {
      const expected = new Date(today);
      expected.setDate(today.getDate() - i);
      if (sorted[i]?.date === expected.toISOString().slice(0, 10)) s++;
      else break;
    }
    return s;
  }, [rawHistory]);
  const energyIdentity = useMemo(
    () => computeEnergyIdentity(rawHistory, continuity, streak),
    [rawHistory, continuity, streak]
  );

  /* ─── Load today's check-in from Supabase on auth ─── */
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const todayStr = toDateKey(new Date());
    fetchCheckinByDate(userId, todayStr).then((row) => {
      if (cancelled) return;
      if (row) {
        setTodayCheckin(row);
        setScore(row.score);
        setLastCheckin(row.created_at ?? new Date().toISOString());
        const sk = lsKey(userId, LS_STATE_SUFFIX);
        const scK = lsKey(userId, LS_SCORE_SUFFIX);
        const lcK = lsKey(userId, LS_LAST_CHECKIN_SUFFIX);
        if (sk) localStorage.setItem(sk, scoreToState(row.score));
        if (scK) localStorage.setItem(scK, String(row.score));
        if (lcK && row.created_at) localStorage.setItem(lcK, row.created_at);
      }
    });
    return () => { cancelled = true; };
  }, [userId]);

  /* ─── Fetch history from Supabase (re-fetches when historyRange or user changes) ─── */
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    fetchCheckinHistory(userId, historyRange).then((rows) => {
      if (cancelled || rows.length === 0) return;
      setRawHistory(rows);
      const mapped = rows.map((r) => ({
        date: r.date,
        state: r.evra_state,
        score: r.score,
        timestamp: r.created_at ?? "",
      }));
      setHistory(mapped);
      saveHistory(userId, mapped);
    });
    return () => { cancelled = true; };
  }, [userId, historyRange]);

  /* ─── Derived values (computed once per render, shared by all tabs) ─── */
  const currentDate = useMemo(() => new Date(), [score, lastCheckin]); // re-derive on score change
  const todayKey = useMemo(() => toDateKey(currentDate), [currentDate]);
  const formattedDate = useMemo(() => formatDateLong(currentDate), [currentDate]);
  const greeting = useMemo(() => getGreeting(), [currentDate]);
  const dayOfYear = useMemo(() => getDayOfYear(currentDate), [currentDate]);

  const weekDates = useMemo(() => getWeekDates(currentDate), [currentDate]);
  const weekData = useMemo(() => {
    return weekDates.map(dk => history.find(e => e.date === dk) ?? null);
  }, [weekDates, history]);

  /* ─── Actions ─── */
  const setState = useCallback((s: EVRAState) => {
    // Derive score from state label (approximate center of range)
    const approx: Record<EVRAState, number> = { recover: 1.5, manage: 3.5, balance: 5.5, maintain: 7.2, push: 9 };
    setScore(approx[s]);
    const sk = lsKey(userId, LS_STATE_SUFFIX);
    const scK = lsKey(userId, LS_SCORE_SUFFIX);
    if (sk) localStorage.setItem(sk, s);
    if (scK) localStorage.setItem(scK, String(approx[s]));
  }, [userId]);

  const setCheckin = useCallback((sliders: { mood: number; energy: number; activity: number; sleep: number }) => {
    const avg = computeScore({ mood: sliders.mood, sleep: sliders.sleep, activity: sliders.activity, stress: sliders.energy });
    const s = scoreToState(avg);
    setScore(avg);
    const now = new Date();
    const isoNow = now.toISOString();
    const dateKey = toDateKey(now);
    setLastCheckin(isoNow);
    const sk = lsKey(userId, LS_STATE_SUFFIX);
    const scK = lsKey(userId, LS_SCORE_SUFFIX);
    const lcK = lsKey(userId, LS_LAST_CHECKIN_SUFFIX);
    if (sk) localStorage.setItem(sk, s);
    if (scK) localStorage.setItem(scK, String(avg));
    if (lcK) localStorage.setItem(lcK, isoNow);

    // History — overwrite today or append
    setHistory(prev => {
      const filtered = prev.filter(e => e.date !== dateKey);
      const updated = [...filtered, { date: dateKey, state: s, score: avg, timestamp: isoNow }];
      saveHistory(userId, updated);
      return updated;
    });

    // Persist to Supabase (fire-and-forget, don't block UI)
    if (!userId) return;
    const row = {
      user_id: userId,
      date: dateKey,
      mood: sliders.mood,
      sleep: sliders.sleep,
      stress: sliders.energy,
      activity: sliders.activity,
      evra_state: s,
      score: avg,
    };
    upsertCheckin(row).then(() => {
      setTodayCheckin(row);
      // Select coaching message after check-in
      const latestContinuity = computeContinuity([...rawHistory, row]);
      const adjustedState = trajectoryAwareState(scoreToState(avg), latestContinuity);
      setCoaching(selectCoaching(adjustedState, row, latestContinuity));
    }).catch(() => { /* logged inside service */ });
  }, [userId, rawHistory]);

  const value: EVRAGlobalState = useMemo(() => ({
    state, score, lastCheckin, history,
    currentDate, todayKey, formattedDate, greeting, dayOfYear,
    cycleDay, lifetimeDay, uniqueCheckinDays,
    weekDates, weekData,
    todayCheckin,
    historyRange, setHistoryRange, rawHistory,
    continuity, energyIdentity, intelligenceTier, coaching,
    setState, setCheckin, isPremium, refreshPremium,
  }), [
    state, score, lastCheckin, history,
    currentDate, todayKey, formattedDate, greeting, dayOfYear,
    cycleDay, lifetimeDay, uniqueCheckinDays,
    weekDates, weekData,
    todayCheckin,
    historyRange, setHistoryRange, rawHistory,
    continuity, energyIdentity, intelligenceTier, coaching,
    setState, setCheckin, isPremium, refreshPremium,
  ]);

  return (
    <EVRAContext.Provider value={value}>
      {children}
    </EVRAContext.Provider>
  );
}

export function useEVRA(): EVRAGlobalState {
  const ctx = useContext(EVRAContext);
  if (!ctx) throw new Error("useEVRA must be inside EVRAProvider");
  return ctx;
}
