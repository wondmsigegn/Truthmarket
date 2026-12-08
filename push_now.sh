#!/bin/bash
cd /workspaces/Truthmarket || exit 1
rm -f patch_payerinfo.py collect48.py collect49.py review48.txt review49.txt
git add -A
git commit -m "Manual payment: buyer gives payer name, phone and Telegram username with the receipt

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01JZbdtYR2Vn8SCSkCFtzkjX"
git push
rm -- "$0"
