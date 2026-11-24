import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {deflateSync} from 'node:zlib';
import type {Plugin} from 'vite';
// Generate the existing monochrome JARD barcode identity at native icon sizes.
function png(size:number,maskable:boolean){
 const crc=(b:Buffer)=>{let c=0xffffffff;for(const v of b){c^=v;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
 const chunk=(name:string,data:Buffer)=>{const type=Buffer.from(name),len=Buffer.alloc(4),check=Buffer.alloc(4);len.writeUInt32BE(data.length);check.writeUInt32BE(crc(Buffer.concat([type,data])));return Buffer.concat([len,type,data,check]);};
 const raw=Buffer.alloc(size*(1+size*3));
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const nx=x/size*32,ny=y/size*32;const inside=ny>=9&&ny<23&&[[7,9],[11,12],[14,17],[19,20],[22,25]].some(([a,b])=>nx>=a!&&nx<b!);const v=inside?255:maskable?24:18;const at=y*(1+size*3)+1+x*3;raw.fill(v,at,at+3);}
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(size);ihdr.writeUInt32BE(size,4);ihdr[8]=8;ihdr[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
export function jardPwa():Plugin{
 return {name:'jard-pwa-build',apply:'build',enforce:'post',generateBundle(_opts,bundle){
  if(this.environment.name!=='client')return;
  const icons=[['jard-192.png',192,false],['jard-512.png',512,false],['jard-maskable.png',512,true]] as const;
  for(const [fileName,size,mask] of icons)this.emitFile({type:'asset',fileName,source:png(size,mask)});
  const manifest=JSON.stringify({id:'/',name:'JARD | جرد',short_name:'JARD',description:'Local inventory and asset audit',start_url:'/',scope:'/',display:'standalone',orientation:'any',background_color:'#ffffff',theme_color:'#181818',icons:icons.map(([src,size,mask])=>({src:'/'+src,sizes:size+'x'+size,type:'image/png',purpose:mask?'maskable':'any'}))});
  this.emitFile({type:'asset',fileName:'manifest.webmanifest',source:manifest});
  const assets=[...Object.keys(bundle).filter(n=>n.startsWith('assets/')&&/\.(js|css|woff2?|ttf|svg|png|webp|wasm)$/.test(n)).map(n=>'/'+n),...icons.map(([n])=>'/'+n),'/manifest.webmanifest'].sort();
  if(!assets.some(n=>n.endsWith('.js'))||!assets.some(n=>n.endsWith('.css'))||!assets.some(n=>n.endsWith('.woff2')))throw Error('JARD PWA asset inventory incomplete');
  const worker=readFileSync(new URL('./jard-worker.js',import.meta.url),'utf8');
  const version=createHash('sha256').update(JSON.stringify(assets)).update(worker).update(manifest).digest('hex').slice(0,20);
  this.emitFile({type:'asset',fileName:'jard-sw.js',source:'const JARD_VERSION='+JSON.stringify(version)+';\nconst JARD_ASSETS='+JSON.stringify(assets)+';\n'+worker});
 }};
}
