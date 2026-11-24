import { useEffect, useState } from 'react';
import { Camera, ImagePlus, X } from 'lucide-react';
import { usePrefs } from '@/lib/prefs';
import { MAX_PHOTOS_PER_COUNT, preparePhoto } from '@/lib/field/photos';
import type { StoredPhoto } from '@/lib/field/model';
import { Button } from './ui/button';
export function BlobPhoto({ blob, label }: { blob: Blob; label: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => { const u = URL.createObjectURL(blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [blob]);
  return url ? <a href={url} target="_blank" rel="noreferrer"><img className="aspect-square w-full rounded border object-cover" src={url} alt={label} /></a> : null;
}
export function PhotoEvidence({ photos, onChange, previous, disabled, onBusy }: { photos: Blob[]; onChange: (p: Blob[]) => void; previous: StoredPhoto[]; disabled: boolean; onBusy: (v: boolean) => void }) {
  const { lang } = usePrefs(); const l = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const [error,setError] = useState(''); const [processing,setProcessing] = useState(false);
  async function add(files: File[]) {
    if (!files.length || disabled || processing) return;
    setProcessing(true); onBusy(true); setError('');
    try {
      if (photos.length + files.length > MAX_PHOTOS_PER_COUNT) throw new Error(l('الحد الأقصى 5 صور لكل عملية عد', 'Maximum five photos per count'));
      onChange([...photos, ...await Promise.all(files.map(preparePhoto))]);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setProcessing(false); onBusy(false); }
  }
  return <section className="grid gap-2 border-t pt-3">
    <h4 className="text-sm font-medium">{l('الصور والأدلة', 'Photo evidence')}</h4>
    {previous.length > 0 && <><p className="label-xs">{l('صور العد السابق (محفوظة)', 'Previous count photos (retained)')}</p><div className="grid grid-cols-3 gap-2">{previous.map(p => <BlobPhoto key={p.id} blob={p.blob} label={l('دليل مصور','Photo evidence')} />)}</div></>}
    {!disabled && <><div className="flex flex-wrap gap-2">
      <label className="btn cursor-pointer border px-3 py-2"><Camera className="size-4" />{l('التقاط صورة','Take photo')}<input aria-label={l('التقاط صورة','Take photo')} className="sr-only" type="file" accept="image/*" capture="environment" disabled={processing || photos.length >= MAX_PHOTOS_PER_COUNT} onChange={e => { const f = Array.from(e.target.files ?? []); e.target.value = ''; void add(f); }} /></label>
      <label className="btn cursor-pointer border px-3 py-2"><ImagePlus className="size-4" />{l('اختيار صور','Choose photos')}<input aria-label={l('اختيار صور','Choose photos')} className="sr-only" type="file" accept="image/*" multiple disabled={processing || photos.length >= MAX_PHOTOS_PER_COUNT} onChange={e => { const f = Array.from(e.target.files ?? []); e.target.value = ''; void add(f); }} /></label>
    </div><p className="label-xs num">{photos.length}/{MAX_PHOTOS_PER_COUNT} · {l('تُحفظ الصور مع تسجيل العد','Photos are saved with the count')}</p>
    <div className="grid grid-cols-3 gap-2">{photos.map((p,i) => <div key={i} className="relative"><BlobPhoto blob={p} label={l('صورة جديدة','New photo')} /><Button type="button" size="icon" variant="secondary" className="absolute end-1 top-1 size-7" disabled={processing} aria-label={l('إزالة الصورة','Remove photo')} onClick={() => onChange(photos.filter((_,j) => i !== j))}><X /></Button></div>)}</div></>}
    {processing && <p role="status" className="text-xs">{l('معالجة الصور…','Processing photos…')}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>;
}
