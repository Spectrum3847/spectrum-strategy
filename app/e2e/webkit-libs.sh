#!/usr/bin/env bash

set -euo pipefail
: "${PLAYWRIGHT_BROWSERS_PATH:?set PLAYWRIGHT_BROWSERS_PATH to the Playwright browsers folder}"
dest=$(ls -d "$PLAYWRIGHT_BROWSERS_PATH"/webkit-*/minibrowser-wpe | head -1)/sys/lib
pool=https://mirrors.kernel.org/ubuntu
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

icu=pool/main/i/icu/libicu74_74.2-1ubuntu3.2_amd64.deb
jpeg=pool/main/libj/libjpeg-turbo/libjpeg-turbo8_2.1.5-2ubuntu2_amd64.deb
{
  echo "1a4465788cd7b4dc9ebb48d1111794c00d3404c3a25c4b899c909258f95e1f8b  icu.deb"
  echo "f68b5b23bc8a1688fb787d2aed7e2cdf895a73022f6a5025e183162dac4500b2  jpeg.deb"
} > "$work/sums"

curl -fsSL -o "$work/icu.deb" "$pool/$icu"
curl -fsSL -o "$work/jpeg.deb" "$pool/$jpeg"
(cd "$work" && sha256sum -c sums)

for deb in icu jpeg; do
  mkdir -p "$work/$deb"
  (cd "$work/$deb" && ar x "../$deb.deb")
  tar -xf "$work/$deb"/data.tar.* -C "$work/$deb"
done

mkdir -p "$dest"
cp -a "$work"/icu/usr/lib/x86_64-linux-gnu/libicu*.so.74* "$dest"/
cp -a "$work"/jpeg/usr/lib/x86_64-linux-gnu/libjpeg.so.8* "$dest"/
echo "WebKit libraries copied to $dest"
