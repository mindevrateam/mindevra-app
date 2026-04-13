import { createContext, useContext, useState, useRef, useCallback, useEffect } from "react";
import type { ReactNode } from "react";
import type { EVRAState } from "@/types";
import { EVRA_STATE_CONFIGS } from "@/types";

/* ─── Breath phase type shared with EVRAReset ─── */
type BreathPhase = "inhale" | "hold1" | "exhale" | "hold2";

interface AudioContextValue {
  isAudioOn: boolean;
  toggleAudio: () => void;
  currentIntensity: number;
  playBurstSound: () => void;
  playTapSound: () => void;
  playChimeSound: () => void;
  /* Breath-synced hum for EVRAReset */
  startBreathHum: () => void;
  stopBreathHum: () => void;
  updateBreathPhase: (phase: BreathPhase, progress: number) => void;
}

const AudioCtx = createContext<AudioContextValue | null>(null);

/* ─── State-based hum tuning ─── */
const STATE_HUM: Record<EVRAState, {
  baseFreq: number;   // fundamental (Hz)
  freqRange: number;  // how much freq rises on inhale
  maxVol: number;     // peak volume (keep low!)
  lfoRate: number;    // subtle tremolo speed
  filterQ: number;    // warmth/resonance
}> = {
  push:     { baseFreq: 110,  freqRange: 18,  maxVol: 0.11, lfoRate: 0.12, filterQ: 1.2 },
  balance:  { baseFreq: 90,   freqRange: 12,  maxVol: 0.09, lfoRate: 0.07, filterQ: 1.0 },
  recover:  { baseFreq: 72,   freqRange: 8,   maxVol: 0.07, lfoRate: 0.04, filterQ: 0.8 },
  manage:   { baseFreq: 98,   freqRange: 14,  maxVol: 0.09, lfoRate: 0.09, filterQ: 1.1 },
  maintain: { baseFreq: 82,   freqRange: 6,   maxVol: 0.05, lfoRate: 0.03, filterQ: 0.7 },
};

/* ─── General ambient frequencies (for non-Reset tabs) ─── */
const STATE_FREQUENCIES: Record<EVRAState, { base: number; mod: number; lfo: number }> = {
  push:     { base: 220,  mod: 3.5,  lfo: 0.15 },
  balance:  { base: 174,  mod: 1.2,  lfo: 0.06 },
  recover:  { base: 136,  mod: 0.6,  lfo: 0.03 },
  manage:   { base: 196,  mod: 1.8,  lfo: 0.09 },
  maintain: { base: 160,  mod: 0.4,  lfo: 0.02 },
};

