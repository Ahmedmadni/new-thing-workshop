import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Plus, Check, Trash2, MapPin } from "lucide-react";
import { z } from "zod";
import { db, uid, log } from "@/lib/db";
import { useCompany, meta } from "@/lib/hooks";
import { usePrefs } from "@/lib/prefs";
import { PageHeader } from "@/components/AppShell";

export const Route = createFileRoute("/companies")({
  head: () => meta("Companies & Locations", "Manage independent companies and nested location hierarchies."),
  component: Companies,
});

const schema = z.object({ nameAr: z.string().trim().min(1), nameEn: z.string().optional(), crNumber: z.string().optional(), taxNumber: z.string().optional(), address: z.string().optional(), phone: z.string().optional(), currency: z.string().min(1) });
const LOC_TYPES = ["branch", "project", "warehouse", "building", "floor", "department", "room", "shelf", "custody"];

function Companies() {
  const { t, set } = usePrefs();
  const { companies, company } = useCompany();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ nameAr: "", nameEn: "", crNumber: "", taxNumber: "", address: "", phone: "", currency: "SAR" });
  const [err, setErr] = useState("");

  const save = async () => {
    const r = schema.safeParse(f);
    if (!r.success) return setErr(t("nameAr"));
    const id = uid();
    await db.companies.add({ ...r.data, id, createdAt: Date.now() });
    await log("create", "company", id);
    set({ companyId: id }); setOpen(false); setErr("");
    setF({ nameAr: "", nameEn: "", crNumber: "", taxNumber: "", address: "", phone: "", currency: "SAR" });
  };

  return (
    <>
      <PageHeader title={t("companies")} actions={<button className="btn btn-primary" onClick={() => setOpen(!open)}><Plus className="size-4" />{t("addCompany")}</button>} />
      {open && (
        <div className="panel mb-6 grid gap-3 p-5 md:grid-cols-2">
          {(["nameAr", "nameEn", "crNumber", "taxNumber", "address", "phone", "currency"] as const).map((k) => (
            <label key={k} className="grid gap-1"><span className="label-xs">{t(k)}</span>
              <input className="field" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
          ))}
          {err && <p className="text-sm text-destructive md:col-span-2">{err} *</p>}
          <div className="flex gap-2 md:col-span-2"><button className="btn btn-primary" onClick={save}>{t("save")}</button><button className="btn btn-ghost" onClick={() => setOpen(false)}>{t("cancel")}</button></div>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <div className="panel divide-y self-start">
          {companies?.map((c) => (
            <button key={c.id} onClick={() => set({ companyId: c.id })} className="flex w-full items-center justify-between p-4 text-start hover:bg-muted/50">
              <div><div className="font-medium">{c.nameAr}</div><div className="label-xs">{c.nameEn} {c.taxNumber && `· ${c.taxNumber}`} · {c.currency}</div></div>
              {company?.id === c.id && <Check className="size-4" />}
            </button>
          ))}
          {!companies?.length && <p className="p-4 text-sm text-muted-foreground">{t("noCompany")}</p>}
        </div>
        {company && <Locations companyId={company.id} />}
      </div>
    </>
  );
}

function Locations({ companyId }: { companyId: string }) {
  const { t } = usePrefs();
  const locs = useLiveQuery(() => db.locations.where("companyId").equals(companyId).toArray(), [companyId]) ?? [];
  const [name, setName] = useState(""); const [type, setType] = useState("warehouse"); const [parentId, setParent] = useState("");
  const add = async () => {
    if (!name.trim()) return;
    await db.locations.add({ id: uid(), companyId, name: name.trim(), type, ...(parentId ? { parentId } : {}) });
    setName("");
  };
  const tree = (pid: string | undefined, depth: number): React.ReactNode =>
    locs.filter((l) => l.parentId === pid).map((l) => (
      <div key={l.id}>
        <div className="flex items-center gap-2 py-2 text-sm" style={{ paddingInlineStart: depth * 20 }}>
          <MapPin className="size-3.5 text-muted-foreground" />{l.name}<span className="label-xs">{l.type}</span>
          <button className="btn-danger ms-auto rounded p-1" onClick={() => db.locations.delete(l.id)} aria-label={t("delete")}><Trash2 className="size-3.5" /></button>
        </div>
        {tree(l.id, depth + 1)}
      </div>
    ));
  return (
    <div className="panel p-5">
      <h2 className="mb-3 font-medium">{t("locations")}</h2>
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
        <input className="field" placeholder={t("name")} value={name} onChange={(e) => setName(e.target.value)} />
        <select className="field" value={type} onChange={(e) => setType(e.target.value)}>{LOC_TYPES.map((x) => <option key={x}>{x}</option>)}</select>
        <select className="field" value={parentId} onChange={(e) => setParent(e.target.value)}><option value="">—</option>{locs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
        <button className="btn btn-primary" onClick={add}><Plus className="size-4" />{t("addLocation")}</button>
      </div>
      <div className="divide-y">{tree(undefined, 0)}</div>
    </div>
  );
}
