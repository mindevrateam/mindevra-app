import { useState, useEffect, useRef, useCallback } from "react";
import { useEVRA } from "@/hooks/use-evra";
import { useAudio } from "@/hooks/use-audio";
import { useImmersion } from "@/hooks/use-immersion";
import { EVRA_STATE_CONFIGS } from "@/types";
import type { EVRAState } from "@/types";
import { cn } from "@/lib/utils";

/* ─── Breathing phases ─── */
type BreathPhase = "inhale" | "hold1" | "exhale" | "hold2";

const PHASE_LABEL: Record<BreathPhase, string> = {
  inhale: "Breathe In",
  hold1: "Hold",
  exhale: "Breathe Out",
  hold2: "Hold",
};

const PHASE_SUBTEXT: Record<BreathPhase, string> = {
  inhale: "slowly",
  hold1: "stay here",
  exhale: "let go",
  hold2: "stay here",
};

const PHASE_ORDER: BreathPhase[] = ["inhale", "hold1", "exhale", "hold2"];

/* ─── State-based rhythm (seconds per phase) ─── */
const STATE_TIMING: Record<EVRAState, number> = {
  push: 3, balance: 4, recover: 5, manage: 4, maintain: 5,
};

const SESSION_DURATIONS = [
  { label: "1 min", seconds: 60 },
  { label: "3 min", seconds: 180 },
  { label: "5 min", seconds: 300 },
];

const CYCLE_FEEDBACK = ["steady", "good", "syncing", "flowing", "centred", "aligned"];

const COMPLETION_MESSAGES = [
  "You gave yourself something valuable just now.",
  "Stillness is strength. You chose it.",
  "Every breath was a step closer to centre.",
  "You showed up for yourself. That matters.",
  "The calm you feel now — you created that.",
];

const REFLECTION_PROMPTS = [
  "What did you notice in the stillness?",
  "How does your body feel right now compared to before?",
  "What's one word for how you feel in this moment?",
  "What would you like to carry from this moment forward?",
  "Is there something you're ready to let go of?",
];

/* ─── Particle ─── */
interface Particle {
  x: number; y: number; vx: number; vy: number;
  radius: number; baseAlpha: number; drift: number;
}

function createParticles(n: number, w: number, h: number): Particle[] {
  return Array.from({ length: n }, () => ({
    x: Math.random() * w, y: Math.random() * h,
    vx: (Math.random() - 0.5) * 0.12, vy: (Math.random() - 0.5) * 0.08,
    radius: Math.random() * 1.2 + 0.4,
    baseAlpha: Math.random() * 0.18 + 0.03,
    drift: Math.random() * Math.PI * 2,
  }));
}

