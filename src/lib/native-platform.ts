type NativeBridge={beginExport:(id:string,name:string,mime:string,size:number)=>boolean;appendExport:(id:string,base64:string)=>boolean;finishExport:(id:string)=>boolean;cancelExport:(id:string)=>void;printPage:()=>void};
declare global{interface Window{JardAndroid?:NativeBridge;__jardExportResult?:(id:string,success:boolean,message:string)=>void}}
export const isAndroidBuild=import.meta.env.MODE==='android';
export async function saveNativeBlob(blob:Blob,name:string){
 const bridge=window.JardAndroid;if(!bridge)throw Error('Android file service unavailable');
 if(blob.size>160*1024*1024)throw Error('File exceeds 160 MB');
 const id=crypto.randomUUID();if(!bridge.beginExport(id,name,blob.type||'application/octet-stream',blob.size))throw Error('Another export is active or file is invalid');
 try{
  for(let i=0;i<blob.size;i+=192*1024){const bytes=new Uint8Array(await blob.slice(i,i+192*1024).arrayBuffer());let str='';for(let j=0;j<bytes.length;j+=8192)str+=String.fromCharCode(...bytes.subarray(j,j+8192));if(!bridge.appendExport(id,btoa(str)))throw Error('Unable to prepare file');}
  await new Promise<void>((resolve,reject)=>{
   window.__jardExportResult=(ticket,ok,message)=>{if(ticket!==id)return;delete window.__jardExportResult;ok?resolve():reject(Error(message));};
   if(!bridge.finishExport(id)){delete window.__jardExportResult;reject(Error('Unable to open file picker'));}
  });
 }catch(e){bridge.cancelExport(id);throw e;}
}
export function printPage(){if(isAndroidBuild){if(!window.JardAndroid)throw Error('Android print service unavailable');window.JardAndroid.printPage();}else window.print();}
