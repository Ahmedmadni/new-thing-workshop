#!/usr/bin/env bash
set -euo pipefail
# Retain Android audio/camera diagnostics even when instrumentation fails.
trap 'adb logcat -d -t 4000 > android-smoke-logcat.txt 2>&1 || true; adb shell dumpsys media.audio_flinger > android-smoke-audio-flinger.txt 2>&1 || true; adb shell dumpsys audio > android-smoke-audio.txt 2>&1 || true' EXIT
adb emu avd hostmicon
adb shell dumpsys sensor_privacy > android-smoke-sensor-privacy.txt
adb install -r JARD-0.17.0-debug.apk
adb install -r app-debug-androidTest.apk
adb shell pm clear com.jard.inventory
adb shell pm grant com.jard.inventory android.permission.CAMERA
adb shell pm grant com.jard.inventory android.permission.RECORD_AUDIO
adb shell cmd connectivity airplane-mode enable
adb shell svc wifi disable
adb shell svc data disable
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 0
runner=com.jard.inventory.test/com.jard.inventory.SmokeRunner
run_phase() {
  local phase="$1"
  adb shell am instrument -w -r -e phase "$phase" -e media yes "$runner" | tee "android-smoke-$phase.txt"
  grep -q 'JARD_SMOKE_PASS' "android-smoke-$phase.txt"
  grep -q 'INSTRUMENTATION_CODE: -1' "android-smoke-$phase.txt"
}
run_phase create
adb shell am force-stop com.jard.inventory
run_phase verify
adb shell am force-stop com.jard.inventory
run_phase files
python3 scripts/check-android-exports.py --require-media
field_file=$(adb shell find /sdcard/Download -maxdepth 1 -name "*.jardbackup*" | tr -d "\r" | head -n 1 | xargs basename)
vault_file=$(adb shell find /sdcard/Download -maxdepth 1 -name "*.jardvault*" | tr -d "\r" | head -n 1 | xargs basename)
test -n "$field_file" && test -n "$vault_file"
# Only this disposable CI emulator is cleared. External exported files remain.
adb shell am force-stop com.jard.inventory
adb shell pm clear com.jard.inventory
adb shell am instrument -w -r -e media yes -e phase restore -e fieldFile "$field_file" -e vaultFile "$vault_file" "$runner" | tee android-smoke-restore.txt
grep -q "JARD_SMOKE_PASS restore" android-smoke-restore.txt
grep -q "INSTRUMENTATION_CODE: -1" android-smoke-restore.txt
adb shell am force-stop com.jard.inventory
run_phase verify
adb shell am force-stop com.jard.inventory
run_phase pdf
python3 scripts/check-android-pdf.py
adb shell am force-stop com.jard.inventory
adb logcat -d -t 1000 > android-smoke-logcat.txt
