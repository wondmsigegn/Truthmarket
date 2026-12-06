#!/bin/bash
# Cleans temporary files, commits and pushes. Run:  bash push_now.sh
cd /workspaces/Truthmarket || exit 1
rm -f patch_*.py "patch_* (1).py" review*.txt collect*.py collect*" (1).py"
git add -A
git commit -m "Saved alerts: several platforms per alert; plain listing link in Telegram alert message" \
  -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" \
  -m "Claude-Session: https://claude.ai/code/session_01JZbdtYR2Vn8SCSkCFtzkjX" && git push
rm -f push_now.sh
