import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Square, Check, X, Flashlight } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { fieldDb } from '@/lib/field/db';
import { recordCount, lookupItems, linkFieldBarcode } from '@/lib/field/services';
import { activeCounts, type CatalogItem, type FieldSession, type CountMode } from '@/lib/field/model';
import { usePrefs } from '@/lib/prefs';
import { CatalogForm } from './CatalogForm';
import { FieldCountEditor } from './FieldCountEditor';
import { Button } from './ui/button';
import { ScanGate } from '@/lib/field/scan-gate';
import { VoiceInput } from './VoiceInput';
interface BarcodeReader { detect(v: HTMLVideoElement | HTMLImageElement): Promise<{ rawValue: string }[]> }
export function FieldScanner({ session }: { session: FieldSession }) {
  const { lang } = usePrefs(); const l = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const [mode, setMode] = useState<CountMode>(session.mode); const [query, setQuery] = useState(''); const [chosen, setChosen] = useState<CatalogItem | null>(null);
  const [unknown, setUnknown] = useState(''); const [creating, setCreating] = useState(false); const [msg, setMsg] = useState(''); const [running, setRunning] = useState(false);
  const video = useRef<HTMLVideoElement>(null); const cleanup = useRef<(() => void) | null>(null); const gate = useRef(new ScanGate()); const generation = useRef(0); const handler = useRef<(code: string) => Promise<void>>(async () => {});
  const [entrySource,setEntrySource] = useState<'manual' | 'scan'>('manual');
  const [starting,setStarting] = useState(false); const [torch,setTorch] = useState(false); const [hasTorch,setHasTorch] = useState(false); const [lastCode,setLastCode] = useState(''); const [locationId,setLocationId] = useState(session.locationIds.length === 1 ? session.locationIds[0] ?? '' : '');
  const locations = useLiveQuery(() => fieldDb.locations.where('companyId').equals(session.companyId).toArray(), [session.companyId]) ?? [];
  const allowedLocations = locations.filter(v => !session.locationIds.length || session.locationIds.includes(v.id));
  const locked = !['draft','active'].includes(session.status);
  const editing = (!!chosen && mode !== 'search' && !unknown) || creating;
  const events = useLiveQuery(() => fieldDb.counts.where('sessionId').equals(session.id).toArray(), [session.id]) ?? [];
  const searchResults = query ? lookupItems(session, query).slice(0, 15) : [];
  const recent = activeCounts(events).slice(-5).reverse();
  const select = async (item: CatalogItem, scanned = false) => {
    setEntrySource(scanned ? 'scan' : 'manual');
    setChosen(item); setUnknown(''); setCreating(false); setQuery('');
    if (scanned && !locked && (mode === 'continuous' || mode === 'individual') && locationId && (mode !== 'individual' || item.kind === 'asset')) {
      try { await recordCount(session.id, item, { qty: 1, locationId, condition: '', notes: '', fieldDescription: '', custodian: '', unit: item.unit, by: session.owner, source: 'scan', recountOf: '', discovered: false, needsReview: false }); setMsg(`${item.name} · +1`); setChosen(null); } catch (e) { stop(); setMsg(e instanceof Error ? e.message : String(e)); }
    } else if (mode !== 'search') stop();
  };
  const handle = async (code: string) => {
    if (editing || locked) return;
    const exact = session.catalog.filter(i => i.code === code || i.assetNumber === code || i.barcodes.includes(code));
    if (exact.length === 1 && exact[0]) await select(exact[0], true);
    else if (exact.length > 1) { stop(); setChosen(null); setUnknown(''); setCreating(false); setQuery(code); setMsg(l('باركود مشترك؛ اختر السجل الصحيح', 'Shared barcode; select the correct record')); }
    else { stop(); setChosen(null); setUnknown(code); setMsg(''); }
  };
  useEffect(() => { handler.current = handle; });
  const stop = () => { generation.current++; cleanup.current?.(); cleanup.current = null; setRunning(false); setStarting(false); setTorch(false); setHasTorch(false); };
  useEffect(() => {
    const background=()=>stop();const visibility=()=>{if(document.hidden)background();};
    window.addEventListener('jard-background',background);document.addEventListener('visibilitychange',visibility);
    return()=>{window.removeEventListener('jard-background',background);document.removeEventListener('visibilitychange',visibility);generation.current++;cleanup.current?.();};
  }, []);
  useEffect(() => { if (locked) { generation.current++; cleanup.current?.(); cleanup.current = null; setRunning(false); setStarting(false); setHasTorch(false); setTorch(false); } }, [locked]);
  const submitCode = async (code: string, explicit = false) => {
    await gate.current.accept(code, async value => { setLastCode(value); await handler.current(value); }, explicit);
  };
  const start = async () => {
    if (starting || locked || (chosen && mode !== 'search') || creating || unknown) return;
    stop(); setMsg(''); setStarting(true);
    const token = generation.current;
    let stream: MediaStream | undefined;
    try {
      const v = video.current; if (!v || !navigator.mediaDevices?.getUserMedia) throw new Error('Camera unavailable');
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      const acquired = stream;
      if (token !== generation.current) { acquired.getTracks().forEach(t => t.stop()); return; }
      let active = true; let timer: ReturnType<typeof setTimeout> | undefined; let controls: { stop: () => void } | undefined;
      cleanup.current = () => { active = false; if (timer) clearTimeout(timer); controls?.stop(); acquired.getTracks().forEach(t => t.stop()); v.srcObject = null; };
      v.srcObject = acquired; await v.play();
      if (!active || token !== generation.current) return;
      const track = acquired.getVideoTracks()[0];
      setHasTorch(!!(track?.getCapabilities?.() as { torch?: boolean } | undefined)?.torch);
      const BD = (window as unknown as { BarcodeDetector?: new (options?: object) => BarcodeReader }).BarcodeDetector;
      if (BD) {
        let detector: BarcodeReader | undefined;
        try { detector = new BD(); await detector.detect(v); } catch { detector = undefined; }
        if (detector) {
          const reader = detector;
          const loop = async () => { if (!active) return; try { const codes = await reader.detect(v); const value = codes[0]?.rawValue; if (active && value) await submitCode(value); } catch { /* undecodable frame */ } if (active) timer = setTimeout(() => void loop(), 250); };
          void loop();
        } else {
          const { BrowserMultiFormatReader } = await import('@zxing/browser');
          if (!active) return;
          controls = await new BrowserMultiFormatReader().decodeFromStream(acquired, v, result => { if (active && result) void submitCode(result.getText()); });
          if (!active) controls.stop();
        }
      } else {
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        if (!active) return;
        controls = await new BrowserMultiFormatReader().decodeFromStream(acquired, v, result => { if (active && result) void submitCode(result.getText()); });
        if (!active) controls.stop();
      }
      if (active && token === generation.current) { setRunning(true); setStarting(false); }
    } catch { stream?.getTracks().forEach(t => t.stop()); if (token === generation.current) { stop(); setMsg(l('تعذر فتح الكاميرا؛ تحقق من الإذن أو استخدم الإدخال اليدوي', 'Camera unavailable; check permission or use manual entry')); } }
  };
  const toggleTorch = async () => {
    const stream = video.current?.srcObject as MediaStream | null; const track = stream?.getVideoTracks()[0];
    if (!track || !hasTorch) return;
    try { await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }); setTorch(!torch); }
    catch { setMsg(l('الفلاش غير متاح','Torch unavailable')); }
  };
  const image = async (f: File) => {
    stop(); const token = generation.current;
    const url = URL.createObjectURL(f);
    try { const { BrowserMultiFormatReader } = await import('@zxing/browser'); const reader = new BrowserMultiFormatReader(); const result = await reader.decodeFromImageUrl(url); if (token === generation.current) await submitCode(result.getText(), true); }
    catch { setMsg(l('لم يُقرأ باركود من الصورة', 'No readable barcode in image')); } finally { URL.revokeObjectURL(url); }
  };
  const link = async () => {
    if (!chosen || !unknown || !window.confirm(l('تأكيد ربط الباركود بالسجل؟', 'Confirm barcode link?'))) return;
    try { const copy = await linkFieldBarcode(session.id, chosen.id, unknown); setUnknown(''); setChosen(copy); }
    catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
  };
  if (locked) return <p className="text-sm text-muted-foreground">{l('جلسة الجرد مقفلة','Field session is locked')}</p>;
  return <section className="jard-scan-layout grid gap-4"><div className="grid content-start gap-3 min-w-0">
    <select aria-label={l('وضع المسح', 'Scan mode')} className="field" value={mode} disabled={editing} onChange={e => { stop(); setChosen(null); setUnknown(''); setCreating(false); setMode(e.target.value as CountMode); }}>{[['quantity', l('إدخال الكمية', 'Quantity entry')], ['continuous', l('عد مستمر · +1', 'Continuous count · +1')], ['individual', l('أصل فردي', 'Individual asset')], ['search', l('بحث فقط', 'Search only')]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
    {(mode === 'continuous' || mode === 'individual') && <label className="grid gap-1"><span className="label-xs">{l('موقع العد السريع (اختر قبل العد الآلي)','Fast count location (select before auto-count)')}</span><select className="field" value={locationId} disabled={editing} onChange={e => { stop(); setLocationId(e.target.value); }}><option value="">{l('اختيار عند التسجيل','Choose during entry')}</option>{allowedLocations.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>}
    <div className="relative aspect-video overflow-hidden rounded-md bg-muted"><video className="size-full object-cover" ref={video} playsInline muted /><div className="pointer-events-none absolute inset-[20%] border border-foreground/50" /></div>
    <div className="flex gap-2"><Button className="flex-1" variant={running ? 'outline' : 'default'} disabled={!!chosen && mode !== 'search' || !!unknown || creating} onClick={() => running || starting ? stop() : void start()}>{running || starting ? <Square /> : <Camera />}{running || starting ? l('إيقاف', 'Stop') : l('الكاميرا', 'Camera')}</Button><label title={l('قراءة صورة', 'Read image')} className="btn cursor-pointer px-3"><ImagePlus className="size-4" /><input aria-label={l('قراءة صورة', 'Read image')} className="sr-only" type="file" accept="image/*" disabled={editing} onChange={e => { const f = e.target.files?.[0]; if (f) void image(f); e.target.value = ''; }} /></label><Button size="icon" variant="outline" title={l('تأكيد مسحة جديدة', 'Confirm new scan')} disabled={!lastCode || !!chosen || !!unknown || creating || mode !== 'continuous'} onClick={() => void submitCode(lastCode, true)}><Check /></Button>{hasTorch && <Button size="icon" variant={torch ? 'default' : 'outline'} title={l('الفلاش','Torch')} onClick={() => void toggleTorch()}><Flashlight /></Button>}</div>
    </div><div className="grid content-start gap-3 min-w-0"><form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (query.trim()) { const exact = session.catalog.filter(i => i.code === query.trim() || i.assetNumber === query.trim() || i.barcodes.includes(query.trim())); if (exact.length || !searchResults.length) void submitCode(query.trim(), true); } }}><input aria-label={l('البحث أو الباركود', 'Search or barcode')} className="field" placeholder={l('باركود، بيان، كود، تسلسل…', 'Barcode, description, code, serial…')} value={query} disabled={editing} onFocus={stop} onChange={e => setQuery(e.target.value)} /><Button type="submit" variant="outline" disabled={editing}>↵</Button></form>
    <VoiceInput disabled={editing || running || starting} onApply={value => { stop(); setQuery(value); }} />
    {mode !== 'search' && !chosen && !creating && !unknown && <Button variant="outline" onClick={() => { stop(); setCreating(true); }}>{l('إضافة صنف أو أصل بدون باركود','Add item or asset without barcode')}</Button>}
    {mode === 'continuous' && <p className="label-xs">{l('لعد وحدة أخرى بنفس الباركود، اضغط تأكيد المسحة الجديدة.','For another unit with the same barcode, confirm a new scan.')}</p>}
    {!editing && searchResults.length > 0 && <div role="listbox" className="max-h-52 overflow-y-auto divide-y border">{searchResults.map(i => <Button role="option" variant="ghost" key={i.id} className="h-auto w-full justify-start whitespace-normal py-3 text-start" onClick={() => { if (unknown) { setChosen(i); setQuery(''); } else void select(i); }}>{i.name} · {i.code || i.assetNumber || i.serial}</Button>)}</div>}
    {msg && <p role="status" className="border-s-2 ps-3 text-sm">{msg}</p>}
    {unknown && <div className="grid gap-2 border-y py-3"><b className="text-sm">{l('باركود غير معروف', 'Unknown barcode')}: {unknown}</b><div className="flex flex-wrap gap-2">{mode !== 'search' && <Button variant="outline" onClick={() => setCreating(true)}>{l('سجل مكتشف', 'Discovered record')}</Button>}{chosen && mode !== 'search' && <Button variant="outline" onClick={() => void link()}>{l('ربط بالسجل المختار', 'Link selected record')}</Button>}<Button variant="ghost" onClick={() => { setUnknown(''); setChosen(null); setCreating(false); }}><X />{l('تجاهل', 'Ignore')}</Button></div></div>}
    {creating && <CatalogForm companyId={session.companyId} barcode={unknown} onSaved={item => { setEntrySource('manual'); setChosen(item); setCreating(false); setUnknown(''); }} onCancel={() => setCreating(false)} />}
    {chosen && mode !== 'search' && !creating && !unknown && <><Button variant="ghost" onClick={() => setChosen(null)}>{l('إلغاء الاختيار','Cancel selection')}</Button><FieldCountEditor key={chosen.id} session={session} item={chosen} source={entrySource} onSaved={() => { setMsg(`${chosen.name} · ${l('تم التسجيل', 'Recorded')}`); setChosen(null); }} /></>}
    {chosen && mode === 'search' && <div className="border-y py-4"><b>{chosen.name}</b><p className="label-xs">{[chosen.code, chosen.assetNumber, chosen.serial, chosen.category, chosen.unit].filter(Boolean).join(' · ')}</p></div>}
    {!chosen && !creating && !unknown && recent.length > 0 && <div className="grid gap-1"><span className="label-xs">{l('آخر السجلات', 'Recent records')}</span>{recent.map(c => <Button key={c.id} variant="ghost" className="justify-start whitespace-normal text-start" onClick={() => void select(c.item)}>{c.item.name}</Button>)}</div>}
  </div></section>;
}
