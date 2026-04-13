export type ApiStatus = "checking" | "connected" | "error";

export interface HealthResponse {
  ok: boolean;
}

// EVRA States
export type EVRAState = "push" | "balance" | "recover" | "manage" | "maintain";

export interface EVRAStateConfig {
  label: string;
  description: string;
  color: string;       // CSS hsl value
  glowColor: string;   // For orb glow
  pulseSpeed: number;  // Animation duration in seconds
  intensity: number;   // 0-1 for audio/visual intensity
}

// Tabs
export type AppTab = "dashboard" | "energy" | "quest" | "training" | "reset" | "growth" | "speak";

// Premium
export interface PremiumStatus {
  isPremium: boolean;
}

export const PREMIUM_FEATURES: AppTab[] = ["growth", "speak"];

// Chat
export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
}

// State configs
export const EVRA_STATE_CONFIGS: Record<EVRAState, EVRAStateConfig> = {
  push: {
    label: "Push",
    description: "High energy — fast pulse, rhythmic drive",
    color: "hsl(10, 80%, 55%)",
    glowColor: "rgba(230, 80, 60, 0.6)",
    pulseSpeed: 1.2,
    intensity: 0.9,
  },
  balance: {
    label: "Balance",
    description: "Centred and aligned — smooth, flowing rhythm",
    color: "hsl(160, 60%, 45%)",
    glowColor: "rgba(60, 180, 140, 0.5)",
    pulseSpeed: 3.0,
    intensity: 0.5,
  },
  recover: {
    label: "Recover",
    description: "Gentle restoration — slow, calming expansion",
    color: "hsl(220, 65%, 55%)",
    glowColor: "rgba(70, 110, 210, 0.5)",
    pulseSpeed: 5.0,
    intensity: 0.3,
  },
  manage: {
    label: "Manage",
    description: "Steady and grounded — consistent neutral rhythm",
    color: "hsl(45, 60%, 50%)",
    glowColor: "rgba(200, 170, 60, 0.5)",
    pulseSpeed: 2.5,
    intensity: 0.6,
  },
  maintain: {
    label: "Maintain",
    description: "Minimal — light, barely-there presence",
    color: "hsl(270, 40%, 55%)",
    glowColor: "rgba(150, 110, 200, 0.4)",
    pulseSpeed: 4.0,
    intensity: 0.2,
  },
};
