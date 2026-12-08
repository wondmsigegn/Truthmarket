#!/bin/bash
cd /workspaces/Truthmarket || exit 1
rm -f patch_manualpay.py collect44.py collect45.py review44.txt review45.txt
git add -A
git commit -m "Add manual bank-transfer payment mode (PAYMENT_MODE=manual), admin confirms each payment

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01JZbdtYR2Vn8SCSkCFtzkjX"
git push
rm -- "$0"
