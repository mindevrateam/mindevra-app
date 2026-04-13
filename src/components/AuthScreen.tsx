import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

const TXT: React.CSSProperties = { color: "#FFFFFF" };

/* ── Text-only wordmark ── */
const WORDMARK: React.CSSProperties = {
  background: "linear-gradient(135deg, #ffffff 20%, #6ee7b7 60%, #2dd4a8 100%)",
  WebkitBackgroundClip: "text",
  WebkitTextFillColor: "transparent",
  filter:
    "drop-shadow(0 0 18px rgba(45,198,133,0.3)) drop-shadow(0 1px 4px rgba(0,0,0,0.9))",
};

export function AuthScreen() {
  const { login, signup } = useAuth();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [signupDone, setSignupDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "login") {
        await login(email, password);
        // onAuthStateChange in AuthProvider handles the rest
      } else {
        await signup(email, password);
        setSignupDone(true);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  /* ── Post-signup: email confirmation state ── */
  if (signupDone) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#08080c] px-6">
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(ellipse 50% 35% at 50% 45%, rgba(45,198,133,0.10), transparent)",
          }}
        />

        <div className="relative z-10 flex flex-col items-center max-w-[320px] w-full">
          {/* Wordmark */}
          <h1
            className="text-[28px] font-bold tracking-[0.22em] uppercase mb-10"
            style={WORDMARK}
          >
            MindEvra
          </h1>

          {/* Confirmation card */}
          <div className="w-full rounded-2xl bg-white/[0.03] border border-white/[0.06] p-7 space-y-5 animate-in fade-in slide-in-from-bottom-3 duration-500">
            {/* Icon */}
            <div className="flex justify-center">
              <div
                className="w-12 h-12 rounded-full flex items-center justify-center"
                style={{ background: "rgba(45,198,133,0.12)", border: "1px solid rgba(45,198,133,0.2)" }}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="rgba(110,231,183,0.9)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="4" width="20" height="16" rx="2" />
                  <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                </svg>
              </div>
            </div>

            {/* Title */}
            <h2
              className="text-[20px] font-semibold tracking-tight text-center leading-tight"
              style={TXT}
            >
              Check your email
            </h2>

            {/* Body */}
            <div className="space-y-2.5">
              <p
                className="text-[13px] leading-relaxed text-center"
                style={{ color: "rgba(255,255,255,0.75)" }}
              >
                We've sent a confirmation link to
              </p>
              <p
                className="text-[13px] font-medium text-center"
                style={{ color: "hsl(160, 60%, 55%)" }}
              >
                {email}
              </p>
              <p
                className="text-[13px] leading-relaxed text-center"
                style={{ color: "rgba(255,255,255,0.75)" }}
              >
                Confirm your account to begin your journey.
              </p>
            </div>

            {/* Divider */}
            <div
              className="mx-auto w-full h-[1px]"
              style={{ background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.06), transparent)" }}
            />

            {/* Open email button */}
            <a
              href="mailto:"
              className="flex items-center justify-center w-full py-3 rounded-xl text-[13px] font-semibold uppercase tracking-[0.15em] transition-all duration-300 border"
              style={{
                background: "linear-gradient(135deg, rgba(45,198,133,0.18), rgba(0,180,216,0.10))",
                borderColor: "rgba(45,198,133,0.25)",
                ...TXT,
              }}
            >
              Open Email App
            </a>

            {/* Secondary: use a different email */}
            <button
              type="button"
              onClick={() => {
                setSignupDone(false);
                setPassword("");
                setError(null);
              }}
              className="w-full text-center text-[12px] underline underline-offset-2 transition-opacity hover:opacity-80"
              style={{ color: "hsl(160, 60%, 55%)" }}
            >
              Use a different email
            </button>
          </div>

          {/* Helper text */}
          <p
            className="mt-6 text-[11px] text-center leading-relaxed"
            style={{ color: "rgba(255,255,255,0.35)" }}
          >
            Didn't receive it? Check your spam folder or try again.
          </p>

          {/* Already confirmed: sign in link */}
          <p className="mt-4 text-center text-[12px]" style={TXT}>
            Already confirmed?{" "}
            <button
              type="button"
              onClick={() => {
                setSignupDone(false);
                setMode("login");
                setPassword("");
                setError(null);
              }}
              className="underline underline-offset-2"
              style={{ color: "hsl(160, 60%, 55%)" }}
            >
              Sign in
            </button>
          </p>
        </div>
      </div>
    );
  }

  /* ── Login / Signup screen ── */
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#08080c] px-6">
      {/* Ambient glow */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 45% 30% at 50% 32%, rgba(45,198,133,0.07), transparent)",
        }}
      />

      {/* Brand block — text only */}
      <div className="relative z-10 text-center mb-16 flex flex-col items-center">
        <h1
          className="text-[28px] font-bold tracking-[0.24em] uppercase leading-none"
          style={WORDMARK}
        >
          MindEvra
        </h1>
        {/* Accent rule */}
        <div
          className="mt-4 w-12 h-[1px] rounded-full"
          style={{
            background:
              "linear-gradient(90deg, transparent, rgba(45,198,133,0.45), transparent)",
          }}
        />
      </div>

      {/* Form */}
      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-[320px] space-y-5"
      >
        <div className="space-y-3">
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            className="w-full px-4 py-3 rounded-xl text-[13px] bg-white/[0.04] border border-white/[0.08] outline-none transition-colors focus:border-white/[0.2] placeholder:text-white/30"
            style={TXT}
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            className="w-full px-4 py-3 rounded-xl text-[13px] bg-white/[0.04] border border-white/[0.08] outline-none transition-colors focus:border-white/[0.2] placeholder:text-white/30"
            style={TXT}
          />
        </div>

        {error && (
          <p
            className="text-[12px] text-center"
            style={{ color: "#ff6b6b" }}
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className={cn(
            "w-full py-3 rounded-xl text-[13px] font-semibold uppercase tracking-[0.15em] transition-all duration-300 border",
            loading && "opacity-50 cursor-not-allowed"
          )}
          style={{
            background:
              "linear-gradient(135deg, rgba(45,198,133,0.18), rgba(0,180,216,0.10))",
            borderColor: "rgba(45,198,133,0.25)",
            ...TXT,
          }}
        >
          {loading ? "..." : mode === "login" ? "Sign In" : "Create Account"}
        </button>

        <p className="text-center text-[12px]" style={TXT}>
          {mode === "login"
            ? "Don't have an account?"
            : "Already have an account?"}{" "}
          <button
            type="button"
            onClick={() => {
              setMode(mode === "login" ? "signup" : "login");
              setError(null);
            }}
            className="underline underline-offset-2"
            style={{ color: "hsl(160, 60%, 55%)" }}
          >
            {mode === "login" ? "Sign up" : "Sign in"}
          </button>
        </p>
      </form>
    </div>
  );
}
