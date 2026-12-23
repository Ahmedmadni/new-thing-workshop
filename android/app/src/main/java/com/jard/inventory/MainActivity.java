package com.jard.inventory;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.*;
import android.print.*;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import java.io.*;
import java.util.*;
import org.json.JSONObject;

public class MainActivity extends Activity {
 private static final String HOST="appassets.androidplatform.net", ROOT="https://"+HOST+"/";
 private static final int PICK=40,SAVE=41,MEDIA=42;
 private static final long LIMIT=160L*1024*1024;
 private WebView web;
 private ValueCallback<Uri[]> chooser;
 private PermissionRequest media;
 private Export pending;
 private final class Export {
  final String id,name,mime; final long size; final File file; long written=0; boolean picking=false;
  Export(String id,String name,String mime,long size) throws IOException {this.id=id;this.name=name;this.mime=mime;this.size=size;file=File.createTempFile("jard-export-", ".tmp",getCacheDir());}
 }
 private boolean local(Uri uri){return "https".equals(uri.getScheme())&&HOST.equals(uri.getHost())&&(uri.getPort()==-1||uri.getPort()==443)&&uri.getUserInfo()==null;}
 private WebResourceResponse blocked(){return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
 private String mime(String p){if(p.endsWith(".html"))return "text/html";if(p.endsWith(".js"))return "application/javascript";if(p.endsWith(".css"))return "text/css";if(p.endsWith(".woff2"))return "font/woff2";if(p.endsWith(".woff"))return "font/woff";if(p.endsWith(".png"))return "image/png";if(p.endsWith(".svg"))return "image/svg+xml";if(p.endsWith(".ico"))return "image/x-icon";return "application/octet-stream";}
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  File[] stale=getCacheDir().listFiles((dir,name)->name.startsWith("jard-export-"));if(stale!=null)for(File file:stale)file.delete();
  web=new WebView(this);setContentView(web);
  if(Build.VERSION.SDK_INT>=35)web.setOnApplyWindowInsetsListener((v,insets)->{android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return insets;});
  WebView.setWebContentsDebuggingEnabled(false);
  WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(true);s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setJavaScriptCanOpenWindowsAutomatically(false);s.setMediaPlaybackRequiresUserGesture(true);s.setSupportMultipleWindows(false);
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){return !req.isForMainFrame()||!local(req.getUrl());}
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
    Uri u=req.getUrl();if(!local(u)||!"GET".equals(req.getMethod()))return blocked();
    String p=u.getPath();if(p==null)return blocked();if(p.equals("/"))p="/android.html";
    if(p.contains("..")||p.contains("\\")||!(p.equals("/android.html")||p.startsWith("/assets/")||p.equals("/favicon.ico")))return blocked();
    try{Map<String,String> headers=new HashMap<>();headers.put("Cache-Control","no-store");headers.put("X-Content-Type-Options","nosniff");return new WebResourceResponse(mime(p),p.endsWith(".html")||p.endsWith(".js")||p.endsWith(".css")?"UTF-8":null,200,"OK",headers,getAssets().open("web"+p));}catch(IOException e){return blocked();}
   }
   @Override public void onReceivedSslError(WebView v,SslErrorHandler h,android.net.http.SslError e){h.cancel();}
  });
  web.setWebChromeClient(new WebChromeClient(){
   @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params){
    if(chooser!=null)chooser.onReceiveValue(null);chooser=cb;
    try{Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");String[] types=Arrays.stream(params.getAcceptTypes()).filter(t->t!=null&&t.contains("/")).toArray(String[]::new);if(types.length>0&&Arrays.stream(params.getAcceptTypes()).noneMatch(t->t!=null&&t.startsWith(".")))i.putExtra(Intent.EXTRA_MIME_TYPES,types);i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);startActivityForResult(i,PICK);}catch(Exception e){chooser=null;cb.onReceiveValue(null);}return true;
   }
   @Override public void onPermissionRequest(PermissionRequest req){runOnUiThread(()->{
    if(!local(req.getOrigin())||media!=null){req.deny();return;}
    ArrayList<String> needed=new ArrayList<>();for(String r:req.getResources()){String p=resourcePermission(r);if(p==null){req.deny();return;}if(checkSelfPermission(p)!=PackageManager.PERMISSION_GRANTED&&!needed.contains(p))needed.add(p);}
    if(needed.isEmpty())req.grant(req.getResources());else{media=req;requestPermissions(needed.toArray(new String[0]),MEDIA);}
   });}
   @Override public void onPermissionRequestCanceled(PermissionRequest req){runOnUiThread(()->{if(media==req)media=null;});}
  });
  web.addJavascriptInterface(new Bridge(),"JardAndroid");web.loadUrl(ROOT);
 }
 private String resourcePermission(String r){if(PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r))return Manifest.permission.CAMERA;if(PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r))return Manifest.permission.RECORD_AUDIO;return null;}
 @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){super.onRequestPermissionsResult(request,permissions,results);if(request==MEDIA&&media!=null){PermissionRequest req=media;media=null;boolean ok=local(req.getOrigin());for(String r:req.getResources()){String p=resourcePermission(r);ok=ok&&p!=null&&checkSelfPermission(p)==PackageManager.PERMISSION_GRANTED;}if(ok)req.grant(req.getResources());else req.deny();}}
 private class Bridge {
  @JavascriptInterface public boolean beginExport(String id,String name,String mime,long size){synchronized(MainActivity.this){
   if(pending!=null||size<0||size>LIMIT||id==null||!id.matches("[a-zA-Z0-9-]{1,80}")||name==null||name.length()>180||name.contains("/")||name.contains("\\")||name.matches(".*[\\p{Cntrl}].*"))return false;
   try{pending=new Export(id,name,mime==null||!mime.matches("[a-zA-Z0-9.+-]+/[a-zA-Z0-9.+-]+")?"application/octet-stream":mime,size);return true;}catch(IOException e){return false;}
  }}
  @JavascriptInterface public boolean appendExport(String id,String data){synchronized(MainActivity.this){
   if(pending==null||!pending.id.equals(id)||pending.picking||data==null||data.length()>262144)return false;
   try{byte[] bytes=Base64.decode(data,Base64.NO_WRAP);if(pending.written+bytes.length>pending.size)return false;try(OutputStream out=new FileOutputStream(pending.file,true)){out.write(bytes);}pending.written+=bytes.length;return true;}catch(Exception e){return false;}
  }}
  @JavascriptInterface public boolean finishExport(String id){synchronized(MainActivity.this){
   if(pending==null||!pending.id.equals(id)||pending.picking||pending.written!=pending.size)return false;
   Export ex=pending;ex.picking=true;runOnUiThread(()->{try{Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(ex.mime).putExtra(Intent.EXTRA_TITLE,ex.name);startActivityForResult(i,SAVE);}catch(Exception e){complete(ex,false,"Unable to open save dialog");}});return true;
  }}
  @JavascriptInterface public void cancelExport(String id){synchronized(MainActivity.this){if(pending!=null&&pending.id.equals(id)&&!pending.picking){pending.file.delete();pending=null;}}}
  @JavascriptInterface public void printPage(){runOnUiThread(()->{try{PrintManager manager=(PrintManager)getSystemService(PRINT_SERVICE);if(manager==null)throw new IllegalStateException();PrintDocumentAdapter adapter=web.createPrintDocumentAdapter("JARD");if((getApplicationInfo().flags&android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE)!=0)adapter=new PrintAdapterTrace(adapter);manager.print("JARD",adapter,new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4.asLandscape()).build());}catch(Exception e){new AlertDialog.Builder(MainActivity.this).setMessage("Print service unavailable / خدمة الطباعة غير متاحة").setPositiveButton("OK",null).show();}});}
 }
 private void complete(Export ex,boolean ok,String message){synchronized(this){ex.file.delete();if(pending==ex)pending=null;}runOnUiThread(()->{if(web!=null)web.evaluateJavascript("window.__jardExportResult?.("+JSONObject.quote(ex.id)+","+ok+","+JSONObject.quote(message)+")",null);});}
 @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);
  if(request==PICK&&chooser!=null){ValueCallback<Uri[]> cb=chooser;chooser=null;cb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));}
  if(request==SAVE){Export ex; synchronized(this){ex=pending;}if(ex==null)return;if(result!=RESULT_OK||data==null||data.getData()==null){complete(ex,false,"Save cancelled");return;}Uri uri=data.getData();new Thread(()->{try(InputStream in=new FileInputStream(ex.file);OutputStream out=getContentResolver().openOutputStream(uri,"wt")){if(out==null)throw new IOException();byte[] buffer=new byte[65536];int n;while((n=in.read(buffer))!=-1)out.write(buffer,0,n);out.flush();}catch(Exception e){complete(ex,false,"File write failed");return;}complete(ex,true,"Saved");}).start();}
 }
 @Override protected void onStop(){if(web!=null)web.evaluateJavascript("window.dispatchEvent(new Event('jard-background'))",null);super.onStop();}
 @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
 @Override protected void onDestroy(){if(chooser!=null)chooser.onReceiveValue(null);if(media!=null)media.deny();if(web!=null){web.removeJavascriptInterface("JardAndroid");web.destroy();web=null;}super.onDestroy();}
}
