#!/bin/sh
# Refait toutes les images de la maquette, puis la page. Compter environ un quart d'heure sans carte graphique.
# Avant la première fois : pip install -r requirements.txt
set -e
cd "$(dirname "$0")"
PY=${PYTHON:-python3}
mkdir -p out
$PY textures.py
$PY etiquettes.py
$PY sculpture.py hand nails tv coat shirt tie neck molar man
r() { $PY scene.py "$@"; }
r p=man w=1600 s=56 info=1
r p=room w=1600 s=56
r p=table w=1600 s=44
r p=rotor w=1100 s=40
r p=shade w=800 s=48
r p=molar w=1152 s=64
# boutons allumés
r p=table w=1600 s=48 lit=1 o=litL b=40,470,330,760
r p=table w=1600 s=48 lit=1 o=litR b=1010,470,1270,740
# l'œil : douze directions du regard, puis fermé et mi-clos
$PY - > out/yeux.txt <<'P'
import math
for i in range(12):
    a = i * math.pi / 6
    print(f"o=eye{i} gx={.42*math.sin(a):.3f} gz={-.36+.20*math.cos(a):.3f}")
print("o=lid0 lid=0")
print("o=lid1 lid=0.45")
P
while read -r oeil; do r p=eye w=1600 s=56 b=545,95,700,215 $oeil < /dev/null; done < out/yeux.txt
$PY etalonnage.py
$PY page.py
