import {describe,it,expect} from 'vitest';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import {bookFields,catalogFields,guessColumns,mapRows,readWorkbook,readRows,labels,addSheet,workbookBytes,freezeHeaderRows} from './spreadsheet';
describe('Spreadsheet import column isolation',()=>{
 it('never falls through a known financial heading to identity fields',()=>{
  const headers=['البيان','تكلفة الوحدة','الكمية الدفترية','الوحدة','تاريخ الرصيد','إجمالي القيمة','صافي القيمة الدفترية','كود الصنف'];
  const mapping=guessColumns(headers,catalogFields);
  expect(mapping).toEqual({0:'name',3:'unit',7:'code'});
  expect(mapRows([['Item','999','888','piece','2026-11-24','1000','1000','C01']],mapping,catalogFields)).toEqual([{name:'Item',unit:'piece',code:'C01'}]);
 });
 it('recognizes every Arabic book template heading even when aliases overlap',()=>{
  const h=bookFields.map(f=>labels[f]![0]);
  expect(Object.values(guessColumns(h,bookFields))).toEqual([...bookFields]);
 });
 it('does not reinterpret repeated or disallowed known headings',()=>{
  expect(guessColumns(['name','nameEn','nameEn','unitCost','Unit cost','unit'],catalogFields)).toEqual({0:'name',1:'nameEn',5:'unit'});
 });
 it('preserves leading-zero identifiers and imports exact accounting keys',()=>{
  const bytes=new TextEncoder().encode('name,code,barcode,unit,bookQty,unitCost,balanceDate,currency\nItem,C01,001234,piece,10,5,2026-11-24,SAR');
  const wb=readWorkbook(bytes.buffer,'book.csv'),rows=readRows(wb,wb.SheetNames[0]!);
   expect(mapRows(rows.slice(1),guessColumns(rows[0]!,bookFields),bookFields)).toEqual([{name:'Item',code:'C01',barcode:'001234',unit:'piece',bookQty:'10',unitCost:'5',balanceDate:'2026-11-24',currency:'SAR'}]);
 });
});
describe('Spreadsheet export header freezing',()=>{
 const sheetsOf=async(bytes:Uint8Array)=>{
  const zip=await JSZip.loadAsync(bytes);
  const names=Object.keys(zip.files).filter(n=>/^xl\/worksheets\/[^/]+\.xml$/.test(n));
  const panes:Record<string,number>={};
  for(const n of names)panes[n]=((await zip.file(n)!.async('string')).match(/<pane /g)??[]).length;
  return panes;
 };
 it('freezes the header row of every exported sheet and keeps the data readable',async()=>{
  const w=XLSX.utils.book_new();
  addSheet(w,'Inventory',[{name:'كرسي',code:'C01',physicalQty:7}]);
  addSheet(w,'Assets',[{name:'حاسب',code:'A01',physicalQty:1}]);
  const bytes=await workbookBytes(w);
  expect(await sheetsOf(bytes)).toEqual({'xl/worksheets/sheet1.xml':1,'xl/worksheets/sheet2.xml':1});
  const back=XLSX.read(bytes,{type:'array'});
  expect(back.SheetNames).toEqual(['Inventory','Assets']);
  expect(readRows(back,'Inventory')).toEqual([['name','code','physicalQty'],['كرسي','C01','7']]);
 });
 it('never stacks a second frozen pane when an export is processed again',async()=>{
  const w=XLSX.utils.book_new();
  addSheet(w,'Notes',[{name:'ملاحظة',notes:'تم'}]);
  const once=await workbookBytes(w);
  const twice=await freezeHeaderRows(once);
  expect(await sheetsOf(twice)).toEqual({'xl/worksheets/sheet1.xml':1});
 });
});
