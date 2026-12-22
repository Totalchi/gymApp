#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
xcodegen generate
xcodebuild -project GymPilot.xcodeproj -scheme GymPilot -configuration Debug -destination 'generic/platform=iOS Simulator' -derivedDataPath "$work/build" CODE_SIGN_IDENTITY=- build -quiet
app="$work/build/Build/Products/Debug-iphonesimulator/GymPilot.app"
test -d "$app/Watch/GymWatch.app"
mkdir -p artifacts
ditto -c -k --keepParent "$app" artifacts/GymPilot-Simulator.zip
function simulator_run() {
  local platform=$1 bundle=$2 src=$3 device data
  device=$(xcrun simctl list -j devices available | python3 -c 'import json,sys
p=sys.argv[1]
preferred = "iOS-18-" if p=="iOS" else "watchOS-11-"
runtimes = sorted(json.load(sys.stdin)["devices"].items(),key=lambda pair:(preferred in pair[0],pair[0]),reverse=True)
print(next((d["udid"] for os,ds in runtimes if "."+p+"-" in os for d in ds if d["name"].startswith("iPhone" if p=="iOS" else "Apple Watch")),""))' "$platform")
  if [ -z "$device" ]; then
    echo "::warning::No $platform simulator installed on runner"
    return 0
  fi
  xcrun simctl boot "$device" || true
  xcrun simctl bootstatus "$device" -b
  xcrun simctl install "$device" "$src"
  data=$(xcrun simctl get_app_container "$device" "$bundle" data)
  rm -f "$data/Documents/gym-result.txt"
  xcrun simctl launch --terminate-running-process --stderr="$work/$platform.err" "$device" "$bundle" --gym-smoke
  for i in {1..180};do
    if test -s "$data/Documents/gym-result.txt"; then
      cp "$data/Documents/gym-result.txt" "artifacts/$platform.txt"
      cat "artifacts/$platform.txt"
      echo
      xcrun simctl shutdown "$device"
      return 0
    fi
    sleep 1
  done
  echo "No simulator result for $platform"
  tail -50 "$work/$platform.err" || true
  xcrun simctl shutdown "$device" || true
  return 1
}
simulator_run iOS be.totalchi.gympilot "$app"
simulator_run watchOS be.totalchi.gympilot.watchkitapp "$app/Watch/GymWatch.app"
