import { useState, useRef, useCallback, useEffect } from "react";
import { useEVRA } from "@/hooks/use-evra";
import { useAudio } from "@/hooks/use-audio";
import { EVRA_STATE_CONFIGS } from "@/types";
import { cn } from "@/lib/utils";

type TrainingMode = "focus" | "pulse";
type BreathPhase = "inhale" | "hold" | "exhale";

const TXT: React.CSSProperties = { color: "#FFFFFF" };

/* ═══════════════════════════════════════════════════════
   FOCUS ORB (canvas)
   ═══════════════════════════════════════════════════════ */

function FocusOrb({
  size, phase, progress, glowColor, color, intensity,
}: {
  size: number; phase: BreathPhase; progress: number;
  glowColor: string; color: string; intensity: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef = useRef<number>(0);
  const phaseRef = useRef(phase);
  const progressRef = useRef(progress);
  phaseRef.current = phase;
  progressRef.current = progress;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const cx = size / 2;
    const cy = size / 2;
    const baseRadius = size * 0.24;
    const startTime = performance.now();

    const draw = (time: number) => {
      const elapsed = (time - startTime) / 1000;
      ctx.clearRect(0, 0, size, size);

      const p = phaseRef.current;
      const prog = progressRef.current;
      const ease = (t: number) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      let scale = 1.0;
      if (p === "inhale") scale = 1.0 + ease(prog) * 0.25;
      else if (p === "hold") scale = 1.25 + Math.sin(elapsed * 4) * 0.008;
      else scale = 1.25 - ease(prog) * 0.25;

      const radius = baseRadius * scale;
      const glowLevel = 0.4 + intensity * 0.3;

      for (let i = 3; i >= 0; i--) {
        const gr = radius + (i + 1) * 14 * glowLevel;
        const alpha = (0.04 + glowLevel * 0.06) * (1 - i * 0.22);
        const gradient = ctx.createRadialGradient(cx, cy, radius * 0.3, cx, cy, gr);
        gradient.addColorStop(0, glowColor.replace(/[\d.]+\)$/, `${alpha})`));
        gradient.addColorStop(1, "rgba(0,0,0,0)");
        ctx.beginPath();
        ctx.arc(cx, cy, gr, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();
      }

      const bodyGrad = ctx.createRadialGradient(cx, cy - radius * 0.15, radius * 0.1, cx, cy, radius);
      bodyGrad.addColorStop(0, color.replace("hsl", "hsla").replace(")", ", 0.95)"));
      bodyGrad.addColorStop(0.7, color.replace("hsl", "hsla").replace(")", ", 0.6)"));
      bodyGrad.addColorStop(1, color.replace("hsl", "hsla").replace(")", ", 0.15)"));
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      const hlGrad = ctx.createRadialGradient(cx - radius * 0.25, cy - radius * 0.3, 0, cx, cy, radius);
      hlGrad.addColorStop(0, "rgba(255,255,255,0.25)");
      hlGrad.addColorStop(0.4, "rgba(255,255,255,0.05)");
      hlGrad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = hlGrad;
      ctx.fill();

      animRef.current = requestAnimationFrame(draw);
    };

    animRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animRef.current);
  }, [size, color, glowColor, intensity]);

  return <canvas ref={canvasRef} style={{ width: size, height: size }} />;
}

/* ═══════════════════════════════════════════════════════
   PULSE ORB (canvas)
   ═══════════════════════════════════════════════════════ */

