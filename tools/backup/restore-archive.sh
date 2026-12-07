#!/usr/bin/env bash
# Shifrlangan zaxira arxivini ochish (tiklash yoki tiklash sinovi uchun): age bilan deshifrlaydi, ochadi va SHA256SUMS
# ni tekshiradi. Natija — `restore-drill.sh` yoki qo'lda `pg_restore` uchun tayyor papka.
#
#   restore-archive.sh <arxiv.tar.age> <age yopiq kalit fayli> <chiqish papkasi>
# Yopiq kalit serverda saqlanmaydi: tiklash paytida egasi beradi va ish tugagach o'chiriladi.
set -euo pipefail
umask 077
archive=${1:?arxiv (.tar.age)}
identity=${2:?age yopiq kalit fayli}
out=${3:?chiqish papkasi}
mkdir -p "$out"
age -d -i "$identity" "$archive" | tar -xzf - -C "$out"
dir=$(find "$out" -mindepth 1 -maxdepth 1 -type d -name 'pilla-*' | sort | tail -n 1)
( cd "$dir" && sha256sum -c SHA256SUMS )
echo "$dir"
