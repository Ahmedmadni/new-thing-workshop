import { createFileRoute, Link } from '@tanstack/react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Plus, Upload, Barcode } from 'lucide-react';
import { fieldDb } from '@/lib/field/db';
import { useCompany, meta } from '@/lib/hooks';
import { usePrefs } from '@/lib/prefs';
import { PageHeader } from '@/components/AppShell';
import { CatalogForm } from '@/components/CatalogForm';
import { Button } from '@/components/ui/button';
import { assignInternalLabels,MAX_LABEL_ITEMS } from '@/lib/field/labels';
import { BarcodeLabels } from '@/components/BarcodeLabels';
import type { CatalogItem } from '@/lib/field/model';
export const Route = createFileRoute('/items')({ head: () => meta('الدليل الميداني', 'دليل تعريفي للأصناف والأصول، مستقل عن الأرصدة المالية.'), component: Catalog });
function Catalog() {
  const { company } = useCompany(); const { lang } = usePrefs(); const l = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const [q, setQ] = useState(''); const [adding, setAdding] = useState(false); const [kind, setKind] = useState('');
  const [selection,setSelection]=useState<string[]>([]);const [preview,setPreview]=useState<{items:CatalogItem[];company:string}|null>(null);const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const items = useLiveQuery(() => company ? fieldDb.catalog.where('companyId').equals(company.id).toArray() : [], [company?.id]) ?? [];
  const filtered = items.filter(i => (!kind || i.kind === kind) && [i.name, i.nameEn, i.code, i.assetNumber, i.category, i.serial, ...i.barcodes].some(v => v.toLowerCase().includes(q.toLowerCase())));
  const selected=selection.filter(id=>items.some(i=>i.id===id&&i.companyId===company?.id));
  const generate=async()=>{if(!company||busy||!selected.length)return;setBusy(true);setError('');try{const rows=await assignInternalLabels(company.id,selected);setPreview({items:rows,company:company.nameAr});}catch(e){setError(String(e));}finally{setBusy(false);}};
  if (!company) return <Link to="/companies" className="btn">{l('إضافة شركة', 'Add company')}</Link>;
  return <>{preview&&<BarcodeLabels items={preview.items} company={preview.company} onClose={()=>setPreview(null)}/>}<PageHeader title={l('الدليل التعريفي', 'Field catalog')} actions={<><Button onClick={() => setAdding(!adding)}><Plus />{l('إضافة سجل', 'Add record')}</Button><Link to="/import" className="btn"><Upload className="size-4" />{l('استيراد', 'Import')}</Link></>} />
    {adding && <div className="mb-6 border-y py-5"><CatalogForm companyId={company.id} onSaved={() => setAdding(false)} onCancel={() => setAdding(false)} /></div>}
    <div className="mb-4 flex gap-2"><input className="field" placeholder={l('بحث بالبيان أو الكود أو الرقم التسلسلي', 'Search description, code or serial')} value={q} onChange={e => setQ(e.target.value)} /><select className="field max-w-36" value={kind} onChange={e => setKind(e.target.value)}><option value="">{l('الكل', 'All')}</option><option value="inventory">{l('مخزون', 'Inventory')}</option><option value="asset">{l('أصول', 'Assets')}</option></select></div>
    <div className="mb-3 flex flex-wrap items-center gap-2"><Button variant="outline" disabled={busy} onClick={()=>setSelection(filtered.filter(i=>!i.barcodes.length).slice(0,MAX_LABEL_ITEMS).map(i=>i.id))}>{l('تحديد بدون باركود','Select without barcode')}</Button><Button variant="ghost" onClick={()=>setSelection([])}>{l('إلغاء التحديد','Clear selection')}</Button><Button disabled={busy||!selected.length} onClick={()=>void generate()}><Barcode/>{l('توليد / طباعة ملصقات','Generate / print labels')} ({selected.length})</Button><span className="label-xs">{l('يحفظ باركود داخلي إضافي دون استبدال الأكواد الأصلية.','Adds an internal barcode without replacing original codes.')}</span></div>{error&&<p role="alert" className="mb-3 text-destructive">{error}</p>}
    <div className="overflow-x-auto border-y"><table className="w-full text-sm"><thead className="bg-muted"><tr><th className="p-3"><input type="checkbox" aria-label={l('تحديد النتائج','Select results')} checked={filtered.length>0&&filtered.every(i=>selected.includes(i.id))} disabled={filtered.length>MAX_LABEL_ITEMS} onChange={e=>setSelection(e.target.checked?filtered.map(i=>i.id):[])} /></th>{[l('الكود', 'Code'), l('رقم الأصل', 'Asset number'), l('البيان', 'Description'), l('الباركود', 'Barcode'), l('التصنيف', 'Category'), l('الوحدة', 'Unit'), l('الرقم التسلسلي', 'Serial')].map(h => <th className="p-3 text-start whitespace-nowrap" key={h}>{h}</th>)}</tr></thead><tbody>{filtered.map(i => <tr className="border-t" key={i.id}><td className="p-3"><input type="checkbox" aria-label={i.name} checked={selected.includes(i.id)} disabled={busy||(!selected.includes(i.id)&&selected.length>=MAX_LABEL_ITEMS)} onChange={e=>setSelection(e.target.checked?[...selected,i.id]:selected.filter(id=>id!==i.id))}/></td>{[i.code, i.assetNumber, i.name, i.barcodes.join(', '), i.category, i.unit, i.serial].map((v, j) => <td className="p-3" key={j}>{v || '—'}</td>)}</tr>)}</tbody></table>{!filtered.length && <p className="p-8 text-center text-muted-foreground">{l('لا توجد سجلات', 'No records')}</p>}</div>
  </>;
}
