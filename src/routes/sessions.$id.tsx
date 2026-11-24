import {SmartTable,type SmartColumn} from '@/components/SmartTable';
import {searchMatches} from '@/lib/table-view';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Download, X, RotateCcw, ScanLine } from 'lucide-react';
import { fieldDb } from '@/lib/field/db';
import { activeCounts, fieldStatuses, type FieldStatus } from '@/lib/field/model';
import { transitionSession, reopenSession } from '@/lib/field/services';
import {createTeamAssignment} from '@/lib/field/team';
import {download} from '@/lib/field/spreadsheet';
import { exportField, bundleFor } from '@/lib/field/package';
import { fieldPrintReport } from '@/lib/field/print-report';
import type { PrintReport } from '@/lib/print-model';
import { PrintReportPreview } from '@/components/PrintReport';
import { meta } from '@/lib/hooks';
import { usePrefs } from '@/lib/prefs';
import { PageHeader } from '@/components/AppShell';
import { FieldScanner } from '@/components/FieldScanner';
import { AudioPlayer } from '@/components/AudioEvidence';
import { FieldCountEditor } from '@/components/FieldCountEditor';
import { Button } from '@/components/ui/button';
export const Route = createFileRoute('/sessions/$id')({ head: () => meta('مساحة الجرد الميداني', 'جدول الجرد الفعلي وسجل العد والتسليم دون أرصدة محاسبية.'), component: Workspace });
function Workspace() {
  const { id } = Route.useParams(); const { lang } = usePrefs(); const l = (ar: string, en: string) => lang === 'ar' ? ar : en; const nav = useNavigate();
  const session = useLiveQuery(() => fieldDb.sessions.get(id), [id]); const events = useLiveQuery(() => fieldDb.counts.where('sessionId').equals(id).toArray(), [id]) ?? [];
  const photos = useLiveQuery(() => events.length ? fieldDb.evidence.where('countId').anyOf(events.map(e => e.id)).toArray() : [], [events.map(e => e.id).join('|')]) ?? [];
  const recordings=useLiveQuery(()=>events.length?fieldDb.audio.where('countId').anyOf(events.map(e=>e.id)).toArray():[],[events.map(e=>e.id).join('|')])??[];
  const locations = useLiveQuery(() => fieldDb.locations.toArray(), []) ?? [];
  const [q, setQ] = useState(''); const [selected, setSelected] = useState(''); const [scanner, setScanner] = useState(false); const [message, setMessage] = useState(''); const [format, setFormat] = useState<'xlsx' | 'csv' | 'json' | 'jard'>('jard'); const [kind,setKind]=useState('');const [loc,setLoc]=useState('');const [condition,setCondition]=useState('');
  const [report,setReport]=useState<PrintReport|null>(null); const [reportBusy,setReportBusy]=useState(false);
  const prepareReport=async()=>{setReportBusy(true);try{setReport(fieldPrintReport(await bundleFor(id),lang));}catch(e){setMessage(String(e));}finally{setReportBusy(false);}};
  const counts=activeCounts(events);const locationNames=new Map(locations.map(v=>[v.id,v.name]));const photoCounts=new Map<string,number>(),audioCounts=new Map<string,number>();for(const p of photos)photoCounts.set(p.countId,(photoCounts.get(p.countId)??0)+1);for(const a of recordings)audioCounts.set(a.countId,(audioCounts.get(a.countId)??0)+1);
  const rows=counts.filter(c=>(!kind||c.item.kind===kind)&&(!loc||c.locationId===loc)&&(!condition||(condition==='none'?!c.condition:c.condition===condition))&&searchMatches(q,[c.item.name,c.item.nameEn,c.item.code,c.item.assetNumber,c.item.serial,...c.item.barcodes,c.item.category,c.by,c.custodian,c.notes,c.fieldDescription,locationNames.get(c.locationId)]));
  const columns:SmartColumn<(typeof counts)[number]>[]=[
   {id:'name',label:l('البيان','Description'),required:true,width:240,value:c=>c.item.name,render:c=><Button variant="link" className="h-auto whitespace-normal p-0 text-start" onClick={()=>{setSelected(c.id);setScanner(false);}}>{c.item.name}</Button>},
   {id:'code',label:l('الكود / الأصل','Code / asset'),value:c=>c.item.code||c.item.assetNumber},
   {id:'barcode',label:l('الباركود','Barcode'),value:c=>c.item.barcodes.join(', ')},
   {id:'qty',label:l('الكمية الفعلية','Physical quantity'),required:true,width:130,value:c=>c.qty},
   {id:'unit',label:l('الوحدة','Unit'),width:90,value:c=>c.unit},
   {id:'location',label:l('الموقع','Location'),value:c=>locationNames.get(c.locationId)},
   {id:'condition',label:l('الحالة','Condition'),value:c=>c.condition==='good'?l('سليم','Good'):c.condition==='damaged'?l('تالف','Damaged'):c.condition==='maintenance'?l('يحتاج صيانة','Maintenance'):c.condition},
   {id:'photos',label:l('الصور','Photos'),width:90,value:c=>photoCounts.get(c.id)??0},
   {id:'audio',label:l('الصوت','Audio'),width:90,value:c=>audioCounts.get(c.id)??0},
   {id:'by',label:l('القائم بالجرد','Counted by'),value:c=>c.by},
   {id:'time',label:l('الوقت','Time'),width:185,value:c=>c.at,render:c=>new Date(c.at).toLocaleString('en-GB')},
   {id:'notes',label:l('الملاحظات','Notes'),width:220,value:c=>c.notes},
   {id:'custodian',label:l('العهدة','Custodian'),value:c=>c.custodian}
  ];
  const chosen = counts.find(c => c.id === selected); const uncounted = session?.catalog.filter(i => !counts.some(c => c.item.id === i.id)) ?? [];
  if (!session) return <p className="text-muted-foreground">{l('الجلسة غير موجودة', 'Session not found')}</p>;
  const change = async (s: FieldStatus) => { try { await transitionSession(id, s); } catch (e) { setMessage(String(e)); } };
  const reopen = async () => { const reason = window.prompt(l('سبب إعادة الفتح', 'Reason for reopening')); if (!reason) return; try { const next = await reopenSession(id, reason); await nav({ to: '/sessions/$id', params: { id: next } }); } catch (e) { setMessage(String(e)); } };
  return <>{report&&<PrintReportPreview report={report} lang={lang} onClose={()=>setReport(null)}/>}<PageHeader title={session.name} actions={<>{session.status==='draft'&&session.owner&&session.locationIds.length>0&&<Button variant="outline" onClick={()=>void createTeamAssignment(id).then(data=>download(data,'jard-team-'+id+'.jardteam','application/json')).catch(e=>setMessage(String(e)))}><Download/>{l('تصدير تكليف الفريق','Export team assignment')}</Button>}<Button variant="outline" disabled={reportBusy} onClick={()=>void prepareReport()}>{l('تقرير PDF','PDF report')}</Button><Button variant="outline" onClick={() => setScanner(!scanner)}><ScanLine />{l('مسح وتسجيل', 'Scan & count')}</Button>{session.status==='draft'&&<Button onClick={()=>void change('active')}>{l('بدء تنفيذ التكليف','Start assignment')}</Button>}{session.status === 'active' && <><Button variant="outline" onClick={() => void change('paused')}>{l('إيقاف مؤقت', 'Pause')}</Button><Button onClick={() => void change('completed')}>{l('إكمال الجرد', 'Complete')}</Button></>}{['paused', 'completed'].includes(session.status) && <Button variant="outline" onClick={() => void change('active')}>{l('استكمال', 'Resume')}</Button>}{session.status === 'completed' && <Button onClick={() => void change('delivered')}>{l('تسليم وقفل', 'Deliver & lock')}</Button>}{['delivered', 'archived'].includes(session.status) && <Button variant="outline" onClick={() => void reopen()}><RotateCcw />{l('إعادة فتح بإصدار جديد', 'Reopen new revision')}</Button>}</>} />
    <div className="mb-5 flex flex-wrap gap-5 border-y py-4 text-sm"><span>{fieldStatuses[session.status][lang === 'ar' ? 0 : 1]} · v{session.revision}</span><span>{l('سجلات مجردة', 'Counted records')}: <b className="num">{counts.length}</b></span><span>{l('عمليات العد', 'Count events')}: <b className="num">{events.length}</b></span>{session.catalog.length > 0 && <span>{l('تغطية الدليل', 'Catalog coverage')}: <b className="num">{Math.round((session.catalog.length - uncounted.length) / session.catalog.length * 100)}%</b></span>}</div>
    <div className="mb-4 flex flex-wrap gap-2"><input className="field min-w-40 flex-1" placeholder={l('البحث في النتائج', 'Search results')} value={q} onChange={e => setQ(e.target.value)} /><select aria-label={l('نوع السجل','Record type')} className="field max-w-36" value={kind} onChange={e=>setKind(e.target.value)}><option value="">{l('كل الأنواع','All types')}</option><option value="inventory">{l('مخزون','Inventory')}</option><option value="asset">{l('أصول','Assets')}</option></select><select aria-label={l('الموقع','Location')} className="field max-w-44" value={loc} onChange={e=>setLoc(e.target.value)}><option value="">{l('كل المواقع','All locations')}</option>{locations.filter(v=>v.companyId===session.companyId).map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select><select aria-label={l('الحالة','Condition')} className="field max-w-44" value={condition} onChange={e=>setCondition(e.target.value)}><option value="">{l('كل الحالات','All conditions')}</option>{[['good',l('سليم','Good')],['damaged',l('تالف','Damaged')],['maintenance',l('صيانة','Maintenance')],['none',l('غير محدد','Unspecified')]].map(([v,label])=><option key={v} value={v}>{label}</option>)}</select><select aria-label="Export format" className="field max-w-28" value={format} onChange={e => setFormat(e.target.value as typeof format)}>{['jard', 'xlsx', 'csv', 'json'].map(f => <option key={f}>{f}</option>)}</select><Button variant="outline" onClick={() => void exportField(id, format).catch(e => setMessage(String(e)))}><Download />{l('تصدير', 'Export')}</Button></div>
    {message && <p role="alert" className="mb-3 text-destructive">{message}</p>}
    <div className={`grid gap-5 ${(scanner || chosen) ? 'xl:grid-cols-[minmax(0,1fr)_340px]' : ''}`}>
      <SmartTable rows={rows} columns={columns} viewId="field-counts" rowKey={c=>c.id} filterKey={JSON.stringify([id,q,kind,loc,condition])} defaultSort={{id:'time',desc:true}} empty={l('لا توجد نتائج مطابقة للبحث','No matching records')}/>
      {scanner && <FieldScanner session={session} />}
      {chosen && !scanner && <div className="fixed inset-x-0 bottom-0 z-30 max-h-[85dvh] overflow-y-auto rounded-t-lg border bg-background p-5 shadow-lg xl:static xl:max-h-none xl:rounded-none xl:border-0 xl:shadow-none"><Button aria-label={l('إغلاق التفاصيل', 'Close details')} size="icon" variant="ghost" className="mb-3" onClick={() => setSelected('')}><X /></Button><FieldCountEditor key={chosen.id} session={session} item={chosen.item} previous={chosen} onSaved={() => setSelected('')} /><h3 className="mb-2 mt-5 text-sm font-medium">{l('سجل العد السابق', 'Count history')}</h3>{events.filter(e => e.item.id === chosen.item.id).map(e => <div className="border-t py-2 text-xs num" key={e.id}><p>{e.qty} · {e.source} · {new Date(e.at).toLocaleString('en-GB')}</p>{recordings.filter(a=>a.countId===e.id).map(a=><AudioPlayer key={a.id} blob={a.blob} label={l('تسجيل العد السابق','Historical count recording')}/>)}</div>)}</div>}
    </div>
    {uncounted.length > 0 && <details className="mt-5 border-t py-4"><summary className="cursor-pointer text-sm">{l('سجلات الدليل غير المجردة', 'Uncounted catalog records')} ({uncounted.length})</summary><div className="mt-3 flex flex-wrap gap-2">{uncounted.slice(0, 50).map(i => <span key={i.id} className="text-sm text-muted-foreground">{i.name} ·</span>)}</div></details>}
  </>;
}
