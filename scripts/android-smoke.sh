#!/usr/bin/env bash
# -E (errtrace) so the ERR trap below also fires inside run_phase.
set -Eeuo pipefail
# Surface the failing line as a GitHub Actions annotation, so a failure can
# be diagnosed from the checks UI even when full job logs are unavailable.
annotate_failure() {
  local line="$1" cmd="$2" rc="$3"
  cmd=${cmd//%/%25}
  cmd=${cmd//$'\n'/%0A}
  cmd=${cmd//$'\r'/%0D}
  echo "::error title=android-smoke failed::scripts/android-smoke.sh line $line: $cmd (exit $rc)"
}
trap 'annotate_failure "$LINENO" "$BASH_COMMAND" "$?"' ERR
# Retain Android audio/camera diagnostics even when instrumentation fails.
# Keep this fixed-tag trace distinct from the general synthetic-run logcat.
dump_smoke_evidence() {
  local print_trace=android-smoke-print-adapter.txt
  if [ -e "$print_trace" ]; then print_trace=android-smoke-print-adapter-retry.txt; fi
  adb logcat -d -s JARDPrintTrace:I JARDPrintSmoke:I '*:S' > "$print_trace" 2>&1 || true
  adb logcat -d -t 4000 > android-smoke-logcat.txt 2>&1 || true
  adb shell dumpsys media.audio_flinger > android-smoke-audio-flinger.txt 2>&1 || true
  adb shell dumpsys audio > android-smoke-audio.txt 2>&1 || true
}
trap dump_smoke_evidence EXIT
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
  local phase="$1" rc=0 native_state
  adb shell am instrument -w -r -e phase "$phase" -e media yes "$runner" | tee "android-smoke-$phase.txt" || rc=$?
  if [ "$rc" -ne 0 ]; then
    echo "::error title=android-smoke failed::phase $phase: instrumentation command exited $rc (see android-smoke-$phase.txt)"
    return "$rc"
  fi
  if ! grep -q 'JARD_SMOKE_PASS' "android-smoke-$phase.txt"; then
    native_state=$(grep -oE 'JARD_NATIVE_SURFACE=[A-Z_]+' "android-smoke-$phase.txt" | head -n 1 || true)
    echo "::error title=android-smoke failed::phase $phase: JARD_SMOKE_PASS not found in android-smoke-$phase.txt${native_state:+ ($native_state)}"
    return 1
  fi
  if ! grep -q 'INSTRUMENTATION_CODE: -1' "android-smoke-$phase.txt"; then
    echo "::error title=android-smoke failed::phase $phase: INSTRUMENTATION_CODE: -1 not found in android-smoke-$phase.txt"
    return 1
  fi
}
# '|| exit $?' keeps the specific phase annotation above as the only one;
# without it the ERR trap would add a second, less useful annotation.
run_phase create || exit $?
adb shell am force-stop com.jard.inventory
run_phase verify || exit $?
adb shell am force-stop com.jard.inventory
run_phase files || exit $?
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
run_phase verify || exit $?
adb shell am force-stop com.jard.inventory
if run_phase pdf; then
  python3 scripts/check-android-pdf.py
else
  original_pdf_failure=$?
  adb logcat -d -t 4000 > android-smoke-pdf-sequential-logcat.txt 2>&1 || true
  # Compare the same accounting report as the first job in a clean process.
  # This investigation is never allowed to clear the original failed gate.
  if grep -q 'PDF filename editor not ready for JARD-Smoke-Accounting.pdf' android-smoke-pdf.txt \
      && adb shell test -s /sdcard/Download/JARD-Smoke-Field.pdf \
      && adb shell test ! -e /sdcard/Download/JARD-Smoke-Accounting.pdf; then
    adb shell am force-stop com.jard.inventory || true
    adb shell am force-stop com.android.printspooler || true
    if run_phase pdf-accounting && python3 scripts/check-android-pdf.py; then
      echo "JARD_PDF_DIAGNOSTIC: isolated accounting print and both file contents verified; original sequential gate failed"
    else
      echo "JARD_PDF_DIAGNOSTIC: accounting-only print or content validation failed; original sequential gate failed"
    fi
  fi
  exit "$original_pdf_failure"
fi
adb shell am force-stop com.jard.inventory
adb logcat -d -t 1000 > android-smoke-logcat.txt
