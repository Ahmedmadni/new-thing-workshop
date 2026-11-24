#!/usr/bin/env bash
set -euo pipefail
trap 'adb logcat -d -t 1500 > android-smoke-logcat.txt || true; adb shell dumpsys print > android-smoke-print.txt || true; adb shell uiautomator dump /sdcard/jard-window.xml >/dev/null 2>&1 && adb shell cat /sdcard/jard-window.xml > android-smoke-window.txt || true' EXIT
adb install -r JARD-0.17.0-debug.apk
adb install -r app-debug-androidTest.apk
adb shell pm clear com.jard.inventory
adb shell cmd connectivity airplane-mode enable
adb shell svc wifi disable
adb shell svc data disable
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 0
runner=com.jard.inventory.test/com.jard.inventory.SmokeRunner
run_phase() {
  local phase="$1"
  adb shell am instrument -w -r -e phase "$phase" "$runner" | tee "android-smoke-$phase.txt"
  grep -q 'JARD_SMOKE_PASS' "android-smoke-$phase.txt"
  grep -q 'INSTRUMENTATION_CODE: -1' "android-smoke-$phase.txt"
}
run_phase create
adb shell am force-stop com.jard.inventory
run_phase verify
adb shell am force-stop com.jard.inventory
run_phase files
python3 scripts/check-android-exports.py
field_file=$(adb shell find /sdcard/Download -maxdepth 1 -name "*.jardbackup*" | tr -d "\r" | head -n 1 | xargs basename)
vault_file=$(adb shell find /sdcard/Download -maxdepth 1 -name "*.jardvault*" | tr -d "\r" | head -n 1 | xargs basename)
test -n "$field_file" && test -n "$vault_file"
# Only this disposable CI emulator is cleared. External exported files remain.
adb shell am force-stop com.jard.inventory
adb shell pm clear com.jard.inventory
adb shell am instrument -w -r -e phase restore -e fieldFile "$field_file" -e vaultFile "$vault_file" "$runner" | tee android-smoke-restore.txt
grep -q "JARD_SMOKE_PASS restore" android-smoke-restore.txt
grep -q "INSTRUMENTATION_CODE: -1" android-smoke-restore.txt
adb shell am force-stop com.jard.inventory
run_phase verify
adb shell am force-stop com.jard.inventory
run_phase pdf
python3 scripts/check-android-pdf.py
adb shell am force-stop com.jard.inventory
adb logcat -d -t 1000 > android-smoke-logcat.txt
