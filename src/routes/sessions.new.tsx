import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { db, type SessionType, type CountMethod } from "@/lib/db";
import { useCompany, meta } from "@/lib/hooks";
import { usePrefs } from "@/lib/prefs";
import { createSession } from "@/lib/services";
import { PageHeader } from "@/components/AppShell";

export const Route = createFileRoute("/sessions/new")({
  head: () => meta("New audit", "Create a new inventory or asset audit session."),
  component: Wizard,
});

const TYPES: SessionType[] = ["inventory", "fixed_assets", "equipment", "custody", "mixed"];
const METHODS: CountMethod[] = ["normal", "blind", "full", "partial", "recount"];

function Wizard() {
  const { t } = usePrefs();
  const { company } = useCompany();
  const nav = useNavigate();
  const locs = useLiveQuery(() => (company ? db.locations.where("companyId").equals(company.id).toArray() : []), [company?.id]) ?? [];
  const [type, setType] = useState<SessionType>("inventory");
  const [method, setMethod] = useState<CountMethod>("normal");
  const [locIds, setLocIds] = useState<string[]>([]);
  const [name, setName] = useState(""); const [owner, setOwner] = useState(""); const [committee, setCommittee] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [source, setSource] = useState<"existing" | "empty">("existing");
  if (!company) return <p className="text-muted-foreground">{t("noCompany")}</p>;

  const start = async () => {
    const id = await createSession({ companyId: company.id, name: name.trim() || `${t("sessions")} ${date}`, type, method, status: "open", date, owner, committee, locationIds: locIds }, source);
    nav({ to: "/sessions/$id", params: { id } });
  };
  const chips = <T extends string>(opts: T[], val: T, setV: (v: T) => void) => (
    <div className="flex flex-wrap gap-2">{opts.map((o) => <button key={o} className={`btn ${val === o ? "btn-primary" : ""}`} onClick={() => setV(o)}>{o}</button>)}</div>
  );
  return (
    <>
      <PageHeader title={t("newSession")} />
      <div className="panel grid max-w-2xl gap-5 p-5">
        <div className="label-xs">{company.nameAr}</div>
        <div className="grid gap-2"><span className="label-xs">{t("type")}</span>{chips(TYPES, type, setType)}</div>
        <div className="grid gap-2"><span className="label-xs">{t("location")}</span>
          <div className="flex flex-wrap gap-2">
            <button className={`btn ${!locIds.length ? "btn-primary" : ""}`} onClick={() => setLocIds([])}>{t("allLocations")}</button>
            {locs.map((l) => <button key={l.id} className={`btn ${locIds.includes(l.id) ? "btn-primary" : ""}`} onClick={() => setLocIds(locIds.includes(l.id) ? locIds.filter((x) => x !== l.id) : [...locIds, l.id])}>{l.name}</button>)}
          </div></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1"><span className="label-xs">{t("name")}</span><input className="field" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="grid gap-1"><span className="label-xs">{t("date")}</span><input className="field num" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="grid gap-1"><span className="label-xs">{t("owner")}</span><input className="field" value={owner} onChange={(e) => setOwner(e.target.value)} /></label>
          <label className="grid gap-1"><span className="label-xs">{t("committee")}</span><input className="field" value={committee} onChange={(e) => setCommittee(e.target.value)} /></label>
        </div>
        <div className="grid gap-2"><span className="label-xs">{t("dataSource")}</span>
          <div className="flex gap-2"><button className={`btn ${source === "existing" ? "btn-primary" : ""}`} onClick={() => setSource("existing")}>{t("fromExisting")}</button>
            <button className={`btn ${source === "empty" ? "btn-primary" : ""}`} onClick={() => setSource("empty")}>{t("emptyField")}</button></div></div>
        <div className="grid gap-2"><span className="label-xs">{t("method")}</span>{chips(METHODS, method, setMethod)}</div>
        <button className="btn btn-primary" onClick={start}>{t("start")}</button>
      </div>
    </>
  );
}
