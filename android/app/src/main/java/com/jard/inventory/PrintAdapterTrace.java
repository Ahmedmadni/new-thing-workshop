package com.jard.inventory;

import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.util.Log;

/** Debug-only observation of framework calls. Do not log report data, paths,
 * page metadata, or exception messages. Forward framework callbacks as-is. */
final class PrintAdapterTrace extends PrintDocumentAdapter {
 private static final String TAG = "JARDPrintTrace";
 private final PrintDocumentAdapter delegate;
 private String layoutStage = "unknown";

 PrintAdapterTrace(PrintDocumentAdapter delegate) { this.delegate = delegate; }

 private void invoke(String phase, Runnable action) {
  Log.i(TAG, phase + " entered");
  try {
   action.run();
   // onLayout/onWrite results are asynchronous. Return does not mean success.
   Log.i(TAG, phase + " delegate_returned");
  } catch (RuntimeException ex) {
   Log.w(TAG, phase + " delegate_threw");
   throw ex;
  }
 }

 @Override public void onStart() {
  layoutStage = "unknown";
  invoke("start", delegate::onStart);
 }
 @Override public void onFinish() { invoke("finish", delegate::onFinish); }
 @Override public void onLayout(PrintAttributes oldAttributes, PrintAttributes newAttributes,
     CancellationSignal signal, LayoutResultCallback callback, Bundle extras) {
  layoutStage = extras == null || !extras.containsKey(EXTRA_PRINT_PREVIEW)
      ? "unknown" : (extras.getBoolean(EXTRA_PRINT_PREVIEW) ? "preview" : "final");
  Log.i(TAG, "layout state=" + layoutStage + " cancelled=" + isCancelled(signal));
  invoke("layout", () -> delegate.onLayout(oldAttributes, newAttributes, signal, callback, extras));
 }
 @Override public void onWrite(PageRange[] pages, ParcelFileDescriptor destination,
     CancellationSignal signal, WriteResultCallback callback) {
  Log.i(TAG, "write state=" + layoutStage + " range=" + rangeClass(pages)
      + " cancelled=" + isCancelled(signal));
  invoke("write", () -> delegate.onWrite(pages, destination, signal, callback));
  Log.i(TAG, "write returned state=" + layoutStage + " cancelled=" + isCancelled(signal));
 }
 private static boolean isCancelled(CancellationSignal signal) {
  return signal != null && signal.isCanceled();
 }

 private static String rangeClass(PageRange[] pages) {
  if (pages == null || pages.length == 0) return "empty";
  if (pages.length == 1 && PageRange.ALL_PAGES.equals(pages[0])) return "all";
  return "explicit";
 }
}
