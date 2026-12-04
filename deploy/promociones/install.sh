#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")"
command -v node >/dev/null
command -v pm2 >/dev/null
api_dir="${CEITSA_API_DIR:-/var/www/ceitsa-api}"
if [[ -f "$api_dir/data/promociones/config.json" ]]; then
  node install.cjs </dev/null
else
  read -r -s -p 'Nueva contraseña del panel (mínimo 12 caracteres): ' promo_password
  printf '\n'
  read -r -s -p 'Repite la contraseña: ' promo_confirm
  printf '\n'
  [[ "$promo_password" == "$promo_confirm" ]] || { echo 'Las contraseñas no coinciden.'; exit 1; }
  printf '%s' "$promo_password" | node install.cjs
  unset promo_password promo_confirm
fi
sudo node nginx.cjs
node --check "$api_dir/server.js"
pm2 restart ceitsa-api
pm2 save
curl --fail --silent --show-error 'http://127.0.0.1:3000/api/promociones?action=catalog' -o /dev/null
printf '\nInstalación terminada. Panel: https://ceitsa.mx/promociones-admin.html\n'
