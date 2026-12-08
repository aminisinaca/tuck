#!/bin/bash
# Moves Tuck into your GitHub account. Safe to run again if a step fails.
# Your API key is typed into GitHub's own tool and is never written to a file.
set -euo pipefail
cd "$(dirname "$0")"

say() { printf '\n== %s\n' "$*"; }
stop() { printf '\n!! %s\n' "$*"; exit 1; }

git --version >/dev/null 2>&1 || stop "Git is missing. Run: xcode-select --install   then run this again."

if ! command -v gh >/dev/null 2>&1; then
  command -v brew >/dev/null 2>&1 || stop "Install GitHub CLI from https://cli.github.com then run this again."
  say "Installing GitHub CLI"
  brew install gh
fi

say "Signing in to GitHub (a browser page may open)"
if gh auth status -h github.com >/dev/null 2>&1; then
  gh auth refresh -h github.com -s workflow
else
  gh auth login -h github.com -p https -w -s workflow
fi
gh auth setup-git -h github.com
login=$(gh api user --jq .login)
uid=$(gh api user --jq .id)
repo="$login/tuck"

say "This creates a PUBLIC repo and website: github.com/$repo"
read -r -p "Press Enter to continue, or Ctrl+C to stop. "

[ -d .git ] || git init -q -b main
git config user.name "$login"
git config user.email "$uid+$login@users.noreply.github.com"   # keeps your real email private
git add -A
git diff --cached --quiet || git commit -q -m "move in" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01UXBh9khsgC5c5SYAQEvaGg"

if ! git remote get-url origin >/dev/null 2>&1; then
  if gh repo view "$repo" >/dev/null 2>&1; then
    stop "You already have a repo called tuck. Tell Claude before going further."
  fi
  gh repo create "$repo" --public
  git remote add origin "https://github.com/$repo.git"
fi
say "Uploading Tuck"
git pull -q --rebase origin main 2>/dev/null || true
git push -q -u origin main

say "Turning on his website"
gh api -X POST "repos/$repo/pages" -f build_type=workflow >/dev/null 2>&1 \
  || gh api -X PUT "repos/$repo/pages" -f build_type=workflow >/dev/null
url=$(gh api "repos/$repo/pages" --jq .html_url)
case "$url" in
  *".github.io/"*) ;;
  *)
    gh workflow disable wake.yml -R "$repo" || true
    stop "His site would live at $url, on your own domain. I paused him. Send Claude this message." ;;
esac

say "Paste your API key, then press Enter (it stays hidden)"
gh secret set ANTHROPIC_API_KEY -R "$repo"

say "Waking Tuck for the first time"
started=0
for _ in 1 2 3 4 5 6; do
  if gh workflow run wake.yml -R "$repo" >/dev/null 2>&1; then started=1; break; fi
  sleep 5
done
[ "$started" = 1 ] || stop "Could not start him. Open github.com/$repo/actions, pick wake, press Run workflow."
sleep 8
id=$(gh run list -R "$repo" --workflow wake.yml --limit 1 --json databaseId --jq '.[0].databaseId')
if gh run watch "$id" -R "$repo" --exit-status; then
  say "He's home: $url"
  open "$url" 2>/dev/null || true
else
  say "Something broke. Copy everything below and send it to Claude."
  gh run view "$id" -R "$repo" --log-failed | tail -n 40
fi
