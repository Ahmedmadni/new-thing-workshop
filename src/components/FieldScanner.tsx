import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Square, Check, X } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { fieldDb } from '@/lib/field/db';
import { recordCount, lookupItems } from '@/lib/field/services';
import { activeCounts, type CatalogItem, type FieldSession, type CountMode } from '@/lib/field/model';
import { usePrefs } from '@/lib/prefs';
import { CatalogForm } from './CatalogForm';
import { FieldCountEditor } from './FieldCountEditor';
import { Button } from './ui/button';
interface BarcodeReader { detect(v: HTMLVideoElement | HTMLImageElement): Promise<{ rawValue: string }[]> }
export function FieldScanner({ session }: { session: FieldSession }) {
  const { lang } = usePrefs(); const l = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const [mode, setMode] = useState<CountMode>(session.mode); const [query, setQuery] = useState(''); const [chosen, setChosen] = useState<CatalogItem | null>(null);
  const [unknown, setUnknown] = useState(''); const [creating, setCreating] = useState(false); const [msg, setMsg] = useState(''); const [running, setRunning] = useState(false);
  const video = useRef<HTMLVideoElement>(null); const cleanup = useRef<(() => void) | null>(null); const last = useRef(''); const handler = useRef<(code: string) => Promise<void>>(async () => {});
  const events = useLiveQuery(() => fieldDb.counts.where('sessionId').equals(session.id).toArray(), [session.id]) ?? [];
  const searchResults = query ? lookupItems(session, query).slice(0, 15) : [];
  const recent = activeCounts(events).slice(-5).reverse();
  const select = async (item: CatalogItem, scanned = false) => {
    setChosen(item); setUnknown(''); setCreating(false); setQuery('');
    if (scanned && (mode === 'continuous' || mode === 'individual')) {
      try { await recordCount(session.id, item, { qty: 1, locationId: session.locationIds[0] ?? '', condition: '', notes: '', fieldDescription: '', custodian: '', unit: item.unit, by: session.owner, source: 'scan', recountOf: '', discovered: false, needsReview: false }); setMsg(`${item.name} · +1`); setChosen(null); } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
    }
  };
  const handle = async (code: string) => {
    const exact = session.catalog.filter(i => i.code === code || i.assetNumber === code || i.barcodes.includes(code));
    if (exact.length === 1 && exact[0]) await select(exact[0], true);
    else if (exact.length > 1) { setQuery(code); setMsg(l('باركود مشترك؛ اختر السجل الصحيح', 'Shared barcode; select the correct record')); }
    else { setChosen(null); setUnknown(code); setMsg(''); }
  };
  useEffect(() => { handler.current = handle; });
  const stop = () => { cleanup.current?.(); cleanup.current = null; last.current = ''; setRunning(false); };
  useEffect(() => () => { cleanup.current?.(); }, []);
  const start = async () => {
    stop(); setMsg('');
    try {
      const BD = (window as unknown as { BarcodeDetector?: new (options?: object) => BarcodeReader }).BarcodeDetector;
      if (!video.current) return;
      if (BD) {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        const v = video.current; v.srcObject = stream; await v.play(); let active = true;
        cleanup.current = () => { active = false; stream.getTracks().forEach(t => t.stop()); v.srcObject = null; };
        const detector = new BD(); let absent = 0;
        const loop = async () => { if (!active) return; try { const codes = await detector.detect(v); const value = codes[0]?.rawValue; if (!value) { absent++; if (absent >= 3) last.current = ''; } else { absent = 0; if (value !== last.current) { last.current = value; await handler.current(value); } } } catch { /* Ignore undecodable frames. */ } if (active) setTimeout(() => void loop(), 250); };
        void loop();
      } else {
        const { BrowserMultiFormatReader } = await import('@zxing/browser'); const reader = new BrowserMultiFormatReader();
        const controls = await reader.decodeFromConstraints({ video: { facingMode: 'environment' } }, video.current, (result) => {
          const value = result?.getText(); if (!value) { last.current = ''; return; } if (value === last.current) return; last.current = value; void handler.current(value);
        }); cleanup.current = () => controls.stop();
      }
      setRunning(true);
    } catch { stop(); setMsg(l('تعذر فتح الكاميرا؛ تحقق من الإذن أو استخدم الإدخال اليدوي', 'Camera unavailable; check permission or use manual entry')); }
  };
  const image = async (f: File) => {
    const url = URL.createObjectURL(f);
    try { const { BrowserMultiFormatReader } = await import('@zxing/browser'); const reader = new BrowserMultiFormatReader(); const result = await reader.decodeFromImageUrl(url); await handle(result.getText()); }
    catch { setMsg(l('لم يُقرأ باركود من الصورة', 'No readable barcode in image')); } finally { URL.revokeObjectURL(url); }
  };
  const link = async () => {
    if (!chosen || !unknown || !window.confirm(l('تأكيد ربط الباركود بالسجل؟', 'Confirm barcode link?'))) return;
    const copy = { ...chosen, barcodes: [...new Set([...chosen.barcodes, unknown])] };
    const catalog = session.catalog.map(i => i.id === copy.id ? copy : i);
    await fieldDb.sessions.update(session.id, { catalog }); setUnknown(''); setChosen(copy);
  };
  return <section className="grid gap-3">
    <select aria-label={l('وضع المسح', 'Scan mode')} className="field" value={mode} onChange={e => setMode(e.target.value as CountMode)}>{[['quantity', l('إدخال الكمية', 'Quantity entry')], ['continuous', l('عد مستمر · +1', 'Continuous count · +1')], ['individual', l('أصل فردي', 'Individual asset')], ['search', l('بحث فقط', 'Search only')]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
    <div className="relative aspect-video overflow-hidden rounded-md bg-muted"><video className="size-full object-cover" ref={video} playsInline muted /><div className="pointer-events-none absolute inset-[20%] border border-foreground/50" /></div>
    <div className="flex gap-2"><Button className="flex-1" variant={running ? 'outline' : 'default'} onClick={() => running ? stop() : void start()}>{running ? <Square /> : <Camera />}{running ? l('إيقاف', 'Stop') : l('الكاميرا', 'Camera')}</Button><label title={l('قراءة صورة', 'Read image')} className="btn cursor-pointer px-3"><ImagePlus className="size-4" /><input className="sr-only" type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; if (f) void image(f); e.target.value = ''; }} /></label><Button size="icon" variant="outline" title={l('تأكيد مسحة جديدة', 'Confirm new scan')} onClick={() => { const value = last.current; if (value) void handle(value); }}><Check /></Button></div>
    <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (query.trim()) { void handle(query.trim()); setQuery(''); } }}><input aria-label={l('البحث أو الباركود', 'Search or barcode')} className="field" placeholder={l('باركود، بيان، كود، تسلسل…', 'Barcode, description, code, serial…')} value={query} onChange={e => setQuery(e.target.value)} /><Button type="submit" variant="outline">↵</Button></form>
    {searchResults.length > 0 && <div role="listbox" className="max-h-52 overflow-y-auto divide-y border">{searchResults.map(i => <Button role="option" variant="ghost" key={i.id} className="h-auto w-full justify-start whitespace-normal py-3 text-start" onClick={() => { if (unknown) { setChosen(i); setQuery(''); } else void select(i); }}>{i.name} · {i.code || i.assetNumber || i.serial}</Button>)}</div>}
    {msg && <p role="status" className="border-s-2 ps-3 text-sm">{msg}</p>}
    {unknown && <div className="grid gap-2 border-y py-3"><b className="text-sm">{l('باركود غير معروف', 'Unknown barcode')}: {unknown}</b><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setCreating(true)}>{l('سجل مكتشف', 'Discovered record')}</Button>{chosen && <Button variant="outline" onClick={() => void link()}>{l('ربط بالسجل المختار', 'Link selected record')}</Button>}<Button variant="ghost" onClick={() => { setUnknown(''); setCreating(false); }}><X />{l('تجاهل', 'Ignore')}</Button></div></div>}
    {creating && <CatalogForm companyId={session.companyId} barcode={unknown} onSaved={item => { setChosen(item); setCreating(false); setUnknown(''); }} onCancel={() => setCreating(false)} />}
    {chosen && mode !== 'search' && !creating && <FieldCountEditor key={chosen.id} session={session} item={chosen} source="scan" onSaved={() => { setMsg(`${chosen.name} · ${l('تم التسجيل', 'Recorded')}`); setChosen(null); }} />}
    {chosen && mode === 'search' && <div className="border-y py-4"><b>{chosen.name}</b><p className="label-xs">{[chosen.code, chosen.assetNumber, chosen.serial, chosen.category, chosen.unit].filter(Boolean).join(' · ')}</p></div>}
    {!chosen && !creating && recent.length > 0 && <div className="grid gap-1"><span className="label-xs">{l('آخر السجلات', 'Recent records')}</span>{recent.map(c => <Button key={c.id} variant="ghost" className="justify-start whitespace-normal text-start" onClick={() => void select(c.item)}>{c.item.name}</Button>)}</div>}
  </section>;
}
