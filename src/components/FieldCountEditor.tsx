import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { fieldDb } from '@/lib/field/db';
import { recordCount } from '@/lib/field/services';
import type { CatalogItem, FieldSession, FieldCount } from '@/lib/field/model';
import { usePrefs } from '@/lib/prefs';
import { Button } from './ui/button';
import {AudioEvidence} from './AudioEvidence';
import { PhotoEvidence } from './PhotoEvidence';
import { VoiceInput } from './VoiceInput';
import { parseSpokenQuantity } from '@/lib/field/voice';
export function FieldCountEditor({ session, item, previous, source = 'manual', onSaved }: { session: FieldSession; item: CatalogItem; previous?: FieldCount; source?: FieldCount['source']; onSaved: () => void }) {
  const { lang } = usePrefs(); const l = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const [qty, setQty] = useState(previous ? String(previous.qty) : item.kind === 'asset' ? '1' : '');
  const [locationId, setLocation] = useState(previous?.locationId ?? session.locationIds[0] ?? ''); const [condition, setCondition] = useState(previous?.condition ?? '');
  const [notes, setNotes] = useState(previous?.notes ?? ''); const [description, setDescription] = useState(previous?.fieldDescription ?? ''); const [custodian, setCustodian] = useState(previous?.custodian ?? '');
  const [by, setBy] = useState(session.owner); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [voiceTarget,setVoiceTarget] = useState('notes');
  const [photos, setPhotos] = useState<Blob[]>([]); const [photoBusy, setPhotoBusy] = useState(false);
  const [audio,setAudio]=useState<Blob[]>([]);const [audioBusy,setAudioBusy]=useState(false);
  const previousAudio=useLiveQuery(()=>previous?fieldDb.audio.where('countId').equals(previous.id).toArray():[],[previous?.id])??[];
  const previousPhotos = useLiveQuery(() => previous ? fieldDb.evidence.where('countId').equals(previous.id).toArray() : [], [previous?.id]) ?? [];
  const locations = useLiveQuery(() => fieldDb.locations.where('companyId').equals(session.companyId).toArray(), [session.companyId]) ?? [];
  const save = async () => { if (!qty.trim() || busy || photoBusy || audioBusy) return; setBusy(true); try { await recordCount(session.id, item, { qty: Number(qty), locationId, condition, notes, fieldDescription: description, custodian, unit: item.unit, by, source, recountOf: previous?.id ?? '', discovered: !session.catalog.some(i => i.id === item.id), needsReview: false }, photos,audio); onSaved(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); } };
  return <form className="grid gap-3" onSubmit={e => { e.preventDefault(); void save(); }}>
    <div><h3 className="font-semibold">{item.name}</h3><div className="label-xs num mt-1">{[item.code, item.assetNumber, item.category, item.unit, item.serial].filter(Boolean).join(' · ')}</div></div>
    <label className="grid gap-1"><span className="label-xs">{l('الكمية الفعلية', 'Physical quantity')} *</span><input autoFocus required className="field num" type="number" min={0} step={item.kind === 'asset' ? 1 : 'any'} max={item.kind === 'asset' ? 1 : undefined} value={qty} onChange={e => setQty(e.target.value)} /></label>
    <label className="grid gap-1"><span className="label-xs">{l('الموقع الفعلي', 'Actual location')}</span><select className="field" value={locationId} onChange={e => setLocation(e.target.value)}><option value="">—</option>{locations.filter(v => !session.locationIds.length || session.locationIds.includes(v.id)).map(v => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
    <label className="grid gap-1"><span className="label-xs">{l('الحالة الفنية', 'Condition')}</span><select className="field" value={condition} onChange={e => setCondition(e.target.value)}><option value="">—</option>{[[ 'good', l('سليم', 'Good') ], [ 'damaged', l('تالف', 'Damaged') ], [ 'maintenance', l('يحتاج صيانة', 'Maintenance') ]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    {[[l('الوصف الميداني', 'Field description'), description, setDescription], [l('الملاحظات', 'Notes'), notes, setNotes], [l('العهدة الفعلية', 'Actual custodian'), custodian, setCustodian], [l('القائم بالجرد', 'Counted by'), by, setBy]].map(([label, value, setter]) => typeof label === 'string' && typeof value === 'string' && typeof setter === 'function' ? <label key={label} className="grid gap-1"><span className="label-xs">{label}</span><input className="field" value={value} onChange={e => setter(e.target.value)} /></label> : null)}
    <label className="grid gap-1"><span className="label-xs">{l('حقل الإملاء','Dictation field')}</span><select className="field" value={voiceTarget} onChange={e => setVoiceTarget(e.target.value)}><option value="notes">{l('الملاحظات','Notes')}</option><option value="description">{l('الوصف الميداني','Field description')}</option><option value="qty">{l('الكمية الفعلية','Physical quantity')}</option><option value="custodian">{l('العهدة','Custodian')}</option></select></label>
    <VoiceInput key={voiceTarget} disabled={busy || audioBusy || photoBusy || !['draft','active'].includes(session.status)} onApply={text => { if (voiceTarget === 'qty') { const value = parseSpokenQuantity(text); if (value === null) { setErr(l('اكتب الكمية بالأرقام بعد مراجعة الإملاء','Enter the reviewed quantity as digits')); return; } setQty(value); } else if (voiceTarget === 'description') setDescription(text); else if (voiceTarget === 'custodian') setCustodian(text); else setNotes(text); setErr(''); }} />
    <AudioEvidence audio={audio} onChange={setAudio} previous={previousAudio} disabled={busy||photoBusy||!['draft','active'].includes(session.status)} onBusy={setAudioBusy}/>
    <PhotoEvidence photos={photos} onChange={setPhotos} previous={previousPhotos} disabled={busy || audioBusy || !['draft','active'].includes(session.status)} onBusy={setPhotoBusy} />
    {err && <p role="alert" className="text-sm text-destructive">{err}</p>}<Button disabled={busy || photoBusy || audioBusy || !['draft', 'active'].includes(session.status)} type="submit">{previous ? l('حفظ إعادة الجرد', 'Save recount') : l('تسجيل الكمية', 'Record quantity')}</Button>
  </form>;
}
