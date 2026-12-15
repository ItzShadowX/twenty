#!/usr/bin/env bash
# Builds the LinkedIn sign-in browser image and the seccomp profile it runs under.
set -euo pipefail
cd "$(dirname "$0")"

PROFILE_COMMIT=9ee3204f0d0cfa19ca2c6a7b0fcf5a2b353954ae
PROFILE_SHA256=3320527d4568265ac97a077609b1bfd4cfd0d789eeb9239b7e094b1526675406

curl -fsSL "https://raw.githubusercontent.com/moby/profiles/${PROFILE_COMMIT}/seccomp/default.json" -o default-seccomp.json
echo "${PROFILE_SHA256}  default-seccomp.json" | sha256sum -c -
python3 - <<'PY'
import json
profile = json.load(open('default-seccomp.json'))
profile['syscalls'].append({'names': ['clone', 'clone3', 'unshare', 'setns', 'chroot'], 'action': 'SCMP_ACT_ALLOW'})
json.dump(profile, open('seccomp.json', 'w'), indent=1)
PY
rm default-seccomp.json

docker build -t linkedin-browser:1.65.2 .
