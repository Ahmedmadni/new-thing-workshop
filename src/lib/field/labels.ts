import { fieldDb,fieldLog } from './db';
import { identifiers,isInternalBarcode,newInternalBarcode } from './barcode';
import type { CatalogItem } from './model';
export const MAX_LABEL_ITEMS=200;
/** Atomically allocate aliases and propagate only to editable snapshots containing that item. */
export async function assignInternalLabels(companyId:string,itemIds:string[]):Promise<CatalogItem[]>{
  const ids=[...new Set(itemIds)];
  if(!ids.length||ids.length>MAX_LABEL_ITEMS)throw new Error('Select 1–200 items');
  return fieldDb.transaction('rw',fieldDb.catalog,fieldDb.sessions,fieldDb.auditLog,fieldDb.counts,async()=>{
    const catalog=await fieldDb.catalog.toArray();
    const sessions=await fieldDb.sessions.toArray();
    const counts=await fieldDb.counts.toArray();
    const known=[...catalog,...sessions.flatMap(s=>s.catalog),...counts.map(c=>c.item)];
    const used=new Set(known.flatMap(identifiers));
    const result:CatalogItem[]=[];
    for(const id of ids){
      const item=catalog.find(i=>i.id===id&&i.companyId===companyId);
      if(!item)throw new Error('Item not found in selected company');
      let code=item.barcodes.find(v=>isInternalBarcode(v)&&!known.some(other=>other.id!==item.id&&identifiers(other).includes(v)));
      if(!code){code=newInternalBarcode(used);used.add(code);}
      const copy={...item,barcodes:[...new Set([...item.barcodes,code])]};
      await fieldDb.catalog.put(copy);
      for(const s of sessions.filter(s=>s.companyId===companyId&&['draft','active','paused'].includes(s.status)&&s.catalog.some(i=>i.id===id))){
        const current=await fieldDb.sessions.get(s.id);
        if(!current)throw new Error('Missing session');
        const previous=current.catalog.find(i=>i.id===id);
        if(previous&&!previous.barcodes.includes(code)){
          await fieldDb.sessions.update(s.id,{catalog:current.catalog.map(i=>i.id===id?{...i,barcodes:[...i.barcodes,code]}:i)});
          await fieldLog(s.id,'internal-barcode-assigned',id+': '+code);
        }
      }
      // Put the usable alias last so printing never picks a pre-existing ambiguous alias.
      result.push({...copy,barcodes:[...copy.barcodes.filter(v=>v!==code),code]});
    }
    return result;
  });
}
