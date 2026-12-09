#!/bin/bash
cd /workspaces/Truthmarket || exit 1
rm -f patch_manualtest.py patch_fixmax.py collect50.py collect51.py collect52.py review50.txt review51.txt review52.txt
rm -f patch_manualtest\ \(*\).py patch_fixmax\ \(*\).py collect5*\ \(*\).py
git add -A
git commit -m "Tests for manual bank-transfer payments; receipt hold extension without \$max

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01JZbdtYR2Vn8SCSkCFtzkjX"
git push
rm -- "$0"
