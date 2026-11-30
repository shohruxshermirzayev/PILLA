#!/usr/bin/env bash
# O'chirishdan himoya (docs/ARCHITECTURE_MIGRATION_PLAN.md §2, 1-qoida).
# Asos nuqtasidagi (standart: f0-final tegi) har bir fayl hozirgi commitda ham bo'lishi shart.
# Ko'chirish (rename) ruxsat etiladi. Eski kodni olib tashlash faqat M8 da, egasining alohida
# tasdig'i bilan: o'shanda bu tekshiruv ham o'sha PR'da, ochiq ko'rinadigan holda o'zgartiriladi.
set -euo pipefail

BASE="${1:-f0-final}"

if ! git rev-parse --verify --quiet "${BASE}^{commit}" > /dev/null; then
  echo "::error title=O'chirishdan himoya::Asos nuqtasi '${BASE}' topilmadi. Orqaga qaytish tegi yo'qolgan bo'lishi mumkin."
  exit 1
fi

deleted="$(git diff --diff-filter=D --name-only -M "${BASE}" HEAD)"

if [ -n "${deleted}" ]; then
  count="$(printf '%s\n' "${deleted}" | wc -l | tr -d ' ')"
  echo "::error title=O'chirishdan himoya::${BASE} dan beri ${count} ta fayl o'chirilgan: $(printf '%s\n' "${deleted}" | head -n 10 | tr '\n' ' ')"
  printf '%s\n' "${deleted}"
  exit 1
fi

total="$(git ls-tree -r --name-only "${BASE}" | wc -l | tr -d ' ')"
echo "O'chirilgan fayl yo'q: ${BASE} dagi ${total} ta faylning barchasi saqlangan (yoki ko'chirilgan)."
