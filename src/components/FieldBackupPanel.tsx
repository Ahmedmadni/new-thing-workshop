import {useState} from 'react';
import {Download,Upload,ShieldCheck} from 'lucide-react';
import {usePrefs} from '@/lib/prefs';
import {createFieldBackup,parseFieldBackup,restoreFieldBackup,backupSummary,type FieldBackup} from '@/lib/field/backup';
import {readBackupFile} from '@/lib/backup-envelope';
import {download} from '@/lib/field/spreadsheet';
import {Button} from './ui/button';
export function FieldBackupPanel(){
 const {lang}=usePrefs();const l=(ar:string,en:string)=>lang==='ar'?ar:en;
 const [busy,setBusy]=useState(false);const [pending,setPending]=useState<FieldBackup|null>(null);const [error,setError]=useState('');const [message,setMessage]=useState('');
 const [replace,setReplace]=useState(false);
 const run=async(fn:()=>Promise<void>)=>{setBusy(true);setError('');setMessage('');try{await fn();}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 const save=async()=>{await download(await createFieldBackup(),'jard-field-'+new Date().toISOString().slice(0,10)+'.jardbackup','application/json');};
 return <section className="panel grid max-w-2xl gap-4 p-5">
  <div className="flex items-center gap-2"><ShieldCheck/><h2 className="font-semibold">{l('النسخ الاحتياطي الميداني','Field backup & restore')}</h2></div>
  <p className="text-sm text-muted-foreground">{l('يشمل الشركات والمواقع والدليل والجلسات والعد والصور والتسجيلات الصوتية والسجلات. الملف غير مشفر ولا يتضمن الخزنة المحاسبية؛ احفظه في مكان آمن خارج الجهاز.','Includes companies, locations, catalog, sessions, counts, photos, audio and logs. Not encrypted and excludes the accounting vault; keep it somewhere safe outside this device.')}</p>
  <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={()=>void run(async()=>{await save();setMessage(l('تم تجهيز تنزيل النسخة؛ تحقق من حفظها','Backup download prepared; verify it was saved'));})}><Download/>{l('تنزيل نسخة','Download backup')}</Button>
   {/* Let the real file input receive the entire touch; label-to-hidden-input forwarding is unreliable in Android WebView. */}
   <label className="btn relative cursor-pointer border px-3 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 has-disabled:cursor-not-allowed has-disabled:opacity-45"><Upload className="size-4" aria-hidden="true"/>{l('اختيار نسخة للاستعادة','Choose backup')}<input className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed" type="file" accept=".jardbackup,application/json" disabled={busy} aria-label={l('اختيار نسخة للاستعادة','Choose backup')} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void run(async()=>{setPending(null);setReplace(false);setPending(await parseFieldBackup(await readBackupFile(f)));});}}/></label></div>
  {pending&&<div className="grid gap-3 border-t pt-3"><h3 className="font-medium">{l('معاينة النسخة بعد التحقق','Validated backup preview')}</h3><dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">{Object.entries(backupSummary(pending)).map(([k,n],i)=><div key={k} className="border p-2"><dt className="label-xs">{[l('الشركات','Companies'),l('المواقع','Locations'),l('الدليل','Catalog'),l('الجلسات','Sessions'),l('عمليات العد','Counts'),l('الصور','Photos'),l('الصوت','Audio')][i]}</dt><dd className="num text-lg">{n}</dd></div>)}</dl>
   <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={replace} disabled={busy} onChange={e=>setReplace(e.target.checked)}/>{l('استبدال كل البيانات الميدانية (بدلا من الدمج الآمن)','Replace all field data (instead of safe merge)')}</label>
   <p className="text-xs text-muted-foreground">{replace?l('سيتم تجهيز تنزيل نسخة من بياناتك الحالية أولا. تأكد من حفظها؛ الاستبدال يحذف البيانات الميدانية الحالية فقط.','A download of current data will be prepared first. Verify it is saved; replacement removes current field data only.'):l('الدمج يضيف السجلات الجديدة فقط؛ إذا تعارض أي معرف تتوقف العملية دون تغيير البيانات.','Merge adds only new records; any identifier conflict rolls back the entire operation.')}</p>
   <div className="flex gap-2"><Button disabled={busy} variant={replace?'destructive':'default'} onClick={()=>void run(async()=>{if(replace){await save();if(!window.confirm(l('هل حفظت النسخة الحالية وتؤكد استبدال البيانات؟','Have you saved the current backup and confirmed replacement?')))return;}await restoreFieldBackup(pending,replace?'replace':'merge');setPending(null);setMessage(l('تمت الاستعادة بنجاح','Restore completed'));})}>{l('استعادة','Restore')}</Button><Button variant="outline" disabled={busy} onClick={()=>setPending(null)}>{l('إلغاء','Cancel')}</Button></div></div>}
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}{message&&<p role="status" className="text-sm">{message}</p>}
 </section>;
}
