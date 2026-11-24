export type TableValue=string|number|null|undefined;
export type ColumnLayout={order:string[];hidden:string[];widths:Record<string,number>;compact:boolean};
export function normalizeSearch(value:TableValue){return String(value??'').normalize('NFKC').toLowerCase().replace(/[\u064b-\u065f\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776));}
export function searchMatches(query:string,values:TableValue[]){const tokens=normalizeSearch(query).trim().split(/\s+/).filter(Boolean);const text=values.map(normalizeSearch).join(' ');return tokens.every(t=>text.includes(t));}
export function sanitizeLayout(value:unknown,ids:string[],required:string[]):ColumnLayout{
 const v=value&&typeof value==='object'?value as Partial<ColumnLayout>:{};
 const order=[...new Set([...(Array.isArray(v.order)?v.order.filter(i=>ids.includes(i)):[]),...ids])];
 const hidden=Array.isArray(v.hidden)?[...new Set(v.hidden.filter(i=>ids.includes(i)&&!required.includes(i)))]:[];
 const widths:Record<string,number>={};for(const id of ids){const n=v.widths?.[id];if(typeof n==='number'&&Number.isFinite(n))widths[id]=Math.max(80,Math.min(480,n));}
 return {order,hidden,widths,compact:v.compact===true};
}
export function sortRows<T>(rows:T[],value:(row:T)=>TableValue,desc:boolean):T[]{
 return [...rows].sort((a,b)=>{const x=value(a),y=value(b);const absent=(v:TableValue)=>v===null||v===undefined||v==='';if(absent(x))return absent(y)?0:1;if(absent(y))return -1;const n=typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),undefined,{numeric:true,sensitivity:'base'});return desc?-n:n;});
}
export function paginate<T>(rows:T[],page:number,size:number){const limit=[25,50,100].includes(size)?size:25;const pages=Math.max(1,Math.ceil(rows.length/limit));const index=Math.max(0,Math.min(pages-1,Math.floor(Number.isFinite(page)?page:0)));return {rows:rows.slice(index*limit,(index+1)*limit),index,pages,from:rows.length?index*limit+1:0,to:Math.min(rows.length,(index+1)*limit)};}
