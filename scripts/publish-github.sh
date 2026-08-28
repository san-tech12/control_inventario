#!/usr/bin/env bash
# Crea el repo en GitHub y sube main (requiere gh autenticado).
# Uso: ./scripts/publish-github.sh

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

GH="${GH:-gh}"
if ! command -v "$GH" >/dev/null 2>&1; then
  echo "Instala GitHub CLI: https://cli.github.com/" >&2
  exit 1
fi

if ! "$GH" auth status >/dev/null 2>&1; then
  echo "Autentica GitHub CLI (una sola vez):"
  "$GH" auth login --hostname github.com --git-protocol ssh --web
fi

if git remote get-url origin >/dev/null 2>&1; then
  echo "Remote origin ya existe: $(git remote get-url origin)"
else
  git remote add origin git@github.com:san-tech12/control_inventario.git
fi

if "$GH" repo view san-tech12/control_inventario >/dev/null 2>&1; then
  echo "Repo ya existe en GitHub, haciendo push…"
  git push -u origin main
else
  "$GH" repo create control_inventario \
    --public \
    --description "Control de inventario — demo React + Fastify + PostgreSQL" \
    --source=. \
    --remote=origin \
    --push
fi

echo ""
echo "Listo: https://github.com/san-tech12/control_inventario"
