import type { EVRAState } from "@/types";
import { EVRA_STATE_CONFIGS } from "@/types";
import { cn } from "@/lib/utils";

const STATES: EVRAState[] = ["push", "balance", "recover", "manage", "maintain"];

interface StateSelectorProps {
  current: EVRAState;
  onChange: (s: EVRAState) => void;
}

export function StateSelector({ current, onChange }: StateSelectorProps) {
  return (
    <div className="flex gap-2 flex-wrap justify-center">
      {STATES.map((s) => {
        const cfg = EVRA_STATE_CONFIGS[s];
        const active = s === current;
        return (
          <button
            key={s}
            onClick={() => onChange(s)}
            className={cn(
              "px-4 py-2 rounded-full text-xs font-medium tracking-wide uppercase transition-all duration-300",
              "border border-white/10 backdrop-blur-sm",
              active
                ? "text-white shadow-lg scale-105"
                : "text-white/50 hover:text-white/80 hover:border-white/20"
            )}
            style={active ? {
              background: cfg.color.replace("hsl", "hsla").replace(")", ", 0.25)"),
              borderColor: cfg.color.replace("hsl", "hsla").replace(")", ", 0.5)"),
              boxShadow: `0 0 20px ${cfg.glowColor}`,
            } : undefined}
          >
            {cfg.label}
          </button>
        );
      })}
    </div>
  );
}
