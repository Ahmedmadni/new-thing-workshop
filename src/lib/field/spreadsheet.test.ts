import {describe,it,expect} from 'vitest';
import {bookFields,catalogFields,guessColumns,mapRows,readWorkbook,readRows,labels} from './spreadsheet';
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
