import { createFileRoute } from "@tanstack/react-router";
import { meta } from "@/lib/hooks";
import { usePrefs } from "@/lib/prefs";
import { PageHeader } from "@/components/AppShell";
import { FieldBackupPanel } from "@/components/FieldBackupPanel";
export const Route = createFileRoute("/settings")({
  head: () => meta("Settings", "Language and theme settings."),
  component: Settings,
});
function Settings() {
  const { t, lang, theme, set } = usePrefs();
  return (<>
    <PageHeader title={t("settings")} />
    <div className="panel grid max-w-md gap-4 p-5">
      <label className="grid gap-1"><span className="label-xs">{t("language")}</span>
        <select className="field" value={lang} onChange={(e) => set({ lang: e.target.value as "ar" | "en" })}><option value="ar">العربية</option><option value="en">English</option></select></label>
      <label className="grid gap-1"><span className="label-xs">{t("theme")}</span>
        <select className="field" value={theme} onChange={(e) => set({ theme: e.target.value as "light" | "dark" | "system" })}>
          <option value="light">{t("light")}</option><option value="dark">{t("dark")}</option><option value="system">{t("system")}</option></select></label>
    </div><div className="mt-5"><FieldBackupPanel/></div></>);
}
