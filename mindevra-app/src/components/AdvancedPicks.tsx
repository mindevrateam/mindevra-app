import { useEVRA } from "@/hooks/use-evra";
import { EVRA_STATE_CONFIGS } from "@/types";
import type { EVRAState } from "@/types";
import { BookOpen, Headphones, Wind, Palette } from "lucide-react";

interface Pick {
  title: string;
  category: string;
  icon: typeof BookOpen;
  description: string;
}

const STATE_PICKS: Record<EVRAState, Pick[]> = {
  push: [
    { title: "Power Playlist", category: "Music", icon: Headphones, description: "High-tempo tracks to match your drive" },
    { title: "Sprint Journaling", category: "Practice", icon: BookOpen, description: "5-min burst writing to capture momentum" },
    { title: "Movement Break", category: "Body", icon: Wind, description: "Channel energy through quick physical flow" },
  ],
  balance: [
    { title: "Ambient Focus", category: "Music", icon: Headphones, description: "Soft soundscapes for centred work" },
    { title: "Gratitude Reflection", category: "Practice", icon: BookOpen, description: "Name three things grounding you right now" },
    { title: "Creative Sketch", category: "Expression", icon: Palette, description: "Let balance flow into free-form art" },
  ],
  recover: [
    { title: "Healing Frequencies", category: "Music", icon: Headphones, description: "432Hz tones for deep restoration" },
    { title: "Self-Compassion Letter", category: "Practice", icon: BookOpen, description: "Write kindness to yourself" },
    { title: "Gentle Stretch", category: "Body", icon: Wind, description: "Slow, restorative movement sequences" },
  ],
  manage: [
    { title: "Lo-Fi Work Session", category: "Music", icon: Headphones, description: "Steady beats for sustained focus" },
    { title: "Priority Matrix", category: "Practice", icon: BookOpen, description: "Clarity through structured decision-making" },
    { title: "Breathing Reset", category: "Body", icon: Wind, description: "Box breathing for steady equilibrium" },
  ],
  maintain: [
    { title: "Silence & Stillness", category: "Music", icon: Headphones, description: "Minimal sound for peaceful maintenance" },
    { title: "Micro-Habit Check", category: "Practice", icon: BookOpen, description: "Review and sustain your daily rituals" },
    { title: "Calm Colouring", category: "Expression", icon: Palette, description: "Meditative patterns for quiet focus" },
  ],
};

export function AdvancedPicks() {
  const { state } = useEVRA();
  const config = EVRA_STATE_CONFIGS[state];
  const picks = STATE_PICKS[state];

  return (
    <div className="flex flex-col items-center gap-6 py-6 px-4">
      <div className="text-center space-y-1">
        <h2 className="text-lg font-light tracking-widest uppercase text-white/70">
          Advanced Picks
        </h2>
        <p className="text-white/30 text-xs">Curated activities matched to your state</p>
      </div>

      <div className="w-full max-w-sm space-y-3">
        {picks.map((pick, i) => {
          const Icon = pick.icon;
          return (
            <div
              key={i}
              className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] hover:bg-white/[0.04] transition-all duration-300 cursor-pointer group"
            >
              <div className="flex items-start gap-3">
                <div
                  className="p-2 rounded-lg transition-colors duration-300"
                  style={{
                    background: config.color.replace("hsl", "hsla").replace(")", ", 0.1)"),
                  }}
                >
                  <Icon size={16} style={{ color: config.color }} />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-white/80 group-hover:text-white transition-colors">
                      {pick.title}
                    </span>
                    <span className="text-[9px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/[0.05] text-white/30">
                      {pick.category}
                    </span>
                  </div>
                  <p className="text-xs text-white/35 mt-1 leading-relaxed">{pick.description}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
