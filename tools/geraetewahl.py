"""Gemeinsame Gerätewahl für Cycles: OPTIX, CUDA, HIP, METAL, sonst CPU. `BRACHLAND_CPU=1` erzwingt die CPU.

    from geraetewahl import waehle_geraet
    waehle_geraet(bpy.context.scene)      # setzt scene.cycles.device und gibt den Gerätetyp zurück

Unter Metal rechnet wie bisher auch die CPU mit (`metal_mit_cpu`), auf den anderen Karten nur die Grafikkarte.
"""
from __future__ import annotations

import os

TYPEN = ('OPTIX', 'CUDA', 'HIP', 'METAL')


def waehle_geraet(szene, metal_mit_cpu: bool = True) -> str:
    import bpy
    szene.cycles.device = 'CPU'
    if os.environ.get('BRACHLAND_CPU') == '1':
        print('GERAETEWAHL CPU (BRACHLAND_CPU=1)')
        return 'CPU'
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
    except KeyError:
        print('GERAETEWAHL CPU (Cycles-Einstellungen fehlen)')
        return 'CPU'
    for typ in TYPEN:
        try:
            prefs.compute_device_type = typ
        except TypeError:   # Diese Blender-Fassung kennt den Typ nicht.
            continue
        prefs.refresh_devices() if hasattr(prefs, 'refresh_devices') else prefs.get_devices()
        if not any(d.type == typ for d in prefs.devices):
            continue
        for d in prefs.devices:
            d.use = d.type == typ or (typ == 'METAL' and metal_mit_cpu)
        szene.cycles.device = 'GPU'
        print('GERAETEWAHL', typ, [d.name for d in prefs.devices if d.use])
        return typ
    prefs.compute_device_type = 'NONE'
    print('GERAETEWAHL CPU (keine Grafikkarte gefunden)')
    return 'CPU'
