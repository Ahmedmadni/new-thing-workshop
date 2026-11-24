import {useState} from 'react';
import {Download,LockKeyhole} from 'lucide-react';
import {usePrefs} from '@/lib/prefs';
import {createVaultBackup,restoreVaultBackup,recoveryVaultBackup} from '@/lib/accounting/vault';
import {readBackupFile} from '@/lib/backup-envelope';
import {download} from '@/lib/field/spreadsheet';
import {Button} from './ui/button';
export function VaultBackupPanel({unlocked,onRestored}:{unlocked:boolean;onRestored:()=>void}){
 const {lang}=usePrefs();const l=(ar:string,en:string)=>lang==='ar'?ar:en;
 const [recoveryPassword,setRecoveryPassword]=useState('');const [file,setFile]=useState<File|null>(null);const [password,setPassword]=useState('');const [current,setCurrent]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [message,setMessage]=useState('');
 const run=async(fn:()=>Promise<void>)=>{setBusy(true);setError('');setMessage('');try{await fn();}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 return <section className="my-4 grid max-w-xl gap-3 border-y py-4"><h2 className="flex items-center gap-2 font-medium"><LockKeyhole className="size-4"/>{l('نسخة الخزنة المحاسبية المشفرة','Encrypted accounting vault backup')}</h2>
 <p className="text-xs text-muted-foreground">{l('تظل البيانات مشفرة بكلمة مرور الخزنة الأصلية. نسخة مستقلة عن الجرد الميداني.','Data stays encrypted with the original vault password. Separate from the field backup.')}</p>
 {unlocked?<Button variant="outline" disabled={busy} onClick={()=>void run(async()=>{download(await createVaultBackup(),'jard-vault-'+new Date().toISOString().slice(0,10)+'.jardvault','application/json');setMessage(l('تحقق من حفظ الملف','Verify that the file was saved'));})}><Download/>{l('تنزيل نسخة مشفرة','Download encrypted backup')}</Button>:<>
 <label className="grid gap-1 text-sm">{l('اختيار نسخة الخزنة','Choose vault backup')}<input type="file" accept=".jardvault,application/json" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]??null);setPassword('');setCurrent('');}}/></label>
 {file&&<><label className="grid gap-1 text-sm">{l('كلمة مرور النسخة','Backup password')}<input className="field" type="password" autoComplete="off" value={password} onChange={e=>setPassword(e.target.value)}/></label><label className="grid gap-1 text-sm">{l('كلمة مرور الخزنة الحالية (إن وجدت)','Current vault password (if one exists)')}<input className="field" type="password" autoComplete="off" value={current} onChange={e=>setCurrent(e.target.value)}/></label>
 <p className="text-xs text-muted-foreground">{l('الاستعادة تستبدل الخزنة بالكامل بعد التحقق من كلمتي المرور. تبقى نسخة مشفرة محلية من الخزنة السابقة؛ نوصي بتنزيل نسخة خارجية قبل الاستبدال.','Restore replaces the vault after password verification. A local encrypted recovery copy of the old vault is retained; export an external backup first.')}</p>
 <Button disabled={busy||password.length<8} variant="outline" onClick={()=>void run(async()=>{if(!window.confirm(l('تأكيد استعادة الخزنة؟','Confirm vault restore?')))return;const n=await restoreVaultBackup(await readBackupFile(file),password,current||undefined);setFile(null);setPassword('');setCurrent('');onRestored();setMessage(l('تمت الاستعادة. افتح الخزنة بكلمة مرور النسخة. عدد العمليات: ','Restored. Unlock with the backup password. Sessions: ')+n);})}>{l('استعادة الخزنة','Restore vault')}</Button></>}</>}
 {!unlocked&&<details><summary className="cursor-pointer text-sm">{l('استرجاع نسخة الخزنة السابقة','Previous vault recovery copy')}</summary><div className="mt-2 grid gap-2"><input type="password" autoComplete="off" className="field" aria-label={l('كلمة مرور الخزنة السابقة','Previous vault password')} placeholder={l('كلمة مرور الخزنة السابقة','Previous vault password')} value={recoveryPassword} onChange={e=>setRecoveryPassword(e.target.value)}/><Button variant="outline" disabled={busy||recoveryPassword.length<8} onClick={()=>void run(async()=>{download(await recoveryVaultBackup(recoveryPassword),'jard-vault-recovery.jardvault','application/json');setRecoveryPassword('');setMessage(l('تحقق من حفظ النسخة السابقة','Verify the recovery copy was saved'));})}>{l('تنزيل نسخة الاسترجاع','Download recovery copy')}</Button></div></details>}
 {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}{message&&<p role="status" className="text-sm">{message}</p>}
 </section>;
}
