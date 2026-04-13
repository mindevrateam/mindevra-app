import { useRef, useEffect } from "react";
import type { EVRAState } from "@/types";
import { EVRA_STATE_CONFIGS } from "@/types";
import { useAudio } from "@/hooks/use-audio";

interface OrbProps {
  state: EVRAState;
  size?: number;
  interactive?: boolean;
  onTap?: () => void;
}

export function Orb({ state, size = 200, interactive = false, onTap }: OrbProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef = useRef<number>(0);
  const { currentIntensity, isAudioOn } = useAudio();

  // Store volatile values in refs so the animation loop never restarts
  const intensityRef = useRef(currentIntensity);
  const audioOnRef = useRef(isAudioOn);
  intensityRef.current = currentIntensity;
  audioOnRef.current = isAudioOn;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const config = EVRA_STATE_CONFIGS[state];
    const cx = size / 2;
    const cy = size / 2;
    const baseRadius = size * 0.28;
    const startTime = performance.now();

    const draw = (time: number) => {
      const elapsed = (time - startTime) / 1000;
      ctx.clearRect(0, 0, size, size);

      // Breathing cycle — continuous sine wave
      const breathCycle = Math.sin((elapsed * Math.PI * 2) / config.pulseSpeed);
      const breathScale = 1 + breathCycle * 0.10 * (1 + config.intensity);

      // Secondary micro-oscillation for "alive" shimmer
      const shimmer = Math.sin(elapsed * 3.7) * 0.012;

      // Audio-reactive glow (read from ref, no restart)
      const audioBoost = audioOnRef.current ? intensityRef.current * 0.4 : 0;
      const glowIntensity = config.intensity * 0.6 + audioBoost;

      const radius = baseRadius * (breathScale + shimmer);

      // Outer glow layers
      for (let i = 3; i >= 0; i--) {
        const glowRadius = radius + (i + 1) * 14 * glowIntensity;
        const alpha = (0.05 + glowIntensity * 0.07) * (1 - i * 0.2);
        const gradient = ctx.createRadialGradient(cx, cy, radius * 0.4, cx, cy, glowRadius);
        gradient.addColorStop(0, config.glowColor.replace(/[\d.]+\)$/, `${alpha})`));
        gradient.addColorStop(1, "rgba(0,0,0,0)");
        ctx.beginPath();
        ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();
      }

      // Inner orb gradient
      const orbGradient = ctx.createRadialGradient(
        cx - radius * 0.25, cy - radius * 0.25, 0,
        cx, cy, radius
      );
      orbGradient.addColorStop(0, config.color.replace("hsl", "hsla").replace(")", ", 0.95)"));
      orbGradient.addColorStop(0.6, config.color);
      orbGradient.addColorStop(1, config.color.replace("hsl", "hsla").replace(")", ", 0.7)"));

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = orbGradient;
      ctx.fill();

      // Inner highlight crescent
      const highlightGradient = ctx.createRadialGradient(
        cx - radius * 0.2, cy - radius * 0.3, 0,
        cx, cy, radius * 0.8
      );
      highlightGradient.addColorStop(0, "rgba(255,255,255,0.25)");
      highlightGradient.addColorStop(1, "rgba(255,255,255,0)");
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = highlightGradient;
      ctx.fill();

      // Subtle ring pulse
      const ringAlpha = (0.15 + breathCycle * 0.1) * glowIntensity;
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 2, 0, Math.PI * 2);
      ctx.strokeStyle = config.glowColor.replace(/[\d.]+\)$/, `${ringAlpha})`);
      ctx.lineWidth = 1.5;
      ctx.stroke();

      animRef.current = requestAnimationFrame(draw);
    };

    animRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animRef.current);
  }, [state, size]); // Only restart on state or size change — NOT on intensity

  return (
    <canvas
      ref={canvasRef}
      className={interactive ? "cursor-pointer" : ""}
      style={{ width: size, height: size }}
      onClick={interactive ? onTap : undefined}
    />
  );
}
