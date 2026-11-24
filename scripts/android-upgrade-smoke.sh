#!/usr/bin/env bash
set -euo pipefail
trap 'adb logcat -d -t 1500 > android-upgrade-logcat.txt || true' EXIT
app=com.jard.inventory
runner=com.jard.inventory.test/com.jard.inventory.SmokeRunner
adb shell cmd connectivity airplane-mode enable
adb shell svc wifi disable
adb shell svc data disable
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 0
adb install upgrade-apks/baseline.apk
adb install upgrade-apks/baseline-test.apk
# Disposable CI emulator only. No clear/uninstall is performed after data creation.
adb shell pm clear "$app"
phase() {
  local name="$1" step="$2"
  adb shell am instrument -w -r -e phase "$name" "$runner" | tee "android-upgrade-$step.txt"
  grep -q "JARD_SMOKE_PASS $name" "android-upgrade-$step.txt"
  grep -q 'INSTRUMENTATION_CODE: -1' "android-upgrade-$step.txt"
}
phase create baseline-create
adb shell am force-stop "$app"
phase verify baseline-verify
adb shell am force-stop "$app"
adb shell dumpsys package "$app" > android-upgrade-before.txt
# A genuine Android package replacement, retaining the existing application sandbox.
adb install -r upgrade-apks/candidate.apk
adb install -r upgrade-apks/candidate-test.apk
adb shell dumpsys package "$app" > android-upgrade-after.txt
old=$(sed -n 's/.*versionCode=\([0-9]*\).*/\1/p' android-upgrade-before.txt | head -1)
new=$(sed -n 's/.*versionCode=\([0-9]*\).*/\1/p' android-upgrade-after.txt | head -1)
test "$new" -gt "$old"
phase verify candidate-verify
adb shell am force-stop "$app"
phase verify candidate-relaunch
echo "JARD_UPGRADE_PASS: versionCode $old -> $new; existing field records and encrypted accounting survived in-place update"
