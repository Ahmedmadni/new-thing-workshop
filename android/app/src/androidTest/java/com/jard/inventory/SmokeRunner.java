package com.jard.inventory;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.json.JSONTokener;

/** Runs real application UI and WebView, no test hooks in production code. */
public final class SmokeRunner extends Instrumentation {
 private String phase;
 private boolean mediaRequired;
 private String fieldFile,vaultFile;
 @Override public void onCreate(Bundle args){super.onCreate(args);phase=args.getString("phase","create");mediaRequired="yes".equals(args.getString("media","no"));fieldFile=args.getString("fieldFile","");vaultFile=args.getString("vaultFile","");start();}
 private WebView find(View v){if(v instanceof WebView)return (WebView)v;if(v instanceof ViewGroup){ViewGroup g=(ViewGroup)v;for(int i=0;i<g.getChildCount();i++){WebView w=find(g.getChildAt(i));if(w!=null)return w;}}return null;}
 private Object js(WebView w,String source)throws Exception{
  ArrayBlockingQueue<String> q=new ArrayBlockingQueue<>(1);
  runOnMainSync(()->w.evaluateJavascript(source,v->q.offer(v==null?"null":v)));
  String value=q.poll(10,TimeUnit.SECONDS);if(value==null)throw new AssertionError("JavaScript evaluation timed out");
  return new JSONTokener(value).nextValue();
 }
 private void waitFor(WebView w,String expression,String label)throws Exception{
  long end=SystemClock.elapsedRealtime()+40000;
  while(SystemClock.elapsedRealtime()<end){if(Boolean.TRUE.equals(js(w,expression)))return;SystemClock.sleep(300);}
  throw new AssertionError(label+" — "+js(w,"document.body.innerText.slice(0,4000)"));
 }
 private void route(WebView w,String path)throws Exception{js(w,"location.hash="+org.json.JSONObject.quote(path));}
 private void click(WebView w,String text)throws Exception{
  String quoted=org.json.JSONObject.quote(text);
  String action="(()=>{const b=[...document.querySelectorAll('button,a')].find(v=>v.textContent.trim()==="+quoted+"&&v.getBoundingClientRect().width>0&&!v.disabled);if(!b)return false;b.click();return true})()";
  if(!Boolean.TRUE.equals(js(w,action)))throw new AssertionError("Missing control "+text);
 }
 private String labeledInputs(String label){
  // The required-field asterisk is presentation, not part of the field name.
  return "((label)=>[...document.querySelectorAll('label')].filter(v=>v.querySelector('span')?.textContent.trim().replace(/[*]$/,'').trim()===label.trim().replace(/[*]$/,'').trim()).map(v=>v.querySelector('input')).filter(i=>i&&!i.disabled&&!i.readOnly))("+org.json.JSONObject.quote(label)+")";
 }
 private void fill(WebView w,String label,String value)throws Exception{
  String script="(()=>{const matches="+labeledInputs(label)+";if(matches.length!==1)return false;const i=matches[0];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,"+org.json.JSONObject.quote(value)+");i.dispatchEvent(new Event('input',{bubbles:true}));return true})()";
  if(!Boolean.TRUE.equals(js(w,script)))throw new AssertionError("Missing input "+label);
 }
 private void clickPrefix(WebView w,String text)throws Exception{
  String q=org.json.JSONObject.quote(text);
  waitFor(w,"[...document.querySelectorAll('button,a')].some(v=>v.textContent.trim().startsWith("+q+")&&v.getBoundingClientRect().width>0&&!v.disabled)","Control "+text);
  if(!Boolean.TRUE.equals(js(w,"(()=>{const b=[...document.querySelectorAll('button,a')].find(v=>v.textContent.trim().startsWith("+q+")&&v.getBoundingClientRect().width>0&&!v.disabled);b.click();return true})()")))throw new AssertionError(text);
 }
 private void file(WebView w,String selector,String filename,String content,String mime)throws Exception{
  String script="(()=>{const el=document.querySelector("+org.json.JSONObject.quote(selector)+");if(!el)return false;const dt=new DataTransfer();dt.items.add(new File(["+org.json.JSONObject.quote(content)+"],"+org.json.JSONObject.quote(filename)+",{type:"+org.json.JSONObject.quote(mime)+"}));el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}));return true})()";
  if(!Boolean.TRUE.equals(js(w,script)))throw new AssertionError("Missing file input "+selector);
 }
 private void assertCount(WebView w)throws Exception{
  waitFor(w,"[...document.querySelectorAll('tbody tr')].some(r=>r.innerText.includes('JARD Smoke Item')&&[...r.cells].some(c=>c.innerText.trim()==='7'))","Saved physical quantity 7");
 }
 private void assertVariance(WebView w)throws Exception{
  waitFor(w,"[...document.querySelectorAll('tbody tr')].some(r=>r.innerText.includes('JARD Smoke Item')&&[...r.cells].some(c=>c.innerText.trim()==='-3')&&[...r.cells].some(c=>c.innerText.trim()==='-15.00'))","Inventory shortage -3 and value -15");
 }
 private android.view.accessibility.AccessibilityNodeInfo nativeNode(String label,boolean id){
  android.view.accessibility.AccessibilityNodeInfo root=getUiAutomation().getRootInActiveWindow();
  if(root==null||root.getPackageName()==null||!root.getPackageName().toString().endsWith("documentsui"))return null;
  if(id){for(String pkg:new String[]{"com.google.android.documentsui","com.android.documentsui"}){java.util.List<android.view.accessibility.AccessibilityNodeInfo> nodes=root.findAccessibilityNodeInfosByViewId(pkg+":id/"+label);for(android.view.accessibility.AccessibilityNodeInfo node:nodes)if(node.isVisibleToUser()&&node.isEnabled())return node;}}
  else{return findNative(root,label);}
  return null;
 }
 private android.view.accessibility.AccessibilityNodeInfo findNative(android.view.accessibility.AccessibilityNodeInfo n,String label){
  if(n==null)return null;
  if(n.isVisibleToUser()&&n.isEnabled()&&(label.equalsIgnoreCase(String.valueOf(n.getText()))||label.equalsIgnoreCase(String.valueOf(n.getContentDescription()))))return n;
  for(int i=0;i<n.getChildCount();i++){android.view.accessibility.AccessibilityNodeInfo found=findNative(n.getChild(i),label);if(found!=null)return found;}
  return null;
 }
 private void nativeClick(android.view.accessibility.AccessibilityNodeInfo n)throws Exception{
  String description=String.valueOf(n.getText())+" / "+n.getContentDescription()+" / "+n.getViewIdResourceName();
  for(android.view.accessibility.AccessibilityNodeInfo node=n;node!=null;node=node.getParent()){
   if(node.refresh()&&node.isEnabled()&&node.isVisibleToUser()&&node.isClickable()&&node.performAction(android.view.accessibility.AccessibilityNodeInfo.ACTION_CLICK)){SystemClock.sleep(450);return;}
  }
  android.graphics.Rect bounds=new android.graphics.Rect();n.getBoundsInScreen(bounds);
  if(bounds.isEmpty()||!n.isVisibleToUser())throw new AssertionError("Native control not clickable: "+description);
  long now=SystemClock.uptimeMillis();
  android.view.MotionEvent down=android.view.MotionEvent.obtain(now,now,android.view.MotionEvent.ACTION_DOWN,bounds.centerX(),bounds.centerY(),0);
  android.view.MotionEvent up=android.view.MotionEvent.obtain(now,now+80,android.view.MotionEvent.ACTION_UP,bounds.centerX(),bounds.centerY(),0);
  down.setSource(android.view.InputDevice.SOURCE_TOUCHSCREEN);up.setSource(android.view.InputDevice.SOURCE_TOUCHSCREEN);
  boolean ok;try{ok=getUiAutomation().injectInputEvent(down,true)&&getUiAutomation().injectInputEvent(up,true);}finally{down.recycle();up.recycle();}
  if(!ok)throw new AssertionError("Native tap failed: "+description);
  SystemClock.sleep(450);
 }
 private boolean visibleResource(android.view.accessibility.AccessibilityNodeInfo root,String id){
  if(root==null||root.getPackageName()==null)return false;
  for(android.view.accessibility.AccessibilityNodeInfo node:root.findAccessibilityNodeInfosByViewId(root.getPackageName()+":id/"+id)){
   if(node.isVisibleToUser()&&node.isEnabled())return true;
  }
  return false;
 }
 // A fixed set of surface codes, never the raw window text or a filename field.
 private String nativeSurface(android.view.accessibility.AccessibilityNodeInfo root){
  if(root==null||root.getPackageName()==null)return "NO_ACTIVE_WINDOW";
  String pkg=root.getPackageName().toString();
  if(pkg.equals("android")&&visibleResource(root,"aerr_wait")&&visibleResource(root,"aerr_close"))return "ANDROID_APP_NOT_RESPONDING";
  if(pkg.equals("com.android.printspooler")){
   if(visibleResource(root,"message")&&visibleResource(root,"action_button"))return "PRINT_SPOOLER_ERROR_ACTION";
   return "PRINT_SPOOLER_WITHOUT_DOCUMENT_PICKER";
  }
  if(pkg.endsWith(".documentsui"))return findFilenameEditor(root)!=null?"DOCUMENT_PICKER_NAME_EDITOR":"DOCUMENT_PICKER_WITHOUT_NAME_EDITOR";
  if(pkg.equals("com.jard.inventory"))return "APP_WINDOW";
  return "OTHER_WINDOW";
 }
 private String currentNativeSurface(){return "JARD_NATIVE_SURFACE="+nativeSurface(getUiAutomation().getRootInActiveWindow());}
 private android.view.accessibility.AccessibilityNodeInfo awaitNative(String id,String label)throws Exception{
  long end=SystemClock.elapsedRealtime()+30000;
  while(SystemClock.elapsedRealtime()<end){android.view.accessibility.AccessibilityNodeInfo n=nativeNode(id,true);if(n==null)n=nativeNode(label,false);if(n!=null&&n.isEnabled())return n;SystemClock.sleep(250);}
  throw new AssertionError("Native document picker control missing: "+label+" — "+currentNativeSurface());
 }
 private void saveDocument()throws Exception{
  awaitNative("action_menu_save","Save");
  // Explicitly choose Downloads rather than relying on a remembered directory.
  android.view.accessibility.AccessibilityNodeInfo menu=nativeNode("Show roots",false);
  if(menu==null)menu=nativeNode("Open navigation drawer",false);
  if(menu==null)menu=nativeNode("toolbar",true)==null?null:nativeNode("Show roots",false);
  if(menu!=null&&nativeNode("Downloads",false)==null){nativeClick(menu);nativeClick(awaitNative("jard_nonexistent","Downloads"));}
  nativeClick(awaitNative("action_menu_save","Save"));
  long end=SystemClock.elapsedRealtime()+30000;
  while(SystemClock.elapsedRealtime()<end){android.view.accessibility.AccessibilityNodeInfo root=getUiAutomation().getRootInActiveWindow();if(root!=null&&"com.jard.inventory".contentEquals(root.getPackageName()))return;SystemClock.sleep(300);}
  throw new AssertionError("Save picker did not return to JARD");
 }
 private void exportField(WebView w,String format)throws Exception{
  if(!Boolean.TRUE.equals(js(w,"(()=>{const el=document.querySelector('select[aria-label=\\\"Export format\\\"]');if(!el)return false;el.value="+org.json.JSONObject.quote(format)+";el.dispatchEvent(new Event('change',{bubbles:true}));return true})()")))throw new AssertionError("Export format");
  click(w,"تصدير");saveDocument();SystemClock.sleep(1200);
 }
 private void fileAcceptance(WebView w)throws Exception{
  android.accessibilityservice.AccessibilityServiceInfo info=getUiAutomation().getServiceInfo();info.flags|=android.accessibilityservice.AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS;getUiAutomation().setServiceInfo(info);
  route(w,"/sessions");waitFor(w,contains("JARD Smoke Audit"),"Existing session");
  clickPrefix(w,"JARD Smoke Audit");assertCount(w);
  exportField(w,"jard");exportField(w,"xlsx");
  route(w,"/settings");waitFor(w,contains("النسخ الاحتياطي الميداني"),"Field backup screen");
  click(w,"تنزيل نسخة");saveDocument();waitFor(w,contains("تم تجهيز تنزيل النسخة"),"Backup saved acknowledgement");
  route(w,"/accounting");waitFor(w,contains("كلمة مرور الخزنة المحلية"),"Vault screen");
  fill(w,"كلمة مرور الخزنة المحلية","jard-smoke-password");click(w,"فتح الخزنة");waitFor(w,contains("JARD Smoke Reconciliation"),"Vault unlocked for export");
  clickPrefix(w,"JARD Smoke Reconciliation");click(w,"المطابقات والفروقات");assertVariance(w);
  click(w,"تصدير Excel");saveDocument();SystemClock.sleep(1200);
  click(w,"تنزيل نسخة مشفرة");saveDocument();waitFor(w,contains("تحقق من حفظ الملف"),"Encrypted backup saved acknowledgement");
  click(w,"قفل");
 }
 private void enableNativeIds(){
  android.accessibilityservice.AccessibilityServiceInfo info=getUiAutomation().getServiceInfo();
  info.flags|=android.accessibilityservice.AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS;getUiAutomation().setServiceInfo(info);
 }
 private void chooserTouch(long started,int action,float x,float y)throws Exception{
  android.view.MotionEvent event=android.view.MotionEvent.obtain(started,SystemClock.uptimeMillis(),action,x,y,0);
  event.setSource(android.view.InputDevice.SOURCE_TOUCHSCREEN);
  try{if(!getUiAutomation().injectInputEvent(event,true))throw new AssertionError("Restore touchscreen event failed: "+action);}
  finally{event.recycle();}
 }
 private void openDocument(WebView w,String selector,String filename)throws Exception{
  if(filename.isEmpty())throw new AssertionError("Missing exported filename");
  String q=org.json.JSONObject.quote(selector);
  // Use a genuine touch gesture on the input or its visible label.
  Object point=js(w,"(()=>{const el=document.querySelector("+q+");if(!el)return null;const target=el.classList.contains('sr-only')?(el.closest('label')||el):el;target.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});const r=target.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;const hit=document.elementFromPoint(x,y);return [x,y,devicePixelRatio,!!hit&&target.contains(hit)]})()");
  if(!(point instanceof org.json.JSONArray))throw new AssertionError("Missing restore input");
  org.json.JSONArray coords=(org.json.JSONArray)point;
  if(!coords.getBoolean(3))throw new AssertionError("Restore input is covered or outside the WebView viewport: "+coords);
  int[] origin=new int[2];runOnMainSync(()->w.getLocationOnScreen(origin));
  final double targetX=coords.getDouble(0),targetY=coords.getDouble(1),scale=coords.getDouble(2);
  float x=(float)(origin[0]+targetX*scale),y=(float)(origin[1]+targetY*scale);
  js(w,"(()=>{window.__jardChooserTrace=[];window.__jardChooserAbort=new AbortController();"+
   "const el=document.querySelector("+q+");for(const type of ['pointerdown','pointerup','click'])"+
   "document.addEventListener(type,e=>{const trace=window.__jardChooserTrace;if(trace.length<12)"+
   "trace.push({type:e.type,target:e.target.tagName,isInput:e.target===el,inLabel:!!el.closest('label')?.contains(e.target),"+
   "trusted:e.isTrusted,activation:navigator.userActivation?.isActive,x:e.clientX,y:e.clientY});},"+
   "{capture:true,passive:true,signal:window.__jardChooserAbort.signal});return true})()");
  // Measure Chromium's actual native-to-DOM mapping. A canceled pointer
  // never clicks or opens the picker, and must not produce user activation.
  long probeTime=SystemClock.uptimeMillis();
  chooserTouch(probeTime,android.view.MotionEvent.ACTION_DOWN,x,y);
  try{
   waitFor(w,"window.__jardChooserTrace?.some(e=>e.type==='pointerdown'&&e.trusted)","Trusted restore pointer calibration");
  }finally{chooserTouch(probeTime,android.view.MotionEvent.ACTION_CANCEL,x,y);}
  Object measured=js(w,"(()=>{const e=window.__jardChooserTrace.find(v=>v.type==='pointerdown'&&v.trusted);return [e.x,e.y]})()");
  if(!(measured instanceof org.json.JSONArray))throw new AssertionError("Missing trusted restore pointer coordinates");
  org.json.JSONArray actual=(org.json.JSONArray)measured;
  double dx=targetX-actual.getDouble(0),dy=targetY-actual.getDouble(1);
  if(Math.abs(dx)>96||Math.abs(dy)>96)throw new AssertionError("Unexpected WebView restore translation: "+actual+" vs "+coords);
  x+=dx*scale;y+=dy*scale;
  js(w,"window.__jardChooserTrace.length=0;true");
  final android.webkit.WebChromeClient[] original=new android.webkit.WebChromeClient[1];
  final java.util.concurrent.atomic.AtomicReference<String> nativeTrace=new java.util.concurrent.atomic.AtomicReference<>("not-called");
  runOnMainSync(()->{
   original[0]=w.getWebChromeClient();
   w.setWebChromeClient(new android.webkit.WebChromeClient(){
    @Override public boolean onShowFileChooser(WebView view,android.webkit.ValueCallback<android.net.Uri[]> cb,FileChooserParams params){
     nativeTrace.set("entered");
     boolean handled=original[0].onShowFileChooser(view,cb,params);
     nativeTrace.set("handled="+handled);
     return handled;
    }
   });
  });
  try{
   long now=SystemClock.uptimeMillis();
   chooserTouch(now,android.view.MotionEvent.ACTION_DOWN,x,y);
   SystemClock.sleep(80);
   chooserTouch(now,android.view.MotionEvent.ACTION_UP,x,y);
   // Wait for the actual picker opened by the original app callback.
   awaitNative("toolbar","Recent");
  }catch(AssertionError failure){
   Object trace="unavailable";
   try{trace=js(w,"JSON.stringify(window.__jardChooserTrace)");}catch(Exception|AssertionError ignored){}
   throw new AssertionError("Restore trusted tap ("+x+","+y+") from measured WebView origin ("+origin[0]+","+origin[1]+
    "), JARD_CHOOSER_TRACE native="+nativeTrace.get()+" web="+trace+": "+failure.getMessage(),failure);
  }finally{
    runOnMainSync(()->w.setWebChromeClient(original[0]));
    try{js(w,"window.__jardChooserAbort?.abort();delete window.__jardChooserAbort;delete window.__jardChooserTrace;true");}
    catch(Exception|AssertionError ignored){}
  }
  android.view.accessibility.AccessibilityNodeInfo menu=nativeNode("Show roots",false);
  if(menu==null)menu=nativeNode("Open navigation drawer",false);
  if(menu!=null&&nativeNode("Downloads",false)==null){nativeClick(menu);nativeClick(awaitNative("jard_nonexistent","Downloads"));}
  nativeClick(awaitNative("jard_nonexistent",filename));
 }
 private void restoreAcceptance(WebView w)throws Exception{
  enableNativeIds();
  if(Boolean.TRUE.equals(js(w,contains("JARD Smoke Company"))))throw new AssertionError("Restore must start from cleared data");
  route(w,"/settings");waitFor(w,contains("النسخ الاحتياطي الميداني"),"Empty backup screen");
  openDocument(w,"input[aria-label='اختيار نسخة للاستعادة']",fieldFile);
  waitFor(w,contains("معاينة النسخة بعد التحقق"),"Validated real field backup");
  click(w,"استعادة");waitFor(w,contains("تمت الاستعادة بنجاح"),"Field backup restored");
  route(w,"/sessions");waitFor(w,contains("JARD Smoke Audit"),"Restored audit");
  clickPrefix(w,"JARD Smoke Audit");assertCount(w);assertStoredEvidence(w);waitFor(w,contains("مسلمة"),"Restored delivered status");
  route(w,"/accounting");waitFor(w,contains("كلمة مرور الخزنة المحلية"),"Empty vault screen");
  openDocument(w,"input[accept*='jardvault']",vaultFile);
  waitFor(w,"!!document.querySelector('input[aria-label=\\\"كلمة مرور النسخة\\\"]')","Encrypted backup selected");
  // Set the password through the real React input. Confirmation is exercised
  // separately from the document picker; the test accepts the restore prompt.
  if(!Boolean.TRUE.equals(js(w,"(()=>{const i=document.querySelector('input[aria-label=\\\"كلمة مرور النسخة\\\"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'jard-smoke-password');i.dispatchEvent(new Event('input',{bubbles:true}));window.confirm=()=>true;return true})()")))throw new AssertionError("Backup password");
  click(w,"استعادة الخزنة");waitFor(w,contains("تمت الاستعادة. افتح الخزنة"),"Encrypted backup restored");
  fill(w,"كلمة مرور الخزنة المحلية","jard-smoke-password");click(w,"فتح الخزنة");
  waitFor(w,contains("JARD Smoke Reconciliation"),"Restored accounting reconciliation");
  clickPrefix(w,"JARD Smoke Reconciliation");click(w,"المطابقات والفروقات");assertVariance(w);click(w,"قفل");
 }
 private void captureEvidence(WebView w)throws Exception{
  // Real WebView getUserMedia and MediaRecorder, using the emulator's
  // virtual camera and microphone. No generated blobs or mocked streams.
  waitFor(w,contains("فتح كاميرا الأدلة"),"Evidence camera supported");
  click(w,"فتح كاميرا الأدلة");
  waitFor(w,"(()=>{const v=document.querySelector('video[aria-label=\\\"معاينة كاميرا الأدلة\\\"]');return !!v&&v.videoWidth>0&&v.videoHeight>0&&v.srcObject?.getVideoTracks().some(t=>t.readyState==='live')})()","Virtual camera live frames");
  js(w,"window.__jardTestCamera=document.querySelector('video[aria-label=\\\"معاينة كاميرا الأدلة\\\"]').srcObject");
  clickPrefix(w,"التقاط الدليل");
  waitFor(w,"!!document.querySelector('img[alt=\\\"صورة جديدة\\\"]')&&window.__jardTestCamera.getTracks().every(t=>t.readyState==='ended')","Captured photo and released camera");
  clickPrefix(w,"تسجيل ملاحظة");
  waitFor(w,contains("إيقاف التسجيل"),"Audio recorder active");
  SystemClock.sleep(3000);
  try {
   clickPrefix(w,"إيقاف التسجيل");
   waitFor(w,"!!document.querySelector('audio[aria-label=\\\"تسجيل جديد\\\"]')","Recorded audio clip");
  } catch (AssertionError failure) {
   // Probe the same app UID only after the WebView check has failed.
   // This cannot satisfy any WebView, export, or restore assertion.
   throw new AssertionError(failure.getMessage()+"\nJARD_NATIVE_MIC_DIAGNOSTIC "+nativeMicDiagnostic(),failure);
  }
 }
 private String nativeMicDiagnostic(){
  final StringBuilder result=new StringBuilder();
  android.media.AudioRecord recorder=null;
  try {
   android.content.Context context=getTargetContext();
   boolean granted=context.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)
    ==android.content.pm.PackageManager.PERMISSION_GRANTED;
   android.app.AppOpsManager ops=context.getSystemService(android.app.AppOpsManager.class);
   result.append("permission=").append(granted).append(" appOp=")
    .append(ops==null?-1:ops.unsafeCheckOpNoThrow(android.app.AppOpsManager.OPSTR_RECORD_AUDIO,
      android.os.Process.myUid(),context.getPackageName()));
   if(!granted)return result.toString();
   final int rate=48000, channel=android.media.AudioFormat.CHANNEL_IN_MONO;
   final int format=android.media.AudioFormat.ENCODING_PCM_16BIT;
   int minBuffer=android.media.AudioRecord.getMinBufferSize(rate,channel,format);
   result.append(" minBuffer=").append(minBuffer);
   if(minBuffer<=0)return result.toString();
   recorder=new android.media.AudioRecord(android.media.MediaRecorder.AudioSource.MIC,
    rate,channel,format,Math.max(minBuffer,4096));
   result.append(" init=").append(recorder.getState());
   if(recorder.getState()!=android.media.AudioRecord.STATE_INITIALIZED)return result.toString();
   recorder.startRecording();
   result.append(" recording=").append(recorder.getRecordingState());
   long end=SystemClock.elapsedRealtime()+2000;
   short[] samples=new short[1024];
   int total=0, nonzero=0, readError=0;
   while(SystemClock.elapsedRealtime()<end){
    int count=recorder.read(samples,0,samples.length,android.media.AudioRecord.READ_NON_BLOCKING);
    if(count<0){readError=count;break;}
    total+=count;
    for(int i=0;i<count;i++)if(samples[i]!=0)nonzero++;
    SystemClock.sleep(10);
   }
   android.media.AudioDeviceInfo route=recorder.getRoutedDevice();
   android.media.AudioRecordingConfiguration config=recorder.getActiveRecordingConfiguration();
   return result.append(" pcmSamples=").append(total).append(" nonzeroSamples=").append(nonzero)
    .append(" readError=").append(readError).append(" routeType=").append(route==null?-1:route.getType())
    .append(" clientSilenced=").append(config==null?"unknown":String.valueOf(config.isClientSilenced())).toString();
  } catch(RuntimeException error) {
   return result.append(" exception=").append(error.getClass().getSimpleName()).append(": ")
    .append(error.getMessage()).toString();
  } finally {
   if(recorder!=null){
    try{if(recorder.getRecordingState()==android.media.AudioRecord.RECORDSTATE_RECORDING)recorder.stop();}
    catch(RuntimeException ignored){}
    try{recorder.release();}catch(RuntimeException ignored){}
   }
  }
 }
 private void assertStoredEvidence(WebView w)throws Exception{
  if(!mediaRequired)return;
  js(w,"window.__jardEvidenceOK=false;(()=>{const req=indexedDB.open('jard-field-v2');req.onsuccess=()=>{const db=req.result;const tx=db.transaction(['sessions','counts','evidence','audio']);const data={};for(const name of ['sessions','counts','evidence','audio']){const q=tx.objectStore(name).getAll();q.onsuccess=()=>data[name]=q.result;}tx.oncomplete=()=>{db.close();const s=data.sessions.find(s=>s.name==='JARD Smoke Audit');const c=data.counts.find(c=>c.sessionId===s?.id&&c.qty===7);const p=data.evidence.filter(p=>p.countId===c?.id),a=data.audio.filter(a=>a.countId===c?.id);window.__jardEvidenceOK=p.length===1&&p[0].blob instanceof Blob&&p[0].blob.size>0&&p[0].blob.type==='image/jpeg'&&a.length===1&&a[0].blob instanceof Blob&&a[0].blob.size>12;};};})()");
  waitFor(w,"window.__jardEvidenceOK===true","Persisted photo and audio tied to exact count");
 }
 private String windowSummary(android.view.accessibility.AccessibilityNodeInfo n,int depth){
  if(n==null||depth>7)return "";
  StringBuilder b=new StringBuilder();
  if(n.isVisibleToUser())b.append(n.getPackageName()).append(" ").append(n.getViewIdResourceName()).append(" ").append(n.getText()).append(" ").append(n.getContentDescription()).append(" enabled=").append(n.isEnabled()).append("; ");
  for(int i=0;i<n.getChildCount()&&b.length()<6500;i++)b.append(windowSummary(n.getChild(i),depth+1));
  return b.toString();
 }
 private android.view.accessibility.AccessibilityNodeInfo findPrintSave(android.view.accessibility.AccessibilityNodeInfo root){
  if(root==null||root.getPackageName()==null||!root.getPackageName().toString().contains("printspooler"))return null;
  // Android's generic action_button can be Retry, never a PDF save control.
  for(String id:new String[]{"print_button","save_button"}){
   for(android.view.accessibility.AccessibilityNodeInfo n:root.findAccessibilityNodeInfosByViewId(root.getPackageName()+":id/"+id))if(n.isEnabled()&&n.isVisibleToUser())return n;
  }
  for(String label:new String[]{"Save","Save PDF","Save to PDF","حفظ","حفظ بتنسيق PDF"}){
   android.view.accessibility.AccessibilityNodeInfo n=findNative(root,label);
   if(n!=null&&n.isClickable()&&n.isEnabled())return n;
  }
  return null;
 }
 private android.view.accessibility.AccessibilityNodeInfo findFilenameEditor(android.view.accessibility.AccessibilityNodeInfo root){
  if(root==null)return null;
  String id=String.valueOf(root.getViewIdResourceName()).toLowerCase(java.util.Locale.ROOT);
  if(root.isVisibleToUser()&&root.isEnabled()&&root.isEditable()&&!id.contains("search")&&!id.contains("folder"))return root;
  for(int i=0;i<root.getChildCount();i++){
   android.view.accessibility.AccessibilityNodeInfo found=findFilenameEditor(root.getChild(i));
   if(found!=null)return found;
  }
  return null;
 }
 private android.view.accessibility.AccessibilityNodeInfo pdfDestination(android.view.accessibility.AccessibilityNodeInfo root){
  for(String label:new String[]{"Save as PDF","Save to PDF","حفظ بتنسيق PDF","حفظ كملف PDF"}){
   android.view.accessibility.AccessibilityNodeInfo option=findNative(root,label);if(option!=null)return option;
  }
  return null;
 }
 private boolean hasVisiblePrintView(android.view.accessibility.AccessibilityNodeInfo root,String id){
  if(root==null||root.getPackageName()==null||!root.getPackageName().toString().contains("printspooler"))return false;
  for(android.view.accessibility.AccessibilityNodeInfo node:root.findAccessibilityNodeInfosByViewId(root.getPackageName()+":id/"+id))
   if(node.isVisibleToUser())return true;
  return false;
 }
 private void tracePrintSaveState(boolean saveEnabled,String fixture){
  android.view.accessibility.AccessibilityNodeInfo root=getUiAutomation().getRootInActiveWindow();
  android.util.Log.i("JARDPrintSmoke","before_save fixture="+fixture+" surface="+nativeSurface(root)
   +" preview_list_visible="+hasVisiblePrintView(root,"preview_content")
   +" page_label_visible="+hasVisiblePrintView(root,"page_number")
   +" save_enabled="+saveEnabled);
 }
 private void savePdf(String filename)throws Exception{
  long end=SystemClock.elapsedRealtime()+60000;
  android.view.accessibility.AccessibilityNodeInfo save=null;
  boolean destinationOpened=false;
  while(SystemClock.elapsedRealtime()<end){
   android.view.accessibility.AccessibilityNodeInfo root=getUiAutomation().getRootInActiveWindow();
   if(root!=null&&root.getPackageName()!=null&&root.getPackageName().toString().contains("printspooler")){
    java.util.List<android.view.accessibility.AccessibilityNodeInfo> controls=root.findAccessibilityNodeInfosByViewId(root.getPackageName()+":id/destination_spinner");
    android.view.accessibility.AccessibilityNodeInfo spinner=controls.isEmpty()?null:controls.get(0);
    if(spinner!=null&&pdfDestination(spinner)!=null&&!destinationOpened){
     save=findPrintSave(root);
     if(save!=null)break;
    }else if(destinationOpened){
     android.view.accessibility.AccessibilityNodeInfo option=pdfDestination(root);
     if(option!=null){
      nativeClick(option);
      destinationOpened=false;
     }
    }else if(spinner!=null&&spinner.isEnabled()&&spinner.isVisibleToUser()){
     nativeClick(spinner);
     destinationOpened=true;
    }
   }
   SystemClock.sleep(400);
  }
  if(save==null)throw new AssertionError("Confirmed PDF destination and native Save control not ready for "+filename+": "+currentNativeSurface());
  // Use Android's accessible native button action, not a tap on a transient
  // preview/Retry control. The real DocumentsUI write remains mandatory.
  String fixture=filename.endsWith("-Field.pdf")?"field":"accounting";
  tracePrintSaveState(save.isEnabled(),fixture);
  if(!save.performAction(android.view.accessibility.AccessibilityNodeInfo.ACTION_CLICK))
   throw new AssertionError("Native Save action failed for "+filename);
  // DocumentsUI versions differ in title resource ID and may display
  // "JARD" without the automatically appended .pdf extension.
  long namingEnd=SystemClock.elapsedRealtime()+45000;
  boolean named=false;
  while(SystemClock.elapsedRealtime()<namingEnd){
   android.view.accessibility.AccessibilityNodeInfo root=getUiAutomation().getRootInActiveWindow();
   if(root!=null&&root.getPackageName()!=null&&root.getPackageName().toString().endsWith("documentsui")){
    android.view.accessibility.AccessibilityNodeInfo name=findFilenameEditor(root);
    if(name!=null){
     Bundle args=new Bundle();args.putCharSequence(android.view.accessibility.AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE,filename);
     if(name.performAction(android.view.accessibility.AccessibilityNodeInfo.ACTION_SET_TEXT,args)){
      SystemClock.sleep(350);
      android.view.accessibility.AccessibilityNodeInfo current=findFilenameEditor(getUiAutomation().getRootInActiveWindow());
      String actual=current==null?"":String.valueOf(current.getText());
      if(actual.equals(filename)||actual.equals(filename.replaceFirst("[.]pdf$",""))){named=true;break;}
     }
    }
   }
   SystemClock.sleep(300);
  }
  android.util.Log.i("JARDPrintSmoke","after_save fixture="+fixture+" editor_ready="+named
   +" surface="+nativeSurface(getUiAutomation().getRootInActiveWindow()));
  if(!named)throw new AssertionError("PDF filename editor not ready for "+filename+": "+currentNativeSurface());
  saveDocument();
 }
 private void pdfAcceptance(WebView w)throws Exception{
  enableNativeIds();
  route(w,"/sessions");waitFor(w,contains("JARD Smoke Audit"),"Field audit for PDF");
  clickPrefix(w,"JARD Smoke Audit");assertCount(w);
  click(w,"تقرير PDF");waitFor(w,"!!document.querySelector('.jard-report-paper')&&"+contains("JARD Smoke Item"),"Field print preview");
  click(w,"طباعة / حفظ PDF");savePdf("JARD-Smoke-Field.pdf");
  click(w,"إغلاق");
  accountingPdfAcceptance(w);
 }
 private void accountingPdfAcceptance(WebView w)throws Exception{
  enableNativeIds();
  route(w,"/accounting");waitFor(w,contains("كلمة مرور الخزنة المحلية"),"Vault screen for PDF");
  fill(w,"كلمة مرور الخزنة المحلية","jard-smoke-password");click(w,"فتح الخزنة");
  waitFor(w,contains("JARD Smoke Reconciliation"),"Accounting PDF session");
  clickPrefix(w,"JARD Smoke Reconciliation");click(w,"المطابقات والفروقات");assertVariance(w);
  click(w,"تقرير PDF");waitFor(w,"!!document.querySelector('.jard-report-paper')&&"+contains("JARD Smoke Item"),"Accounting print preview");
  click(w,"طباعة / حفظ PDF");savePdf("JARD-Smoke-Accounting.pdf");
  click(w,"إغلاق");click(w,"قفل");
 }
 private String contains(String s){return "document.body.innerText.includes("+org.json.JSONObject.quote(s)+")";}
 @Override public void onStart(){
  Bundle result=new Bundle();Activity activity=null;
  try{
   Intent intent=new Intent().setClassName(getTargetContext(),"com.jard.inventory.MainActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
   activity=startActivitySync(intent);final Activity a=activity;WebView[] holder=new WebView[1];runOnMainSync(()->holder[0]=find(a.getWindow().getDecorView()));WebView w=holder[0];if(w==null)throw new AssertionError("Missing WebView");
   waitFor(w,contains("لوحة العمل"),"Offline home did not load");
   waitFor(w,"window.isSecureContext&&!!crypto.subtle&&!!indexedDB&&!!window.JardAndroid","Local secure context and native bridge");
   route(w,"/companies");waitFor(w,"location.hash.includes('companies')&&!!document.querySelector('h1')&&document.querySelector('h1').textContent.includes('الشركات')","Companies route");
   if("pdf".equals(phase)){pdfAcceptance(w);}
   else if("pdf-accounting".equals(phase)){accountingPdfAcceptance(w);}
   else if("restore".equals(phase)){restoreAcceptance(w);}
   else if("files".equals(phase)){fileAcceptance(w);}
   else if("create".equals(phase)){
    click(w,"إضافة شركة");waitFor(w,labeledInputs("الاسم العربي")+".length===1","Company name input");
    fill(w,"الاسم العربي","JARD Smoke Company");click(w,"حفظ");waitFor(w,contains("JARD Smoke Company"),"Company creation");
    route(w,"/import");waitFor(w,"!!document.querySelector('input[type=file][accept*=csv]')","Catalog import input");
    file(w,"input[type=file][accept*=csv]","catalog.csv","name,code,barcode,unit,bookQty,unitCost\nJARD Smoke Item,SMOKE001,001234,piece,999,888","text/csv");
    clickPrefix(w,"اعتماد الاستيراد");waitFor(w,contains("تم استيراد 1"),"Catalog imported");
    route(w,"/sessions/new");waitFor(w,"[...document.querySelectorAll('label span')].some(v=>v.textContent==='اسم العملية')","New audit form");
    fill(w,"اسم العملية","JARD Smoke Audit");fill(w,"المسؤول","Test reviewer");click(w,"بدء الجرد");waitFor(w,"location.hash.includes('/sessions/')&&!location.hash.includes('/new')&&"+contains("JARD Smoke Audit"),"Audit creation");
    click(w,"مسح وتسجيل");waitFor(w,"!!document.querySelector('input[aria-label=\"البحث أو الباركود\"]')","Scanner manual search");
    if(!Boolean.TRUE.equals(js(w,"(()=>{const i=document.querySelector('input[aria-label=\"البحث أو الباركود\"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'001234');i.dispatchEvent(new Event('input',{bubbles:true}));return true})()")))throw new AssertionError("Barcode input");
    clickPrefix(w,"JARD Smoke Item ·");waitFor(w,"[...document.querySelectorAll('label span')].some(v=>v.textContent.trim()==='الكمية الفعلية *')","Count editor");
    fill(w,"الكمية الفعلية *","7");fill(w,"الملاحظات","Smoke evidence");
    if(mediaRequired)captureEvidence(w);
    click(w,"تسجيل الكمية");assertCount(w);assertStoredEvidence(w);
    click(w,"إكمال الجرد");waitFor(w,"[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='تسليم وقفل')","Completed status");
    click(w,"تسليم وقفل");waitFor(w,contains("مسلمة"),"Delivered status");assertCount(w);
    click(w,"تقرير PDF");waitFor(w,"!!document.querySelector('.jard-print-portal')&&"+contains("JARD Smoke Item"),"Field report preview");
    click(w,"إغلاق");
    // Read real persisted rows, without changing them, to make the test handoff JSON.
    js(w,"window.__smokeBundle=null;(()=>{const req=indexedDB.open('jard-field-v2');req.onsuccess=()=>{const db=req.result;const tx=db.transaction(['companies','sessions','counts','locations','auditLog','evidence','audio']);const data={};for(const name of ['companies','sessions','counts','locations','auditLog','evidence','audio']){const q=tx.objectStore(name).getAll();q.onsuccess=()=>data[name]=q.result;}tx.oncomplete=async()=>{db.close();const s=data.sessions.find(s=>s.name==='JARD Smoke Audit');const c=data.companies.find(c=>c.id===s.companyId);const counts=data.counts.filter(x=>x.sessionId===s.id);const ids=new Set(counts.map(x=>x.id));const serialize=async p=>{const bytes=new Uint8Array(await p.blob.arrayBuffer());let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));return {id:p.id,countId:p.countId,at:p.at,mime:p.blob.type,data:btoa(raw)}};window.__smokeBundle=JSON.stringify({schemaVersion:2,exportId:crypto.randomUUID(),exportedAt:new Date().toISOString(),company:{id:c.id,name:c.nameAr},session:s,catalog:s.catalog,counts,locations:data.locations.filter(x=>x.companyId===c.id),auditLog:data.auditLog.filter(x=>x.sessionId===s.id),photos:await Promise.all(data.evidence.filter(p=>ids.has(p.countId)).map(serialize)),audio:await Promise.all(data.audio.filter(p=>ids.has(p.countId)).map(serialize))});};};})()");
    waitFor(w,"typeof window.__smokeBundle==='string'","Read-only field handoff fixture");
    String bundle=(String)js(w,"window.__smokeBundle");
    if(bundle.contains("bookQty")||bundle.contains("unitCost"))throw new AssertionError("Financial data leaked into field handoff");
    route(w,"/accounting");waitFor(w,contains("كلمة مرور الخزنة المحلية"),"Vault password screen");
    fill(w,"كلمة مرور الخزنة المحلية","jard-smoke-password");click(w,"فتح الخزنة");waitFor(w,contains("مطابقة جديدة"),"Vault unlocked");
    click(w,"مطابقة جديدة");fill(w,"اسم المطابقة","JARD Smoke Reconciliation");click(w,"إنشاء المطابقة");
    waitFor(w,"!!document.querySelector('input[aria-label=\"حزمة الجرد\"]')","Accounting sources");
    file(w,"input[aria-label=\"حزمة الجرد\"]","field.json",bundle,"application/json");
    waitFor(w,contains("JARD Smoke Audit"),"Imported actual field records");
    String date=(String)js(w,"new Date().toISOString().slice(0,10)");
    file(w,"input[aria-label=\"ملف الأرصدة الدفترية\"]","book.csv","name,code,unit,bookQty,unitCost,balanceDate,currency\nJARD Smoke Item,SMOKE001,piece,10,5,"+date+",SAR","text/csv");
    waitFor(w,"[...document.querySelectorAll('button')].some(b=>b.textContent.trim().startsWith('اعتماد الاستيراد')&&!b.disabled&&b.getBoundingClientRect().width>0)","Book import preview");clickPrefix(w,"اعتماد الاستيراد");waitFor(w,contains("كشف محفوظ غير قابل للتعديل"),"Book snapshot saved");
    click(w,"المطابقات والفروقات");click(w,"تنفيذ المطابقة الأولية");assertVariance(w);
    click(w,"قفل");waitFor(w,contains("كلمة مرور الخزنة المحلية"),"Vault locked");

   }else{
    waitFor(w,contains("JARD Smoke Company"),"Company persisted after force stop");
    route(w,"/sessions");waitFor(w,contains("JARD Smoke Audit"),"Audit persisted after force stop");
    clickPrefix(w,"JARD Smoke Audit");assertCount(w);assertStoredEvidence(w);waitFor(w,contains("مسلمة"),"Delivery persisted");
    route(w,"/accounting");waitFor(w,contains("كلمة مرور الخزنة المحلية"),"Vault requires password after restart");
    fill(w,"كلمة مرور الخزنة المحلية","jard-smoke-password");click(w,"فتح الخزنة");waitFor(w,contains("JARD Smoke Reconciliation"),"Encrypted reconciliation persisted");
    clickPrefix(w,"JARD Smoke Reconciliation");click(w,"المطابقات والفروقات");assertVariance(w);
    click(w,"قفل");
   }
   route(w,"/settings");waitFor(w,contains("نسخة Android المحلية"),"Local Android settings");
   runOnMainSync(()->a.setRequestedOrientation(android.content.pm.ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE));
   waitFor(w,"innerWidth>innerHeight&&"+contains("نسخة Android المحلية"),"Landscape layout");
   waitFor(w,"document.documentElement.scrollWidth<=innerWidth+2","No horizontal page overflow in landscape");
   result.putString("stream","\nJARD_SMOKE_PASS "+phase+"\n");finish(Activity.RESULT_OK,result);
  }catch(Throwable e){result.putString("stream","\nJARD_SMOKE_FAIL "+phase+": "+e+"\n");finish(Activity.RESULT_CANCELED,result);}
  finally{if(activity!=null){Activity a=activity;runOnMainSync(a::finish);}}
 }
}
