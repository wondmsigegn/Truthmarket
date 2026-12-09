#!/bin/bash
cd /workspaces/Truthmarket || exit 1
git add -A
git commit -m "Remove leftover helper scripts

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01JZbdtYR2Vn8SCSkCFtzkjX"
git push
git status --short
echo DONE
rm -- "$0"
