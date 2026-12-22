#!/bin/bash
# Generates a local project with developer-specific signing settings. No credentials in Git.
set -euo pipefail
cd "$(dirname "$0")"
if [[ ! "${1:-}" =~ ^[A-Z0-9]{10}$ ]]; then
  echo 'Gebruik bash apple/install.sh TEAMID1234'
  exit 2
fi
command -v xcodegen >/dev/null || { echo 'Installeer XcodeGen met brew install xcodegen'; exit 1; }
xcodebuild -version
spec=$(mktemp "$PWD/local.yml.XXXXXX")
trap 'rm -f "$spec" "$spec.yml"' EXIT
python3 - "$1" "$spec.yml" <<'PY'
from pathlib import Path
import sys
team=sys.argv[1]
s=Path("project.yml").read_text().replace("be.totalchi.gympilot","be.totalchi.gympilot."+team.lower())
s=s.replace("  base:\n",f"  base:\n    DEVELOPMENT_TEAM: {team}\n    CODE_SIGN_STYLE: Automatic\n",1)
Path(sys.argv[2]).write_text(s)
PY
xcodegen generate --spec "$spec.yml"
open GymPilot.xcodeproj
