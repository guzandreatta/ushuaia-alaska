#!/bin/sh
# Regenera todos los modelos (o solo los indicados): sh tools/blender/build_all.sh [moto auto camper truck station presidio barco cartel]
# "station" es la estación vieja y no se incluye: pisaría assets/models/station.glb, que ahora sale de externos/estacion.py
# Si Blender está en otro lugar: BLENDER=/ruta/a/blender sh tools/blender/build_all.sh
set -e
cd "$(dirname "$0")"
BLENDER="${BLENDER:-$(command -v blender || echo /Applications/Blender.app/Contents/MacOS/Blender)}"
export PYTHONDONTWRITEBYTECODE=1
mkdir -p blend previews
build() {
  m=$1
  "$BLENDER" --background --factory-startup --python-exit-code 1 --python "$m.py" > "/tmp/ushuaia_$m.log" 2>&1 || { cat "/tmp/ushuaia_$m.log"; echo "FALLÓ $m"; return 1; }
  grep -E '^(MODELO|EXPORTADO)' "/tmp/ushuaia_$m.log"
}
# cada modelo es un proceso independiente: corren a la vez
pids=
for m in ${@:-moto auto camper truck presidio barco cartel}; do build "$m" & pids="$pids $!"; done
fail=0
for p in $pids; do wait "$p" || fail=1; done
exit $fail
