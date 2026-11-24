import { Link, createFileRoute } from "@tanstack/react-router";
import { meta } from "@/lib/hooks";
import { usePrefs } from "@/lib/prefs";
import { PageHeader } from "@/components/AppShell";
import {PwaPanel} from "@/components/PwaPanel";
import { FieldBackupPanel } from "@/components/FieldBackupPanel";
export const Route = createFileRoute("/settings")({
  head: () => meta("Settings", "Language and theme settings."),
  component: Settings,
});
function Settings() {
  const { t, lang, theme, set } = usePrefs();
  const l=(ar:string,en:string)=>lang==="ar"?ar:en;
  return (<>
    <PageHeader title={t("settings")} />
    <div className="grid gap-4 xl:grid-cols-2 items-start"><section className="rounded-xl border bg-card grid gap-4 p-5"><h2 className="font-semibold">{l("اللغة والمظهر","Language & appearance")}</h2>
      <label className="grid gap-1"><span className="label-xs">{t("language")}</span>
        <select className="field" value={lang} onChange={(e) => set({ lang: e.target.value as "ar" | "en" })}><option value="ar">العربية</option><option value="en">English</option></select></label>
      <label className="grid gap-1"><span className="label-xs">{t("theme")}</span>
        <select className="field" value={theme} onChange={(e) => set({ theme: e.target.value as "light" | "dark" | "system" })}>
          <option value="light">{t("light")}</option><option value="dark">{t("dark")}</option><option value="system">{t("system")}</option></select></label>
    </section><section className="rounded-xl border bg-card p-5"><h2 className="font-semibold">{l("الخزنة المحاسبية","Accounting vault")}</h2><p className="my-3 text-sm text-muted-foreground">{l("إدارة كلمة المرور والنسخة المشفرة تتم من مساحة المحاسبة المستقلة.","Encrypted backups and vault access are managed in the accounting workspace.")}</p><Link to="/accounting" className="btn">{l("فتح مساحة المحاسبة","Open accounting workspace")}</Link></section><PwaPanel/><div className="xl:col-span-2"><FieldBackupPanel/></div></div></>);
}
