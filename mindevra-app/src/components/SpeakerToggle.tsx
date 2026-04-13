import { Volume2, VolumeX } from "lucide-react";
import { useAudio } from "@/hooks/use-audio";
import { cn } from "@/lib/utils";

export function SpeakerToggle() {
  const { isAudioOn, toggleAudio } = useAudio();

  return (
    <button
      onClick={toggleAudio}
      className={cn(
        "relative flex items-center justify-center w-10 h-10 rounded-full transition-all duration-300",
        "hover:scale-110 active:scale-95",
        isAudioOn
          ? "bg-white/10 text-white shadow-[0_0_16px_rgba(255,255,255,0.15)]"
          : "bg-white/5 text-white/40 hover:text-white/70"
      )}
      aria-label={isAudioOn ? "Mute audio" : "Enable audio"}
    >
      {isAudioOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
      {isAudioOn && (
        <span className="absolute inset-0 rounded-full animate-ping bg-white/5 pointer-events-none" />
      )}
    </button>
  );
}
