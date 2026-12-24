#!/bin/sh
# Rebuild the three additional HDR-scaled panoramas using the existing atmosphere integrator.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
dir=$(mktemp -d)
cd "$dir"
gcc -O3 -ffast-math -fopenmp "$root/tools/bake.c" -lm -o sky
for name in gold dawn squall; do
    ./sky "$name"
    convert -size 3072x768 -depth 8 "rgb:sky_$name.raw" -quality 93 "$root/assets/sky_$name.webp"
done
