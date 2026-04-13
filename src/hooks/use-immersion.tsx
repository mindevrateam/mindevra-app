import { createContext, useContext, useState, useCallback } from "react";
import type { ReactNode } from "react";

interface ImmersionContextValue {
  isImmersed: boolean;
  enterImmersion: () => void;
  exitImmersion: () => void;
}

const ImmersionContext = createContext<ImmersionContextValue | null>(null);

export function ImmersionProvider({ children }: { children: ReactNode }) {
  const [isImmersed, setIsImmersed] = useState(false);
  const enterImmersion = useCallback(() => setIsImmersed(true), []);
  const exitImmersion = useCallback(() => setIsImmersed(false), []);

  return (
    <ImmersionContext.Provider value={{ isImmersed, enterImmersion, exitImmersion }}>
      {children}
    </ImmersionContext.Provider>
  );
}

export function useImmersion() {
  const ctx = useContext(ImmersionContext);
  if (!ctx) throw new Error("useImmersion must be inside ImmersionProvider");
  return ctx;
}
