import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState } from "react";
import { Camera, Square } from "lucide-react";
import { db, type AuditLine } from "@/lib/db";
import { useCompany, meta } from "@/lib/hooks";
import { usePrefs } from "@/lib/prefs";
import { addCount, findLine, lineFromItem } from "@/lib/services";
import { PageHeader } from "@/components/AppShell";
import { ItemForm } from "@/components/ItemForm";

export const Route = createFileRoute("/scan")({
  validateSearch: (s: Record<string, unknown>): { s?: string } => (typeof s["s"] === "string" ? { s: s["s"] } : {}),
  head: () => meta("Scan", "Scan barcodes with the camera or enter them manually."),
  component: Scan,
});

type Mode = "qty" | "inc" | "lookup";
interface Detector { detect(v: HTMLVideoElement): Promise<{ rawValue: string }[]> }

function Scan() {
  const { t } = usePrefs();
  const { company } = useCompany();
  const search = Route.useSearch();
  const sessions = useLiveQuery(() => (company ? db.sessions.where("companyId").equals(company.id).filter((s) => !["closed", "archived", "approved"].includes(s.status)).toArray() : []), [company?.id]) ?? [];
  const [sid, setSid] = useState(search.s ?? "");
  const sessionId = sid || sessions[0]?.id || "";
  const [mode, setMode] = useState<Mode>("qty");
  const [code, setCode] = useState(""); const [line, setLine] = useState<AuditLine | null>(null);
  const [unknown, setUnknown] = useState<string | null>(null); const [msg, setMsg] = useState(""); const [qty, setQty] = useState("");
  const [running, setRunning] = useState(false); const [supported, setSupported] = useState(true);
  const video = useRef<HTMLVideoElement>(null); const stream = useRef<MediaStream | null>(null); const last = useRef({ code: "", at: 0 });

  const handle = async (c: string) => {
    c = c.trim(); if (!c || !sessionId) return;
    if (c === last.current.code && Date.now() - last.current.at < 2500) return; // debounce same barcode
    last.current = { code: c, at: Date.now() };
    navigator.vibrate?.(60);
    const l = await findLine(sessionId, c);
    setUnknown(null); setMsg("");
    if (!l) { setLine(null); return setUnknown(c); }
    setLine(l);
    if (mode === "inc") {
      const counts = await db.counts.where("lineId").equals(l.id).toArray();
      const cur = counts.sort((a, b) => a.at - b.at).at(-1)?.qty ?? 0;
      if (l.kind === "asset" && counts.length && !l.pendingRecount) return setMsg(t("alreadyCounted"));
      await addCount(sessionId, l.id, cur + 1, "scan", !!l.pendingRecount); setMsg(`${l.name}: ${cur + 1}`);
    }
  };
  const record = async () => {
    if (!line || qty === "" || isNaN(Number(qty))) return;
    const n = await db.counts.where("lineId").equals(line.id).count();
    if (line.kind === "asset" && n && !line.pendingRecount) return setMsg(t("alreadyCounted"));
    await addCount(sessionId, line.id, Number(qty), "scan", !!line.pendingRecount); setMsg(`${t("saved")} — ${line.name}`); setQty(""); setLine(null);
  };

  const stop = () => { stream.current?.getTracks().forEach((x) => x.stop()); stream.current = null; setRunning(false); };
  const start = async () => {
    const BD = (window as unknown as { BarcodeDetector?: new (o?: object) => Detector }).BarcodeDetector;
    if (!BD || !navigator.mediaDevices) return setSupported(false);
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      if (video.current) { video.current.srcObject = stream.current; await video.current.play(); }
      setRunning(true);
      const det = new BD({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code", "data_matrix", "itf"] });
      const loop = async () => {
        if (!stream.current || !video.current) return;
        try { const r = await det.detect(video.current); if (r[0]) await handle(r[0].rawValue); } catch { /* frame */ }
        setTimeout(loop, 300);
      };
      loop();
    } catch { setSupported(false); }
  };
  useEffect(() => stop, []);

  if (!company) return <p className="text-muted-foreground">{t("noCompany")}</p>;
  return (
    <>
      <PageHeader title={t("scan")} />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="grid gap-3 self-start">
          <select className="field" value={sessionId} onChange={(e) => setSid(e.target.value)}><option value="">{t("chooseSession")}</option>{sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <div className="grid grid-cols-3 gap-1">{([["qty", "modeQty"], ["inc", "modeInc"], ["lookup", "modeLookup"]] as const).map(([m, k]) => <button key={m} className={`btn px-2 text-xs ${mode === m ? "btn-primary" : ""}`} onClick={() => setMode(m)}>{t(k)}</button>)}</div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-muted">
            <video ref={video} className="size-full object-cover" playsInline muted />
            <div className="pointer-events-none absolute inset-[20%_12%] rounded-md border-2 border-primary-foreground/80" />
          </div>
          {!supported && <p className="text-sm text-warning">{t("cameraUnsupported")}</p>}
          {running ? <button className="btn" onClick={stop}><Square className="size-4" />{t("stopCamera")}</button> : <button className="btn btn-primary" onClick={start}><Camera className="size-4" />{t("startCamera")}</button>}
          <div className="flex gap-2">
            <input className="field num" placeholder={t("manualEntry")} value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { last.current.code = ""; handle(code); setCode(""); } }} />
            <button className="btn" onClick={() => { last.current.code = ""; handle(code); setCode(""); }}>↵</button>
          </div>
        </div>
        <div className="grid gap-3 self-start">
          {msg && <div className="panel p-4 text-sm">{msg}</div>}
          {line && mode !== "inc" && (
            <div className="panel p-4"><div className="mb-1 font-medium">{line.name}</div><div className="label-xs num mb-3">{line.code} {line.barcode}</div>
              {mode === "qty" && <div className="flex gap-2"><input autoFocus className="field num" inputMode="decimal" placeholder={t("qty")} value={qty} onChange={(e) => setQty(e.target.value)} onKeyDown={(e) => e.key === "Enter" && record()} /><button className="btn btn-primary" onClick={record}>{t("record")}</button></div>}
            </div>)}
          {unknown && (
            <div className="panel p-4"><div className="mb-3 text-sm"><b>{t("unknownBarcode")}:</b> <span className="num">{unknown}</span></div>
              <ItemForm companyId={company.id} initialBarcode={unknown} onCancel={() => setUnknown(null)} onSaved={async (item) => {
                const l = { ...lineFromItem(sessionId, item), bookQty: null }; await db.lines.add(l); setUnknown(null); setLine(l);
              }} /></div>)}
        </div>
      </div>
    </>
  );
}
