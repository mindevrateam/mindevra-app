import { useState, useRef, useCallback, useEffect } from "react";
import { useEVRA } from "@/hooks/use-evra";
import { useAudio } from "@/hooks/use-audio";
import { EVRA_STATE_CONFIGS } from "@/types";

export function EVRAPulse() {
  const { state } = useEVRA();
  const { isAudioOn, playBurstSound, currentIntensity } = useAudio();
  const config = EVRA_STATE_CONFIGS[state];

  const [energy, setEnergy] = useState(0);
  const [bursts, setBursts] = useState(0);
  const [isCharging, setIsCharging] = useState(false);
  const [showBurst, setShowBurst] = useState(false);
  const [rings, setRings] = useState<number[]>([]);
  const chargeRef = useRef<number>(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef = useRef<number>(0);

  // Charge up energy while holding
  useEffect(() => {
    if (!isCharging) return;
    const interval = setInterval(() => {
      setEnergy((e) => Math.min(1, e + 0.02));
    }, 50);
    return () => clearInterval(interval);
  }, [isCharging]);

  // Canvas glow animation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const size = 220;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const cx = size / 2;
    const cy = size / 2;

    const draw = (time: number) => {
      ctx.clearRect(0, 0, size, size);
      const t = time / 1000;

      // Audio intensity boost
      const audioBoost = isAudioOn ? currentIntensity * 0.3 : 0;
      const glowLevel = energy + audioBoost;

      // Glow layers based on energy
      for (let i = 4; i >= 0; i--) {
        const radius = 30 + glowLevel * 50 + i * 15;
        const alpha = (0.03 + glowLevel * 0.08) * (1 - i * 0.18);
        const gradient = ctx.createRadialGradient(cx, cy, 10, cx, cy, radius);
        gradient.addColorStop(0, config.glowColor.replace(/[\d.]+\)$/, `${alpha * 1.5})`));
        gradient.addColorStop(1, "rgba(0,0,0,0)");
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();
      }

      // Core orb
      const coreRadius = 25 + glowLevel * 30;
      const pulse = Math.sin(t * 3) * 3 * config.intensity;
      const orbGradient = ctx.createRadialGradient(
        cx - coreRadius * 0.2, cy - coreRadius * 0.2, 0,
        cx, cy, coreRadius + pulse
      );
      orbGradient.addColorStop(0, "rgba(255,255,255,0.4)");
      orbGradient.addColorStop(0.4, config.color);
      orbGradient.addColorStop(1, config.color.replace("hsl", "hsla").replace(")", ", 0.6)"));

      ctx.beginPath();
      ctx.arc(cx, cy, coreRadius + pulse, 0, Math.PI * 2);
      ctx.fillStyle = orbGradient;
      ctx.fill();

      // Burst rings
      rings.forEach((startTime) => {
        const age = (time - startTime) / 1000;
        if (age > 1.5) return;
        const ringRadius = 40 + age * 80;
        const ringAlpha = Math.max(0, 0.4 - age * 0.3);
        ctx.beginPath();
        ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
        ctx.strokeStyle = config.glowColor.replace(/[\d.]+\)$/, `${ringAlpha})`);
        ctx.lineWidth = 2 - age;
        ctx.stroke();
      });

      animRef.current = requestAnimationFrame(draw);
    };

    animRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animRef.current);
  }, [energy, config, isAudioOn, currentIntensity, rings]);

  const handleChargeStart = useCallback(() => {
    setIsCharging(true);
  }, []);

  const handleRelease = useCallback(() => {
    setIsCharging(false);
    if (energy > 0.3) {
      // Burst!
      if (isAudioOn) playBurstSound();
      setBursts((b) => b + 1);
      setShowBurst(true);
      setRings((prev) => [...prev.slice(-4), performance.now()]);
      setTimeout(() => setShowBurst(false), 600);
    }
    setEnergy(0);
  }, [energy, isAudioOn, playBurstSound]);

  // Clean old rings
  useEffect(() => {
    const interval = setInterval(() => {
      setRings((prev) => prev.filter((t) => performance.now() - t < 2000));
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex flex-col items-center gap-6 py-6 px-4">
      <div className="text-center space-y-1">
        <h2 className="text-lg font-light tracking-widest uppercase text-white/70">
          EVRA Pulse
        </h2>
        <p className="text-white/30 text-xs">Hold to charge — release to burst</p>
      </div>

      {/* Energy bar */}
      <div className="w-48 h-1.5 rounded-full bg-white/10 overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-100"
          style={{
            width: `${energy * 100}%`,
            background: config.color,
            boxShadow: energy > 0.5 ? `0 0 12px ${config.glowColor}` : "none",
          }}
        />
      </div>

      {/* Interactive glow canvas */}
      <div
        className="relative select-none cursor-pointer"
        onMouseDown={handleChargeStart}
        onMouseUp={handleRelease}
        onMouseLeave={() => isCharging && handleRelease()}
        onTouchStart={handleChargeStart}
        onTouchEnd={handleRelease}
      >
        <canvas
          ref={canvasRef}
          style={{ width: 220, height: 220 }}
        />

        {/* Burst flash */}
        {showBurst && (
          <div
            className="absolute inset-0 rounded-full animate-ping pointer-events-none"
            style={{ background: config.glowColor }}
          />
        )}

        {/* Center text */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className="text-white/60 text-xs font-medium uppercase tracking-widest">
            {isCharging ? "Charging…" : "Hold"}
          </span>
        </div>
      </div>

      {/* Stats */}
      <div className="flex gap-8 text-center">
        <div>
          <div className="text-2xl font-light text-white/90">{bursts}</div>
          <div className="text-[10px] uppercase tracking-wider text-white/30">Bursts</div>
        </div>
        <div>
          <div className="text-2xl font-light" style={{ color: config.color }}>
            {Math.round(energy * 100)}%
          </div>
          <div className="text-[10px] uppercase tracking-wider text-white/30">Energy</div>
        </div>
      </div>
    </div>
  );
}
