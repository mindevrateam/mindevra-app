import { useState, useRef, useEffect, useCallback } from "react";
import { Orb } from "@/components/Orb";
import { useEVRA, getRelativeTime } from "@/hooks/use-evra";
import { EVRA_STATE_CONFIGS } from "@/types";
import type { ChatMessage } from "@/types";
import { Send } from "lucide-react";
import { cn } from "@/lib/utils";

const TYPING_DELAY = 700;

/* ─── Client-side fallbacks (last resort if fetch itself fails) ─── */
const CLIENT_FALLBACKS = [
  "I lost the thread for a second. Try that again, and I'll stay with you.",
  "Something slipped — say that again and I'll be right here.",
  "I missed a beat there. One more time?",
  "I didn't catch that properly. Send it once more.",
  "Take a breath. I'm here — try that again.",
];
let _fbIdx = 0;
function pickClientFallback(): string {
  const msg = CLIENT_FALLBACKS[_fbIdx % CLIENT_FALLBACKS.length];
  _fbIdx++;
  return msg;
}
export function EVRASpeak() {
  const { state, lastCheckin, formattedDate } = useEVRA();
  const config = EVRA_STATE_CONFIGS[state];
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  // Welcome message
  useEffect(() => {
    setMessages([
      {
        id: "welcome",
        role: "assistant",
        content: `You're in a ${config.label} state right now. Take a moment — what's on your mind?`,
        timestamp: Date.now(),
      },
    ]);
  }, []);

  const sendMessage = useCallback(async () => {
    const text = input.trim();
    if (!text || isLoading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: text,
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);
    setIsTyping(true);

    try {
      const res = await fetch("/api/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          evra_state: state,
          history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      let responseText: string;
      if (!res.ok) {
        responseText = pickClientFallback();
      } else {
        const data = await res.json();
        const raw = (data.response ?? "").trim();
        responseText = raw.length > 0 ? raw : pickClientFallback();
      }

      // Typing delay for natural feel
      await new Promise((r) => setTimeout(r, TYPING_DELAY));

      const aiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        role: "assistant",
        content: responseText,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch {
      await new Promise((r) => setTimeout(r, TYPING_DELAY));
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: pickClientFallback(),
          timestamp: Date.now(),
        },
      ]);
    } finally {
      setIsTyping(false);
      setIsLoading(false);
    }
  }, [input, isLoading, state, messages]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    },
    [sendMessage]
  );

  return (
    <div className="flex flex-col h-full max-h-[calc(100dvh-8rem)] w-full lg:max-w-[520px] lg:mx-auto">
      {/* ─── Header: Orb + State + Disclaimer ─── */}
      <div className="shrink-0 flex flex-col items-center gap-2 pt-3 pb-4 px-4 border-b border-white/[0.04]">
        <Orb state={state} size={80} />

        <div className="text-center space-y-0.5">
          <span
            className="text-[11px] font-semibold uppercase tracking-[0.2em] block"
            style={{ color: config.color }}
          >
            {config.label}
          </span>
          <p className="text-[11px] max-w-[240px] leading-relaxed" style={{ color: "#FFFFFF" }}>
            {config.description}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[10px]" style={{ color: "#FFFFFF" }}>
            {formattedDate}
          </span>
          {lastCheckin && (
            <span className="text-[10px]" style={{ color: "#FFFFFF" }}>
              · Check-in {getRelativeTime(lastCheckin)}
            </span>
          )}
        </div>

        {/* Disclaimer */}
        <p
          className="text-[9px] leading-relaxed text-center max-w-[300px] mt-1"
          style={{ color: "#FFFFFF" }}
        >
          EVRA provides general self-reflection guidance only. It does not offer medical, psychological, or professional advice.
        </p>
      </div>

      {/* ─── Messages ─── */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-4 py-4 space-y-3"
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={cn("flex", msg.role === "user" ? "justify-end" : "justify-start")}
          >
            <div
              className={cn(
                "max-w-[85%] px-4 py-3 rounded-2xl text-[13px] leading-relaxed",
                msg.role === "user"
                  ? "rounded-br-sm"
                  : "rounded-bl-sm border border-white/[0.06]"
              )}
              style={
                msg.role === "user"
                  ? {
                      background: config.color.replace("hsl", "hsla").replace(")", ", 0.12)"),
                      color: "#FFFFFF",
                    }
                  : {
                      background: "rgba(255,255,255,0.03)",
                      color: "#FFFFFF",
                    }
              }
            >
              {msg.content}
            </div>
          </div>
        ))}

        {/* Typing indicator */}
        {isTyping && (
          <div className="flex justify-start">
            <div className="px-4 py-3 rounded-2xl rounded-bl-sm border border-white/[0.08]" style={{ background: "rgba(0,0,0,0.45)" }}>
              <div className="flex gap-1.5 items-center">
                <span
                  className="w-1.5 h-1.5 rounded-full animate-bounce"
                  style={{ background: config.color, opacity: 0.6, animationDelay: "0ms" }}
                />
                <span
                  className="w-1.5 h-1.5 rounded-full animate-bounce"
                  style={{ background: config.color, opacity: 0.6, animationDelay: "150ms" }}
                />
                <span
                  className="w-1.5 h-1.5 rounded-full animate-bounce"
                  style={{ background: config.color, opacity: 0.6, animationDelay: "300ms" }}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ─── Input ─── */}
      <div className="shrink-0 px-4 pb-4 pt-2">
        <div
          className="flex items-end gap-2 p-2 rounded-2xl border transition-colors"
          style={{
            background: "rgba(255,255,255,0.03)",
            borderColor: input.trim() ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.06)",
          }}
        >
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type your thoughts… EVRA will guide your reflection"
            rows={1}
            className="flex-1 bg-transparent text-[13px] resize-none outline-none px-2 py-1.5 max-h-24"
            style={{ color: "#FFFFFF" }}
          />
          <button
            onClick={sendMessage}
            disabled={!input.trim() || isLoading}
            className="p-2 rounded-xl transition-all duration-200 disabled:opacity-20"
            style={{
              background: input.trim()
                ? config.color.replace("hsl", "hsla").replace(")", ", 0.2)")
                : "transparent",
              color: input.trim() ? config.color : "rgba(255,255,255,0.2)",
            }}
          >
            <Send size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
