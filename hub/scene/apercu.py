# Aperçu rapide de vues d'un décor : python apercu.py lieu rue cave
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib
globals().update(vars(importlib.import_module(sys.argv[1])))
S.render.resolution_x, S.render.resolution_y = 640, 400; C.samples = int(os.environ.get("SPP", 16))
for v in sys.argv[2:]:
    viser(*VUES[v]); S.render.filepath = OUT + f'vue_{v}.png'; bpy.ops.render.render(write_still=True)
