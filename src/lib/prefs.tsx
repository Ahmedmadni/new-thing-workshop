import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { dict, type Key } from "./i18n";

type Lang = "ar" | "en";
type Theme = "light" | "dark" | "system";
interface Prefs { lang: Lang; theme: Theme; companyId?: string }
interface Ctx extends Prefs { set: (p: Partial<Prefs>) => void; t: (k: Key) => string }

const PrefsCtx = createContext<Ctx | null>(null);
const KEY = "jard.prefs";

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [p, setP] = useState<Prefs>({ lang: "ar", theme: "system" });
  useEffect(() => {
    try { const s = localStorage.getItem(KEY); if (s) setP((o) => ({ ...o, ...JSON.parse(s) })); } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    const el = document.documentElement;
    el.lang = p.lang; el.dir = p.lang === "ar" ? "rtl" : "ltr";
    const apply = () => {
      const dark = p.theme === "dark" || (p.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
      el.classList.toggle("dark", dark);
    };
    apply();
    const mq = matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [p.lang, p.theme]);
  const set = (n: Partial<Prefs>) => setP((o) => { const v = { ...o, ...n }; localStorage.setItem(KEY, JSON.stringify(v)); return v; });
  const t = (k: Key) => dict[p.lang][k] ?? k;
  return <PrefsCtx.Provider value={{ ...p, set, t }}>{children}</PrefsCtx.Provider>;
}

export function usePrefs() {
  const c = useContext(PrefsCtx);
  if (!c) throw new Error("PrefsProvider missing");
  return c;
}
