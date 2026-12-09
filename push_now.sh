#!/bin/bash
cd /workspaces/Truthmarket || exit 1
rm -f patch_checklist7.py whichdb.cjs list_orders.cjs review53.txt
rm -f list_orders\ \(*\).cjs patch_checklist7\ \(*\).py whichdb\ \(*\).cjs
git status --short | head -20
git add -A
git commit -m "Launch checklist: manual bank-transfer payment mode

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01JZbdtYR2Vn8SCSkCFtzkjX"
git push
rm -- "$0"
