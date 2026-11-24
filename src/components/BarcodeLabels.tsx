import {printPage} from '@/lib/native-platform';
import { useEffect,useState,useRef } from 'react';
import { createPortal } from 'react-dom';
import { Printer,X } from 'lucide-react';
import { code39 } from '@/lib/field/barcode';
import type { CatalogItem } from '@/lib/field/model';
import { usePrefs } from '@/lib/prefs';
import { Button } from './ui/button';
export function BarcodeLabels({items,company,onClose}:{items:CatalogItem[];company:string;onClose:()=>void}){
  const {lang}=usePrefs();const l=(ar:string,en:string)=>lang==='ar'?ar:en;
  const [size,setSize]=useState<'70'|'90'>('70');const [copies,setCopies]=useState(1);
  const portal=useRef<HTMLDivElement>(null);
  useEffect(()=>{const previous=document.activeElement as HTMLElement|null;const nodes=Array.from(document.body.children).filter((el):el is HTMLElement=>el instanceof HTMLElement&&el!==portal.current&&!['SCRIPT','STYLE','LINK'].includes(el.tagName)).map(el=>({el,inert:el.inert}));nodes.forEach(({el})=>{el.inert=true});portal.current?.focus();return()=>{nodes.forEach(({el,inert})=>{el.inert=inert});previous?.focus();};},[]);
  const perPage=size==='70'?15:6;
  const total=items.length*copies;const rows=Array.from({length:total},(_,i)=>items[Math.floor(i/copies)]!);
  const pages=Array.from({length:Math.ceil(rows.length/perPage)},(_,i)=>rows.slice(i*perPage,(i+1)*perPage));
  if(typeof document==='undefined')return null;
  return createPortal(<div ref={portal} tabIndex={-1} role="dialog" aria-modal="true" aria-label={l('ملصقات الباركود','Barcode labels')} className="jard-print-portal" onKeyDown={e=>{if(e.key==='Escape')onClose();}}>
    <div className="jard-print-toolbar"><Button variant="outline" onClick={onClose}><X/>{l('إغلاق','Close')}</Button>
      <label className="text-sm">{l('المقاس (مم)','Size (mm)')} <select className="field" value={size} onChange={e=>setSize(e.target.value==='90'?'90':'70')}><option value="70">70 × 35</option><option value="90">90 × 45</option></select></label>
      <label className="text-sm">{l('نسخ لكل سجل','Copies per item')} <select className="field" value={copies} onChange={e=>setCopies(Number(e.target.value))}>{Array.from({length:5},(_,i)=><option key={i+1}>{i+1}</option>)}</select></label>
      <Button onClick={()=>{try{printPage();}catch(e){window.alert(String(e));}}}><Printer/>{l('طباعة / PDF','Print / PDF')}</Button><span className="text-xs">{total} · {pages.length} {l('صفحات','pages')} — {l('اختر A4 أفقي ومقياس 100% وأوقف رؤوس الطباعة.','Choose A4 landscape, 100% scale, and disable print headers.')}</span>
    </div>
    <div className="jard-label-sheets">{pages.map((page,i)=><section key={i} className={'jard-label-sheet jard-label-size-'+size}>{page.map((item,j)=>{
      const value=item.barcodes.at(-1)??'';const barcode=code39(value);
      return <article className="jard-barcode-label" key={j}><div className="jard-label-company">{company} · JARD</div><strong>{item.name}</strong><small>{item.assetNumber||item.code||item.serial||l('معرف داخلي','Internal identifier')}</small><svg aria-label={value} role="img" viewBox={'0 0 '+barcode.width+' 50'} preserveAspectRatio="none" className="jard-label-bars">{barcode.bars.map(b=><rect key={b.x} x={b.x} y="0" width={b.width} height="50" fill="#000"/>)}</svg><span dir="ltr" className="jard-label-code">{value}</span></article>;
    })}</section>)}</div>
  </div>,document.body);
}
