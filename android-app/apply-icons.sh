#!/usr/bin/env bash
# tm-androidicon: put the Truth Market icon into the generated Android project
set -u
W="${GITHUB_WORKSPACE:-$(pwd)}"
SRC="$W/client/public/icons/icon-512.png"
RES="$W/android-app/android/app/src/main/res"
# tm-icon2
if ! command -v magick >/dev/null 2>&1 && ! command -v convert >/dev/null 2>&1; then
  sudo apt-get update -qq >/dev/null 2>&1 || true
  sudo apt-get install -y -qq imagemagick >/dev/null 2>&1 || true
fi
if command -v magick >/dev/null 2>&1; then IM="magick"; elif command -v convert >/dev/null 2>&1; then IM="convert"; else echo "WARNING: ImageMagick missing, default icon kept"; exit 0; fi
[ -f "$SRC" ] || { echo "WARNING: $SRC missing, default icon kept"; exit 0; }
[ -d "$RES" ] || { echo "WARNING: $RES missing, default icon kept"; exit 0; }
rm -f "$RES"/mipmap-anydpi-v26/ic_launcher.xml "$RES"/mipmap-anydpi-v26/ic_launcher_round.xml
for pair in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  d="${pair%%:*}"; s="${pair##*:}"
  mkdir -p "$RES/mipmap-$d"
  for n in ic_launcher ic_launcher_round ic_launcher_foreground; do
    $IM "$SRC" -resize "${s}x${s}" "$RES/mipmap-$d/$n.png"
  done
done
echo "Truth Market icon applied"
