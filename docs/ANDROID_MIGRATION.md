# Android — نسخة اختبار محلية

- بناء SPA مستقل عبر vite.android.config.ts، مع نفس المسارات والمخزن المحلي، دون خادم أو صلاحية INTERNET. WebView يستخدم origin محلي HTTPS ثابتًا ويمنع التنقل الخارجي. الكاميرا والمايك بأذونات وقت التشغيل. اختيار الملفات عبر Storage Access Framework؛ التصدير عبر كتابة مرحلية في cache الخاص ثم اختيار وجهة، وإزالة الملف المرحلي. الطباعة عبر Android Print Framework. التقاط صورة عبر اختيار ملفات النظام (التقاط مباشر من نافذة اختيار الصور ليس مضمونًا). الإملاء الصوتي يعتمد على دعم WebView وقد لا يعمل دون الإنترنت.
- GitHub Actions: JARD Android APK، ملف artifact باسم JARD-Android-debug. نسخة debug للاختبار فقط؛ مفتاح توقيع CI مؤقت وقد لا يقبل Android الترقية فوق نسخة سابقة. احفظ النسخ الاحتياطية قبل إزالة التطبيق؛ لا تستخدم بيانات إنتاجية قبل اعتماد توقيع ثابت واختبارات الأجهزة. مخزن Android منفصل عن مخزن المتصفح.
- متبقٍ: اختبار تشغيل بارد دون شبكة، حفظ واستعادة، كاميرا فعلية/مايك، تصدير Excel وPDF وتوافق طباعة WebView، RTL ووضع التابلت الأفقي، توقيع release ثابت، واختبار ترقية تحافظ على البيانات.

## 0.16.0 — Android acceptance
- Added emulator instrumentation with airplane mode, UI company/session creation, force-stop/relaunch persistence, landscape and overflow checks. The `JARD Android APK` workflow has a separate `emulator` job; only its successful result establishes emulator acceptance. A real camera/microphone and system print/file picker must still be tested manually.
- Camera streams stop when backgrounded; audio finalizes an active clip or cancels a pending permission request. File chooser allows unknown extensions used by JARD backups. Debug builds remain test-only.

## Extended workflow acceptance
- The emulator imports a synthetic catalog CSV with deliberately excluded financial columns, enters a quantity by barcode lookup, delivers the session, opens its print preview, reads a test JSON handoff from the actual stored rows, imports it and a separate book CSV into the encrypted workspace, checks a -3 unit / -15 SAR shortage, and checks both field and accounting records after force-stop. File inputs are populated by test DataTransfer, not by the Android system picker; JSON test fixture is not a native file export. Native camera/mic, file picker and PDF creation remain physical acceptance tasks.

## 0.17.0 — Native file acceptance
- A third emulator phase requests actual Android document creation, selects Downloads when the drawer is available and saves JARD, field Excel, accounting Excel, field backup and encrypted vault backup. A separate Python verifier reads the actual bytes via adb and checks ZIP hashes, quantity, variance, leading zeros, separation of book fields and backup envelope checksums. This is not an actual restore or print-to-PDF test. Physical cameras, system variants, stable signing and upgrade remain outstanding.

## External backup restore acceptance
- On a disposable CI emulator only, validate exported files, clear app-private data, restore both saved backups using the native picker, unlock with the original synthetic password, check delivered quantity 7 and -3 / -15 SAR reconciliation, and force-stop/recheck. The restore confirmation is accepted by the test. This is not a destructive action on a user's device. Native picker behavior and physical device validation still need confirmed CI results.

- Android DocumentsUI may append `.json` to a custom backup extension because the underlying MIME is JSON. Verification accepts the original extension or the observed `.json` suffix, while validating the envelope kind and checksum. Native test clicks use visible enabled controls and a touch fallback; the test remains fail-closed on actual missing or corrupt output.

## Live field photo capture
- Evidence editor offers local rear-camera preview and capture via getUserMedia, with file selection fallback. Camera tracks are released on capture, cancellation, backgrounding, disabled editor and unmount; late permission results are discarded. Frame processing shares existing JPEG size/signature checks; microphone and camera are mutually exclusive. Physical device and emulator camera acceptance remain required.

## Media acceptance
- CI smoke run requires actual WebView camera frames and MediaRecorder using emulator virtual devices; grants test-only media permissions, captures a JPEG and a clip, verifies their exact count association and persistence after restart/restore, compares package and backup bytes and checks the export index/checksum. This is not a physical-device microphone/camera test. The upgrade workflow leaves media optional for compatibility with the old baseline.
