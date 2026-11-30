#!/usr/bin/env bash
# Builds liftbuddy-mobile for Android and regenerates the Kotlin bindings.
# Runs automatically before every Gradle build.
#
# One-time setup (in Terminal):
#   rustup target add aarch64-linux-android x86_64-linux-android
#   cargo install cargo-ndk
#   Android Studio → Settings → Android SDK → SDK Tools → tick "NDK (Side by side)"
set -euo pipefail

PROFILE="${1:-release}"
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
JNI="$HERE/app/src/main/jniLibs"
OUT_KT="$HERE/app/src/main/java"

# Apps started from the Dock don't get your shell's PATH: add the usual Rust location.
export PATH="$HOME/.cargo/bin:$PATH"

fail() {
  echo "" >&2
  echo "Lift Buddy: $1" >&2
  echo "" >&2
  exit 1
}

command -v cargo >/dev/null || fail "Rust isn't installed. In Terminal run:
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh"

cargo ndk --version >/dev/null 2>&1 || fail "cargo-ndk isn't installed. In Terminal run:
  cargo install cargo-ndk"

for t in aarch64-linux-android x86_64-linux-android; do
  rustup target list --installed 2>/dev/null | grep -qx "$t" || fail "Rust target $t is missing. In Terminal run:
  rustup target add aarch64-linux-android x86_64-linux-android"
done

# Find the Android SDK: env var, then local.properties (Android Studio writes it), then defaults.
if [[ -z "${ANDROID_HOME:-}" ]]; then
  if [[ -f "$HERE/local.properties" ]]; then
    SDK="$(grep -E '^sdk.dir=' "$HERE/local.properties" | head -1 | cut -d= -f2- | sed 's/\\:/:/g; s/\\\\/\\/g')"
    [[ -n "$SDK" ]] && export ANDROID_HOME="$SDK"
  fi
fi
if [[ -z "${ANDROID_HOME:-}" ]]; then
  for d in "$HOME/Library/Android/sdk" "$HOME/Android/Sdk"; do
    [[ -d "$d" ]] && export ANDROID_HOME="$d" && break
  done
fi

# Find the NDK inside the SDK (newest version).
if [[ -z "${ANDROID_NDK_HOME:-}" && -n "${ANDROID_HOME:-}" && -d "$ANDROID_HOME/ndk" ]]; then
  NDK="$(ls -d "$ANDROID_HOME"/ndk/*/ 2>/dev/null | sort -V | tail -1)"
  [[ -n "$NDK" ]] && export ANDROID_NDK_HOME="${NDK%/}"
fi
[[ -n "${ANDROID_NDK_HOME:-}" && -d "$ANDROID_NDK_HOME" ]] || fail "Android NDK not found.
  In Android Studio: Settings → Languages & Frameworks → Android SDK → SDK Tools tab
  → tick \"NDK (Side by side)\" → Apply. Then build again."

cd "$ROOT"
FLAGS=()
[[ "$PROFILE" == "release" ]] && FLAGS+=(--release)

echo "Building Rust for Android (NDK: $ANDROID_NDK_HOME)…"
cargo ndk -t arm64-v8a -t x86_64 -o "$JNI" build -p liftbuddy-mobile "${FLAGS[@]}"

# Bindings come from a host build of the same crate (identical API).
cargo build -p liftbuddy-mobile
case "$(uname -s)" in
  Darwin) LIB="target/debug/libliftbuddy_mobile.dylib" ;;
  *)      LIB="target/debug/libliftbuddy_mobile.so" ;;
esac
cargo run -q --bin uniffi-bindgen -- generate --library "$LIB" --language kotlin --out-dir "$OUT_KT" --no-format

echo "Rust library and Kotlin bindings are up to date."
