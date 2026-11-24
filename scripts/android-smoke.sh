#!/usr/bin/env bash
set -euo pipefail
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
adb shell am force-stop com.jard.inventory
adb logcat -d -t 1000 > android-smoke-logcat.txt
