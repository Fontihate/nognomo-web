#!/bin/bash
# Prueba la web en un navegador, dentro de Docker: pruebas/probar_web.sh [carpeta de la web; por defecto, esta]
set -e
V=1.65.2  # la misma versión en la imagen y en playwright-core
LIB=~/.cache/nognomo-prueba
[ -d "$LIB/node_modules/playwright-core" ] || npm install --silent --prefix "$LIB" playwright-core@$V
docker run --rm --ipc=host --network none --user "$(id -u):$(id -g)" -e HOME=/tmp -e NODE_PATH=/lib-prueba/node_modules \
  -v "$LIB":/lib-prueba:ro -v "$(cd "$(dirname "$0")" && pwd)/test_web.js":/test_web.js:ro \
  -v "$(realpath "${1:-$(dirname "$0")/..}")":/web:ro mcr.microsoft.com/playwright:v$V-noble node /test_web.js
