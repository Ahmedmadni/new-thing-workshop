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

 @Override public void onStart() { invoke("start", delegate::onStart); }
 @Override public void onFinish() { invoke("finish", delegate::onFinish); }
 @Override public void onLayout(PrintAttributes oldAttributes, PrintAttributes newAttributes,
     CancellationSignal signal, LayoutResultCallback callback, Bundle extras) {
  invoke("layout", () -> delegate.onLayout(oldAttributes, newAttributes, signal, callback, extras));
 }
 @Override public void onWrite(PageRange[] pages, ParcelFileDescriptor destination,
     CancellationSignal signal, WriteResultCallback callback) {
  invoke("write", () -> delegate.onWrite(pages, destination, signal, callback));
 }
}
