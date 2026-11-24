#!/usr/bin/env bash
# Never trace credentials, write them into the repository, or use a fallback debug key.
set +x
set -euo pipefail
for name in JARD_KEYSTORE_B64 JARD_STORE_PASSWORD JARD_KEY_PASSWORD JARD_KEY_ALIAS JARD_SIGNER_SHA256; do
  if [[ -z "${!name:-}" ]]; then echo "Missing release signing configuration: $name" >&2; exit 1; fi
done
expected=$(printf '%s' "$JARD_SIGNER_SHA256" | tr -d '[:space:]:' | tr '[:upper:]' '[:lower:]')
[[ "$expected" =~ ^[0-9a-f]{64}$ ]] || { echo "Invalid pinned signer SHA-256" >&2; exit 1; }
umask 077
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
printf '%s' "$JARD_KEYSTORE_B64" | base64 --decode > "$tmp/signing.keystore"
unset JARD_KEYSTORE_B64
tools="${ANDROID_HOME:?ANDROID_HOME missing}/build-tools/35.0.0"
unsigned=android/app/build/outputs/apk/release/app-release-unsigned.apk
test -s "$unsigned"
"$tools/zipalign" -P 16 -f 4 "$unsigned" "$tmp/aligned.apk"
"$tools/apksigner" sign --ks "$tmp/signing.keystore" --ks-key-alias "$JARD_KEY_ALIAS" --ks-pass env:JARD_STORE_PASSWORD --key-pass env:JARD_KEY_PASSWORD --out "$tmp/signed.apk" "$tmp/aligned.apk"
unset JARD_STORE_PASSWORD JARD_KEY_PASSWORD JARD_KEY_ALIAS
"$tools/zipalign" -c -P 16 4 "$tmp/signed.apk"
"$tools/apksigner" verify --verbose --print-certs "$tmp/signed.apk" > "$tmp/cert.txt"
# Require exactly one verified signer and compare against the independently pinned certificate.
actual=$(sed -n 's/^Signer #1 certificate SHA-256 digest: //p' "$tmp/cert.txt" | tr '[:upper:]' '[:lower:]')
test "$(grep -Ec '^Signer #[0-9]+ certificate SHA-256 digest:' "$tmp/cert.txt")" = 1
test "$actual" = "$expected" || { echo "Signing certificate mismatch" >&2; exit 1; }
"$tools/aapt" dump badging "$tmp/signed.apk" > "$tmp/badging.txt"
grep -q "^package: name='com.jard.inventory'" "$tmp/badging.txt"
if grep -q "uses-permission: name='android.permission.INTERNET'" "$tmp/badging.txt"; then echo "Unexpected INTERNET permission" >&2; exit 1; fi
if grep -q '^application-debuggable' "$tmp/badging.txt"; then echo "Debuggable release rejected" >&2; exit 1; fi
unzip -Z1 "$tmp/signed.apk" | grep -Fx 'assets/web/android.html'
version=$(sed -n "s/^package: .*versionName='\([^']*\)'.*/\1/p" "$tmp/badging.txt")
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
mkdir -p release-output
apk="JARD-$version-release.apk"
cp "$tmp/signed.apk" "release-output/$apk"
( cd release-output; sha256sum "$apk" > "$apk.sha256" )
printf '%s\n' "$actual" > release-output/signer-sha256.txt
printf '%s\n' "${GITHUB_SHA:-local}" > release-output/source-commit.txt
echo "Signed release verified with the pinned certificate: $version"
