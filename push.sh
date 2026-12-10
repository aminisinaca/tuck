#!/bin/bash
# Ships your local changes in src/, then wakes Tuck so the website rebuilds.
set -euo pipefail
cd "$(dirname "$0")"
git add src letters push.sh README.md
git diff --cached --quiet || git commit -q -m "${1:-update Tuck}" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01UXBh9khsgC5c5SYAQEvaGg"
git pull -q --rebase --autostash
git push -q
gh workflow run wake.yml >/dev/null
echo "Shipped! Refresh aminisinaca.github.io/tuck in about 2 minutes."
