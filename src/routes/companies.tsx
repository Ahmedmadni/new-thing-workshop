import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Plus, Check, Trash2, MapPin } from "lucide-react";
import { z } from "zod";
import { fieldDb as db, uid } from "@/lib/field/db";
import { useCompany, meta } from "@/lib/hooks";
import { usePrefs } from "@/lib/prefs";
import { PageHeader } from "@/components/AppShell";

export const Route = createFileRoute("/companies")({
  head: () =>
    meta("Companies & Locations", "Manage independent companies and nested location hierarchies."),
  component: Companies,
});

const schema = z.object({
  nameAr: z.string().trim().min(1),
  nameEn: z.string().optional(),
  crNumber: z.string().optional(),
  taxNumber: z.string().optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  currency: z.string().min(1),
});
const LOC_TYPES = [
  "branch",
  "project",
  "warehouse",
  "building",
  "floor",
  "department",
  "room",
  "shelf",
  "custody",
] as const;
const LOC_TYPE_LABELS: Record<(typeof LOC_TYPES)[number], [string, string]> = {
  branch: ["فرع", "Branch"],
  project: ["مشروع", "Project"],
  warehouse: ["مستودع", "Warehouse"],
  building: ["مبنى", "Building"],
  floor: ["طابق", "Floor"],
  department: ["قسم", "Department"],
  room: ["غرفة", "Room"],
  shelf: ["رف", "Shelf"],
  custody: ["عهدة", "Custody"],
};

function Companies() {
  const { t, set, lang } = usePrefs();
  const { companies, company, loading } = useCompany();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({
    nameAr: "",
    nameEn: "",
    crNumber: "",
    taxNumber: "",
    address: "",
    phone: "",
    currency: "SAR",
  });
  const [err, setErr] = useState("");

  const save = async () => {
    const r = schema.safeParse(f);
    if (!r.success) return setErr(t("nameAr"));
    const id = uid();
    await db.companies.add({ ...r.data, id, createdAt: Date.now() });

    set({ companyId: id });
    setOpen(false);
    setErr("");
    setF({
      nameAr: "",
      nameEn: "",
      crNumber: "",
      taxNumber: "",
      address: "",
      phone: "",
      currency: "SAR",
    });
  };

  return (
    <>
      <PageHeader
        title={t("companies")}
        actions={
          <button className="btn btn-primary" onClick={() => setOpen(!open)}>
            <Plus className="size-4" />
            {t("addCompany")}
          </button>
        }
      />
      {open && (
        <form
          className="panel mb-6 grid gap-3 p-5 md:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {(
            ["nameAr", "nameEn", "crNumber", "taxNumber", "address", "phone", "currency"] as const
          ).map((k) => (
            <label key={k} className="grid gap-1">
              <span className="label-xs">
                {t(k)}
                {k === "nameAr" ? " *" : ""}
              </span>
              <input
                required={k === "nameAr"}
                className="field"
                value={f[k]}
                onChange={(e) => setF({ ...f, [k]: e.target.value })}
              />
            </label>
          ))}
          {err && (
            <p role="alert" className="text-sm text-destructive md:col-span-2">
              {err} *
            </p>
          )}
          <div className="flex gap-2 md:col-span-2">
            <button type="submit" className="btn btn-primary">
              {t("save")}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
              {t("cancel")}
            </button>
          </div>
        </form>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <div className="panel divide-y self-start">
          {companies?.map((c) => (
            <button
              key={c.id}
              onClick={() => set({ companyId: c.id })}
              className="flex w-full items-center justify-between p-4 text-start hover:bg-muted/50"
            >
              <div>
                <div className="font-medium">{c.nameAr}</div>
                <div className="label-xs">
                  {c.nameEn} {c.taxNumber && `· ${c.taxNumber}`} · {c.currency}
                </div>
              </div>
              {company?.id === c.id && <Check className="size-4" />}
            </button>
          ))}
          {loading && <p role="status" className="p-6 text-center text-sm text-muted-foreground">{lang === "ar" ? "جارٍ تحميل الشركات…" : "Loading companies…"}</p>}
          {!loading && !companies?.length && (
            <div className="p-6 text-center">
              <p className="mb-3 text-sm text-muted-foreground">{t("noCompany")}</p>
              <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
                <Plus className="size-4" />
                {t("addCompany")}
              </button>
            </div>
          )}
        </div>
        {company && <Locations companyId={company.id} />}
      </div>
    </>
  );
}

function Locations({ companyId }: { companyId: string }) {
  const { t, lang } = usePrefs();
  const l = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const locs =
    useLiveQuery(() => db.locations.where("companyId").equals(companyId).toArray(), [companyId]) ??
    [];
  const [name, setName] = useState("");
  const [type, setType] = useState<(typeof LOC_TYPES)[number]>("warehouse");
  const [parentId, setParent] = useState("");
  const add = async () => {
    if (!name.trim()) return;
    await db.locations.add({
      id: uid(),
      companyId,
      name: name.trim(),
      type,
      ...(parentId ? { parentId } : {}),
    });
    setName("");
  };
  const typeLabel = (value: string) =>
    LOC_TYPE_LABELS[value as (typeof LOC_TYPES)[number]]?.[lang === "ar" ? 0 : 1] ?? value;
  const tree = (pid: string | undefined, depth: number): React.ReactNode =>
    locs
      .filter((location) => location.parentId === pid)
      .map((location) => (
        <div key={location.id}>
          <div
            className="flex items-center gap-2 py-2 text-sm"
            style={{ paddingInlineStart: depth * 20 }}
          >
            <MapPin className="size-3.5 text-muted-foreground" />
            {location.name}
            <span className="label-xs">{typeLabel(location.type)}</span>
            <button
              type="button"
              className="btn-danger ms-auto rounded p-1"
              onClick={() => db.locations.delete(location.id)}
              aria-label={`${t("delete")} ${location.name}`}
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
          {tree(location.id, depth + 1)}
        </div>
      ));
  return (
    <div className="panel p-5">
      <h2 className="mb-3 font-medium">{t("locations")}</h2>
      <form
        className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <label className="grid gap-1">
          <span className="label-xs">{t("name")} *</span>
          <input
            required
            className="field"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="grid gap-1">
          <span className="label-xs">{t("type")}</span>
          <select
            aria-label={t("type")}
            className="field"
            value={type}
            onChange={(e) => setType(e.target.value as (typeof LOC_TYPES)[number])}
          >
            {LOC_TYPES.map((value) => (
              <option key={value} value={value}>
                {typeLabel(value)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="label-xs">{l("الموقع الرئيسي", "Parent location")}</span>
          <select
            aria-label={l("الموقع الرئيسي", "Parent location")}
            className="field"
            value={parentId}
            onChange={(e) => setParent(e.target.value)}
          >
            <option value="">{l("بدون موقع رئيسي", "No parent location")}</option>
            {locs.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn btn-primary self-end">
          <Plus className="size-4" />
          {t("addLocation")}
        </button>
      </form>
      <div className="divide-y">{tree(undefined, 0)}</div>
    </div>
  );
}
