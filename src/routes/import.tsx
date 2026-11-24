import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { Download } from 'lucide-react';
import { useCompany, meta } from '@/lib/hooks';
import { usePrefs } from '@/lib/prefs';
import { catalogFields, template } from '@/lib/field/spreadsheet';
import { importCatalog } from '@/lib/field/services';
import { SpreadsheetImport } from '@/components/SpreadsheetImport';
import { PageHeader } from '@/components/AppShell';
import { Button } from '@/components/ui/button';
export const Route = createFileRoute('/import')({ head: () => meta('استيراد الدليل الميداني', 'استيراد البيانات التعريفية للأصناف والأصول من Excel وCSV.'), component: CatalogImport });
function CatalogImport() {
  const { company } = useCompany(); const { lang } = usePrefs(); const l = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const [kind, setKind] = useState<'inventory' | 'asset'>('inventory'); const [tpl, setTpl] = useState('inventory');
  if (!company) return <Link to="/companies" className="btn">{l('إضافة شركة', 'Add company')}</Link>;
  return <><PageHeader title={l('استيراد الدليل التعريفي', 'Import field catalog')} /><div className="mb-6 flex flex-wrap gap-3"><select aria-label={l('نوع الدليل', 'Catalog kind')} className="field max-w-44" value={kind} onChange={e => setKind(e.target.value === 'asset' ? 'asset' : 'inventory')}><option value="inventory">{l('مخزون', 'Inventory')}</option><option value="asset">{l('أصول ومعدات', 'Assets & equipment')}</option></select><select aria-label={l('القالب', 'Template')} className="field max-w-48" value={tpl} onChange={e => setTpl(e.target.value)}>{[['inventory', l('دليل المخزون', 'Inventory catalog')], ['assets', l('دليل الأصول', 'Asset catalog')], ['equipment', l('دليل المعدات', 'Equipment catalog')], ['general', l('الدليل العام', 'General catalog')]].map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select><Button variant="outline" onClick={() => template(tpl)}><Download />{l('تنزيل القالب', 'Download template')}</Button></div>
    <SpreadsheetImport fields={catalogFields} onImport={async rows => { const r = await importCatalog(rows, company.id, kind); return `${l('تم استيراد', 'Imported')} ${r.imported}\n${[...r.errors, ...r.conflicts].join('\n')}`; }} />
  </>;
}
