#!/bin/bash
# Lila — tu sitio en esta computadora (doble clic para abrir).
cd "$(dirname "$0")"
echo ""
echo "  Lila  ·  abriendo tu sitio..."
echo ""
if ! command -v node >/dev/null 2>&1; then
  echo "  Falta instalar Node.js, el programa gratuito que hace funcionar el sitio."
  echo "  Se abre la página de descarga: instalalo y volvé a hacer doble clic acá."
  open "https://nodejs.org/es/download"
  read -n 1 -s -r -p "  Tocá una tecla para cerrar."
  exit 0
fi
# Llave del Atelier en esta computadora (después la cambiás desde Atelier → Perfil).
export ATELIER_PASSWORD="${ATELIER_PASSWORD:-PIZARNIK}"
(sleep 2; open "http://127.0.0.1:4999/") &
echo "  Tu sitio está abierto en el navegador: http://127.0.0.1:4999/"
echo "  No cierres esta ventana mientras lo uses. Para apagarlo, cerrala."
echo ""
node server.mjs
