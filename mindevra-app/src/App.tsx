import { useState, useEffect, useCallback } from "react";
import type { AppTab } from "./types";
import { PREMIUM_FEATURES, EVRA_STATE_CONFIGS } from "./types";
import { EVRAProvider, useEVRA } from "@/hooks/use-evra";
import { AudioProvider } from "@/hooks/use-audio";
import { ImmersionProvider, useImmersion } from "@/hooks/use-immersion";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { AuthScreen } from "@/components/AuthScreen";
import { SpeakerToggle } from "@/components/SpeakerToggle";
import { Dashboard } from "@/components/Dashboard";
import { EVRATraining } from "@/components/EVRATraining";
import { EVRAEnergy } from "@/components/EVRAEnergy";
import { EVRAReset } from "@/components/EVRAReset";
import { EVRAGrowth } from "@/components/EVRAGrowth";
import { EVRASpeak } from "@/components/EVRASpeak";
import { EVRAQuest } from "@/components/EVRAQuest";
import { PremiumGate } from "@/components/PremiumGate";
import { cn } from "@/lib/utils";
import {
  Home,
  Zap,
  Crosshair,
  RotateCcw,
  TrendingUp,
  Sparkles,
  Crown,
  Lock,
  LogOut,
  Compass,
} from "lucide-react";

interface TabConfig {
  id: AppTab;
  label: string;
  icon: typeof Home;
  premium: boolean;
}

const TABS: TabConfig[] = [
  { id: "dashboard", label: "Home", icon: Home, premium: false },
  { id: "energy",    label: "Energy", icon: Zap, premium: false },
  { id: "quest",     label: "Quest", icon: Compass, premium: false },
  { id: "training",  label: "Train", icon: Crosshair, premium: false },
  { id: "reset",     label: "Reset", icon: RotateCcw, premium: false },
  { id: "growth",    label: "Growth", icon: TrendingUp, premium: true },
  { id: "speak",     label: "Speak", icon: Sparkles, premium: true },
];

function AppContent() {
  const [activeTab, setActiveTab] = useState<AppTab>("dashboard");
  const [paymentMsg, setPaymentMsg] = useState<string | null>(null);
  const { state, isPremium, refreshPremium } = useEVRA();
  const { isImmersed } = useImmersion();
  const { isAuthenticated, isLoading, logout } = useAuth();
  const config = EVRA_STATE_CONFIGS[state];

  // Handle Stripe Checkout return
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("payment")) {
      const status = params.get("payment");
      if (status === "success") {
        refreshPremium();
        setPaymentMsg("Welcome to MindEvra Premium ✦");
      } else if (status === "cancelled") {
        setPaymentMsg("No worries — upgrade anytime to unlock full insights.");
      }
      // Clean URL
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [refreshPremium]);

  // Auto-dismiss payment message
  const dismissPayment = useCallback(() => setPaymentMsg(null), []);
  useEffect(() => {
    if (!paymentMsg) return;
    const t = setTimeout(dismissPayment, 5000);
    return () => clearTimeout(t);
  }, [paymentMsg, dismissPayment]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#08080c]">
        <div className="w-6 h-6 border-2 border-white/20 border-t-white/70 rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AuthScreen />;
  }

  const renderTab = () => {
    const isPremiumTab = PREMIUM_FEATURES.includes(activeTab);
    const content = (() => {
      switch (activeTab) {
        case "dashboard": return <Dashboard />;
        case "energy":    return <EVRAEnergy />;
        case "quest":     return <EVRAQuest />;
        case "training":  return <EVRATraining />;
        case "reset":     return <EVRAReset />;
        case "growth":    return <EVRAGrowth />;
        case "speak":     return <EVRASpeak />;
      }
    })();

    if (isPremiumTab && !isPremium) {
      const tab = TABS.find((t) => t.id === activeTab);
      return <PremiumGate featureName={tab?.label || activeTab}>{content}</PremiumGate>;
    }

    return content;
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#08080c] text-white overflow-hidden">
      {/* Ambient background gradient */}
      <div
        className="fixed inset-0 pointer-events-none opacity-30 transition-all duration-[2000ms]"
        style={{
          background: `radial-gradient(ellipse 60% 40% at 50% 30%, ${config.glowColor}, transparent)`,
        }}
      />

      {/* Payment return banner */}
      {paymentMsg && (
        <div
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl bg-black/80 backdrop-blur-xl border border-white/10 text-sm text-white/90 shadow-lg animate-in fade-in slide-in-from-top-2 duration-300 cursor-pointer"
          onClick={dismissPayment}
        >
          {paymentMsg}
        </div>
      )}

      {/* Header */}
      <header
        className={cn(
          "relative z-10 flex items-center justify-between px-5 py-4 transition-opacity duration-1000",
          isImmersed && "opacity-0 pointer-events-none"
        )}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[10px] font-bold tracking-wider"
            style={{
              background: `linear-gradient(135deg, ${config.color}, transparent)`,
              border: `1px solid ${config.color}40`,
            }}
          >
            M
          </div>
          <div>
            <span className="text-sm font-light tracking-[0.3em] uppercase text-white/70">
              MindEvra
            </span>
            {isPremium && (
              <Crown size={10} className="inline-block ml-2 text-amber-400/70 -mt-1" />
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <SpeakerToggle />
          <button
            onClick={logout}
            className="p-2 rounded-lg text-white/40 hover:text-white/80 transition-colors"
            title="Log out"
          >
            <LogOut size={16} />
          </button>
        </div>
      </header>

      {/* Content area */}
      <main className={cn(
        "relative z-10 flex-1 overflow-y-auto",
        isImmersed ? "pb-4" : "pb-24"
      )}>
        {renderTab()}
      </main>

      {/* Bottom navigation */}
      <nav
        className={cn(
          "fixed bottom-0 left-0 right-0 z-20 bg-[#08080c]/90 backdrop-blur-xl border-t border-white/[0.04] transition-all duration-1000",
          isImmersed && "opacity-[0.15] hover:opacity-90"
        )}
      >
        <div className="flex overflow-x-auto no-scrollbar">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const locked = tab.premium && !isPremium;

            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex-1 min-w-[4.5rem] flex flex-col items-center gap-1 py-3 px-2 transition-all duration-300",
                  active ? "text-white" : "text-white/25 hover:text-white/45"
                )}
              >
                <div className="relative">
                  <Icon size={18} style={active ? { color: config.color } : undefined} />
                  {locked && (
                    <Lock size={8} className="absolute -top-1 -right-1 text-amber-400/50" />
                  )}
                </div>
                <span
                  className="text-[9px] uppercase tracking-wider"
                  style={active ? { color: config.color } : undefined}
                >
                  {tab.label}
                </span>
                {active && (
                  <div
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full"
                    style={{ background: config.color }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <EVRAProvider>
        <AudioBridge>
          <ImmersionProvider>
            <AppContent />
          </ImmersionProvider>
        </AudioBridge>
      </EVRAProvider>
    </AuthProvider>
  );
}

// Bridge to pass evraState from context to AudioProvider
function AudioBridge({ children }: { children: React.ReactNode }) {
  const { state } = useEVRA();
  return <AudioProvider evraState={state}>{children}</AudioProvider>;
}

export default App;