function PulseOrb({
  size, charging, chargeProgress, glowColor, color, intensity,
}: {
  size: number; charging: boolean; chargeProgress: number;
  glowColor: string; color: string; intensity: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef = useRef<number>(0);
  const chargingRef = useRef(charging);
  const chargeRef = useRef(chargeProgress);
  const ripples = useRef<{ t: number; maxR: number }[]>([]);
  chargingRef.current = charging;
  chargeRef.current = chargeProgress;

  const addRipple = useCallback(() => {
    ripples.current.push({ t: performance.now(), maxR: size * 0.45 });
    if (ripples.current.length > 5) ripples.current.shift();
  }, [size]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const cx = size / 2;
    const cy = size / 2;
    const baseRadius = size * 0.22;
    const startTime = performance.now();

    const draw = (time: number) => {
      const elapsed = (time - startTime) / 1000;
      ctx.clearRect(0, 0, size, size);

      const cp = chargeRef.current;
      const isC = chargingRef.current;
      const breathe = Math.sin(elapsed * 2.5) * 0.03;
      const chargeScale = isC ? 1.0 + cp * 0.35 : 1.0 + breathe;
      const radius = baseRadius * chargeScale;
      const glowLevel = 0.3 + (isC ? cp * 0.5 : intensity * 0.3);

      // Ripples
      ripples.current = ripples.current.filter((r) => time - r.t < 800);
      for (const rp of ripples.current) {
        const age = (time - rp.t) / 800;
        const rr = radius + age * rp.maxR;
        const alpha = (1 - age) * 0.3;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.strokeStyle = glowColor.replace(/[\d.]+\)$/, `${alpha})`);
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Charge ring
      if (isC && cp > 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, radius + 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * cp);
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.stroke();
      }

      for (let i = 3; i >= 0; i--) {
        const gr = radius + (i + 1) * 14 * glowLevel;
        const alpha = (0.04 + glowLevel * 0.06) * (1 - i * 0.22);
        const gradient = ctx.createRadialGradient(cx, cy, radius * 0.3, cx, cy, gr);
        gradient.addColorStop(0, glowColor.replace(/[\d.]+\)$/, `${alpha})`));
        gradient.addColorStop(1, "rgba(0,0,0,0)");
        ctx.beginPath();
        ctx.arc(cx, cy, gr, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();
      }

      const bodyGrad = ctx.createRadialGradient(cx, cy - radius * 0.15, radius * 0.1, cx, cy, radius);
      bodyGrad.addColorStop(0, color.replace("hsl", "hsla").replace(")", ", 0.95)"));
      bodyGrad.addColorStop(0.7, color.replace("hsl", "hsla").replace(")", ", 0.6)"));
      bodyGrad.addColorStop(1, color.replace("hsl", "hsla").replace(")", ", 0.15)"));
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      animRef.current = requestAnimationFrame(draw);
    };

    animRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animRef.current);
  }, [size, color, glowColor, intensity]);

  return { canvas: <canvas ref={canvasRef} style={{ width: size, height: size }} />, addRipple };
}

/* ═══════════════════════════════════════════════════════
   EVRA CHASE GAME
   ═══════════════════════════════════════════════════════ */

const CHASE_DURATION = 30; // seconds

