from pathlib import Path
import sys
p = Path("/workspaces/Truthmarket/docs/ENVIRONMENT_VARIABLES.md")
t = p.read_text(encoding="utf-8")
old = "funds auto-release when it ends without a dispute"
new = "funds are never released by time alone: when it ends, `AUTO_RELEASE` decides (off by default = the admin decides; `safe` = only orders that pass the safety checks are released automatically)"
if new in t:
    print("Already applied"); sys.exit(0)
if t.count(old) != 1:
    print("ANCHOR PROBLEM", t.count(old)); sys.exit(1)
p.write_text(t.replace(old, new), encoding="utf-8")
print("OK: docs no longer say funds auto-release by time")
