#!/usr/bin/env python3
# patch_androidIcon2: install ImageMagick on the build machine when it is missing
import os, sys
ROOT = os.environ.get('TM_ROOT', '.')
SH = os.path.join(ROOT, 'android-app/apply-icons.sh')
def stop(m): print('STOP: ' + m + ' (nothing was changed)'); sys.exit(1)
if not os.path.exists(SH): stop('missing ' + SH)
s = open(SH, encoding='utf-8').read()
if 'tm-icon2' in s: print('already applied'); sys.exit(0)
old = 'if command -v magick >/dev/null 2>&1; then IM="magick"; elif command -v convert >/dev/null 2>&1; then IM="convert"; else echo "WARNING: ImageMagick missing, default icon kept"; exit 0; fi'
if s.count(old) != 1: stop('expected exactly one ImageMagick check line')
new = '''# tm-icon2
if ! command -v magick >/dev/null 2>&1 && ! command -v convert >/dev/null 2>&1; then
  sudo apt-get update -qq >/dev/null 2>&1 || true
  sudo apt-get install -y -qq imagemagick >/dev/null 2>&1 || true
fi
''' + old
open(SH, 'w', encoding='utf-8', newline='\n').write(s.replace(old, new, 1))
print('OK: ImageMagick install added')
