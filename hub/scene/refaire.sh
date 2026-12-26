#!/bin/sh
# Refait tout le décor : formes, écritures, puis lumière.
set -e
cd "$(dirname "$0")"
PY=${PYTHON:-python3}
mkdir -p out
$PY etiquettes.py
$PY cartes.py
(cd out && $PY ../../../maquettes/arriere-salle/scene/sculpture.py man tv)
$PY invites.py
$PY attables.py
for decor in lieu duel saignee doigts veille standard puits cafards menteur tablee poste; do
  $PY cuire.py $decor geo
  SPP=${SPP:-14} $PY cuire.py $decor tout
done
$PY cri.py
