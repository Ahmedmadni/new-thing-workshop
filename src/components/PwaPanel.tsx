import {isAndroidBuild} from '@/lib/native-platform';
import {useState} from 'react';
import {Download,WifiOff,RefreshCw,HardDrive} from 'lucide-react';
import {usePrefs} from '@/lib/prefs';
import {usePwa} from '@/lib/pwa';
import {Button} from './ui/button';
export function PwaPanel(){
 const {lang}=usePrefs(),p=usePwa();const l=(ar:string,en:string)=>lang==='ar'?ar:en;
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const run=async(fn:()=>Promise<void>)=>{setBusy(true);setMessage('');try{await fn();}catch(e){setMessage(String(e));}finally{setBusy(false);}};
 if(isAndroidBuild)return <section className="grid gap-2 rounded-xl border bg-card p-5"><h2 className="font-semibold">{l('نسخة Android المحلية','Local Android edition')}</h2><p className="text-sm">{l('ملفات التطبيق مدمجة في APK؛ لا يلزم الإنترنت أو تثبيت PWA. احفظ نسخة احتياطية قبل إزالة التطبيق.','App files are bundled in the APK; no internet or PWA installation required. Back up before uninstalling.')}</p></section>;
 return <section className="grid gap-3 rounded-xl border bg-card p-5">
 <h2 className="flex items-center gap-2 font-semibold"><HardDrive className="size-5"/>{l('تثبيت التطبيق والعمل دون اتصال','Install & offline mode')}</h2>
 <p className="text-sm">{p.online?l('متصل بالشبكة','Network connected'):l('غير متصل بالشبكة','Network offline')}</p>
 <p role="status" className="text-sm">{p.status==='ready'?l('ملفات الإصدار مخزنة محليًا','Release files cached'):p.status==='checking'?l('جارٍ تجهيز ملفات التطبيق','Preparing application files'):p.status==='incomplete'?l('لم يكتمل التخزين؛ افتح التطبيق متصلًا وأعد التحقق','Caching incomplete; open online and check again'):l('التثبيت غير متاح في هذه البيئة','Install unavailable in this environment')}{p.version&&<span className="block text-xs num">{p.version}</span>}</p>
 {p.waiting&&<p className="border-s-2 ps-3 text-sm">{l('إصدار جديد جاهز. احفظ عملك وأغلق كل نوافذ جرد ثم افتحه مجددًا لتطبيقه.','Update ready. Save your work, close all JARD windows, then reopen to apply it.')}</p>}
 <div className="flex flex-wrap gap-2">{p.canInstall&&<Button disabled={busy} onClick={()=>void run(p.install)}><Download/>{l('تثبيت جرد','Install JARD')}</Button>}{p.status!=='unavailable'&&<Button variant="outline" disabled={busy} onClick={()=>void run(p.check)}><RefreshCw/>{l('التحقق من التحديثات','Check updates')}</Button>}<Button variant="outline" disabled={busy} onClick={()=>void run(async()=>{const ok=await navigator.storage?.persist?.();setMessage(ok?l('تم منح التخزين الدائم','Persistent storage granted'):l('لم يمنح المتصفح التخزين الدائم','Browser did not grant persistence'));})}>{l('طلب حماية التخزين المحلي','Request persistent storage')}</Button></div>
 <p className="text-xs text-muted-foreground">{p.installed?l('التطبيق يعمل في وضع مستقل.','Running in standalone mode.'):l('إن لم يظهر زر التثبيت، استخدم قائمة المتصفح: تثبيت التطبيق أو إضافة إلى الشاشة الرئيسية.','If no install button appears, use the browser menu: Install app or Add to Home Screen.')}</p>
 <p className="text-xs text-muted-foreground">{l('افتح التطبيق متصلًا أولًا حتى يكتمل التخزين. عند فتح رابط فرعي دون شبكة قد تعود إلى الرئيسية. التعرف الصوتي قد يحتاج اتصالًا. امسح بيانات الموقع فقط بعد حفظ نسخة احتياطية.','Open online first until caching completes. Offline deep links may return to Home. Speech recognition may require connectivity. Back up before clearing site data.')}</p>
 {message&&<p role="status" className="text-sm">{message}</p>}
 </section>;
}
export function OfflineNotice(){const {online,status}=usePwa();const {lang}=usePrefs();return online?null:<div role="status" className="flex items-center gap-2 border-b px-4 py-2 text-xs"><WifiOff className="size-4 shrink-0"/>{lang==='ar'?(status==='ready'?'دون اتصال — ملفات التطبيق مخزنة':'دون اتصال — قد لا تتوفر بعض الصفحات'):(status==='ready'?'Offline — app files cached':'Offline — some pages may be unavailable')}</div>;}
