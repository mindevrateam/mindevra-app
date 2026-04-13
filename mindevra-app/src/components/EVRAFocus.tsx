import { useState, useRef, useCallback, useEffect } from "react";
import { Orb } from "@/components/Orb";
import { useEVRA } from "@/hooks/use-evra";
import { useAudio } from "@/hooks/use-audio";
import { EVRA_STATE_CONFIGS } from "@/types";

export function EVRAFocus() {
  const { state } = useEVRA();
  const { isAudioOn, playTapSound } = useAudio();
  const config = EVRA_STATE_CONFIGS[state];

  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [phase, setPhase] = useState<"inhale" | "hold" | "exhale">("inhale");
  const [isHolding, setIsHolding] = useState(false);
  const [feedback, setFeedback] = useState<"perfect" | "good" | "miss" | null>(null);
  const cycleRef = useRef<number>(0);
  const phaseStartRef = useRef(performance.now());

  // Breathing cycle timing based on state
  const inhaleDuration = config.pulseSpeed * 1000 * 0.4;
  const holdDuration = config.pulseSpeed * 1000 * 0.2;
  const exhaleDuration = config.pulseSpeed * 1000 * 0.4;

  useEffect(() => {
    const cycle = () => {
      const now = performance.now();
      const elapsed = now - phaseStartRef.current;

      setPhase((prev) => {
        if (prev === "inhale" && elapsed > inhaleDuration) {
          phaseStartRef.current = now;
          return "hold";
        }
        if (prev === "hold" && elapsed > holdDuration) {
          phaseStartRef.current = now;
          return "exhale";
        }
        if (prev === "exhale" && elapsed > exhaleDuration) {
          phaseStartRef.current = now;
          return "inhale";
        }
        return prev;
      });

      cycleRef.current = requestAnimationFrame(cycle);
    };

    phaseStartRef.current = performance.now();
    cycleRef.current = requestAnimationFrame(cycle);
    return () => cancelAnimationFrame(cycleRef.current);
  }, [inhaleDuration, holdDuration, exhaleDuration]);

  const handleTap = useCallback(() => {
    if (isAudioOn) playTapSound();

    // Score based on timing accuracy
    if (phase === "hold") {
      setFeedback("perfect");
      setScore((s) => s + 10);
      setStreak((s) => s + 1);
    } else if (phase === "inhale") {
      setFeedback("good");
      setScore((s) => s + 5);
      setStreak((s) => s + 1);
    } else {
      setFeedback("miss");
      setStreak(0);
    }

    setTimeout(() => setFeedback(null), 500);
  }, [phase, isAudioOn, playTapSound]);

  const handleHoldStart = useCallback(() => {
    setIsHolding(true);
    if (isAudioOn) playTapSound();
  }, [isAudioOn, playTapSound]);

  const handleHoldEnd = useCallback(() => {
    if (isHolding && phase === "hold") {
      setFeedback("perfect");
      setScore((s) => s + 15);
      setStreak((s) => s + 1);
    }
    setIsHolding(false);
    setTimeout(() => setFeedback(null), 500);
  }, [isHolding, phase]);

  const phaseLabel = phase === "inhale" ? "Breathe In" : phase === "hold" ? "Hold" : "Breathe Out";
  const phaseColor =
    phase === "hold"
      ? config.color
      : phase === "inhale"
        ? "hsl(200, 60%, 60%)"
        : "hsl(260, 40%, 55%)";

  return (
    <div className="flex flex-col items-center gap-6 py-6 px-4">
      <div className="text-center space-y-1">
        <h2 className="text-lg font-light tracking-widest uppercase text-white/70">
          EVRA Focus
        </h2>
        <p className="text-white/30 text-xs">Tap or hold in rhythm with the orb</p>
      </div>

      {/* Phase indicator */}
      <div
        className="text-sm font-medium tracking-wider uppercase transition-colors duration-500"
        style={{ color: phaseColor }}
      >
        {phaseLabel}
      </div>

      {/* Interactive orb */}
      <div
        className="relative select-none"
        onMouseDown={handleHoldStart}
        onMouseUp={handleHoldEnd}
        onTouchStart={handleHoldStart}
        onTouchEnd={handleHoldEnd}
      >
        <Orb state={state} size={200} interactive onTap={handleTap} />

        {/* Feedback overlay */}
        {feedback && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span
              className={`text-sm font-bold uppercase tracking-wider animate-bounce ${
                feedback === "perfect"
                  ? "text-emerald-400"
                  : feedback === "good"
                    ? "text-amber-400"
                    : "text-red-400/60"
              }`}
            >
              {feedback}
            </span>
          </div>
        )}

        {/* Hold ring */}
        {isHolding && (
          <div
            className="absolute inset-0 rounded-full border-2 animate-pulse pointer-events-none"
            style={{ borderColor: config.color }}
          />
        )}
      </div>

      {/* Score display */}
      <div className="flex gap-8 text-center">
        <div>
          <div className="text-2xl font-light text-white/90">{score}</div>
          <div className="text-[10px] uppercase tracking-wider text-white/30">Score</div>
        </div>
        <div>
          <div className="text-2xl font-light" style={{ color: streak > 0 ? config.color : "rgba(255,255,255,0.4)" }}>
            {streak}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-white/30">Streak</div>
        </div>
      </div>

      {/* Instructions */}
      <div className="text-center max-w-xs space-y-1 mt-4">
        <p className="text-white/25 text-xs leading-relaxed">
          Tap during <span className="text-white/50">Hold</span> for maximum points.
          Hold the orb to sync with the breathing cycle.
        </p>
      </div>
    </div>
  );
}
