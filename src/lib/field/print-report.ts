import { activeCounts, fieldStatuses, type FieldBundle } from './model';
import { bilingual, type PrintReport, type ReportLanguage } from '../print-model';
export function fieldPrintReport(b: FieldBundle, lang: ReportLanguage): PrintReport {
  const l = bilingual(lang); const s = b.session; const active = activeCounts(b.counts);
  const ids = new Set(active.map(c=>c.id)); const counted = new Set(active.map(c=>c.item.id));
  const uncounted = b.catalog.filter(i=>!counted.has(i.id));
  const location = (id: string) => b.locations.find(v=>v.id===id)?.name ?? id;
  const conditions: Record<string,string> = {good:l('سليم','Good'), damaged:l('تالف','Damaged'), maintenance:l('يحتاج صيانة','Maintenance')};
  const status = (c: string) => conditions[c] ?? c;
  const final = ['delivered','archived'].includes(s.status);
  return {
    title:l('محضر ونتائج الجرد الميداني','Field inventory minutes and results'), company:b.company.name, session:s.name, reference:s.id+' · v'+s.revision, final,
    metadata:[[l('تاريخ الجرد','Count date'),s.date],[l('الحالة','Status'),fieldStatuses[s.status][lang==='ar'?0:1]],[l('المسؤول','Owner'),s.owner],[l('أعضاء اللجنة','Committee'),s.committee],[l('النطاق','Scope'),s.locationIds.map(location).join(' / ') || l('غير محدد','Unspecified')]],
    metrics:[[l('سجلات العد الفعالة','Effective count records'),active.length],[l('عمليات العد','Count events'),b.counts.length],[l('غير مجرودة من الدليل','Uncounted catalog items'),b.catalog.length?uncounted.length:null],[l('تغطية الدليل','Catalog coverage'),b.catalog.length?((b.catalog.length-uncounted.length)/b.catalog.length*100).toFixed(1)+'%':null],[l('الأدلة المصورة','Photo evidence'),b.photos?.length??0],[l('التسجيلات الصوتية','Voice notes'),b.audio?.length??0]],
    tables:[{title:l('نتائج الجرد الفعلي','Physical count results'),headers:[l('البيان','Description'),l('الكود / الأصل','Code / asset'),l('الباركود','Barcode'),l('العدد','Quantity'),l('الوحدة','Unit'),l('الموقع','Location'),l('الحالة','Condition'),l('العهدة','Custodian'),l('القائم بالعد','Counter'),l('الملاحظات','Notes')],rows:active.map(c=>[c.item.name,c.item.code||c.item.assetNumber,c.item.barcodes.join(' / '),c.qty,c.unit,location(c.locationId),status(c.condition),c.custodian,c.by,[c.fieldDescription,c.notes,c.discovered?l('مكتشف','Discovered'):'',c.needsReview?l('يحتاج مراجعة','Review required'):''].filter(Boolean).join(' · ')])},
    {title:l('سجلات الدليل غير المجردة','Uncounted catalog records'),headers:[l('البيان','Description'),l('الكود / الأصل','Code / asset'),l('الباركود','Barcode')],rows:uncounted.map(i=>[i.name,i.code||i.assetNumber,i.barcodes.join(' / ')])},
    {title:l('سجل العد وإعادة الجرد','Count and recount history'),headers:[l('معرف العد','Count ID'),l('البيان','Description'),l('الكمية','Quantity'),l('الموقع','Location'),l('الوقت','Time (UTC)'),l('الحالة','Status')],rows:b.counts.map(c=>[c.id,c.item.name,c.qty,location(c.locationId),new Date(c.at).toISOString(),ids.has(c.id)?l('فعال','Effective'):l('عد سابق','Superseded')])}],
    photos:b.counts.flatMap(c=>{const photos=(b.photos??[]).filter(p=>p.countId===c.id);return photos.length?[{id:c.id,name:c.item.name,details:[c.item.code||c.item.assetNumber,location(c.locationId),l('كمية','Quantity')+': '+c.qty,ids.has(c.id)?l('عد فعال','Effective count'):l('عد سابق','Historical count'),c.notes].filter(Boolean).join(' · '),photos}]:[]}),
    warnings:[l('هذا كشف ميداني لا يتضمن الأرصدة الدفترية أو القيم المالية. غير المجرد ليس مفقودًا مؤكدًا.','Field report excludes book balances and financial values. Uncounted does not mean confirmed missing.'),...(b.audio?.length?[l('التسجيلات الصوتية محفوظة في حزمة الجرد وليست مضمّنة في PDF.','Voice notes are retained in the JARD package, not embedded in PDF.')]:[])],
    signatures:[l('مسؤول الجرد','Count owner'),l('عضو اللجنة','Committee member'),l('المستلم','Recipient')]
  };
}
