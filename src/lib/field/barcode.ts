import type { CatalogItem } from './model';
export const isInternalBarcode = (value: string) => /^JARD[0-9]{10}$/.test(value);
export const identifiers = (i: CatalogItem) => [i.code,i.assetNumber,...i.barcodes].filter(Boolean);
/** Reserved internal aliases must not resolve to another item's code or barcode. */
export function internalConflict(item: CatalogItem, pool: CatalogItem[]) {
  const values=identifiers(item);
  return pool.some(other=>other.id!==item.id&&identifiers(other).some(v=>isInternalBarcode(v)&&values.includes(v)));
}
export function newInternalBarcode(used: Set<string>, random = () => crypto.getRandomValues(new Uint32Array(2))) {
  for(let n=0;n<100;n++){
    const a=random();
    const code='JARD'+String((a[0]??0)%100000).padStart(5,'0')+String((a[1]??0)%100000).padStart(5,'0');
    if(!used.has(code))return code;
  }
  throw new Error('Unable to allocate a unique barcode');
}
// Code 39 narrow/wide patterns, using the standard non-check-digit format.
const alphabet='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%';
const patterns=[0x034,0x121,0x061,0x160,0x031,0x130,0x070,0x025,0x124,0x064,0x109,0x049,0x148,0x019,0x118,0x058,0x00d,0x10c,0x04c,0x01c,0x103,0x043,0x142,0x013,0x112,0x052,0x007,0x106,0x046,0x016,0x181,0x0c1,0x1c0,0x091,0x190,0x0d0,0x085,0x184,0x0c4,0x0a8,0x0a2,0x08a,0x02a];
export function code39(value:string){
  if(!isInternalBarcode(value))throw new Error('Invalid internal label');
  const bars:{x:number;width:number}[]=[];let x=10;
  const chars='*'+value+'*';
  for(let c=0;c<chars.length;c++){
    const ch=chars[c]??'';const pattern=ch==='*'?0x094:patterns[alphabet.indexOf(ch)];
    if(pattern===undefined)throw new Error('Unsupported Code 39 character');
    for(let bit=8;bit>=0;bit--){const width=pattern&(1<<bit)?3:1;if(bit%2===0)bars.push({x,width});x+=width;}
    if(c<chars.length-1)x++;
  }
  return {bars,width:x+10};
}
