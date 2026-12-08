#!/bin/bash
cd /workspaces/Truthmarket || exit 1
rm -f patch_mypaid.py "patch_mypaid (1).py" collect46.py collect47.py review46.txt review47.txt
git add -A
git commit -m "Buyer dashboard: confirmed payments total and recent purchases

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01JZbdtYR2Vn8SCSkCFtzkjX"
git push
rm -- "$0"
