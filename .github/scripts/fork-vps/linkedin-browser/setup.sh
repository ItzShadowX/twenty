#!/usr/bin/env bash
# Builds the LinkedIn sign-in browser image and the seccomp profile it runs under.
set -euo pipefail
cd "$(dirname "$0")"

curl -fsSL https://raw.githubusercontent.com/moby/profiles/main/seccomp/default.json -o default-seccomp.json
python3 - <<'PY'
import json
profile = json.load(open('default-seccomp.json'))
profile['syscalls'].append({'names': ['clone', 'clone3', 'unshare', 'setns', 'chroot'], 'action': 'SCMP_ACT_ALLOW'})
json.dump(profile, open('seccomp.json', 'w'), indent=1)
PY
rm default-seccomp.json

docker build -t linkedin-browser:1.65.2 .
