// @vitest-environment node
import 'fake-indexeddb/auto';
import { beforeEach,describe,it,expect } from 'vitest';
import { Code39Reader, BitArray } from '@zxing/library';
import { fieldDb } from './db';
import { sanitizeCatalog,type FieldSession } from './model';
import { code39,isInternalBarcode,newInternalBarcode } from './barcode';
import { assignInternalLabels } from './labels';
import { importCatalog,lookupItems,linkFieldBarcode } from './services';
const item=()=>sanitizeCatalog({id:'item',name:'Asset',code:'001',barcode:'old'},'c','asset');
const session=(id:string,status:FieldSession['status']):FieldSession=>({id,companyId:'c',name:id,date:'2026-11-24',owner:'tester',committee:'',type:'mixed',mode:'quantity',status,locationIds:[],revision:1,catalog:[item()],createdAt:1,catalogVersion:id});
beforeEach(async()=>{await Promise.all(fieldDb.tables.map(t=>t.clear()));});
describe('Internal barcode labels',()=>{
 it('generates a unique Code 39 alias including leading zeros and quiet zones',()=>{let n=0;const first='JARD0000000000';const value=newInternalBarcode(new Set([first]),()=>new Uint32Array([0,n++]));expect(value).toBe('JARD0000000001');const b=code39(value);expect(b.bars[0]?.x).toBe(10);const last=b.bars.at(-1)!;expect(b.width-last.x-last.width).toBe(10);expect(b.bars).toHaveLength(80);expect(()=>code39('not valid')).toThrow();});
 it('decodes rendered bar geometry using independent ZXing Code 39 reader',()=>{const value='JARD0123456789';const pattern=code39(value);const row=new BitArray(pattern.width*3);for(const bar of pattern.bars)for(let x=bar.x*3;x<(bar.x+bar.width)*3;x++)row.set(x);expect(new Code39Reader().decodeRow(0,row,undefined).getText()).toBe(value);});
 it('persists alias, preserves existing barcode and frozen delivered sessions',async()=>{await fieldDb.catalog.add(item());await fieldDb.sessions.bulkAdd([session('open','active'),session('closed','delivered')]);const [a]=await assignInternalLabels('c',['item']);const value=a!.barcodes.at(-1)!;expect(isInternalBarcode(value)).toBe(true);expect(a!.barcodes).toContain('old');expect((await assignInternalLabels('c',['item']))[0]!.barcodes.at(-1)).toBe(value);expect(lookupItems((await fieldDb.sessions.get('open'))!,value)).toHaveLength(1);expect((await fieldDb.sessions.get('closed'))!.catalog[0]!.barcodes).toEqual(['old']);expect(await fieldDb.auditLog.count()).toBe(1);});
 it('rejects cross-company selection and rolls back the entire batch',async()=>{await fieldDb.catalog.add(item());await expect(assignInternalLabels('c',['item','missing'])).rejects.toThrow();expect((await fieldDb.catalog.get('item'))!.barcodes).toEqual(['old']);await expect(assignInternalLabels('other',['item'])).rejects.toThrow();});
 it('rejects future imports and links conflicting with an assigned internal code',async()=>{await fieldDb.catalog.add(item());const [a]=await assignInternalLabels('c',['item']);const v=a!.barcodes.at(-1)!;expect((await importCatalog([{name:'Other',code:v}],'c','inventory')).imported).toBe(0);const other=sanitizeCatalog({id:'other',name:'Other'},'c');await fieldDb.sessions.add({...session('open','active'),catalog:[other]});await expect(linkFieldBarcode('open','other',v)).rejects.toThrow(/Internal barcode conflict/);});
});
