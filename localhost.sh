#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT="${1:-${PORT:-8000}}"
HOST="localhost"
BASE_URL="http://${HOST}:${PORT}"

home_urls=()
category_urls=()
game_urls=()

while IFS= read -r file; do
  rel_path="${file#"$ROOT_DIR"/}"
  dir_path="${rel_path%/index.html}"

  if [[ "$rel_path" == "index.html" ]]; then
    home_urls+=("${BASE_URL}/")
  elif grep -q "DIRECTORY_CONFIG" "$file" 2>/dev/null; then
    category_urls+=("${BASE_URL}/${dir_path}/")
  else
    game_urls+=("${BASE_URL}/${dir_path}/")
  fi
done < <(find "$ROOT_DIR" -type f -name "index.html" -not -path '*/.*' -not -path '*/_*' | sort)

echo "========================================"
echo " Static Web Games - Local Test Server"
echo "========================================"

if [[ ${#home_urls[@]} -gt 0 ]]; then
  echo ""
  echo "Halaman Utama:"
  for url in "${home_urls[@]}"; do
    echo "  - $url"
  done
fi

if [[ ${#category_urls[@]} -gt 0 ]]; then
  echo ""
  echo "Direktori Kategori:"
  for url in "${category_urls[@]}"; do
    echo "  - $url"
  done
fi

if [[ ${#game_urls[@]} -gt 0 ]]; then
  echo ""
  echo "Proyek Game:"
  for url in "${game_urls[@]}"; do
    echo "  - $url"
  done
fi

echo ""
echo "Tekan Ctrl+C untuk menghentikan server."
echo "========================================"
echo ""

if command -v python3 >/dev/null 2>&1; then
  exec python3 -m http.server "$PORT" --directory "$ROOT_DIR"
elif command -v python >/dev/null 2>&1; then
  exec python -m http.server "$PORT" --directory "$ROOT_DIR"
elif command -v php >/dev/null 2>&1; then
  exec php -S "${HOST}:${PORT}" -t "$ROOT_DIR"
elif command -v npx >/dev/null 2>&1; then
  exec npx --yes serve -l "$PORT" "$ROOT_DIR"
else
  echo "Error: Tidak ditemukan server HTTP lokal (python3, python, php, atau npx)." >&2
  exit 1
fi
