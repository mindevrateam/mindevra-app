import { useState } from "react";
import { useEVRA } from "@/hooks/use-evra";
import { EVRA_STATE_CONFIGS } from "@/types";
import { Users, Heart, MessageCircle } from "lucide-react";

interface CircleMember {
  name: string;
  state: string;
  avatar: string;
  message: string;
}

const SAMPLE_MEMBERS: CircleMember[] = [
  { name: "Alex", state: "balance", avatar: "A", message: "Feeling centred today. Good day for reflection." },
  { name: "Jordan", state: "push", avatar: "J", message: "High energy — crushing my morning routine!" },
  { name: "Sam", state: "recover", avatar: "S", message: "Taking it easy. Recovery mode activated." },
  { name: "Morgan", state: "manage", avatar: "M", message: "Steady progress. One task at a time." },
];

export function MindCircle() {
  const { state } = useEVRA();
  const config = EVRA_STATE_CONFIGS[state];
  const [liked, setLiked] = useState<Set<number>>(new Set());

  const toggleLike = (idx: number) => {
    setLiked((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  return (
    <div className="flex flex-col items-center gap-6 py-6 px-4">
      <div className="text-center space-y-1">
        <h2 className="text-lg font-light tracking-widest uppercase text-white/70">
          Mind Circle
        </h2>
        <p className="text-white/30 text-xs">Your support network — see how others are doing</p>
      </div>

      <div className="flex items-center gap-2 text-white/30 text-xs">
        <Users size={14} />
        <span>{SAMPLE_MEMBERS.length} in your circle</span>
      </div>

      <div className="w-full max-w-sm space-y-3">
        {SAMPLE_MEMBERS.map((member, i) => {
          const memberConfig = EVRA_STATE_CONFIGS[member.state as keyof typeof EVRA_STATE_CONFIGS];
          const isLiked = liked.has(i);
          return (
            <div
              key={i}
              className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-2"
            >
              <div className="flex items-center gap-3">
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium"
                  style={{
                    background: memberConfig.color.replace("hsl", "hsla").replace(")", ", 0.2)"),
                    color: memberConfig.color,
                  }}
                >
                  {member.avatar}
                </div>
                <div className="flex-1">
                  <div className="text-sm text-white/80">{member.name}</div>
                  <div className="text-[10px] uppercase tracking-wider" style={{ color: memberConfig.color }}>
                    {member.state}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => toggleLike(i)}
                    className="p-1.5 rounded-full hover:bg-white/5 transition-colors"
                  >
                    <Heart
                      size={14}
                      className={isLiked ? "fill-current" : ""}
                      style={{ color: isLiked ? config.color : "rgba(255,255,255,0.2)" }}
                    />
                  </button>
                  <button className="p-1.5 rounded-full hover:bg-white/5 transition-colors">
                    <MessageCircle size={14} className="text-white/20" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-white/40 leading-relaxed pl-11">{member.message}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
