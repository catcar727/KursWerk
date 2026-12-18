#!/usr/bin/env bash
# Baut KursWerk-Setup-<Version>.exe (Linux: braucht nsis; macOS/Windows: makensis im PATH)
set -euo pipefail
cd "$(dirname "$0")"
VER=$(node -p 'require("./win/package.json").version.split(".").slice(0,2).join(".")')
python3 build.py
mkdir -p win/app && cp "dist/kurswerk-${VER}.html" win/app/index.html
cd win
npm ci
rm -rf release
npx electron-builder --win --x64 --dir
# Nur deutsche und englische Sprachdateien behalten
find release/win-unpacked/locales -type f ! -name 'de.pak' ! -name 'en-US.pak' -delete
# WebGPU-Bibliotheken werden nicht gebraucht (hält den Installer unter 100 MB für GitHub)
rm -f release/win-unpacked/dxcompiler.dll release/win-unpacked/dxil.dll
makensis -V2 installer.nsi
ls -la release/*.exe
