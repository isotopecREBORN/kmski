#!/bin/bash
# Восстанавливает shared/routes.ts, если его перезаписали server/routes.ts.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CANONICAL="$ROOT/deploy/shared-routes.ts"
TARGET="$ROOT/shared/routes.ts"

if [[ ! -f "$CANONICAL" ]]; then
  echo "Нет файла deploy/shared-routes.ts — залейте полный проект с ПК."
  exit 1
fi

cp "$CANONICAL" "$TARGET"
echo "OK: восстановлен $TARGET"
head -3 "$TARGET"
wc -l "$TARGET"
grep -n 'from "./firebase"' "$TARGET" && exit 1 || echo "firebase import: нет (хорошо)"
