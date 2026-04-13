import { supabase } from "@/lib/supabase";
import type { EVRAState } from "@/types";

export interface CheckinRow {
  user_id: string;
  date: string;          // YYYY-MM-DD
  sleep: number;
  mood: number;
  stress: number;        // mapped from "energy" slider (inverted concept)
  activity: number;
  evra_state: EVRAState;
  score: number;
  created_at?: string;
}

/** Upsert today's check-in (insert or update if same user+date). */
export async function upsertCheckin(
  data: Omit<CheckinRow, "created_at">
): Promise<void> {
  const { error } = await supabase
    .from("checkins")
    .upsert(data, { onConflict: "user_id,date" });

  if (error) {
    console.error("Checkin upsert failed:", error.message);
    throw error;
  }
}

/** Fetch the latest check-in for the current user (most recent date). */
export async function fetchLatestCheckin(
  userId: string
): Promise<CheckinRow | null> {
  const { data, error } = await supabase
    .from("checkins")
    .select("*")
    .eq("user_id", userId)
    .order("date", { ascending: false })
    .limit(1)
    .single();

  if (error && error.code !== "PGRST116") {
    // PGRST116 = "no rows returned" — not an error for us
    console.error("Fetch latest checkin failed:", error.message);
  }

  return (data as CheckinRow) ?? null;
}

/** Fetch check-in for a specific date. */
export async function fetchCheckinByDate(
  userId: string,
  date: string
): Promise<CheckinRow | null> {
  const { data, error } = await supabase
    .from("checkins")
    .select("*")
    .eq("user_id", userId)
    .eq("date", date)
    .maybeSingle();

  if (error) {
    console.error("Fetch checkin by date failed:", error.message);
    return null;
  }

  return (data as CheckinRow) ?? null;
}

/** Fetch check-in history for a user (last 60 days). */
export async function fetchCheckinHistory(
  userId: string,
  days: number = 60
): Promise<CheckinRow[]> {
  const since = new Date();
  since.setDate(since.getDate() - days);
  const sinceStr = since.toISOString().slice(0, 10); // YYYY-MM-DD

  const { data, error } = await supabase
    .from("checkins")
    .select("*")
    .eq("user_id", userId)
    .gte("date", sinceStr)
    .order("date", { ascending: true });

  if (error) {
    console.error("Fetch checkin history failed:", error.message);
    return [];
  }

  return (data as CheckinRow[]) ?? [];
}