/* ─── Smooth easing ─── */
function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/* ══════════════════════════════════════════════════════ */
export function EVRAReset() {
  const { state } = useEVRA();
  const { isAudioOn, currentIntensity, playChimeSound, startBreathHum, stopBreathHum, updateBreathPhase } = useAudio();
  const { enterImmersion, exitImmersion } = useImmersion();
  const config = EVRA_STATE_CONFIGS[state];
  const phaseDuration = STATE_TIMING[state];

  /* ── Session state ── */
  const [sessionMode, setSessionMode] = useState<"idle" | "active" | "complete">("idle");
  const [selectedDuration, setSelectedDuration] = useState(60);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [phase, setPhase] = useState<BreathPhase>("inhale");
  const [phaseProgress, setPhaseProgress] = useState(0);
  const [cycleCount, setCycleCount] = useState(0);
  const [cycleFeedback, setCycleFeedback] = useState<string | null>(null);
  const [completionMsg] = useState(() => COMPLETION_MESSAGES[Math.floor(Math.random() * COMPLETION_MESSAGES.length)]);
  const [reflectionPrompt] = useState(() => REFLECTION_PROMPTS[Math.floor(Math.random() * REFLECTION_PROMPTS.length)]);
  const [completeFadeIn, setCompleteFadeIn] = useState(false);

  /* ── Refs ── */
  const orbCanvasRef = useRef<HTMLCanvasElement>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const orbAnimRef = useRef<number>(0);
  const bgAnimRef = useRef<number>(0);
  const breathStartRef = useRef(0);
  const particlesRef = useRef<Particle[]>([]);
  const prevCycleRef = useRef(0);

  /* ═══ Immersion mode + breath hum ═══ */
  useEffect(() => {
    if (sessionMode === "active") {
      enterImmersion();
      if (isAudioOn) startBreathHum();
    } else {
      exitImmersion();
      stopBreathHum();
    }
    return () => { exitImmersion(); stopBreathHum(); };
  }, [sessionMode, enterImmersion, exitImmersion, isAudioOn, startBreathHum, stopBreathHum]);

  /* ═══ Start/stop hum when audio toggled mid-session ═══ */
  useEffect(() => {
    if (sessionMode === "active" && isAudioOn) startBreathHum();
    else if (!isAudioOn) stopBreathHum();
  }, [isAudioOn, sessionMode, startBreathHum, stopBreathHum]);

  /* ═══ Breathing engine ═══ */
  useEffect(() => {
    if (sessionMode !== "active") return;
    breathStartRef.current = performance.now();
    prevCycleRef.current = 0;
    setPhase("inhale");
    setPhaseProgress(0);
    setCycleCount(0);

    let frameId: number;
    const tick = () => {
      const elapsed = (performance.now() - breathStartRef.current) / 1000;
      const totalCycle = phaseDuration * 4;
      const cycleElapsed = elapsed % totalCycle;
      const idx = Math.min(3, Math.floor(cycleElapsed / phaseDuration));
      const progress = Math.min(1, (cycleElapsed - idx * phaseDuration) / phaseDuration);
      const currentPhase = PHASE_ORDER[idx];

      setPhase(currentPhase);
      setPhaseProgress(progress);

      // Drive breath-synced audio every frame
      updateBreathPhase(currentPhase, progress);

      const newCycles = Math.floor(elapsed / totalCycle);
      if (newCycles > prevCycleRef.current) {
        prevCycleRef.current = newCycles;
        setCycleCount(newCycles);
      }

      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [sessionMode, phaseDuration, updateBreathPhase]);

  /* ═══ Cycle feedback + chime ═══ */
  useEffect(() => {
    if (cycleCount < 1 || sessionMode !== "active") return;
    if (isAudioOn) playChimeSound();
    const msg = CYCLE_FEEDBACK[cycleCount % CYCLE_FEEDBACK.length];
    setCycleFeedback(msg);
    const timer = setTimeout(() => setCycleFeedback(null), 2200);
    return () => clearTimeout(timer);
  }, [cycleCount, sessionMode, isAudioOn, playChimeSound]);

  /* ═══ Session timer ═══ */
  useEffect(() => {
    if (sessionMode !== "active") return;
    setElapsedSeconds(0);
    const interval = setInterval(() => {
      setElapsedSeconds((s) => {
        if (s + 1 >= selectedDuration) {
          setSessionMode("complete");
          return selectedDuration;
        }
        return s + 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [sessionMode, selectedDuration]);

  /* ═══ Completion fade-in ═══ */
  useEffect(() => {
    if (sessionMode === "complete") {
      setCompleteFadeIn(false);
      const t = setTimeout(() => setCompleteFadeIn(true), 80);
      return () => clearTimeout(t);
    }
  }, [sessionMode]);

  /* ═══ Aurora background canvas ═══ */
  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      particlesRef.current = createParticles(28, window.innerWidth, window.innerHeight);
    };
    resize();
    window.addEventListener("resize", resize);

    const hueMatch = config.color.match(/hsl\((\d+)/);
    const baseHue = hueMatch ? parseInt(hueMatch[1]) : 200;

    const draw = (time: number) => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Darken in active mode
      if (sessionMode === "active") {
        ctx.fillStyle = "rgba(0,0,0,0.25)";
        ctx.fillRect(0, 0, w, h);
      }

      const t = time / 1000;
      const auroraAlpha = sessionMode === "active" ? 0.25 : sessionMode === "complete" ? 0.12 : 0.15;

      // Slow aurora blobs
      for (let i = 0; i < 3; i++) {
        const speed = sessionMode === "complete" ? 0.005 : 0.02;
        const angle = t * speed + (i * Math.PI * 2) / 3;
        const cx = w * 0.5 + Math.cos(angle) * w * 0.22;
        const cy = h * 0.35 + Math.sin(angle * 0.6) * h * 0.12;
        const radius = Math.max(w, h) * (0.28 + Math.sin(t * 0.08 + i) * 0.08);
        const hue = (baseHue + i * 25 + t * 1.5) % 360;
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
        grad.addColorStop(0, `hsla(${hue}, 45%, 28%, ${auroraAlpha * 0.5})`);
        grad.addColorStop(0.5, `hsla(${hue}, 35%, 18%, ${auroraAlpha * 0.25})`);
        grad.addColorStop(1, "transparent");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      // Particles (reduced in active mode)
      const isInhaling = phase === "inhale";
      const isExhaling = phase === "exhale";
      const particleAlphaScale = sessionMode === "active" ? 0.5 : 1;

      particlesRef.current.forEach((p) => {
        p.x += p.vx + Math.sin(t + p.drift) * 0.03;
        p.y += p.vy + Math.cos(t * 0.6 + p.drift) * 0.02;

        if (sessionMode === "active") {
          const dx = p.x - w / 2;
          const dy = p.y - h / 2;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const force = easeInOutCubic(phaseProgress) * 0.06 / Math.max(dist * 0.01, 1);
          if (isInhaling) { p.x -= dx * force * 0.25; p.y -= dy * force * 0.25; }
          else if (isExhaling) { p.x += dx * force * 0.15; p.y += dy * force * 0.15; }
        }

        if (p.x < 0) p.x = w; if (p.x > w) p.x = 0;
        if (p.y < 0) p.y = h; if (p.y > h) p.y = 0;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${p.baseAlpha * particleAlphaScale})`;
        ctx.fill();
      });

      bgAnimRef.current = requestAnimationFrame(draw);
    };
    bgAnimRef.current = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(bgAnimRef.current);
      window.removeEventListener("resize", resize);
    };
  }, [config.color, sessionMode, phase, phaseProgress]);

  /* ═══ Orb canvas ═══ */
  useEffect(() => {
    const canvas = orbCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const size = 280;
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    // Track ripples internally
    const ripples: { time: number; maxR: number }[] = [];
    let lastCycleForRipple = 0;

    const draw = (time: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      const t = time / 1000;
      const cx = size / 2;
      const cy = size / 2;
      const baseRadius = 58;

      /* ── Compute breath-driven scale & glow ── */
      let breathScale = 1;
      let glowBrightness = 0.35;

      if (sessionMode === "active") {
        const eased = easeInOutCubic(phaseProgress);
        switch (phase) {
          case "inhale":
            breathScale = 1 + eased * 0.38;
            glowBrightness = 0.35 + eased * 0.65;
            break;
          case "hold1":
            breathScale = 1.38;
            glowBrightness = 1.0 + Math.sin(t * 2) * 0.05; // subtle shimmer
            break;
          case "exhale":
            breathScale = 1.38 - eased * 0.38;
            glowBrightness = 1.0 - eased * 0.65;
            break;
          case "hold2":
            breathScale = 1.0;
            glowBrightness = 0.35 + Math.sin(t * 1.5) * 0.03;
            break;
        }
      } else if (sessionMode === "complete") {
        // Calm slow pulse
        breathScale = 1 + Math.sin(t * 0.4) * 0.03;
        glowBrightness = 0.5 + Math.sin(t * 0.4) * 0.08;
      } else {
        breathScale = 1 + Math.sin(t * 0.7) * 0.04;
        glowBrightness = 0.3 + Math.sin(t * 0.7) * 0.08;
      }

      const audioBoost = isAudioOn ? currentIntensity * 0.12 : 0;
      glowBrightness = Math.min(1.1, glowBrightness + audioBoost);
      const radius = baseRadius * breathScale;

      /* ── Outer glow layers ── */
      for (let i = 5; i >= 0; i--) {
        const glowR = radius + (i + 1) * 15 * glowBrightness;
        const alpha = (0.015 + glowBrightness * 0.055) * (1 - i * 0.14);
        const grad = ctx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, glowR);
        grad.addColorStop(0, config.glowColor.replace(/[\d.]+\)$/, `${alpha})`));
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.beginPath();
        ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
      }

      /* ── Internal energy flow ── */
      const energyAngle = t * 0.35;
      const ex = cx + Math.cos(energyAngle) * radius * 0.3;
      const ey = cy + Math.sin(energyAngle) * radius * 0.3;

      const innerGrad = ctx.createRadialGradient(ex, ey, 0, cx, cy, radius);
      innerGrad.addColorStop(0, `rgba(255,255,255,${0.12 + glowBrightness * 0.2})`);
      innerGrad.addColorStop(0.3, config.color.replace("hsl", "hsla").replace(")", `, ${0.65 + glowBrightness * 0.35})`));
      innerGrad.addColorStop(0.7, config.color);
      innerGrad.addColorStop(1, config.color.replace("hsl", "hsla").replace(")", ", 0.55)"));
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = innerGrad;
      ctx.fill();

      /* ── Counter-rotating inner light ── */
      const ex2 = cx + Math.cos(energyAngle + Math.PI + t * 0.15) * radius * 0.2;
      const ey2 = cy + Math.sin(energyAngle + Math.PI + t * 0.15) * radius * 0.2;
      const innerGrad2 = ctx.createRadialGradient(ex2, ey2, 0, cx, cy, radius * 0.75);
      innerGrad2.addColorStop(0, `rgba(255,255,255,${0.06 + glowBrightness * 0.1})`);
      innerGrad2.addColorStop(1, "rgba(255,255,255,0)");
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = innerGrad2;
      ctx.fill();

      /* ── Highlight crescent ── */
      const hlGrad = ctx.createRadialGradient(
        cx - radius * 0.22, cy - radius * 0.32, 0, cx, cy, radius * 0.7
      );
      hlGrad.addColorStop(0, `rgba(255,255,255,${0.1 + glowBrightness * 0.12})`);
      hlGrad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = hlGrad;
      ctx.fill();

      /* ── Soft edge ring ── */
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 1, 0, Math.PI * 2);
      ctx.strokeStyle = config.glowColor.replace(/[\d.]+\)$/, `${glowBrightness * 0.2})`);
      ctx.lineWidth = 1.2;
      ctx.stroke();

      /* ── Cycle-completion ripples ── */
      if (cycleCount > lastCycleForRipple && sessionMode === "active") {
        lastCycleForRipple = cycleCount;
        ripples.push({ time: performance.now(), maxR: 170 });
      }

      const now = performance.now();
      for (let r = ripples.length - 1; r >= 0; r--) {
        const age = (now - ripples[r].time) / 1000;
        if (age > 2.5) { ripples.splice(r, 1); continue; }
        const progress = age / 2.5;
        const rippleR = radius + progress * ripples[r].maxR;
        const rippleAlpha = 0.28 * (1 - progress);
        ctx.beginPath();
        ctx.arc(cx, cy, rippleR, 0, Math.PI * 2);
        ctx.strokeStyle = config.glowColor.replace(/[\d.]+\)$/, `${rippleAlpha})`);
        ctx.lineWidth = 2.2 * (1 - progress);
        ctx.stroke();
        // Second delayed ring
        if (progress > 0.12) {
          const p2 = progress - 0.12;
          ctx.beginPath();
          ctx.arc(cx, cy, radius + p2 * ripples[r].maxR, 0, Math.PI * 2);
          ctx.strokeStyle = config.glowColor.replace(/[\d.]+\)$/, `${0.12 * (1 - p2 / 0.88)})`);
          ctx.lineWidth = 1.4 * (1 - p2);
          ctx.stroke();
        }
      }

      orbAnimRef.current = requestAnimationFrame(draw);
    };
    orbAnimRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(orbAnimRef.current);
  }, [config, phase, phaseProgress, sessionMode, isAudioOn, currentIntensity, cycleCount]);

  /* ═══ Handlers ═══ */
  const startSession = useCallback(() => {
    setSessionMode("active");
    setElapsedSeconds(0);
    setCycleFeedback(null);
  }, []);

  const stopSession = useCallback(() => {
    setSessionMode("idle");
    setElapsedSeconds(0);
  }, []);

  const resetToIdle = useCallback(() => {
    setSessionMode("idle");
    setElapsedSeconds(0);
  }, []);

  const formatTime = (s: number) =>
    `${Math.floor(s / 60).toString().padStart(2, "0")}:${(s % 60).toString().padStart(2, "0")}`;

  const remaining = selectedDuration - elapsedSeconds;
  const sessionProgress = elapsedSeconds / selectedDuration;

  /* ═══ Render ═══ */
  return (
    <div className="relative flex flex-col items-center min-h-[calc(100vh-140px)] overflow-hidden select-none">
      {/* Background canvas */}
      <canvas ref={bgCanvasRef} className="fixed inset-0 pointer-events-none" style={{ zIndex: 0 }} />

      <div className="relative z-10 flex flex-col items-center w-full px-4 pt-2 pb-6">

        {/* ═══════════ IDLE ═══════════ */}
        {sessionMode === "idle" && (
          <div className="flex flex-col items-center gap-7 w-full max-w-xs">
            {/* Title */}
            <div className="text-center space-y-2 mt-2">
              <h2 className="text-base font-normal tracking-[0.35em] uppercase text-white/90">
                EVRA Reset
              </h2>
              <p className="text-white/50 text-xs max-w-[260px] leading-relaxed">
                A guided breathing space. Choose your duration and settle in.
              </p>
            </div>

            {/* Orb */}
            <canvas ref={orbCanvasRef} style={{ width: 280, height: 280 }} />

            {/* Duration selector */}
            <div className="flex gap-3">
              {SESSION_DURATIONS.map((d) => (
                <button
                  key={d.seconds}
                  onClick={() => setSelectedDuration(d.seconds)}
                  className={cn(
                    "px-5 py-2.5 rounded-full text-xs font-medium tracking-wider uppercase transition-all duration-300 border",
                    d.seconds === selectedDuration
                      ? "border-white/25 text-white/90 bg-white/[0.07]"
                      : "border-white/[0.07] text-white/40 hover:text-white/60 hover:border-white/12"
                  )}
                  style={d.seconds === selectedDuration ? {
                    boxShadow: `0 0 18px ${config.glowColor.replace(/[\d.]+\)$/, "0.12)")}`,
                  } : undefined}
                >
                  {d.label}
                </button>
              ))}
            </div>

            {/* Rhythm info */}
            <p className="text-[11px] text-white/35">
              {config.label} rhythm:{" "}
              <span className="text-white/55 font-medium">{phaseDuration}–{phaseDuration}–{phaseDuration}–{phaseDuration}</span>
            </p>

            {/* Begin */}
            <button
              onClick={startSession}
              className="px-10 py-3.5 rounded-full text-sm font-medium tracking-[0.2em] uppercase transition-all duration-500 border"
              style={{
                borderColor: config.color.replace("hsl", "hsla").replace(")", ", 0.35)"),
                color: config.color,
                background: config.color.replace("hsl", "hsla").replace(")", ", 0.07)"),
                boxShadow: `0 0 28px ${config.glowColor.replace(/[\d.]+\)$/, "0.1)")}`,
              }}
            >
              Begin
            </button>
          </div>
        )}

        {/* ═══════════ ACTIVE ═══════════ */}
        {sessionMode === "active" && (
          <div className="flex flex-col items-center gap-3 w-full">

            {/* Phase label + subtext — sharp, high contrast, no blur */}
            <div className="h-20 flex flex-col items-center justify-center gap-1 mt-1">
              <div
                key={`${phase}-${cycleCount}`}
                className="text-center"
                style={{ animation: "resetFadeIn 0.8s ease-out" }}
              >
                <div
                  className="text-[22px] font-normal tracking-[0.4em] uppercase"
                  style={{ color: config.color }}
                >
                  {PHASE_LABEL[phase]}
                </div>
                <div className="text-[13px] font-normal tracking-[0.15em] text-white/70 mt-1">
                  {PHASE_SUBTEXT[phase]}
                </div>
              </div>
            </div>

            {/* Orb */}
            <canvas ref={orbCanvasRef} style={{ width: 280, height: 280 }} />

            {/* Cycle feedback — crisp, high-contrast */}
            <div className="h-6 flex items-center justify-center">
              {cycleFeedback && (
                <span
                  className="text-xs font-medium tracking-[0.2em] uppercase text-white/90"
                  style={{ animation: "resetFadeIn 0.5s ease-out" }}
                >
                  {cycleFeedback}
                </span>
              )}
            </div>

            {/* Phase progress dots */}
            <div className="flex gap-3 items-center">
              {PHASE_ORDER.map((p, i) => {
                const isCurrent = p === phase;
                const isPast = PHASE_ORDER.indexOf(phase) > i;
                return (
                  <div
                    key={p}
                    className="transition-all duration-500 rounded-full"
                    style={{
                      width: isCurrent ? 22 : 6,
                      height: 6,
                      background: isCurrent
                        ? config.color
                        : isPast
                          ? config.color.replace("hsl", "hsla").replace(")", ", 0.35)")
                          : "rgba(255,255,255,0.08)",
                      boxShadow: isCurrent ? `0 0 8px ${config.glowColor}` : "none",
                    }}
                  />
                );
              })}
            </div>

            {/* Timer ring */}
            <div className="relative mt-3">
              <svg width="96" height="96" className="transform -rotate-90">
                <circle cx="48" cy="48" r="42" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="2" />
                <circle
                  cx="48" cy="48" r="42" fill="none"
                  stroke={config.color.replace("hsl", "hsla").replace(")", ", 0.4)")}
                  strokeWidth="2" strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 42}`}
                  strokeDashoffset={`${2 * Math.PI * 42 * (1 - sessionProgress)}`}
                  className="transition-all duration-1000"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-base font-normal text-white/80 tabular-nums">
                  {formatTime(remaining)}
                </span>
                <span className="text-[9px] text-white/35 uppercase tracking-wider">left</span>
              </div>
            </div>

            {/* Cycle count */}
            <p className="text-[10px] text-white/30 tracking-wider uppercase">
              {cycleCount} {cycleCount === 1 ? "cycle" : "cycles"} complete
            </p>

            {/* End session */}
            <button
              onClick={stopSession}
              className="mt-1 px-6 py-2 rounded-full text-xs font-medium tracking-wider uppercase text-white/35 border border-white/[0.07] hover:text-white/55 hover:border-white/12 transition-all duration-300"
            >
              End Session
            </button>
          </div>
        )}

        {/* ═══════════ COMPLETE ═══════════ */}
        {sessionMode === "complete" && (
          <div
            className={cn(
              "flex flex-col items-center gap-7 max-w-xs text-center mt-6 transition-opacity duration-1000",
              completeFadeIn ? "opacity-100" : "opacity-0"
            )}
          >
            {/* Glowing orb (calm pulse) */}
            <canvas ref={orbCanvasRef} style={{ width: 280, height: 280 }} />

            {/* Completion text — sharp, stable, high-contrast */}
            <div className="space-y-3">
              <h3 className="text-lg font-normal tracking-wider text-white/95">
                Reset complete
              </h3>
              <p className="text-sm font-normal text-white/70 leading-relaxed">
                You're back in control.
              </p>
              <p className="text-xs font-normal text-white/50 leading-relaxed mt-2">
                {completionMsg}
              </p>
            </div>

            {/* Session summary */}
            <div className="flex gap-6 text-center py-3 px-6 rounded-2xl border border-white/[0.08]" style={{ background: "rgba(0,0,0,0.45)" }}>
              <div>
                <div className="text-base font-normal text-white/75">{formatTime(selectedDuration)}</div>
                <div className="text-[9px] uppercase tracking-wider text-white/35 mt-0.5">Duration</div>
              </div>
              <div className="w-px bg-white/[0.07]" />
              <div>
                <div className="text-base font-normal text-white/75">{cycleCount}</div>
                <div className="text-[9px] uppercase tracking-wider text-white/35 mt-0.5">Cycles</div>
              </div>
              <div className="w-px bg-white/[0.07]" />
              <div>
                <div className="text-base font-normal" style={{ color: config.color }}>{phaseDuration}s</div>
                <div className="text-[9px] uppercase tracking-wider text-white/35 mt-0.5">Rhythm</div>
              </div>
            </div>

            {/* Reflection prompt */}
            <div className="py-4 px-5 rounded-2xl border border-white/[0.08] space-y-2" style={{ background: "rgba(0,0,0,0.45)" }}>
              <div className="text-[9px] uppercase tracking-[0.2em] text-white/35">Reflect</div>
              <p className="text-sm text-white/60 leading-relaxed italic">
                "{reflectionPrompt}"
              </p>
            </div>

            {/* Actions */}
            <div className="flex gap-3 mt-1">
              <button
                onClick={startSession}
                className="px-6 py-2.5 rounded-full text-xs font-medium tracking-wider uppercase transition-all duration-300 border"
                style={{
                  borderColor: config.color.replace("hsl", "hsla").replace(")", ", 0.35)"),
                  color: config.color,
                  background: config.color.replace("hsl", "hsla").replace(")", ", 0.07)"),
                }}
              >
                Again
              </button>
              <button
                onClick={resetToIdle}
                className="px-6 py-2.5 rounded-full text-xs font-medium tracking-wider uppercase text-white/40 border border-white/[0.07] hover:text-white/60 transition-all duration-300"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Inline keyframes for phase fade-in (no blur) */}
      <style>{`
        @keyframes resetFadeIn {
          from { opacity: 0; transform: translateY(4px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}