export function AudioProvider({ children, evraState }: { children: ReactNode; evraState: EVRAState }) {
  const [isAudioOn, setIsAudioOn] = useState(false);
  const [currentIntensity, setCurrentIntensity] = useState(0);

  /* ─── Refs: shared AudioContext ─── */
  const audioCtxRef = useRef<AudioContext | null>(null);
  /* ─── Refs: general ambient ─── */
  const masterGainRef = useRef<GainNode | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);
  const lfoRef = useRef<OscillatorNode | null>(null);
  const lfoGainRef = useRef<GainNode | null>(null);
  const noiseGainRef = useRef<GainNode | null>(null);
  const noiseSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const animFrameRef = useRef<number>(0);
  /* ─── Refs: breath hum ─── */
  const humActiveRef = useRef(false);
  const humOsc1Ref = useRef<OscillatorNode | null>(null);
  const humOsc2Ref = useRef<OscillatorNode | null>(null);
  const humGainRef = useRef<GainNode | null>(null);
  const humFilterRef = useRef<BiquadFilterNode | null>(null);
  const humLfoRef = useRef<OscillatorNode | null>(null);
  const humLfoGainRef = useRef<GainNode | null>(null);
  const humNoiseRef = useRef<AudioBufferSourceNode | null>(null);
  const humNoiseGainRef = useRef<GainNode | null>(null);

  const getOrCreateAudioCtx = useCallback(() => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContext();
    }
    if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  }, []);

  /* ─── Noise buffer ─── */
  const createNoiseBuffer = useCallback((ctx: AudioContext) => {
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.015;
    }
    return buffer;
  }, []);

  /* ══════════════════════════════════════════════════
     GENERAL AMBIENT (used by Focus, Pulse, Reset-idle)
     ══════════════════════════════════════════════════ */

  const startAmbient = useCallback(() => {
    const ctx = getOrCreateAudioCtx();
    const config = EVRA_STATE_CONFIGS[evraState];
    const freqs = STATE_FREQUENCIES[evraState];

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(config.intensity * 0.15, ctx.currentTime + 1.5);
    masterGain.connect(ctx.destination);
    masterGainRef.current = masterGain;

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freqs.base, ctx.currentTime);

    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(freqs.lfo, ctx.currentTime);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(freqs.mod * 8, ctx.currentTime);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    lfo.start();
    lfoRef.current = lfo;
    lfoGainRef.current = lfoGain;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(800, ctx.currentTime);
    filter.Q.setValueAtTime(1, ctx.currentTime);

    osc.connect(filter);
    filter.connect(masterGain);
    osc.start();
    oscRef.current = osc;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(config.intensity * 0.05, ctx.currentTime);
    noiseGain.connect(masterGain);
    noiseGainRef.current = noiseGain;

    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = createNoiseBuffer(ctx);
    noiseSource.loop = true;
    noiseSource.connect(noiseGain);
    noiseSource.start();
    noiseSourceRef.current = noiseSource;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    masterGain.connect(analyser);
    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    const trackIntensity = () => {
      analyser.getByteFrequencyData(dataArray);
      const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length / 255;
      setCurrentIntensity(avg * config.intensity);
      animFrameRef.current = requestAnimationFrame(trackIntensity);
    };
    trackIntensity();
  }, [evraState, getOrCreateAudioCtx, createNoiseBuffer]);

  const stopAmbient = useCallback(() => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    if (masterGainRef.current) {
      masterGainRef.current.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.0);
    }
    setTimeout(() => {
      try { oscRef.current?.stop(); } catch { /* */ }
      try { lfoRef.current?.stop(); } catch { /* */ }
      try { noiseSourceRef.current?.stop(); } catch { /* */ }
      oscRef.current = null;
      lfoRef.current = null;
      noiseSourceRef.current = null;
      cancelAnimationFrame(animFrameRef.current);
      setCurrentIntensity(0);
    }, 1100);
  }, []);

  const toggleAudio = useCallback(() => {
    setIsAudioOn((prev) => {
      if (!prev) startAmbient();
      else stopAmbient();
      return !prev;
    });
  }, [startAmbient, stopAmbient]);

  // Re-start ambient when state changes while audio on
  useEffect(() => {
    if (!isAudioOn) return;
    stopAmbient();
    const timer = setTimeout(() => startAmbient(), 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [evraState]);

  /* ══════════════════════════════════════════════════
     BREATH-SYNCED HUM (dedicated for EVRAReset)
     ══════════════════════════════════════════════════

     Architecture:
     - Two detuned sine oscillators (fundamental + octave below)
     - Warm lowpass filter
     - Subtle LFO tremolo
     - Faint noise bed for "body" feel
     - Volume, frequency and filter cutoff are modulated per-frame
       by updateBreathPhase() — called from EVRAReset's rAF loop

     The hum starts with a 2s fade-in and ends with a 2s fade-out.
     It runs independently of the general ambient system.
  */

  const startBreathHum = useCallback(() => {
    if (humActiveRef.current) return;
    humActiveRef.current = true;

    const ctx = getOrCreateAudioCtx();
    const hum = STATE_HUM[evraState];
    const t = ctx.currentTime;

    // ── Master gain (fade in over 2s) ──
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(hum.maxVol * 0.5, t + 2.0); // start at half, breath modulates rest
    gain.connect(ctx.destination);
    humGainRef.current = gain;

    // ── Warmth filter ──
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(280, t);
    filter.Q.setValueAtTime(hum.filterQ, t);
    filter.connect(gain);
    humFilterRef.current = filter;

    // ── Primary oscillator (fundamental) ──
    const osc1 = ctx.createOscillator();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(hum.baseFreq, t);
    osc1.connect(filter);
    osc1.start(t);
    humOsc1Ref.current = osc1;

    // ── Sub oscillator (octave below, quieter) ──
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.4, t);
    subGain.connect(filter);

    const osc2 = ctx.createOscillator();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(hum.baseFreq / 2, t);
    osc2.connect(subGain);
    osc2.start(t);
    humOsc2Ref.current = osc2;

    // ── Subtle LFO tremolo ──
    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(hum.lfoRate, t);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(hum.maxVol * 0.015, t); // very subtle
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    lfo.start(t);
    humLfoRef.current = lfo;
    humLfoGainRef.current = lfoGain;

    // ── Breath noise bed ──
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.008, t);
    noiseGain.connect(gain);
    humNoiseGainRef.current = noiseGain;

    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx);
    noise.loop = true;
    noise.connect(noiseGain);
    noise.start(t);
    humNoiseRef.current = noise;
  }, [evraState, getOrCreateAudioCtx, createNoiseBuffer]);

  const stopBreathHum = useCallback(() => {
    if (!humActiveRef.current) return;
    humActiveRef.current = false;

    const ctx = audioCtxRef.current;
    if (!ctx) return;
    const t = ctx.currentTime;

    // Smooth 2s fade-out
    if (humGainRef.current) {
      humGainRef.current.gain.cancelScheduledValues(t);
      humGainRef.current.gain.setValueAtTime(humGainRef.current.gain.value, t);
      humGainRef.current.gain.linearRampToValueAtTime(0, t + 2.0);
    }

    setTimeout(() => {
      try { humOsc1Ref.current?.stop(); } catch { /* */ }
      try { humOsc2Ref.current?.stop(); } catch { /* */ }
      try { humLfoRef.current?.stop(); } catch { /* */ }
      try { humNoiseRef.current?.stop(); } catch { /* */ }
      humOsc1Ref.current = null;
      humOsc2Ref.current = null;
      humLfoRef.current = null;
      humNoiseRef.current = null;
      humGainRef.current = null;
      humFilterRef.current = null;
    }, 2200);
  }, []);

  /**
   * Called every animation frame from EVRAReset's breathing engine.
   * Smoothly modulates hum volume, frequency and filter cutoff
   * based on the current breath phase and 0→1 progress within it.
   */
  const updateBreathPhase = useCallback((phase: BreathPhase, progress: number) => {
    const ctx = audioCtxRef.current;
    if (!ctx || !humActiveRef.current) return;
    if (!humOsc1Ref.current || !humOsc2Ref.current || !humGainRef.current || !humFilterRef.current) return;

    const hum = STATE_HUM[evraState];
    const t = ctx.currentTime;
    const rampTime = 0.08; // 80ms micro-ramp for smoothness

    // ── Compute targets based on phase ──
    let targetVol: number;
    let targetFreq: number;
    let targetCutoff: number;
    let targetNoiseVol: number;

    // Cubic ease for natural feel
    const eased = progress < 0.5
      ? 4 * progress * progress * progress
      : 1 - Math.pow(-2 * progress + 2, 3) / 2;

    switch (phase) {
      case "inhale":
        // Gradually rise in volume, frequency, brightness
        targetVol = hum.maxVol * (0.35 + eased * 0.65);
        targetFreq = hum.baseFreq + eased * hum.freqRange;
        targetCutoff = 280 + eased * 320; // open filter on inhale
        targetNoiseVol = 0.006 + eased * 0.012;
        break;

      case "hold1":
        // Steady at peak — stable, full presence
        targetVol = hum.maxVol;
        targetFreq = hum.baseFreq + hum.freqRange;
        targetCutoff = 600;
        targetNoiseVol = 0.018;
        break;

      case "exhale":
        // Gradually decrease — soften everything
        targetVol = hum.maxVol * (1.0 - eased * 0.65);
        targetFreq = hum.baseFreq + hum.freqRange * (1 - eased);
        targetCutoff = 600 - eased * 320;
        targetNoiseVol = 0.018 - eased * 0.012;
        break;

      case "hold2":
        // Rest at low — quiet, minimal
        targetVol = hum.maxVol * 0.35;
        targetFreq = hum.baseFreq;
        targetCutoff = 280;
        targetNoiseVol = 0.006;
        break;
    }

    // ── Apply with short ramps (never abrupt) ──
    humGainRef.current.gain.cancelScheduledValues(t);
    humGainRef.current.gain.setTargetAtTime(targetVol, t, rampTime);

    humOsc1Ref.current.frequency.cancelScheduledValues(t);
    humOsc1Ref.current.frequency.setTargetAtTime(targetFreq, t, rampTime);

    humOsc2Ref.current.frequency.cancelScheduledValues(t);
    humOsc2Ref.current.frequency.setTargetAtTime(targetFreq / 2, t, rampTime);

    humFilterRef.current.frequency.cancelScheduledValues(t);
    humFilterRef.current.frequency.setTargetAtTime(targetCutoff, t, rampTime);

    if (humNoiseGainRef.current) {
      humNoiseGainRef.current.gain.cancelScheduledValues(t);
      humNoiseGainRef.current.gain.setTargetAtTime(targetNoiseVol, t, rampTime);
    }

    // Update intensity for orb glow sync
    setCurrentIntensity(targetVol / hum.maxVol);
  }, [evraState]);

  /* ══════════════════════════════════════════════════
     ONE-SHOT SOUNDS
     ══════════════════════════════════════════════════ */

  const playBurstSound = useCallback(() => {
    const ctx = getOrCreateAudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(400, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(120, ctx.currentTime + 0.6);
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  }, [getOrCreateAudioCtx]);

  const playTapSound = useCallback(() => {
    const ctx = getOrCreateAudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(600, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(300, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  }, [getOrCreateAudioCtx]);

  /**
   * Soft cycle-completion chime — two harmonics, gentle swell.
   * Almost felt more than heard.
   */
  const playChimeSound = useCallback(() => {
    const ctx = getOrCreateAudioCtx();
    const t = ctx.currentTime;

    [528, 396].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(i === 0 ? 0.06 : 0.03, t + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.6);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.7);
    });
  }, [getOrCreateAudioCtx]);

  /* ── Cleanup ── */
  useEffect(() => {
    return () => {
      cancelAnimationFrame(animFrameRef.current);
      try { oscRef.current?.stop(); } catch { /* */ }
      try { lfoRef.current?.stop(); } catch { /* */ }
      try { noiseSourceRef.current?.stop(); } catch { /* */ }
      try { humOsc1Ref.current?.stop(); } catch { /* */ }
      try { humOsc2Ref.current?.stop(); } catch { /* */ }
      try { humLfoRef.current?.stop(); } catch { /* */ }
      try { humNoiseRef.current?.stop(); } catch { /* */ }
      audioCtxRef.current?.close();
    };
  }, []);

  return (
    <AudioCtx.Provider value={{
      isAudioOn, toggleAudio, currentIntensity,
      playBurstSound, playTapSound, playChimeSound,
      startBreathHum, stopBreathHum, updateBreathPhase,
    }}>
      {children}
    </AudioCtx.Provider>
  );
}

export function useAudio() {
  const ctx = useContext(AudioCtx);
  if (!ctx) throw new Error("useAudio must be inside AudioProvider");
  return ctx;
}
