import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, X } from 'lucide-react';
import { usePrefs } from '@/lib/prefs';
import { MAX_PHOTOS_PER_COUNT, preparePhoto, prepareFrame } from '@/lib/field/photos';
import type { StoredPhoto } from '@/lib/field/model';
import { Button } from './ui/button';
export function BlobPhoto({ blob, label }: { blob: Blob; label: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => { const u = URL.createObjectURL(blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [blob]);
  return url ? <a href={url} target="_blank" rel="noreferrer"><img className="aspect-square w-full rounded border object-cover" src={url} alt={label} loading="lazy" decoding="async" width={480} height={480} /></a> : null;
}
export function PhotoEvidence({ photos, onChange, previous, disabled, onBusy }: { photos: Blob[]; onChange: (p: Blob[]) => void; previous: StoredPhoto[]; disabled: boolean; onBusy: (v: boolean) => void }) {
  const { lang } = usePrefs(); const l = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const [error,setError]=useState(''),[processing,setProcessing]=useState(false);
  const [camera,setCamera]=useState<'off'|'starting'|'ready'>('off');
  const [supported,setSupported]=useState(false);
  const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null);
  const generation=useRef(0),working=useRef(false),capturing=useRef(false),mounted=useRef(false);
  const callbacks=useRef({onChange,onBusy,photos,disabled,previous});
  callbacks.current={onChange,onBusy,photos,disabled,previous};
  const release=()=>{stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;if(video.current)video.current.srcObject=null;};
  const cancel=()=>{generation.current++;working.current=false;capturing.current=false;release();if(mounted.current){setCamera('off');setProcessing(false);callbacks.current.onBusy(false);}};
  useEffect(()=>{
    mounted.current=true;setSupported(!!navigator.mediaDevices?.getUserMedia);
    const background=()=>{if(stream.current||working.current)cancel();};
    const visibility=()=>{if(document.hidden)background();};
    window.addEventListener('jard-background',background);document.addEventListener('visibilitychange',visibility);
    return()=>{mounted.current=false;generation.current++;working.current=false;capturing.current=false;release();window.removeEventListener('jard-background',background);document.removeEventListener('visibilitychange',visibility);callbacks.current.onBusy(false);};
  },[]);
  useEffect(()=>{if(disabled)cancel();},[disabled]);
  const full=photos.length>=MAX_PHOTOS_PER_COUNT;
  function begin(){if(working.current||callbacks.current.disabled)return null;working.current=true;callbacks.current.onBusy(true);setError('');return ++generation.current;}
  const current=(ticket:number)=>mounted.current&&ticket===generation.current&&!callbacks.current.disabled;
  function finish(ticket:number){if(current(ticket)){working.current=false;capturing.current=false;release();setCamera('off');setProcessing(false);callbacks.current.onBusy(false);}}
  function append(blobs:Blob[],ticket:number){if(!current(ticket))return;const latest=callbacks.current;if(latest.photos.length+blobs.length>MAX_PHOTOS_PER_COUNT)throw Error(l('الحد الأقصى 5 صور لكل عملية عد','Maximum five photos per count'));latest.onChange([...latest.photos,...blobs]);}
  async function add(files:File[]){
    if(!files.length||full)return;const ticket=begin();if(ticket===null)return;setProcessing(true);
    try{if(photos.length+files.length>MAX_PHOTOS_PER_COUNT)throw Error(l('الحد الأقصى 5 صور لكل عملية عد','Maximum five photos per count'));append(await Promise.all(files.map(preparePhoto)),ticket);}
    catch(e){if(current(ticket))setError(String(e));}finally{finish(ticket);}
  }
  async function startCamera(){
    if(full)return;const ticket=begin();if(ticket===null)return;setCamera('starting');
    try{
      const acquired=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1600},height:{ideal:1200}},audio:false});
      if(!current(ticket)){acquired.getTracks().forEach(t=>t.stop());return;}
      const v=video.current;if(!v){acquired.getTracks().forEach(t=>t.stop());throw Error('Preview unavailable');}
      stream.current=acquired;v.srcObject=acquired;await v.play();
      if(current(ticket))setCamera('ready');
    }catch{if(current(ticket)){setError(l('تعذر فتح الكاميرا؛ تحقق من الإذن أو اختر صورة محفوظة','Camera unavailable; check permission or choose a saved photo'));finish(ticket);}}
  }
  async function capture(){
    if(camera!=='ready'||!working.current||!video.current||processing||capturing.current)return;
    capturing.current=true;const ticket=generation.current,v=video.current;setProcessing(true);
    try{const blob=await prepareFrame(v,v.videoWidth,v.videoHeight);append([blob],ticket);}
    catch(e){if(current(ticket))setError(String(e));}finally{finish(ticket);}
  }
  return <section className="grid gap-2 border-t pt-3">
    <h4 className="text-sm font-medium">{l('الصور والأدلة', 'Photo evidence')}</h4>
    {previous.length > 0 && <><p className="label-xs">{l('صور العد السابق (محفوظة)', 'Previous count photos (retained)')}</p><div className="grid grid-cols-3 gap-2">{previous.map(p => <BlobPhoto key={p.id} blob={p.blob} label={l('دليل مصور','Photo evidence')} />)}</div></>}
    {!disabled && <><div className="flex flex-wrap gap-2">
      {supported?<Button type="button" variant="outline" disabled={processing||camera!=='off'||full} onClick={()=>void startCamera()}><Camera/>{l('فتح كاميرا الأدلة','Open evidence camera')}</Button>:<label className="btn cursor-pointer border px-3 py-2"><Camera className="size-4"/>{l('التقاط صورة','Take photo')}<input aria-label={l('التقاط صورة','Take photo')} className="sr-only" type="file" accept="image/*" capture="environment" disabled={processing||full} onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value='';void add(files);}}/></label>}
      <label className="btn cursor-pointer border px-3 py-2"><ImagePlus className="size-4" />{l('اختيار صور','Choose photos')}<input aria-label={l('اختيار صور','Choose photos')} className="sr-only" type="file" accept="image/*" multiple disabled={processing || camera!=='off' || full} onChange={e => { const f = Array.from(e.target.files ?? []); e.target.value = ''; void add(f); }} /></label>
    </div>
    <div className={camera==='off'?'hidden':'grid gap-2 rounded border p-2'}>
      <video ref={video} playsInline muted aria-label={l('معاينة كاميرا الأدلة','Evidence camera preview')} className="aspect-video w-full rounded bg-muted object-contain"/>
      <div className="flex flex-wrap gap-2"><Button type="button" disabled={camera!=='ready'||processing} onClick={()=>void capture()}><Camera/>{l('التقاط الدليل','Capture evidence')}</Button><Button type="button" variant="outline" onClick={cancel}><X/>{l('إغلاق الكاميرا','Close camera')}</Button></div>
      {camera==='starting'&&<p role="status" className="text-xs">{l('جارٍ تجهيز الكاميرا…','Preparing camera…')}</p>}
    </div><p className="label-xs num">{photos.length}/{MAX_PHOTOS_PER_COUNT} · {l('تُحفظ الصور مع تسجيل العد','Photos are saved with the count')}</p>
    <div className="grid grid-cols-3 gap-2">{photos.map((p,i) => <div key={i} className="relative"><BlobPhoto blob={p} label={l('صورة جديدة','New photo')} /><Button type="button" size="icon" variant="secondary" className="absolute end-1 top-1 size-7" disabled={processing||camera!=='off'} aria-label={l('إزالة الصورة','Remove photo')} onClick={() => onChange(photos.filter((_,j) => i !== j))}><X /></Button></div>)}</div></>}
    {processing && <p role="status" className="text-xs">{l('معالجة الصور…','Processing photos…')}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>;
}
