import {SmartTable,type SmartColumn} from '@/components/SmartTable';
import {searchMatches} from '@/lib/table-view';
import {ImportedAudioPlayer} from './AudioEvidence';
import { useMemo,useState } from "react";
import { Check, Download, RefreshCw, Archive } from "lucide-react";
import type { AccountingSession } from "@/lib/accounting/model";
import {
  accountingRows,
  accountingMetrics,
  balances,
  fieldRows,
  refreshMatches,
  parseBalances,
  importField,
  reviewMatch,
  mergeCounts,
  datesDiffer,
  approveAccounting,
  matchLabels,
  reviewBookDisposition,missingAssetValues,adjustmentProposals,reviewMovements,reviewComparisonBasis,
} from "@/lib/accounting/engine";
import { exportAccounting } from "@/lib/accounting/reports";
import { accountingPrintReport } from "@/lib/accounting/print-report";
import { PrintReportPreview } from "./PrintReport";
import {
  readFieldPackage,
  fieldResultFields,
  fieldBundleFromRows,
} from "@/lib/accounting/field-import";
import { bookFields, template } from "@/lib/field/spreadsheet";
import { usePrefs } from "@/lib/prefs";
import { Button } from "./ui/button";
import { SpreadsheetImport } from "./SpreadsheetImport";
export function AccountingWorkspace({
  session,
  onSave,
}: {
  session: AccountingSession;
  onSave: (next: AccountingSession) => Promise<void>;
}) {
  const { lang } = usePrefs();
  const l = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [tab, setTab] = useState("sources");
  const [factor,setFactor]=useState("1");const [receipts,setReceipts]=useState("");const [issues,setIssues]=useState("");const [basisReviewer,setBasisReviewer]=useState("");const [basisReference,setBasisReference]=useState("");
  const [reviewer,setReviewer]=useState("");const [decisionId,setDecisionId]=useState("");const [decisionReason,setDecisionReason]=useState("");const [movementReason,setMovementReason]=useState("");
  const [printOpen,setPrintOpen]=useState(false);
  const [error, setError] = useState("");
  const [fieldId, setFieldId] = useState("");
  const [bookId, setBookId] = useState("");
  const [reason, setReason] = useState("");
  const [filter, setFilter] = useState("");
  const [q, setQ] = useState("");const [kind,setKind]=useState("");const [currency,setCurrency]=useState("");
  const [busy, setBusy] = useState(false);
  const [sourceName, setSourceName] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [sourceDate, setSourceDate] = useState(session.cutoff);
  const rows=useMemo(()=>accountingRows(session),[session]);
  const metrics=useMemo(()=>accountingMetrics(session,rows),[session,rows]);const missing=useMemo(()=>missingAssetValues(session,rows),[session,rows]);
  const books=useMemo(()=>balances(session),[session]);const fields=useMemo(()=>fieldRows(session),[session]);
  const selected = fields.find((f) => f.id === fieldId);
  const book = books.find((b) => b.id === bookId);
  const locked = session.status !== "review";
  const filteredRows=rows.filter(r=>(!filter||r.state===filter)&&(!kind||(r.book?.kind??r.field?.item.kind)===kind)&&(!currency||r.book?.currency===currency)&&searchMatches(q,[r.field?.item.name,r.book?.name,r.field?.item.code,r.book?.code,r.field?.item.assetNumber,r.book?.assetNumber,r.field?.item.serial,r.book?.serial,r.book?.location,r.field?.locationId,r.book?.custodian,r.field?.custodian,r.match.reason,...(r.field?.item.barcodes??[])]));
  const columns:SmartColumn<(typeof rows)[number]>[]=[
   {id:'name',label:l('البيان','Description'),required:true,width:240,value:r=>r.field?.item.name||r.book?.name,render:r=><Button variant="link" className="h-auto whitespace-normal p-0 text-start" disabled={!r.field||locked} onClick={()=>{setFieldId(r.match.fieldId);setBookId(r.match.bookId);setReason('');const b=r.match.basis;setFactor(String(b?.factor??1));setReceipts(b?String(b.receipts):'');setIssues(b?String(b.issues):'');setBasisReviewer(b?.reviewer??'');setBasisReference(b?.reference??'');}}>{r.field?.item.name||r.book?.name}</Button>},
   {id:'code',label:l('الكود / الأصل','Code / asset'),value:r=>r.book?.code||r.book?.assetNumber||r.field?.item.code||r.field?.item.assetNumber},
   {id:'physical',label:l('فعلي أصلي','Original physical'),required:true,value:r=>r.field?.qty},
   {id:'converted',label:l('فعلي محول','Converted physical'),value:r=>r.physicalConverted},
   {id:'book',label:l('دفتري أصلي','Original book'),required:true,value:r=>r.book?.bookQty},
   {id:'adjusted',label:l('دفتري معدل','Adjusted book'),value:r=>r.comparisonBookQty},
   {id:'diff',label:l('الفرق','Difference'),required:true,value:r=>r.diff,render:r=><span className={r.diff===null?'':r.diff<0?'text-destructive':r.diff>0?'text-warning':''}>{r.diff??'—'}</span>},
   {id:'value',label:l('قيمة الفرق','Difference value'),value:r=>r.value,render:r=>r.value===null?'—':r.value.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})},
   {id:'currency',label:l('العملة','Currency'),width:90,value:r=>r.book?.currency},
   {id:'status',label:l('الحالة','Status'),required:true,value:r=>matchLabels[r.state]?.[lang==='ar'?0:1]??r.state},
   {id:'match',label:l('المطابقة','Matching'),value:r=>matchLabels[r.match.state]?.[lang==='ar'?0:1]??r.match.state},
   {id:'unit',label:l('الوحدة الدفترية','Book unit'),value:r=>r.book?.unit},
   {id:'location',label:l('الموقع الدفتري','Book location'),value:r=>r.book?.location},
   {id:'reason',label:l('سبب المراجعة','Review reason'),width:220,value:r=>r.match.reason}
  ];
  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const save = async (next: AccountingSession) => {
    if (locked) throw new Error(l("العملية مقفلة", "Session locked"));
    await onSave(next);
  };
  const review = async (action: "confirm" | "reject" | "discovered") => {
    await save(reviewMatch(session, fieldId, bookId, reason, action));
    setReason("");
    setFieldId("");
  };
  return (
    <section className="grid gap-5">
      {printOpen&&<PrintReportPreview report={accountingPrintReport(session,lang)} lang={lang} onClose={()=>setPrintOpen(false)}/>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{session.name}</h2>
          <p className="label-xs num mt-1">
            {session.companyName} · {session.cutoff} · {session.status}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => exportAccounting(session, lang)}
            disabled={!session.snapshots.length}
          >
            <Download />
            {l("تصدير Excel", "Export Excel")}
          </Button>
          <Button variant="outline" disabled={!session.fields.length&&!session.snapshots.length} onClick={()=>setPrintOpen(true)}>{l("تقرير PDF","PDF report")}</Button>
          {!locked && (
            <Button
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  const note = window.prompt(
                    l("ملاحظات الاعتماد ومراجعة غير المجرد", "Approval notes and uncounted review"),
                  );
                  if (note) await save(approveAccounting(session, note));
                })
              }
            >
              <Check />
              {l("اعتماد نهائي", "Final approval")}
            </Button>
          )}
          {session.status === "approved" && (
            <Button
              variant="outline"
              onClick={() =>
                void act(() =>
                  onSave({
                    ...session,
                    status: "archived",
                    reviews: [
                      ...session.reviews,
                      {
                        at: Date.now(),
                        action: "archived",
                        fieldId: "",
                        bookId: "",
                        reason: "Archive",
                      },
                    ],
                  }),
                )
              }
            >
              <Archive />
              {l("أرشفة", "Archive")}
            </Button>
          )}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 border-y py-4 lg:grid-cols-4">
        {[
          [l("سجلات دفترية", "Book records"), metrics.book],
          [l("سجلات فعلية", "Field records"), metrics.physical],
          [l("مطابق", "Matched"), metrics.matched],
          [l("عجز", "Shortage"), metrics.shortage],
          [l("زيادة", "Surplus"), metrics.surplus],
          [l("غير مجرد", "Not counted"), metrics.uncounted],
          [l("أصول مفقودة مؤكدة","Confirmed missing assets"),metrics.missing],[l("استثناءات مؤجلة","Deferred exceptions"),metrics.deferred],
          [l("معلق", "Pending"), metrics.pending],
          [l("فروقات غير مقيمة", "Unvalued differences"), metrics.unvalued],
        ].map(([label, v]) => (
          <div key={label}>
            <p className="label-xs">{label}</p>
            <p className="num mt-1 text-2xl">{v}</p>
          </div>
        ))}
      </div>
      {metrics.financial.size > 0 && (
        <div className="flex flex-wrap gap-6 border-b pb-4">
          {Array.from(metrics.financial, ([currency, values]) => (
            <div key={currency} className="text-sm">
              <b>{currency}</b>
              <p className="num">
                {l("قيمة العجز", "Shortage value")}: {values.shortage.toFixed(2)} ·{" "}
                {l("قيمة الزيادة", "Surplus value")}: {values.surplus.toFixed(2)} ·{" "}
                {l("الصافي", "Net")}: {(values.surplus - values.shortage).toFixed(2)}
              </p>
            </div>
          ))}
        </div>
      )}
      <div role="tablist" className="flex flex-wrap border-b">
        {(
          [
            ["sources", l("مصادر البيانات", "Data sources")],
            ["matches", l("المطابقات والفروقات", "Matches & discrepancies")],
            ["decisions",l("المراجعة والتسويات","Review & adjustments")],
            ["log", l("سجل المراجعة", "Review log")],
          ] as const
        ).map(([value, label]) => (
          <Button
            role="tab"
            aria-selected={tab === value}
            key={value}
            variant={tab === value ? "secondary" : "ghost"}
            onClick={() => setTab(value)}
          >
            {label}
          </Button>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {tab === "sources" && (
        <div className="grid gap-8 lg:grid-cols-2">
          <section className="grid content-start gap-4">
            <h3 className="font-medium">{l("نتائج الجرد الميداني", "Field inventory results")}</h3>
            <input
              disabled={locked || busy}
              aria-label={l("حزمة الجرد", "Field package")}
              className="field py-2"
              type="file"
              accept=".jard,.json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f)
                  void act(async () => {
                    const b = await readFieldPackage(f);
                    await save(importField(session, b));
                  });
                e.target.value = "";
              }}
            />
            <div className="divide-y">
              {session.fields.map((b) => (
                <div key={`${b.session.id}-${b.session.revision}`} className="py-2 text-sm">
                  <b>{b.session.name}</b>
                  <p className="label-xs num">
                    {b.session.id} · v{b.session.revision} · {b.counts.length}
                  </p><p className="label-xs">{b.session.owner||'—'} · {b.session.date} · {b.session.locationIds.map(id=>b.locations.find(loc=>loc.id===id)?.name??id).join(' / ')||l('نطاق مفتوح','Open scope')}
                  </p>
                </div>
              ))}
            </div>
            {!locked && (
              <details className="border-y py-3">
                <summary className="cursor-pointer text-sm">
                  {l("استيراد كشف Excel أو CSV", "Import XLSX or CSV results")}
                </summary>
                <div className="mt-4 grid gap-3">
                  <label className="grid gap-1">
                    <span className="label-xs">{l("اسم جلسة المصدر", "Source session name")}</span>
                    <input
                      className="field"
                      value={sourceName}
                      onChange={(e) => setSourceName(e.target.value)}
                    />
                  </label>
                  <label className="grid gap-1">
                    <span className="label-xs">{l("معرف جلسة المصدر", "Source session ID")}</span>
                    <input
                      className="field"
                      value={sourceId}
                      onChange={(e) => setSourceId(e.target.value)}
                    />
                  </label>
                  <label className="grid gap-1">
                    <span className="label-xs">{l("تاريخ الجرد", "Count date")}</span>
                    <input
                      className="field"
                      type="date"
                      value={sourceDate}
                      onChange={(e) => setSourceDate(e.target.value)}
                    />
                  </label>
                  <SpreadsheetImport
                    fields={fieldResultFields}
                    inputLabel={l('ملف نتائج الجرد','Field results file')}
                    onImport={async (imported) => {
                      const b = fieldBundleFromRows(
                        imported,
                        session,
                        sourceName,
                        sourceId,
                        sourceDate,
                      );
                      await save(importField(session, b));
                      return l("تم استيراد نتائج الجرد", "Field results imported");
                    }}
                  />
                </div>
              </details>
            )}
          </section>
          <section className="grid content-start gap-4">
            <h3 className="font-medium">
              {l("كشف الأرصدة المحاسبية", "Accounting book balances")}
            </h3>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => template("inventory", true)}>
                <Download />
                {l("قالب المخزون", "Inventory template")}
              </Button>
              <Button variant="outline" onClick={() => template("assets", true)}>
                <Download />
                {l("قالب الأصول", "Asset template")}
              </Button>
            </div>
            {session.snapshots.length > 0 ? (
              <p className="border-y py-3 text-sm">
                {l("كشف محفوظ غير قابل للتعديل", "Immutable snapshot saved")} · {books.length}{" "}
                {l("سجل", "records")}
              </p>
            ) : (
              !locked && (
                <SpreadsheetImport
                  fields={bookFields}
                  inputLabel={l('ملف الأرصدة الدفترية','Book balances file')}
                  onImport={async (imported) => {
                    const balances = parseBalances(imported);
                    if (new Set(balances.map((b) => b.id)).size !== balances.length)
                      throw new Error(l("معرفات دفترية مكررة", "Duplicate book record IDs"));
                    await save({
                      ...session,
                      snapshots: [
                        { id: crypto.randomUUID(), importedAt: Date.now(), rows: balances },
                      ],
                      matches: [],bookDispositions:[],movementsReviewed:false,
                    });
                    return l("تم حفظ الأرصدة الأصلية", "Original balances saved");
                  }}
                />
              )
            )}
          </section>
        </div>
      )}
      {tab === "matches" && (
        <>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={locked || busy || !fields.length || !books.length}
              onClick={() =>
                void act(async () => {
                  const next = refreshMatches(session);
                  await save({
                    ...session,
                    matches: next,
                    movementsReviewed: false,bookDispositions:[],
                    reviews: [
                      ...session.reviews,
                      {
                        at: Date.now(),
                        action: "initial-match",
                        fieldId: "",
                        bookId: "",
                        reason: "Identifier priority matching",
                      },
                    ],
                  });
                })
              }
            >
              <RefreshCw />
              {l("تنفيذ المطابقة الأولية", "Run initial matching")}
            </Button>
            <input
              className="field min-w-40 flex-1"
              placeholder={l("بحث", "Search")}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <select
              className="field max-w-44"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">{l("كل الحالات", "All states")}</option>
              {["matched", "shortage", "surplus", "pending", "not_counted", "discovered","asset_absence","missing","deferred","movement_pending","unit_conflict"].map(
                (s) => (
                  <option key={s} value={s}>
                    {matchLabels[s]?.[lang === "ar" ? 0 : 1]}
                  </option>
                ),
              )}
            </select>
          </div>
          {datesDiffer(session)&&<p className="border-s-2 border-warning ps-3 text-sm">{l('اختلاف تواريخ الأرصدة والعد: وثق مراجعة الحركات في تبويب المراجعة والتسويات.','Balance/count dates differ: document movement review in Review & adjustments.')}</p>}
          <div className="flex flex-wrap gap-2"><select aria-label={l('النوع','Kind')} className="field max-w-40" value={kind} onChange={e=>setKind(e.target.value)}><option value="">{l('كل الأنواع','All types')}</option><option value="inventory">{l('مخزون','Inventory')}</option><option value="asset">{l('أصول','Assets')}</option></select><select aria-label={l('العملة','Currency')} className="field max-w-40" value={currency} onChange={e=>setCurrency(e.target.value)}><option value="">{l('كل العملات','All currencies')}</option>{[...new Set(books.map(b=>b.currency).filter(Boolean))].map(v=><option key={v}>{v}</option>)}</select><Button variant="ghost" onClick={()=>{setQ('');setFilter('');setKind('');setCurrency('');}}>{l('مسح الفلاتر','Clear filters')}</Button></div>
          <SmartTable rows={filteredRows} columns={columns} viewId="accounting-matches" rowKey={(r,i)=>r.match.fieldId+'-'+r.match.bookId+'-'+i} filterKey={JSON.stringify([session.id,q,filter,kind,currency])} empty={l('لا توجد نتائج مطابقة للبحث','No matching results')}/>
          {selected && (
            <section className="grid gap-4 border-y py-5">
              <h3 className="font-medium">
                {l("مراجعة المطابقة اليدوية", "Manual matching review")}
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <span className="label-xs">{l("الجرد الميداني", "Field record")}</span>
                  <p>{selected.item.name}</p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {session.fields.flatMap(b => b.photos ?? []).filter(p => p.countId === selected.id).map(p => (
                      <a key={p.id} href={'data:' + p.mime + ';base64,' + p.data} download={p.id + (p.mime === 'image/jpeg' ? '.jpg' : p.mime === 'image/png' ? '.png' : '.webp')}>
                        <img className="aspect-square w-full rounded border object-cover" alt={l("دليل مصور", "Photo evidence")} src={'data:' + p.mime + ';base64,' + p.data} loading="lazy" decoding="async" width={480} height={480} />
                      </a>
                    ))}
                  </div>
                  {session.fields.flatMap(b=>b.audio??[]).filter(a=>a.countId===selected.id).map(a=><ImportedAudioPlayer key={a.id} audio={a} label={l('ملاحظة صوتية','Voice note')}/>)}
                  <p className="num text-sm">
                    {selected.item.code} · {selected.qty} {selected.unit}
                  </p>
                  <p className="text-sm">
                    {selected.locationId} · {selected.item.serial} · {selected.custodian}
                  </p>
                </div>
                <div>
                  <span className="label-xs">{l("النظام المحاسبي", "Book record")}</span>
                  <select
                    aria-label={l("اختيار السجل الدفتري", "Select book record")}
                    className="field"
                    value={bookId}
                    onChange={(e) => setBookId(e.target.value)}
                  >
                    <option value="">—</option>
                    {books.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code || b.assetNumber} · {b.name}
                      </option>
                    ))}
                  </select>
                  {book && (
                    <>
                      <p className="num text-sm">
                        {book.bookQty} {book.unit} ·{" "}
                        {book.unitCost ?? l("التكلفة غير متاحة", "Cost unavailable")}
                      </p>
                      <p className="text-sm">
                        {book.location} · {book.serial} · {book.custodian}
                      </p>
                    </>
                  )}
                </div>
              </div>
              {!locked&&book?.kind==='inventory'&&session.matches.some(m=>m.fieldId===fieldId&&m.bookId===bookId)&&<details className="border p-3"><summary className="cursor-pointer font-medium">{l('تحويل الوحدات وتسوية حركات الفترة','Unit conversion & movement adjustment')}</summary><div className="mt-3 grid gap-3">
                <p className="text-sm">{l('تاريخ الرصيد','Book date')}: {book.balanceDate||session.cutoff} · {l('تاريخ العد UTC','Count date UTC')}: {new Date(selected.at).toISOString().slice(0,10)}</p>
                <p className="text-xs text-muted-foreground">{l('المعامل: عدد الوحدات الدفترية في وحدة فعلية واحدة. سجل إجمالي الوارد والصادر بين التاريخين بالوحدة الدفترية، بترتيب زمني، مع مرجع المستندات. أدخل صفرًا صريحًا عند عدم وجود حركة. لن يتم تغيير المصدر.','Factor: book units per physical unit. Enter chronological receipts and issues between dates in book units, with supporting document references. Enter explicit zero for no movement. Source is unchanged.')}</p>
                <div className="grid gap-2 sm:grid-cols-3">{[[l('معامل التحويل','Conversion factor'),factor,setFactor],[l('الوارد','Receipts'),receipts,setReceipts],[l('الصادر','Issues'),issues,setIssues]].map(([label,value,setter],i)=><label key={i} className="grid gap-1"><span className="label-xs">{label as string}</span><input className="field num" type="number" min="0" step="any" value={value as string} onChange={e=>(setter as (v:string)=>void)(e.target.value)}/></label>)}</div>
                <label className="grid gap-1"><span className="label-xs">{l('المراجع','Reviewer')}</span><input className="field" value={basisReviewer} onChange={e=>setBasisReviewer(e.target.value)}/></label>
                <label className="grid gap-1"><span className="label-xs">{l('مرجع التحويل والحركات وتأكيد عدم التداخل','Conversion/movement reference and scope confirmation')}</span><textarea className="field" value={basisReference} onChange={e=>setBasisReference(e.target.value)}/></label>
                <Button disabled={busy||![factor,receipts,issues,basisReviewer,basisReference].every(v=>v.trim())} onClick={()=>void act(async()=>{await save(reviewComparisonBasis(session,fieldId,bookId,{factor:Number(factor),receipts:Number(receipts),issues:Number(issues),reviewer:basisReviewer,reference:basisReference}));setFieldId('');})}>{l('اعتماد أساس المقارنة','Confirm comparison basis')}</Button>
              </div></details>}
              <label className="grid gap-1">
                <span className="label-xs">{l("سبب المراجعة", "Review reason")} *</span>
                <input
                  className="field"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={!reason.trim() || busy}
                  onClick={() => void act(() => review("confirm"))}
                >
                  {l("تأكيد المطابقة", "Confirm match")}
                </Button>
                <Button
                  variant="outline"
                  disabled={!reason.trim() || busy}
                  onClick={() => void act(() => review("reject"))}
                >
                  {l("رفض أو إلغاء المطابقة", "Reject / undo match")}
                </Button>
                <Button
                  variant="outline"
                  disabled={!reason.trim() || busy}
                  onClick={() => void act(() => review("discovered"))}
                >
                  {l("اعتماد سجل مكتشف", "Confirm discovered record")}
                </Button>
                {session.matches.filter((m) => m.bookId === bookId).length > 1 && (
                  <Button
                    variant="outline"
                    disabled={!reason.trim() || busy}
                    onClick={() =>
                      void act(async () => {
                        await save(mergeCounts(session, bookId, reason));
                        setFieldId("");
                      })
                    }
                  >
                    {l("تأكيد عدم التداخل وتجميع العد", "Confirm no overlap & consolidate")}
                  </Button>
                )}
                <Button variant="ghost" onClick={() => setFieldId("")}>
                  {l("إغلاق", "Close")}
                </Button>
              </div>
            </section>
          )}
        </>
      )}
      {tab==="decisions"&&<section className="grid gap-4">
        <p className="text-sm text-muted-foreground">{l('تأكيد الفقد يتطلب تحقق اللجنة من عدم وجود الأصل. التأجيل لا يعني كمية صفر ولا اعتماد تسوية.','Confirm missing only after committee verification. Deferral is not a zero count or an approved adjustment.')}</p>
        {!locked&&<label className="grid gap-1"><span className="label-xs">{l('اسم المراجع','Reviewer name')}</span><input className="field" value={reviewer} onChange={e=>setReviewer(e.target.value)}/></label>}
        <div className="divide-y border-y">{rows.filter(r=>['not_counted','asset_absence','missing','deferred'].includes(r.state)).map(r=><div key={r.book?.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><div><b>{r.book?.name}</b><p className="label-xs">{r.book?.assetNumber||r.book?.code} · {matchLabels[r.state]?.[lang==='ar'?0:1]}</p><p>{r.match.reason}</p></div>{!locked&&<Button variant="outline" disabled={busy} onClick={()=>{setDecisionId(r.book?.id??'');setDecisionReason('');}}>{l('مراجعة','Review')}</Button>}</div>)}</div>
        {!locked&&decisionId&&<div className="grid gap-2 border p-3"><b>{books.find(b=>b.id===decisionId)?.name}</b><textarea className="field" placeholder={l('سبب القرار ومرجع تحقق اللجنة','Decision reason and verification reference')} value={decisionReason} onChange={e=>setDecisionReason(e.target.value)}/><div className="flex flex-wrap gap-2">{(['missing','deferred','clear'] as const).filter(v=>v!=='missing'||books.some(b=>b.id===decisionId&&b.kind==='asset'&&b.bookQty===1)).map(v=><Button key={v} variant="outline" disabled={busy||!reviewer.trim()||!decisionReason.trim()} onClick={()=>void act(async()=>{if(v==='missing'&&!window.confirm(l('هل تحققت اللجنة من الفقد الفعلي؟','Has the committee verified physical absence?')))return;await save(reviewBookDisposition(session,decisionId,v,decisionReason,reviewer));setDecisionId('');setDecisionReason('');})}>{v==='missing'?l('تأكيد الفقد','Confirm missing'):v==='deferred'?l('تأجيل موثق','Document deferral'):l('إلغاء القرار','Clear decision')}</Button>)}</div></div>}
        <div className="border-y py-3"><h3 className="font-medium">{l('مراجعة الحركات بين التواريخ','Intervening movement review')}</h3><p className="text-sm">{session.movementsReviewed?l('تم توثيق المراجعة','Review recorded'):l('لم توثق المراجعة','Not documented')}</p><p className="text-xs text-muted-foreground">{l('سجل كميات الحركات لكل مطابقة مخزنية تختلف تواريخها من تبويب المطابقات، ثم وثق مراجعة الفترة هنا.','Record movement quantities for each inventory match with different dates in Matches, then document the overall review here.')}</p>{!locked&&<div className="mt-2 grid gap-2"><textarea className="field" placeholder={l('مرجع الحركات ونتيجة المراجعة','Movement reference and review result')} value={movementReason} onChange={e=>setMovementReason(e.target.value)}/><Button variant="outline" disabled={busy||!reviewer.trim()||!movementReason.trim()} onClick={()=>void act(()=>save(reviewMovements(session,movementReason,reviewer,!session.movementsReviewed)))}>{session.movementsReviewed?l('إلغاء التأكيد','Revoke review'):l('تأكيد أن المقارنة صالحة بعد المراجعة','Confirm comparison valid after review')}</Button></div>}</div>
        <h3 className="font-medium">{l('القيمة الدفترية للأصول المفقودة (مستقلة)','Missing assets net book value (separate)')}</h3><p className="text-sm">{Array.from(missing.totals,([currency,value])=>currency+' '+value.toFixed(2)).join(' · ')||'—'} · {l('دون تقييم','Unvalued')}: {missing.unknown}</p>
        <h3 className="font-medium">{l('التسويات المقترحة — غير مرحلة','Proposed adjustments — not posted')}</h3><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr>{[l('البيان','Description'),l('الحالة','Status'),l('فرق الكمية','Quantity difference'),l('قيمة المخزون','Inventory value'),l('صافي قيمة الأصل','Asset net book value'),l('العملة','Currency')].map(h=><th className="p-2 text-start" key={h}>{h}</th>)}</tr></thead><tbody>{adjustmentProposals(session,rows).map((v,i)=><tr key={i} className="border-t">{[v.description,matchLabels[v.state]?.[lang==='ar'?0:1],v.quantity,v.inventoryValue,v.assetNetBookValue,v.currency].map((x,j)=><td key={j} className="p-2">{x??'—'}</td>)}</tr>)}</tbody></table></div>
      </section>}
      {tab === "log" && (
        <div className="divide-y">
          {session.reviews.map((r, i) => (
            <div className="py-3 text-sm" key={`${r.at}-${i}`}>
              <b>{r.action}</b>
              <p>{r.reason}</p>
              <p className="label-xs num">{new Date(r.at).toLocaleString("en-GB")}</p>
            </div>
          ))}
          {!session.reviews.length && (
            <p className="text-muted-foreground">{l("لا توجد مراجعات", "No reviews")}</p>
          )}
        </div>
      )}
    </section>
  );
}
