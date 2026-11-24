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
 @Override public void onCreate(Bundle args){super.onCreate(args);phase=args.getString("phase","create");start();}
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
  throw new AssertionError(label+" — "+js(w,"document.body.innerText.slice(0,1200)"));
 }
 private void route(WebView w,String path)throws Exception{js(w,"location.hash="+org.json.JSONObject.quote(path));}
 private void click(WebView w,String text)throws Exception{
  String quoted=org.json.JSONObject.quote(text);
  String action="(()=>{const b=[...document.querySelectorAll('button,a')].find(v=>v.textContent.trim()==="+quoted+"&&v.getBoundingClientRect().width>0&&!v.disabled);if(!b)return false;b.click();return true})()";
  if(!Boolean.TRUE.equals(js(w,action)))throw new AssertionError("Missing control "+text);
 }
 private void fill(WebView w,String label,String value)throws Exception{
  String script="(()=>{const l=[...document.querySelectorAll('label')].find(v=>v.querySelector('span')?.textContent.trim()==="+org.json.JSONObject.quote(label)+");const i=l?.querySelector('input');if(!i)return false;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,"+org.json.JSONObject.quote(value)+");i.dispatchEvent(new Event('input',{bubbles:true}));return true})()";
  if(!Boolean.TRUE.equals(js(w,script)))throw new AssertionError("Missing input "+label);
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
   if("create".equals(phase)){
    click(w,"إضافة شركة");waitFor(w,"[...document.querySelectorAll('label span')].some(v=>v.textContent==='الاسم العربي')","Company form");
    fill(w,"الاسم العربي","JARD Smoke Company");click(w,"حفظ");waitFor(w,contains("JARD Smoke Company"),"Company creation");
    route(w,"/sessions/new");waitFor(w,"[...document.querySelectorAll('label span')].some(v=>v.textContent==='اسم العملية')","New audit form");
    fill(w,"اسم العملية","JARD Smoke Audit");fill(w,"المسؤول","Test reviewer");click(w,"بدء الجرد");waitFor(w,"location.hash.includes('/sessions/')&&!location.hash.includes('/new')&&"+contains("JARD Smoke Audit"),"Audit creation");
   }else{
    waitFor(w,contains("JARD Smoke Company"),"Company persisted after force stop");
    route(w,"/sessions");waitFor(w,contains("JARD Smoke Audit"),"Audit persisted after force stop");
    waitFor(w,"[...document.querySelectorAll('a')].some(v=>v.textContent.includes('JARD Smoke Audit'))","Persisted audit link");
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
