#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
swiftc Shared/Training.swift Tests/main.swift -o "$work/test"
"$work/test"
xcodegen generate
xcodebuild -project GymPilot.xcodeproj -scheme GymPilot -configuration Debug -destination 'generic/platform=iOS' -derivedDataPath "$work/build" CODE_SIGNING_ALLOWED=NO build
