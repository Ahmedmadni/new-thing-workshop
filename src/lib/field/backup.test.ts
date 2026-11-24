// @vitest-environment node
import 'fake-indexeddb/auto';
import {beforeEach,describe,it,expect,vi} from 'vitest';
import {fieldDb} from './db';
import {sanitizeCatalog,type FieldCount,type FieldSession} from './model';
import {captureFieldBackup,createFieldBackup,parseFieldBackup,restoreFieldBackup} from './backup';
import {packBackup} from '../backup-envelope';
const c={id:'company',nameAr:'شركة',currency:'SAR',createdAt:1};
const item=sanitizeCatalog({id:'item',name:'أصل',code:'0001'},c.id,'asset');
const s:FieldSession={id:'s',companyId:c.id,name:'Session',date:'2026-11-24',owner:'A',committee:'',type:'mixed',mode:'quantity',status:'delivered',locationIds:[],revision:1,catalog:[item],createdAt:1,catalogVersion:'v'};
const count:FieldCount={id:'count',sessionId:s.id,item,qty:0,locationId:'',condition:'',notes:'',fieldDescription:'',custodian:'',unit:'',at:1,by:'A',source:'manual',recountOf:'',discovered:false,needsReview:false};
async function seed(){await fieldDb.companies.add(c);await fieldDb.catalog.add(item);await fieldDb.sessions.add(s);await fieldDb.counts.add(count);const data='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aPp0AAAAASUVORK5CYII=';await fieldDb.evidence.add({id:'p',countId:'count',at:1,blob:new Blob([Uint8Array.from(atob(data),x=>x.charCodeAt(0))],{type:'image/png'})});}
beforeEach(async()=>{await Promise.all(fieldDb.tables.map(t=>t.clear()));});
describe('Field backup',()=>{
 it('round trips zero counts, leading zero codes and photos, without duplicates',async()=>{await seed();const text=await createFieldBackup();const b=await parseFieldBackup(text);await restoreFieldBackup(b);expect(await fieldDb.evidence.count()).toBe(1);await Promise.all(fieldDb.tables.map(t=>t.clear()));await restoreFieldBackup(b);expect(await fieldDb.catalog.get('item')).toEqual(item);expect((await fieldDb.counts.get('count'))?.qty).toBe(0);expect((await captureFieldBackup()).photos).toEqual(b.photos);});
 it('rejects checksum tampering and financial fields',async()=>{await seed();const text=await createFieldBackup();const e=JSON.parse(text);e.payload=e.payload.replace('0001','0002');await expect(parseFieldBackup(JSON.stringify(e))).rejects.toThrow(/checksum/);const b=await captureFieldBackup();await expect(parseFieldBackup(await packBackup('jard-field-backup',{...b,catalog:[{...item,bookQty:5}]}))).rejects.toThrow();});
 it('rolls back added rows when a later merge conflicts',async()=>{await seed();const b=await captureFieldBackup();await expect(restoreFieldBackup({...b,companies:[{...c,id:'new'},c],catalog:[{...item,name:'Changed'}]})).rejects.toThrow(/conflict/);expect(await fieldDb.companies.get('new')).toBeUndefined();expect(await fieldDb.catalog.get('item')).toEqual(item);});
 it('rolls back replacement after clearing if a write fails',async()=>{await seed();const b=await captureFieldBackup();const spy=vi.spyOn(fieldDb.counts,'add').mockRejectedValueOnce(new Error('storage error'));try{await expect(restoreFieldBackup(b,'replace')).rejects.toThrow('storage error');}finally{spy.mockRestore();}expect(await fieldDb.companies.get('company')).toEqual(c);expect(await fieldDb.evidence.count()).toBe(1);expect(await fieldDb.counts.count()).toBe(1);});
});
