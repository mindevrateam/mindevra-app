import { useState } from "react";
import { useEVRA } from "@/hooks/use-evra";
import { useAuth } from "@/hooks/use-auth";
import { Lock, Crown, Check, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

/* ─── Plan config ─── */
const PLANS = [
  {
    id: "monthly" as const,
    label: "Monthly",
    price: "$5.99",
    period: "/ month",
    badge: null,
    note: null,
  },
  {
    id: "yearly" as const,
    label: "Yearly",
    price: "$49",
    period: "/ year",
    badge: "Best Value",
    note: "Save 2 months",
  },
];

const PREMIUM_PERKS = [
  "Full narrative insights",
  "Weekly energy snapshot",
  "EVRA energy identity",
  "Mind Circle access (coming soon)",
  "Advanced growth tools",
];

interface PremiumGateProps {
  featureName: string;
  children: ReactNode;
}

export function PremiumGate({ featureName, children }: PremiumGateProps) {
  const { isPremium } = useEVRA();
  const { userId, email } = useAuth();
  const [selectedPlan, setSelectedPlan] = useState<"monthly" | "yearly">("yearly");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (isPremium) return <>{children}</>;

  const handleCheckout = async () => {
    if (!userId || !email) {
      setError("Please sign in to continue");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: selectedPlan,
          user_id: userId,
          user_email: email,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || "Failed to start checkout");
      }

      const { checkout_url } = await res.json();
      if (checkout_url) {
        window.location.href = checkout_url;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-7 py-10 px-5 w-full lg:max-w-[520px] lg:mx-auto">
      {/* Lock icon */}
      <div className="p-4 rounded-full border border-white/[0.08]" style={{ background: "rgba(0,0,0,0.3)" }}>
        <Lock size={26} className="text-white/30" />
      </div>

      {/* Title */}
      <div className="text-center space-y-2">
        <h3 className="text-lg font-semibold tracking-wide text-white/90">
          Unlock {featureName}
        </h3>
        <p className="text-sm text-white/40 max-w-xs leading-relaxed mx-auto">
          Get full access to deeper tools for growth, connection, and self-discovery.
        </p>
      </div>

      {/* Plan selection */}
      <div className="w-full max-w-sm space-y-3">
        {PLANS.map((plan) => {
          const active = selectedPlan === plan.id;
          return (
            <button
              key={plan.id}
              onClick={() => setSelectedPlan(plan.id)}
              className={cn(
                "relative w-full flex items-center gap-4 px-5 py-4 rounded-2xl border transition-all duration-200 text-left",
                active
                  ? "border-amber-500/50 scale-[1.01]"
                  : "border-white/[0.08] hover:border-white/[0.15]"
              )}
              style={{
                background: active
                  ? "linear-gradient(135deg, rgba(245,158,11,0.08), rgba(251,146,60,0.04))"
                  : "rgba(0,0,0,0.35)",
              }}
            >
              {/* Radio indicator */}
              <div
                className={cn(
                  "w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors",
                  active ? "border-amber-500 bg-amber-500" : "border-white/20"
                )}
              >
                {active && <Check size={12} className="text-black" strokeWidth={3} />}
              </div>

              {/* Label + price */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-white/90">{plan.label}</span>
                  {plan.badge && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30">
                      {plan.badge}
                    </span>
                  )}
                </div>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-lg font-bold text-white">{plan.price}</span>
                  <span className="text-xs text-white/40">{plan.period}</span>
                </div>
                {plan.note && (
                  <p className="text-[11px] text-amber-400/70 mt-0.5">{plan.note}</p>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Perks */}
      <div className="w-full max-w-sm space-y-2.5 px-1">
        {PREMIUM_PERKS.map((perk) => (
          <div key={perk} className="flex items-center gap-3">
            <Sparkles size={13} className="text-amber-500/60 shrink-0" />
            <span className="text-[13px] text-white/60">{perk}</span>
          </div>
        ))}
      </div>

      {/* CTA */}
      <div className="w-full max-w-sm space-y-3">
        <button
          onClick={handleCheckout}
          disabled={isLoading}
          className={cn(
            "w-full flex items-center justify-center gap-2.5 py-3.5 rounded-2xl text-sm font-semibold tracking-wide transition-all duration-300",
            isLoading
              ? "opacity-60 cursor-not-allowed"
              : "hover:shadow-[0_0_32px_rgba(245,158,11,0.25)] active:scale-[0.98]"
          )}
          style={{
            background: "linear-gradient(135deg, #f59e0b, #ea580c)",
            color: "#fff",
          }}
        >
          <Crown size={16} />
          {isLoading ? "Opening checkout…" : "Continue to Payment"}
        </button>

        {error && (
          <p className="text-center text-xs text-red-400">{error}</p>
        )}

        <p className="text-center text-[10px] text-white/20 leading-relaxed">
          Cancel anytime · Secure payment via Stripe
        </p>
      </div>
    </div>
  );
}