function EVRAChase({ color, glowColor }: { color: string; glowColor: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [gameActive, setGameActive] = useState(false);
  const [chaseScore, setChaseScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(CHASE_DURATION);
  const [orbPos, setOrbPos] = useState({ x: 50, y: 50 });
  const [burst, setBurst] = useState<{ x: number; y: number; id: number } | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval>>();
  const moveRef = useRef<ReturnType<typeof setInterval>>();
  const burstId = useRef(0);

  const moveOrb = useCallback(() => {
    setOrbPos(prev => {
      // Smooth movement: bias toward center with gentle drift
      const dx = (Math.random() - 0.5) * 40;
      const dy = (Math.random() - 0.5) * 40;
      return {
        x: Math.max(12, Math.min(88, prev.x + dx)),
        y: Math.max(12, Math.min(88, prev.y + dy)),
      };
    });
  }, []);

  const startGame = useCallback(() => {
    setGameActive(true);
    setChaseScore(0);
    setTimeLeft(CHASE_DURATION);
    setOrbPos({ x: 50, y: 50 });

    moveRef.current = setInterval(moveOrb, 1100);
    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          clearInterval(moveRef.current);
          setGameActive(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, [moveOrb]);

  useEffect(() => {
    return () => {
      clearInterval(timerRef.current);
      clearInterval(moveRef.current);
    };
  }, []);

  const catchOrb = useCallback(() => {
    if (!gameActive) return;
    setChaseScore(prev => prev + 1);
    burstId.current += 1;
    setBurst({ x: orbPos.x, y: orbPos.y, id: burstId.current });
    setTimeout(() => setBurst(null), 500);
    moveOrb();
  }, [gameActive, orbPos, moveOrb]);

  return (
    <section className="space-y-4">
      {/* Header */}
      <div className="space-y-1.5">
        <h3 className="text-sm font-semibold uppercase tracking-wider" style={TXT}>
          EVRA Chase
        </h3>
        <p className="text-xs leading-relaxed" style={TXT}>
          Chase the moving orb and catch it before time runs out. Stay focused and react quickly.
        </p>
        <p className="text-[11px] leading-relaxed" style={TXT}>
          Tap or move your cursor to catch the orb.
        </p>
        <p className="text-[11px] leading-relaxed italic" style={TXT}>
          Fast reactions build sharp focus.
        </p>
      </div>

      {/* Score + Timer */}
      {gameActive && (
        <div className="flex justify-center gap-8">
          <div className="text-center">
            <div className="text-xl font-semibold tabular-nums" style={TXT}>{chaseScore}</div>
            <div className="text-[10px] uppercase tracking-wider" style={TXT}>Score</div>
          </div>
          <div className="text-center">
            <div className="text-xl font-semibold tabular-nums" style={{ ...TXT, color }}>{timeLeft}s</div>
            <div className="text-[10px] uppercase tracking-wider" style={TXT}>Time</div>
          </div>
        </div>
      )}

      {/* Game area */}
      <div
        ref={containerRef}
        className="relative rounded-2xl overflow-hidden"
        style={{
          height: 280,
          background: "rgba(255,255,255,0.02)",
          border: "1px solid rgba(255,255,255,0.08)",
          boxShadow: `0 0 30px ${glowColor.replace(/[\d.]+\)$/, "0.08)")}`,
        }}
      >
        {gameActive ? (
          <>
            {/* Chase orb — +20% size, strong glow, pulsing */}
            <button
              onClick={catchOrb}
              onPointerEnter={() => setIsHovered(true)}
              onPointerLeave={() => setIsHovered(false)}
              className="absolute"
              style={{
                left: `${orbPos.x}%`,
                top: `${orbPos.y}%`,
                transform: `translate(-50%, -50%) scale(${isHovered ? 1.12 : 1})`,
                transition: "left 0.4s ease-out, top 0.4s ease-out, transform 0.15s ease-out",
              }}
            >
              <div
                style={{
                  width: 58,
                  height: 58,
                  borderRadius: "50%",
                  background: `radial-gradient(circle at 35% 35%, ${color}, ${color}90, ${color}50)`,
                  boxShadow: isHovered
                    ? `0 0 30px ${glowColor}, 0 0 60px ${glowColor.replace(/[\d.]+\)$/, "0.5)")}, 0 0 90px ${glowColor.replace(/[\d.]+\)$/, "0.3)")}`
                    : `0 0 25px ${glowColor}, 0 0 50px ${glowColor.replace(/[\d.]+\)$/, "0.4)")}, 0 0 80px ${glowColor.replace(/[\d.]+\)$/, "0.25)")}`,
                  animation: "chase-pulse 1.2s ease-in-out infinite",
                }}
              />
            </button>

            {/* Burst effect — scale + glow spike + fade */}
            {burst && (
              <div
                key={burst.id}
                className="absolute pointer-events-none"
                style={{
                  left: `${burst.x}%`,
                  top: `${burst.y}%`,
                  transform: "translate(-50%, -50%)",
                  animation: "chase-burst 0.5s ease-out forwards",
                }}
              >
                <div
                  style={{
                    width: 58,
                    height: 58,
                    borderRadius: "50%",
                    background: `radial-gradient(circle, ${color}80, transparent)`,
                    boxShadow: `0 0 40px ${glowColor}, 0 0 70px ${glowColor.replace(/[\d.]+\)$/, "0.5)")}`,
                  }}
                />
              </div>
            )}
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
            {timeLeft === 0 && chaseScore > 0 ? (
              <>
                <p className="text-lg font-semibold" style={TXT}>
                  Score: {chaseScore}
                </p>
                <p className="text-xs" style={TXT}>
                  {chaseScore >= 15 ? "Sharp reflexes." : chaseScore >= 8 ? "Solid focus." : "Keep practising."}
                </p>
              </>
            ) : (
              <p className="text-xs" style={TXT}>
                Tap start to begin the chase.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Start / Restart */}
      {!gameActive && (
        <div className="flex justify-center">
          <button
            onClick={startGame}
            className="px-6 py-2 rounded-xl text-[12px] font-semibold uppercase tracking-[0.15em] transition-all duration-300 border"
            style={{
              background: `${color}18`,
              borderColor: `${color}30`,
              ...TXT,
            }}
          >
            {timeLeft === 0 && chaseScore > 0 ? "Play Again" : "Start Chase"}
          </button>
        </div>
      )}
    </section>
  );
}

/* ═══════════════════════════════════════════════════════
   MAIN: EVRA TRAINING
   ═══════════════════════════════════════════════════════ */

export function EVRATraining() {
  const { state } = useEVRA();
  const { isAudioOn } = useAudio();
  const config = EVRA_STATE_CONFIGS[state];

  const [mode, setMode] = useState<TrainingMode>("focus");
  const [sessionActive, setSessionActive] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    requestAnimationFrame(() => setVisible(true));
  }, []);

  /* ─── Focus state ─── */
  const [breathPhase, setBreathPhase] = useState<BreathPhase>("inhale");
  const [breathProgress, setBreathProgress] = useState(0);
  const [focusScore, setFocusScore] = useState(0);
  const [focusStreak, setFocusStreak] = useState(0);
  const breathRef = useRef<number>(0);

  /* ─── Pulse state ─── */
  const [charging, setCharging] = useState(false);
  const [chargeProgress, setChargeProgress] = useState(0);
  const [pulseBursts, setPulseBursts] = useState(0);
  const [pulseEnergy, setPulseEnergy] = useState(0);
  const chargeRef = useRef<number>(0);

  /* ─── Focus breathing loop ─── */
  useEffect(() => {
    if (!sessionActive || mode !== "focus") return;
    const INHALE = 4000, HOLD = 2000, EXHALE = 4000;
    const total = INHALE + HOLD + EXHALE;
    const start = performance.now();

    const tick = () => {
      const elapsed = (performance.now() - start) % total;
      if (elapsed < INHALE) {
        setBreathPhase("inhale");
        setBreathProgress(elapsed / INHALE);
      } else if (elapsed < INHALE + HOLD) {
        setBreathPhase("hold");
        setBreathProgress((elapsed - INHALE) / HOLD);
      } else {
        setBreathPhase("exhale");
        setBreathProgress((elapsed - INHALE - HOLD) / EXHALE);
      }
      breathRef.current = requestAnimationFrame(tick);
    };
    breathRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(breathRef.current);
  }, [sessionActive, mode]);

  /* ─── Focus scoring (every cycle = +1) ─── */
  useEffect(() => {
    if (!sessionActive || mode !== "focus") return;
    const id = setInterval(() => {
      setFocusScore(p => p + 1);
      setFocusStreak(p => p + 1);
    }, 10000);
    return () => clearInterval(id);
  }, [sessionActive, mode]);

  /* ─── Pulse charging ─── */
  useEffect(() => {
    if (!charging) return;
    const start = performance.now();
    const tick = () => {
      const p = Math.min((performance.now() - start) / 2000, 1);
      setChargeProgress(p);
      if (p < 1) chargeRef.current = requestAnimationFrame(tick);
    };
    chargeRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(chargeRef.current);
  }, [charging]);

  const pulseOrbResult = PulseOrb({
    size: 220, charging, chargeProgress,
    glowColor: config.glowColor, color: config.color, intensity: config.intensity,
  });

  const handlePulseRelease = useCallback(() => {
    if (!charging) return;
    setCharging(false);
    const quality = chargeProgress > 0.7 && chargeProgress < 0.95 ? 1 : 0.5;
    setPulseBursts(p => p + 1);
    setPulseEnergy(p => Math.min(1, p + quality * 0.2));
    pulseOrbResult.addRipple();
    setChargeProgress(0);
  }, [charging, chargeProgress, pulseOrbResult]);

  const toggleSession = useCallback(() => {
    if (sessionActive) {
      setSessionActive(false);
      cancelAnimationFrame(breathRef.current);
      cancelAnimationFrame(chargeRef.current);
    } else {
      setSessionActive(true);
      setFocusScore(0);
      setFocusStreak(0);
      setPulseBursts(0);
      setPulseEnergy(0);
      setCharging(false);
      setChargeProgress(0);
    }
  }, [sessionActive]);

  const PHASE_LABELS: Record<BreathPhase, string> = {
    inhale: "Breathing In",
    hold: "Hold",
    exhale: "Breathing Out",
  };

  return (
    <div
      className={cn(
        "flex flex-col items-center gap-6 py-4 px-4 max-w-md mx-auto transition-all duration-700",
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
      )}
    >
      {/* ─── Header ─── */}
      <div className="text-center space-y-1.5">
        <h2 className="text-lg font-semibold tracking-wider uppercase" style={TXT}>
          EVRA Training
        </h2>
        <p className="text-[13px] leading-relaxed" style={TXT}>
          Build focus and awareness through guided exercises.
        </p>
      </div>

      {/* ─── Mode Toggle ─── */}
      <div
        className="flex rounded-xl p-1"
        style={{
          background: "rgba(255,255,255,0.04)",
          border: "1px solid rgba(255,255,255,0.06)",
        }}
      >
        {(["focus", "pulse"] as TrainingMode[]).map((m) => (
          <button
            key={m}
            onClick={() => !sessionActive && setMode(m)}
            className={cn(
              "px-5 py-1.5 rounded-lg text-[11px] font-semibold uppercase tracking-[0.15em] transition-all duration-300",
              sessionActive && mode !== m && "opacity-30 cursor-not-allowed"
            )}
            style={
              mode === m
                ? { background: `${config.color}20`, color: config.color }
                : TXT
            }
          >
            {m}
          </button>
        ))}
      </div>

      {/* ─── FOCUS MODE ─── */}
      {mode === "focus" && (
        <div className="flex flex-col items-center gap-4">
          <div className="text-center space-y-2">
            <h3 className="text-sm font-semibold uppercase tracking-wider" style={TXT}>
              Focus Training
            </h3>
            <div className="space-y-1 max-w-[260px]">
              <p className="text-[12px] leading-relaxed" style={TXT}>
                Follow the orb.
              </p>
              <p className="text-[12px] leading-relaxed" style={TXT}>
                Breathe in as it expands. Hold when steady. Breathe out as it contracts.
              </p>
              <p className="text-[11px] leading-relaxed" style={TXT}>
                Stay relaxed and match your breathing rhythm.
              </p>
            </div>
          </div>

          <FocusOrb
            size={220}
            phase={breathPhase}
            progress={breathProgress}
            glowColor={config.glowColor}
            color={config.color}
            intensity={config.intensity}
          />

          {/* Phase label */}
          {sessionActive && (
            <div
              className="px-4 py-1.5 rounded-full"
              style={{ background: `${config.color}15`, border: `1px solid ${config.color}25` }}
            >
              <span className="text-[11px] font-semibold uppercase tracking-[0.2em]" style={{ color: config.color }}>
                {PHASE_LABELS[breathPhase]}
              </span>
            </div>
          )}
        </div>
      )}

      {/* ─── PULSE MODE ─── */}
      {mode === "pulse" && (
        <div className="flex flex-col items-center gap-4">
          <div className="text-center space-y-2">
            <h3 className="text-sm font-semibold uppercase tracking-wider" style={TXT}>
              Pulse Training
            </h3>
            <div className="space-y-1 max-w-[260px]">
              <p className="text-[12px] leading-relaxed" style={TXT}>
                Press and hold to build energy. Release at the right moment.
              </p>
              <p className="text-[11px] leading-relaxed" style={TXT}>
                Control, not force.
              </p>
            </div>
          </div>

          <div
            onPointerDown={() => sessionActive && setCharging(true)}
            onPointerUp={handlePulseRelease}
            onPointerLeave={() => charging && handlePulseRelease()}
            className="cursor-pointer select-none"
          >
            {pulseOrbResult.canvas}
          </div>
        </div>
      )}

      {/* ─── Stats ─── */}
      {sessionActive && (
        <div className="flex gap-10 text-center">
          {mode === "focus" ? (
            <>
              <div>
                <div className="text-xl font-medium tabular-nums" style={TXT}>{focusScore}</div>
                <div className="text-[10px] uppercase tracking-wider" style={TXT}>Score</div>
              </div>
              <div>
                <div
                  className="text-xl font-medium tabular-nums"
                  style={{ color: focusStreak > 0 ? config.color : "#FFFFFF" }}
                >
                  {focusStreak}
                </div>
                <div className="text-[10px] uppercase tracking-wider" style={TXT}>Streak</div>
              </div>
            </>
          ) : (
            <>
              <div>
                <div className="text-xl font-medium tabular-nums" style={TXT}>{pulseBursts}</div>
                <div className="text-[10px] uppercase tracking-wider" style={TXT}>Bursts</div>
              </div>
              <div>
                <div className="text-xl font-medium tabular-nums" style={{ color: config.color }}>
                  {Math.round(pulseEnergy * 100)}%
                </div>
                <div className="text-[10px] uppercase tracking-wider" style={TXT}>Energy</div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ─── Session Button ─── */}
      <button
        onClick={toggleSession}
        className={cn(
          "px-8 py-2.5 rounded-xl text-[12px] font-semibold uppercase tracking-[0.15em] transition-all duration-300 border"
        )}
        style={
          sessionActive
            ? { background: "rgba(255,255,255,0.04)", borderColor: "rgba(255,255,255,0.08)", ...TXT }
            : { background: `${config.color}18`, borderColor: `${config.color}30`, ...TXT }
        }
      >
        {sessionActive ? "End Session" : "Start Session"}
      </button>

      {/* ─── Audio note ─── */}
      {isAudioOn && sessionActive && (
        <p className="text-[10px] text-center tracking-wider uppercase" style={TXT}>
          ♪ Sound follows your breathing rhythm
        </p>
      )}

      {/* ─── Divider ─── */}
      <div className="w-full h-px bg-white/[0.06] my-2" />

      {/* ─── EVRA Chase ─── */}
      <EVRAChase color={config.color} glowColor={config.glowColor} />

      <div className="h-4" />
    </div>
  );
}
