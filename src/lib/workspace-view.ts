import {activeCounts,type FieldSession,type FieldCount} from './field/model';
export function activePath(path:string,to:string){return to==='/'?path==='/':path===to||path.startsWith(to+'/');}
export function sessionProgress(session:FieldSession,events:FieldCount[]){
 const rows=activeCounts(events.filter(c=>c.sessionId===session.id));
 const ids=new Set(rows.map(c=>c.item.id)),catalog=new Set(session.catalog.map(i=>i.id));
 const covered=[...catalog].filter(id=>ids.has(id)).length;
 return {records:rows.length,covered,total:catalog.size,coverage:catalog.size?Math.round(covered/catalog.size*100):null,review:rows.filter(c=>c.needsReview).length};
}
export function selectScanSession(sessions:FieldSession[],id:string){
 const eligible=sessions.filter(s=>['draft','active'].includes(s.status));
 return id?eligible.find(s=>s.id===id):eligible.length===1?eligible[0]:undefined;
}
