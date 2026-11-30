#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="$PWD/build-ios"
APP="$OUT/Payload/Notas.app"
rm -rf "$OUT"
mkdir -p "$APP/web"
node ios/adapter.test.js
for test in tests/*.test.js; do node "$test"; done
cp index.html app.js engine.js categories.js styles.css dictionary.txt version.json manifest.webmanifest sw.js "$APP/web/"
cp -R assets "$APP/web/"
cp ios/adapter.js ios/updates.js ios/Info.plist "$APP/"
sips -z 120 120 assets/icon-512.png --out "$APP/AppIcon60x60@2x.png" >/dev/null
sips -z 180 180 assets/icon-512.png --out "$APP/AppIcon60x60@3x.png" >/dev/null
SDK="$(xcrun --sdk iphoneos --show-sdk-path)"
xcrun --sdk iphoneos swiftc -parse-as-library -swift-version 5 -O -target arm64-apple-ios16.0 -sdk "$SDK" ios/Notas.swift -framework UIKit -framework WebKit -framework CryptoKit -o "$APP/Notas"
# Ad hoc signature; user signs with their authorized device provisioning before installing
codesign --force --sign - "$APP"
codesign --verify --deep --strict "$APP"
file "$APP/Notas"
xcrun vtool -show-build "$APP/Notas"
(cd "$OUT" && zip -q -r Notas-1.0.23.ipa Payload)
unzip -t "$OUT/Notas-1.0.23.ipa" | tail -1
