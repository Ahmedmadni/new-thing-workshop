import {useEffect,useMemo,useRef,useState} from 'react';
import {Mic,Square,Trash2} from 'lucide-react';
import {Button} from './ui/button';
import {usePrefs} from '@/lib/prefs';
import {audioMime,checkAudio,MAX_AUDIO_BYTES,MAX_AUDIO_PER_COUNT,MAX_AUDIO_SECONDS} from '@/lib/field/audio';
import {decodePhoto} from '@/lib/field/photos';
import type {FieldAudio,StoredAudio} from '@/lib/field/model';
export function AudioPlayer({blob,label}:{blob:Blob;label:string}){
 const [url,setUrl]=useState('');useEffect(()=>{const u=URL.createObjectURL(blob);setUrl(u);return()=>URL.revokeObjectURL(u);},[blob]);
 return url?<audio controls preload="none" className="w-full" aria-label={label} src={url}/>:null;
}
export function ImportedAudioPlayer({audio,label}:{audio:FieldAudio;label:string}){const blob=useMemo(()=>new Blob([decodePhoto(audio.data).buffer as ArrayBuffer],{type:audio.mime}),[audio.data,audio.mime]);return <AudioPlayer blob={blob} label={label}/>;}
export function AudioEvidence({audio,onChange,previous,disabled,onBusy}:{audio:Blob[];onChange:(v:Blob[])=>void;previous:StoredAudio[];disabled:boolean;onBusy:(v:boolean)=>void}){
 const {lang}=usePrefs();const l=(ar:string,en:string)=>lang==='ar'?ar:en;
 const [active,setActive]=useState(false),[error,setError]=useState(''),[supported,setSupported]=useState(false);
 const token=useRef(0),rec=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null),timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),pending=useRef(false);
 const cleanup=()=>{token.current++;if(timer.current)clearTimeout(timer.current);if(rec.current&&rec.current.state!=='inactive')rec.current.stop();stream.current?.getTracks().forEach(t=>t.stop());rec.current=null;stream.current=null;pending.current=false;};
 useEffect(()=>{
  setSupported(typeof MediaRecorder!=='undefined'&&!!navigator.mediaDevices?.getUserMedia);
  const background=()=>{if(rec.current?.state==='recording'){rec.current.stop();}else if(pending.current&&!rec.current){cleanup();setActive(false);onBusy(false);}};
  const visibility=()=>{if(document.hidden)background();};
  window.addEventListener('jard-background',background);document.addEventListener('visibilitychange',visibility);
  return()=>{window.removeEventListener('jard-background',background);document.removeEventListener('visibilitychange',visibility);cleanup();};
 },[]);
 useEffect(()=>{if(disabled){cleanup();setActive(false);onBusy(false);}},[disabled]);
 async function start(){if(pending.current||disabled||audio.length>=MAX_AUDIO_PER_COUNT)return;pending.current=true;const id=++token.current;setActive(true);onBusy(true);setError('');
 try{
  const acquired=await navigator.mediaDevices.getUserMedia({audio:true,video:false});if(id!==token.current){acquired.getTracks().forEach(t=>t.stop());return;}stream.current=acquired;
  const mime=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(v=>MediaRecorder.isTypeSupported(v));const recorder=mime?new MediaRecorder(acquired,{mimeType:mime}):new MediaRecorder(acquired);rec.current=recorder;
  const chunks:Blob[]=[];let size=0;let exceeded=false;
  recorder.ondataavailable=e=>{if(id!==token.current)return;size+=e.data.size;if(size>MAX_AUDIO_BYTES){exceeded=true;if(recorder.state!=='inactive')recorder.stop();}else if(e.data.size)chunks.push(e.data);};
  recorder.onerror=()=>{if(id===token.current){cleanup();setError(l('تعذر التسجيل','Recording failed'));setActive(false);onBusy(false);}};
  recorder.onstop=async()=>{if(id!==token.current)return;acquired.getTracks().forEach(t=>t.stop());if(timer.current)clearTimeout(timer.current);
   try{const type=audioMime(recorder.mimeType||chunks[0]?.type||'');if(exceeded||!type)throw Error(l('تجاوز الحجم أو صيغة غير مدعومة','Size exceeded or unsupported format'));const blob=new Blob(chunks,{type});await checkAudio(blob);if(id===token.current)onChange([...audio,blob]);}
   catch(e){if(id===token.current)setError(String(e));}finally{if(id===token.current){cleanup();setActive(false);onBusy(false);}}};
  recorder.start(500);timer.current=setTimeout(()=>{if(recorder.state!=='inactive')recorder.stop();},MAX_AUDIO_SECONDS*1000);
 }catch(e){if(id===token.current){cleanup();setError(l('تعذر فتح المايك','Microphone unavailable')+': '+String(e));setActive(false);onBusy(false);}}}
 return <section className="grid gap-2 border-t pt-3"><h4 className="text-sm font-medium">{l('الملاحظات الصوتية الأصلية','Original voice notes')}</h4>
 <p className="text-xs text-muted-foreground">{l('تسجيل محلي دون خدمة إملاء، يُحفظ عند حفظ العد ويُنقل مع الحزمة. 60 ثانية لكل مقطع.','Local recording, saved with count and transferred in package. 60 seconds per clip.')}</p>
 {previous.map(a=><AudioPlayer key={a.id} blob={a.blob} label={l('تسجيل سابق','Previous recording')}/>)}
 {audio.map((blob,i)=><div key={i} className="flex gap-2"><AudioPlayer blob={blob} label={l('تسجيل جديد','New recording')}/><Button type="button" variant="ghost" size="icon" disabled={active||disabled} aria-label={l('حذف التسجيل','Remove recording')} onClick={()=>onChange(audio.filter((_,j)=>i!==j))}><Trash2/></Button></div>)}
 {!disabled&&(supported?<Button type="button" variant="outline" disabled={!active&&audio.length>=MAX_AUDIO_PER_COUNT} onClick={()=>{if(active){if(rec.current?.state==='recording')rec.current.stop();else if(!rec.current){cleanup();setActive(false);onBusy(false);}}else void start();}}>{active?<Square/>:<Mic/>}{active?l('إيقاف التسجيل','Stop recording'):l('تسجيل ملاحظة','Record note')}</Button>:<p className="text-xs">{l('التسجيل غير مدعوم على هذا الجهاز','Recording unavailable on this device')}</p>)}
 {active&&<p role="status" className="text-sm">{l('جارٍ التسجيل أو تجهيز المايك','Recording or preparing microphone')}</p>}{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}</section>;
}
