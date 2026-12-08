#!/bin/bash
cd /workspaces/Truthmarket || exit 1
rm -f patch_filebtn.py "patch_filebtn (1).py"
git add -A
git commit -m "Visible Choose file button; manual-payment receipt text

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01JZbdtYR2Vn8SCSkCFtzkjX"
git push
rm -- "$0"
