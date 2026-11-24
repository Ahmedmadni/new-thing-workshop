import type {FieldLocation,FieldBundle,FieldCount} from './model';
export function expandScope(ids:string[],locations:FieldLocation[]){
 const result=new Set(ids);let changed=true;
 while(changed){changed=false;for(const l of locations)if(l.parentId&&result.has(l.parentId)&&!result.has(l.id)){result.add(l.id);changed=true;}}
 return [...result];
}
export function scopeOverlap(a:string[],b:string[],locations:FieldLocation[]){
 if(!a.length||!b.length)return true;
 const expanded=new Set(expandScope(a,locations));return expandScope(b,locations).some(id=>expanded.has(id));
}
export function typeOverlap(a:string,b:string){return a==='mixed'||b==='mixed'||(a==='inventory')===(b==='inventory');}
const norm=(s:string)=>s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
function locationPath(id:string,locations:FieldLocation[]){
 const names:string[]=[];const seen=new Set<string>();let next=id;
 while(next&&!seen.has(next)){seen.add(next);const l=locations.find(x=>x.id===next);if(!l)return '';names.unshift(norm(l.name));next=l.parentId??'';}
 return names.join('/');
}
export function bundleScopesOverlap(a:FieldBundle,b:FieldBundle){
 if(!typeOverlap(a.session.type,b.session.type))return false;
 if(!a.session.locationIds.length||!b.session.locationIds.length)return true;
 const left=expandScope(a.session.locationIds,a.locations),right=expandScope(b.session.locationIds,b.locations);
 if(left.some(id=>right.includes(id)))return true;
 const pathsA=left.map(id=>locationPath(id,a.locations)).filter(Boolean),pathsB=right.map(id=>locationPath(id,b.locations)).filter(Boolean);
 return pathsA.some(x=>pathsB.some(y=>x===y||x.startsWith(y+'/')||y.startsWith(x+'/')));
}
export function sameIndividualAsset(a:FieldCount,b:FieldCount){
 if(a.item.kind!=='asset'||b.item.kind!=='asset'||a.qty<=0||b.qty<=0)return false;
 return a.item.id===b.item.id||!!(a.item.assetNumber&&norm(a.item.assetNumber)===norm(b.item.assetNumber))||!!(a.item.serial&&norm(a.item.serial)===norm(b.item.serial));
}
