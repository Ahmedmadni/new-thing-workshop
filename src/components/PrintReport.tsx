import {printPage} from '@/lib/native-platform';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { Button } from './ui/button';
import { bilingual, displayCell, type PrintReport, type ReportLanguage } from '@/lib/print-model';
export function ReportDocument({ report, lang, includePhotos }: { report: PrintReport; lang: ReportLanguage; includePhotos: boolean }) {
  const l=bilingual(lang);
  return <article className="jard-report-paper" lang={lang} dir={lang==='ar'?'rtl':'ltr'}>
    <header className="jard-report-heading"><div><strong>JARD</strong><p>{report.company}</p></div><div>{report.final?l('نسخة مسلمة / معتمدة','Delivered / approved copy'):l('مسودة غير معتمدة','Unapproved draft')}</div></header>
    <h1>{report.title}</h1><h2>{report.session}</h2><p className="jard-report-reference" dir="ltr">{report.reference}</p>
    <dl className="jard-report-meta">{report.metadata.map(([k,v],i)=><div key={i}><dt>{k}</dt><dd>{displayCell(v)}</dd></div>)}</dl>
    <div className="jard-report-metrics">{report.metrics.map(([k,v],i)=><div key={i}><small>{k}</small><strong>{displayCell(v)}</strong></div>)}</div>
    {report.warnings.map((w,i)=><p className="jard-report-warning" key={i}>{w}</p>)}
    {report.tables.map((t,i)=><section key={i} className="jard-report-section"><h3>{t.title}</h3>{t.rows.length?<table><thead><tr>{t.headers.map((h,j)=><th key={j}>{h}</th>)}</tr></thead><tbody>{t.rows.map((row,j)=><tr key={j}>{row.map((c,k)=><td key={k}>{displayCell(c)}</td>)}</tr>)}</tbody></table>:<p>{l('لا توجد سجلات','No records')}</p>}</section>)}
    {includePhotos&&report.photos.length>0&&<section className="jard-report-section"><h3>{l('ملحق الأدلة المصورة','Photo evidence appendix')}</h3>{report.photos.map(group=><div key={group.id} className="jard-report-evidence"><h4>{group.name}</h4><p>{group.details}</p><p className="jard-report-reference" dir="ltr">{group.id}</p><div className="jard-report-photo-grid">{group.photos.map(p=><figure key={p.id}><img src={'data:'+p.mime+';base64,'+p.data} alt={group.name} decoding="async" width={480} height={110}/><figcaption dir="ltr">{new Date(p.at).toISOString()}</figcaption></figure>)}</div></div>)}</section>}
    {!includePhotos&&report.photos.length>0&&<p>{l('لم تدرج الصور في هذه النسخة بناء على اختيار المستخدم.','Photos omitted by user choice.')}</p>}
    <section className="jard-report-signatures"><h3>{l('التوقيعات اليدوية','Manual signatures')}</h3><div>{report.signatures.map((s,i)=><div key={i}><b>{s}</b><p>{l('الاسم','Name')}: __________________</p><p>{l('التوقيع','Signature')}: ______________</p><p>{l('التاريخ','Date')}: __________________</p></div>)}</div></section>
  </article>;
}
export function PrintReportPreview({report,lang,onClose}:{report:PrintReport;lang:ReportLanguage;onClose:()=>void}){
  const l=bilingual(lang);const [photos,setPhotos]=useState(true);const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const portal=useRef<HTMLDivElement>(null);const root=useRef<HTMLDivElement>(null);const close=useRef<HTMLButtonElement>(null);const mounted=useRef(true);
  useEffect(()=>{
    mounted.current=true;
    const previous=document.activeElement as HTMLElement|null;
    const siblings=Array.from(document.body.children).filter((el):el is HTMLElement=>el instanceof HTMLElement&&el!==portal.current&&!['SCRIPT','STYLE','LINK'].includes(el.tagName)).map(el=>({el,inert:el.inert}));
    const overflow=document.body.style.overflow;
    siblings.forEach(({el})=>{el.inert=true;});document.body.style.overflow='hidden';close.current?.focus();
    return()=>{mounted.current=false;siblings.forEach(({el,inert})=>{el.inert=inert;});document.body.style.overflow=overflow;previous?.focus();};
  },[]);
  const print=async()=>{if(busy)return;setBusy(true);setError('');try{await document.fonts?.ready;await Promise.all(Array.from(root.current?.querySelectorAll('img')??[]).map(img=>img.decode()));if(mounted.current)printPage();}catch{if(mounted.current)setError(l('تعذر تجهيز الصور أو الطباعة. تحقق من المعاينة.','Unable to prepare images or print. Check preview.'));}finally{if(mounted.current)setBusy(false);}};
  if(typeof document==='undefined')return null;
  return createPortal(<div ref={portal} className="jard-print-portal" role="dialog" aria-modal="true" aria-label={report.title} onKeyDown={e=>{if(e.key==='Escape'&&!busy)onClose();}}>
    <div className="jard-print-toolbar" dir={lang==='ar'?'rtl':'ltr'}>
      <Button ref={close} variant="outline" onClick={onClose} disabled={busy}><X/>{l('إغلاق','Close')}</Button>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={photos} disabled={busy} onChange={e=>setPhotos(e.target.checked)}/>{l('تضمين الصور','Include photos')}</label>
      <Button disabled={busy} onClick={()=>void print()}><Printer/>{l('طباعة / حفظ PDF','Print / Save PDF')}</Button>
      <span className="text-xs">{l('اختر حفظ بصيغة PDF من نافذة الطباعة.','Choose Save as PDF in the print dialog.')}</span>
      {error&&<p role="alert">{error}</p>}
    </div>
    <div ref={root}><ReportDocument report={report} lang={lang} includePhotos={photos}/></div>
  </div>,document.body);
}
