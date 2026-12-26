"""Escenarios de la ciudad: modela y renderiza con Blender los seis lugares, de día y de noche.

Uso (Python 3.13, `pip install bpy pillow numpy`):
    python herramientas/escenarios.py SALIDA [--lugar cafe] [--luz dia|noche] [--ancho 1920] [--muestras 160]

Todo es geometría y materiales procedurales: no usa fotos ni recursos de terceros.
La cámara está a 1,55 m, la altura de los ojos. Una persona de pie a 6,5 m ocupa el 42 % del alto y pisa el
86 %; `cliente/ciudad.ts` usa esos números para que las figuras queden en perspectiva.
"""
import argparse, math, os, random
import bpy
import numpy as np
from mathutils import Vector

R = random.Random(7)
ANCHO_SALA = 13.0

# ───────────── materiales
def _mat(nombre):
    m = bpy.data.materials.new(nombre); m.use_nodes = True
    n = m.node_tree.nodes; return m, n, m.node_tree.links, n['Principled BSDF']

def _coord(n, l, escala=(1, 1, 1), giro=(0, 0, 0)):
    c = n.new('ShaderNodeTexCoord'); g = n.new('ShaderNodeMapping')
    g.inputs['Scale'].default_value = escala; g.inputs['Rotation'].default_value = giro
    l.new(c.outputs['Object'], g.inputs['Vector']); return g.outputs['Vector']

def _ruido(n, l, v, escala, detalle=6, rug=.55):
    t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = escala
    t.inputs['Detail'].default_value = detalle; t.inputs['Roughness'].default_value = rug
    l.new(v, t.inputs['Vector']); return t.outputs['Fac']

def _rampa(n, l, fac, paradas):
    r = n.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
    while len(e) < len(paradas): e.new(.5)
    for x, (p, c) in zip(e, paradas): x.position = p; x.color = (*c, 1)
    l.new(fac, r.inputs['Fac']); return r.outputs['Color']

def _relieve(n, l, b, alt, fuerza, dist=.01):
    k = n.new('ShaderNodeBump'); k.inputs['Strength'].default_value = fuerza; k.inputs['Distance'].default_value = dist
    l.new(alt, k.inputs['Height']); l.new(k.outputs['Normal'], b.inputs['Normal'])

def osc(c, k): return tuple(x * k for x in c)

def liso(c, rug=.5, metal=0., var=.12, barniz=0.):
    """Pintura, plástico o metal con pequeñas manchas para que no parezca perfecto."""
    m, n, l, b = _mat('liso'); v = _coord(n, l)
    l.new(_rampa(n, l, _ruido(n, l, v, 2.2, 8), [(.3, osc(c, 1 - var)), (.7, c)]), b.inputs['Base Color'])
    x = n.new('ShaderNodeMapRange'); x.inputs['To Min'].default_value = max(.03, rug - .08); x.inputs['To Max'].default_value = min(1, rug + .1)
    l.new(_ruido(n, l, v, 9, 8), x.inputs['Value']); l.new(x.outputs['Result'], b.inputs['Roughness'])
    b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = barniz
    return m

def yeso(c, rug=.85):
    m, n, l, b = _mat('yeso'); v = _coord(n, l)
    l.new(_rampa(n, l, _ruido(n, l, v, .7, 10, .65), [(.3, osc(c, .8)), (.7, c)]), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rug; _relieve(n, l, b, _ruido(n, l, v, 45, 8), .25, .004); return m

def madera(c, eje='x', rug=.38, veta=1., barniz=.25):
    m, n, l, b = _mat('madera')
    esc = {'x': (.5, 9, 9), 'y': (9, .5, 9), 'z': (9, 9, .5)}[eje]
    v = _coord(n, l, esc); a = _ruido(n, l, v, 1.6 * veta, 9, .62)
    l.new(_rampa(n, l, a, [(.32, osc(c, .42)), (.5, osc(c, .82)), (.68, osc(c, 1.15))]), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rug; b.inputs['Coat Weight'].default_value = barniz; b.inputs['Coat Roughness'].default_value = .2
    _relieve(n, l, b, a, .12, .004); return m

def piezas(c1, c2, junta, ancho, alto, giro=(0, 0, 0), grosor=.012, rug=.5, desfase=.5, hondo=.5, veta=None, barniz=0., var=1.):
    """Ladrillo, tabla, losa o adoquín, según medidas."""
    m, n, l, b = _mat('piezas'); v = _coord(n, l, giro=giro)
    t = n.new('ShaderNodeTexBrick'); t.offset = desfase; t.inputs['Scale'].default_value = 1
    t.inputs['Brick Width'].default_value = ancho; t.inputs['Row Height'].default_value = alto
    t.inputs['Mortar Size'].default_value = grosor; t.inputs['Mortar Smooth'].default_value = .3
    t.inputs['Color1'].default_value = (*c1, 1); t.inputs['Color2'].default_value = (*c2, 1); t.inputs['Mortar'].default_value = (*junta, 1)
    l.new(v, t.inputs['Vector'])
    g = n.new('ShaderNodeMapping'); g.inputs['Scale'].default_value = veta or (1, 1, 1); l.new(v, g.inputs['Vector'])
    ru = _ruido(n, l, g.outputs['Vector'], 3 if veta else 7, 10, .65)
    x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs['Factor'].default_value = var
    l.new(t.outputs['Color'], x.inputs['A']); l.new(_rampa(n, l, ru, [(.3, (.5, .5, .5)), (.7, (1.1, 1.1, 1.1))]), x.inputs['B'])
    l.new(x.outputs['Result'], b.inputs['Base Color'])
    r = n.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value = max(.05, rug - .12); r.inputs['To Max'].default_value = min(1, rug + .15)
    l.new(ru, r.inputs['Value']); l.new(r.outputs['Result'], b.inputs['Roughness']); b.inputs['Coat Weight'].default_value = barniz
    s = n.new('ShaderNodeMath'); s.operation = 'MULTIPLY_ADD'; s.inputs[1].default_value = -1; l.new(t.outputs['Fac'], s.inputs[0])
    k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = .35; l.new(ru, k.inputs[0]); l.new(k.outputs[0], s.inputs[2])
    _relieve(n, l, b, s.outputs[0], hondo, .008); return m

def marmol(c, veta, rug=.12, escala=.9):
    m, n, l, b = _mat('marmol'); v = _coord(n, l)
    t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = escala; t.inputs['Detail'].default_value = 12
    t.inputs['Roughness'].default_value = .6; t.inputs['Distortion'].default_value = 1.6; l.new(v, t.inputs['Vector'])
    l.new(_rampa(n, l, t.outputs['Fac'], [(.40, c), (.485, osc(c, .9)), (.5, veta), (.515, osc(c, .92)), (.62, c)]), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rug; b.inputs['Coat Weight'].default_value = .3; return m

def luz_mat(c, f):
    m, n, l, b = _mat('luz'); b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = f
    b.inputs['Base Color'].default_value = (*c, 1); return m

def vidrio(tinte=(1, 1, 1), rug=0., fino=True):
    """Vidrio de ventana: deja pasar la luz sin cáusticas, que solo añadirían grano."""
    m, n, l, b = _mat('vidrio')
    if not fino:
        b.inputs['Transmission Weight'].default_value = 1; b.inputs['Roughness'].default_value = rug; b.inputs['IOR'].default_value = 1.45
        b.inputs['Base Color'].default_value = (*tinte, 1); return m
    t = n.new('ShaderNodeBsdfTransparent'); t.inputs['Color'].default_value = (*tinte, 1); g = n.new('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value = .02
    f = n.new('ShaderNodeFresnel'); x = n.new('ShaderNodeMixShader')
    l.new(f.outputs[0], x.inputs[0]); l.new(t.outputs[0], x.inputs[1]); l.new(g.outputs[0], x.inputs[2]); l.new(x.outputs[0], n['Material Output'].inputs['Surface']); return m

def interior_mat(f, k=0):
    """Ventana encendida: cortinas a los lados y muebles a contraluz."""
    g = np.random.default_rng(k); h, w = 120, 72; y = np.linspace(0, 1, h)[:, None]; x = np.linspace(0, 1, w)[None]
    v = .55 + .45 * np.exp(-((x - g.uniform(.35, .65)) ** 2 * 7 + (y - .28) ** 2 * 6)); im = v[..., None] * np.array([(1, .6, .27), (1, .68, .38), (.95, .52, .2)][k % 3])
    cort = np.clip((np.abs(x - .5) - g.uniform(.24, .4)) * 14, 0, 1) * (.75 + .25 * np.sin(x * 95)); im = im * (1 - cort[..., None] * .62)
    for _ in range(3): a = int(g.integers(4, 50)); b = int(g.integers(9, 24)); c = int(g.integers(74, 104)); im[c:, a:a + b] *= .3
    return imagen_mat(im ** 1.4, f, .12)

def imagen_mat(px, emite=0., rug=.6):
    h, w = px.shape[:2]; im = bpy.data.images.new('lienzo', w, h)
    im.pixels.foreach_set(np.dstack([px[::-1], np.ones((h, w))]).astype('float32').ravel()); im.pack()
    m, n, l, b = _mat('imagen'); t = n.new('ShaderNodeTexImage'); t.image = im; c = n.new('ShaderNodeTexCoord')
    l.new(c.outputs['UV'], t.inputs['Vector']); l.new(t.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rug
    if emite: l.new(t.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = emite
    return m

# ───────────── formas (x a la derecha, y hacia el fondo, z arriba; metros)
def malla(vs, fs, mat, suave=False, bisel=0., nombre='m'):
    me = bpy.data.meshes.new(nombre); me.from_pydata(vs, [], fs); me.update()
    if suave: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new(nombre, me); bpy.context.collection.objects.link(o)
    if mat: me.materials.append(mat)
    if bisel: b = o.modifiers.new('b', 'BEVEL'); b.width = bisel; b.segments = 2; b.limit_method = 'ANGLE'
    return o

def caja(x, y, z, w, d, h, mat, bisel=.008, giro=0.):
    """Centro en x, y; z es la base."""
    a, b = w / 2, d / 2
    vs = [(-a, -b, 0), (a, -b, 0), (a, b, 0), (-a, b, 0), (-a, -b, h), (a, -b, h), (a, b, h), (-a, b, h)]
    o = malla(vs, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat, bisel=min(bisel, w / 4, d / 4, h / 4))
    o.location = (x, y, z); o.rotation_euler[2] = giro; return o

def torno(x, y, z, perfil, mat, lados=40):
    """Sólido de revolución a partir de (radio, altura)."""
    vs, fs = [], []
    for r, h in perfil:
        for i in range(lados): a = 2 * math.pi * i / lados; vs.append((r * math.cos(a), r * math.sin(a), h))
    for k in range(len(perfil) - 1):
        for i in range(lados): j = (i + 1) % lados; fs.append((k * lados + i, k * lados + j, (k + 1) * lados + j, (k + 1) * lados + i))
    fs += [tuple(reversed(range(lados))), tuple(range((len(perfil) - 1) * lados, len(perfil) * lados))]
    o = malla(vs, fs, mat, suave=True); o.location = (x, y, z); m = o.modifiers.new('e', 'EDGE_SPLIT'); m.split_angle = math.radians(35); return o

def cil(x, y, z, r, h, mat, lados=32): return torno(x, y, z, [(r, 0), (r, h)], mat, lados)

def tubo(puntos, r, mat):
    c = bpy.data.curves.new('t', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 4
    s = c.splines.new('POLY'); s.points.add(len(puntos) - 1)
    for p, q in zip(s.points, puntos): p.co = (*q, 1)
    o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); c.materials.append(mat); return o

def cuadro(x, y, z, w, h, mat, giro=0.):
    """Plano vertical que mira a la cámara, con UV."""
    o = malla([(-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, 0, h), (-w / 2, 0, h)], [(0, 1, 2, 3)], mat)
    u = o.data.uv_layers.new(); [setattr(u.data[i], 'uv', c) for i, c in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)])]
    o.location = (x, y, z); o.rotation_euler[2] = giro; return o

def texto(t, x, y, z, alto, mat, giro=0., grueso=.01):
    c = bpy.data.curves.new('x', 'FONT'); c.body = t; c.size = alto; c.extrude = grueso; c.align_x = 'CENTER'
    o = bpy.data.objects.new('x', c); bpy.context.collection.objects.link(o); c.materials.append(mat)
    o.location = (x, y, z); o.rotation_euler = (math.pi / 2, 0, giro); return o

def foco(x, y, z, w, h, pot, color, hacia=(0, 0, -1), visible=False):
    d = bpy.data.lights.new('a', 'AREA'); d.shape = 'RECTANGLE'; d.size = w; d.size_y = h; d.energy = pot; d.color = color
    o = bpy.data.objects.new('a', d); bpy.context.collection.objects.link(o); o.location = (x, y, z)
    o.rotation_euler = Vector(hacia).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = visible; o.visible_glossy = visible; return o

def punto(x, y, z, pot, color, r=.05):
    d = bpy.data.lights.new('p', 'POINT'); d.energy = pot; d.color = color; d.shadow_soft_size = r
    o = bpy.data.objects.new('p', d); bpy.context.collection.objects.link(o); o.location = (x, y, z); o.visible_glossy = False; return o

def haz(x, y, z, hacia, pot, color, angulo=40, r=.05):
    d = bpy.data.lights.new('s', 'SPOT'); d.energy = pot; d.color = color; d.spot_size = math.radians(angulo); d.spot_blend = .6; d.shadow_soft_size = r
    o = bpy.data.objects.new('s', d); bpy.context.collection.objects.link(o); o.location = (x, y, z)
    o.rotation_euler = (Vector(hacia) - Vector((x, y, z))).to_track_quat('-Z', 'Y').to_euler(); return o

def sol(hacia, pot, color, angulo=1.5):
    d = bpy.data.lights.new('sol', 'SUN'); d.energy = pot; d.color = color; d.angle = math.radians(angulo)
    o = bpy.data.objects.new('sol', d); bpy.context.collection.objects.link(o); o.rotation_euler = Vector(hacia).to_track_quat('-Z', 'Y').to_euler(); return o

def cielo(abajo, arriba, fuerza):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; n, l = w.node_tree.nodes, w.node_tree.links
    c = n.new('ShaderNodeTexCoord'); s = n.new('ShaderNodeSeparateXYZ'); l.new(c.outputs['Generated'], s.inputs[0])
    l.new(_rampa(n, l, s.outputs['Z'], [(0, osc(abajo, .6)), (.02, abajo), (.45, arriba)]), n['Background'].inputs['Color'])
    n['Background'].inputs['Strength'].default_value = fuerza; return n, l, c

CALIDA, NEUTRA, FRIA, OCASO = (1, .66, .36), (1, .93, .84), (.72, .86, 1), (1, .55, .28)
NEGRO = lambda: liso((.02, .02, .022), .4)

# ───────────── vegetación y objetos
def planta(x, y, z, alto=1.2, hojas=60, mat=None, maceta=None):
    torno(x, y, z, [(.14, 0), (.2, .34), (.22, .36), (.19, .36), (.18, .3)], maceta or liso((.75, .7, .63), .7))
    vs, fs = [], []
    for _ in range(hojas):
        a = R.uniform(0, 2 * math.pi); l = R.uniform(.45, 1) * alto * .7; inc = R.uniform(.15, 1.05); an = l * R.uniform(.1, .17)
        d = Vector((math.cos(a), math.sin(a), 0)); lado = Vector((-d.y, d.x, 0)); k = len(vs)
        for t in (0, .3, .6, .85, 1):
            p = d * (l * math.sin(inc) * t) + Vector((0, 0, .32 + l * math.cos(inc) * t - .45 * l * inc * t * t)); g = an * math.sin(math.pi * min(1, t * .92 + .06))
            vs += [tuple(p - lado * g), tuple(p + lado * g + Vector((0, 0, g * .3)))]
        fs += [(k + 2 * i, k + 2 * i + 1, k + 2 * i + 3, k + 2 * i + 2) for i in range(4)]
    o = malla(vs, fs, mat or hoja(), suave=True); o.location = (x, y, z)

def hoja(c=(.09, .2, .05)):
    m, n, l, b = _mat('hoja'); v = _coord(n, l)
    l.new(_rampa(n, l, _ruido(n, l, v, 5, 5), [(.3, osc(c, .5)), (.7, osc(c, 1.5))]), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = .42; b.inputs['Subsurface Weight'].default_value = .15; return m

def palmera(x, y, alto, mh, mt, giro=0.):
    p = [(x + .5 * math.sin(giro) * (i / 14) ** 2, y, alto * i / 14) for i in range(15)]
    for i in range(14): torno(*p[i], [(.17 - .004 * i, 0), (.145 - .004 * i, alto / 14 * .85), (.165 - .004 * i, alto / 14)], mt, 14)
    cx, cy, cz = p[-1]; vs, fs = [], []
    for k in range(26):
        a = k * 2.399; caida = R.uniform(.5, 1.5) if k > 8 else R.uniform(.1, .5); L = R.uniform(2.1, 2.7); d = Vector((math.cos(a), math.sin(a), 0)); lado = Vector((-d.y, d.x, 0))
        eje = lambda t: Vector((cx, cy, cz)) + d * (L * t * (1 - .22 * caida * t)) + Vector((0, 0, (1.25 - .75 * caida) * L * t * .75 - caida * L * .72 * t * t))
        for j in range(4, 46):
            t = j / 46; q = eje(t); lg = .62 * math.sin(math.pi * min(1, t * .85 + .12)) + .06; w = .021
            for s in (-1, 1):
                pt = q + lado * s * lg + d * lg * .5 - Vector((0, 0, lg * R.uniform(.3, .7))); b = len(vs)
                vs += [tuple(q - d * w), tuple(q + d * w), tuple((q + pt) / 2 + d * w + Vector((0, 0, .05))), tuple(pt), tuple((q + pt) / 2 - d * w + Vector((0, 0, .05)))]; fs.append((b, b + 1, b + 2, b + 3, b + 4))
        tubo([tuple(eje(t / 8)) for t in range(9)], .013, mh)
    malla(vs, fs, mh)

def silla(x, y, giro, md, mm):
    g = bpy.data.objects.new('silla', None); bpy.context.collection.objects.link(g)
    ps = [caja(0, 0, .45, .42, .42, .035, md, .012), caja(0, .2, .72, .4, .025, .2, md, .012)]
    ps += [tubo([(a, b, 0), (a * .9, b * .9, .45)], .013, mm) for a, b in ((-.19, -.19), (.19, -.19), (-.19, .19), (.19, .19))]
    ps += [tubo([(a, .19, .45), (a, .21, .92)], .013, mm) for a in (-.17, .17)]
    for o in ps: o.parent = g
    g.location = (x, y, 0); g.rotation_euler[2] = giro

def libros(x, y, z, ancho, giro=0., alto=.26):
    u = 0; tonos = [(.3, .07, .05), (.06, .12, .2), (.1, .16, .09), (.35, .26, .12), (.07, .06, .06), (.4, .36, .3), (.22, .1, .12)]
    while u < ancho:
        w = R.uniform(.022, .055); h = alto * R.uniform(.72, 1); caja(x - ancho / 2 + u + w / 2, y, z, w * .94, .17, h, MB[R.randrange(7)] if MB else liso(tonos[0]), .003); u += w
MB = []
def tomos():
    MB[:] = [liso(c, .6) for c in [(.3, .07, .05), (.06, .12, .2), (.1, .16, .09), (.35, .26, .12), (.07, .06, .06), (.4, .36, .3), (.22, .1, .12)]]

def paisaje(k, w=360, h=260):
    """Pintura inventada: cielo, montes y agua con pincelada."""
    g = np.random.default_rng(k); y = np.linspace(0, 1, h)[:, None]; x = np.linspace(0, 1, w)[None]
    pal = [((.9, .62, .38), (.25, .36, .5)), ((.85, .8, .62), (.3, .45, .55)), ((.55, .3, .25), (.12, .14, .25)), ((.8, .75, .7), (.45, .5, .52))][k % 4]
    im = np.array(pal[0]) * y[..., None] ** .8 + np.array(pal[1]) * (1 - y[..., None] ** .8); im = np.broadcast_to(im, (h, w, 3)).copy()
    for c in range(4):
        borde = .42 + c * .13 + sum(.07 / f * np.sin(x * 6.3 * f * g.uniform(.7, 1.4) + g.uniform(0, 6)) for f in (1, 2, 4, 9)); t = np.array([(.35, .38, .42), (.25, .3, .26), (.2, .24, .14), (.13, .11, .08)][c]) * g.uniform(.8, 1.2)
        im = np.where((y > borde)[..., None], t, im)
    for _ in range(9000):
        i, j = g.integers(h), g.integers(w - 14); L = g.integers(5, 14); im[i:i + 2, j:j + L] = im[i, j] * g.uniform(.86, 1.14)
    return np.clip(im, 0, 1) ** 1.6

def marco(x, y, z, w, h, k, mat, giro=0.):
    c, s = math.cos(giro), math.sin(giro); pos = lambda u, f: (x + u * c + f * s, y + u * s - f * c)
    cuadro(*pos(0, .03), z, w, h, imagen_mat(paisaje(k), rug=.35), giro)
    for u, v, a, b in ((0, -.09, w + .2, .1), (0, h - .01, w + .2, .1), (-w / 2 - .05, -.09, .1, h + .18), (w / 2 + .05, -.09, .1, h + .18)): caja(*pos(u, .035), z + v, a, .07, b, mat, .018, giro)

def monitor(x, y, z, k, negro, giro=0., w=.56, pot=1.2):
    g = np.random.default_rng(k); im = np.full((90, 150, 3), (.03, .06, .09)); im[:8] = (.1, .2, .28)
    for f in range(12, 84, 5):
        u = 6
        while u < g.integers(60, 145): a = int(g.integers(4, 18)); im[f:f + 2, u:u + a] = [(.45, .62, .7), (.3, .5, .42), (.6, .6, .6)][g.integers(3)]; u += a + 3
    c, s = math.cos(giro), math.sin(giro); caja(x, y, z + .13, w, .03, w * .6, negro, .006, giro); cuadro(x + .017 * s, y - .017 * c, z + .145, w * .95, w * .54, imagen_mat(im, pot), giro)
    caja(x, y + .03, z, .05, .03, .2, negro, .004, giro); caja(x, y, z, .24, .17, .012, negro, .005, giro)

def sala(suelo, pared, fondo, alto, prof, techo, lateral=True):
    A = ANCHO_SALA / 2 if lateral is True else lateral
    malla([(-20, -3, 0), (20, -3, 0), (20, prof + 1, 0), (-20, prof + 1, 0)], [(0, 1, 2, 3)], suelo)
    caja(0, prof + .1, 0, 2 * A + 1, .2, alto, fondo, 0)
    if lateral: caja(-A - .1, prof / 2 - 1.5, 0, .2, prof + 3, alto, pared, 0); caja(A + .1, prof / 2 - 1.5, 0, .2, prof + 3, alto, pared, 0)
    caja(0, prof / 2 - 1.5, alto, 2 * A + 1, prof + 4, .2, techo, 0)
    # Rebote suave desde detrás de la cámara, como el resto de la sala que no se ve.
    return A

def ventanal(x, y, z, w, h, cols, filas, mm, fuera, giro=0., grosor=.05):
    c, s = math.cos(giro), math.sin(giro); pos = lambda u, f=0.: (x + u * c + f * s, y + u * s - f * c)
    cuadro(*pos(0, -.06), z, w, h, fuera, giro); cuadro(*pos(0, .0), z, w, h, vidrio(), giro)
    for i in range(cols + 1): caja(*pos(-w / 2 + w * i / cols, .02), z, grosor, .08, h, mm, .006, giro)
    for j in range(filas + 1): caja(*pos(0, .02), z + h * j / filas - grosor / 2, w + grosor, .08, grosor, mm, .006, giro)

def exterior(noche):
    """Lo que se adivina por una ventana: cielo y edificios desenfocados."""
    g = np.random.default_rng(3); h, w = 120, 240; y = np.linspace(0, 1, h)[:, None, None]
    im = (np.array((.95, .62, .42)) * y + np.array((.55, .62, .72)) * (1 - y)) if not noche else (np.array((.05, .07, .13)) * y + np.array((.012, .02, .05)) * (1 - y)); im = np.broadcast_to(im, (h, w, 3)).copy()
    x = 0
    while x < w:
        a = int(g.integers(14, 34)); t = int(g.integers(30, 80)); im[t:, x:x + a] = np.array((.42, .32, .3) if not noche else (.02, .022, .035)) * g.uniform(.7, 1.2)
        for i in range(t + 5, h - 4, 9):
            for j in range(x + 3, min(w, x + a) - 4, 7):
                if g.random() < (.5 if noche else .15): im[i:i + 5, j:j + 3] = (.95, .62, .28)
        x += a
    from PIL import Image, ImageFilter
    p = Image.fromarray((im * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.6)); return imagen_mat((np.asarray(p) / 255.) ** 2.2, 1.6 if noche else 3.4)

# ───────────── lugares
def cafe(noche):
    tomos(); prof = 12.5; suelo = piezas((.36, .2, .1), (.25, .13, .065), (.05, .03, .02), 1.5, .14, (0, 0, math.pi / 2), .004, .36, .37, .3, (1.2, 14, 1), .25)
    ladr = piezas((.42, .17, .1), (.3, .11, .07), (.45, .4, .35), .25, .075, (math.pi / 2, 0, 0), .009, .85, hondo=.8); verde = yeso((.09, .17, .14))
    A = sala(suelo, verde, ladr, 3.7, prof, yeso((.42, .4, .36)), 5.5); negro = NEGRO(); nogal = madera((.33, .18, .09)); laton = liso((.8, .55, .25), .28, 1); blanco = marmol((.8, .78, .74), (.35, .33, .32))
    # Barra
    caja(1.1, 10.6, 0, 6.4, .75, 1.06, nogal); caja(1.1, 10.55, 1.06, 6.6, .9, .05, blanco, .012); caja(1.1, 10.2, 0, 6.4, .06, .1, negro)
    for i in range(12): caja(-1.8 + i * .53, 10.21, .16, .44, .03, .8, madera((.29, .15, .075), 'z'), .012)
    for z in (1.65, 2.1, 2.55): caja(1.1, 12.3, z, 5.6, .3, .045, nogal)
    for z in (1.695, 2.145, 2.595):
        x = -1.55
        while x < 3.8:
            t = R.random(); r = R.uniform(.03, .045)
            if t < .5: torno(x, 12.28, z, [(r, 0), (r, .17), (.013, .23), (.013, .3)], vidrio([(.35, .18, .06), (.12, .25, .12), (.7, .7, .65)][R.randrange(3)], .02, False), 20)
            else: torno(x, 12.28, z, [(.03, 0), (.045, .09), (.041, .09), (.028, .01)], liso((.82, .78, .7), .3), 20)
            x += R.uniform(.09, .17)
    # Cafetera, vitrina y caja
    cromo = liso((.75, .75, .76), .16, 1, .05); caja(2.2, 10.6, 1.11, .95, .5, .42, cromo, .04); caja(2.2, 10.36, 1.14, .85, .08, .1, negro, .02)
    for x in (1.95, 2.45): cil(x, 10.33, 1.26, .035, .06, cromo); tubo([(x, 10.33, 1.27), (x, 10.12, 1.25)], .014, negro)
    for x in (1.85, 2, 2.15, 2.35, 2.5): torno(x, 10.6, 1.53, [(.03, 0), (.042, .07), (.038, .07), (.026, .01)], liso((.85, .82, .76), .3), 18)
    caja(-.6, 10.55, 1.11, 1.5, .5, .4, vidrio((.97, 1, .98)), 0); caja(-.6, 10.55, 1.3, 1.46, .44, .012, cromo, 0)
    for i in range(12):
        x = -1.24 + i * .115; torno(x, 10.5 + R.uniform(-.08, .08), 1.115 + (.2 if i % 2 else 0), [(.045, 0), (.055, .03), (.035, .06)], liso([(.45, .22, .08), (.6, .36, .14), (.2, .09, .05)][i % 3], .6), 16)
    # Pizarra y rótulo
    caja(-3.9, 12.42, 1.5, 1.7, .05, 1.35, nogal, .01); piz = liso((.03, .035, .035), .8); caja(-3.9, 12.39, 1.57, 1.56, .03, 1.21, piz, 0); tiza = liso((.75, .73, .68), .9)
    for i, t in enumerate(['Café del día', 'Espresso   90', 'Cortado   110', 'Capuchino   140', 'Mallorca   95', 'Pudín   120']): texto(t, -3.9, 12.365, 2.55 - i * .175, .17 if i == 0 else .12, tiza, grueso=.001)
    texto('CAFÉ', 1.1, 12.42, 2.98, .46, luz_mat((1, .42, .16), 9 if noche else 5), grueso=.02)
    # Mesas y sillas a los lados: el centro queda libre para las personas
    for x, y in ((-4.7, 9.2), (-3.1, 10.8), (5.1, 9.0), (-4.6, 7.4)):
        cil(x, y, .72, .36, .035, blanco, 48); tubo([(x, y, .02), (x, y, .72)], .03, negro); torno(x, y, 0, [(.23, 0), (.22, .02), (.04, .05)], negro)
        silla(x - .62, y + .1, math.pi / 2 + .2, nogal, negro); silla(x + .55, y + .3, -math.pi / 2 - .5, nogal, negro)
        torno(x + .1, y - .06, .755, [(.032, 0), (.045, .07), (.04, .07), (.03, .012)], liso((.85, .82, .76), .3), 20); cil(x - .12, y + .08, .755, .045, .1, vidrio((1, 1, 1), 0, False)); punto(x - .12, y + .08, .9, .6, CALIDA, .02)
    for i, x in enumerate((-3.6, -1.7, .2, 2.1, 4)):
        tubo([(x, 9.4, 2.72), (x, 9.4, 3.7)], .006, negro); torno(x, 9.4, 2.45, [(.2, 0), (.17, .1), (.06, .24), (.03, .28)], liso((.06, .1, .09), .35, .3)); torno(x, 9.4, 2.44, [(.03, 0), (.05, .05), (.02, .1)], luz_mat(CALIDA, 60)); punto(x, 9.4, 2.4, 48 if noche else 26, CALIDA, .06)
    for y in (7.2, 10.4): ventanal(-A + .06, y, .8, 2.9, 2.4, 3, 2, negro, exterior(noche), math.pi / 2)
    marco(A - .05, 8.2, 1.5, 1.1, .8, 1, negro, -math.pi / 2); marco(A - .05, 10.3, 1.45, .7, .95, 2, nogal, -math.pi / 2)
    planta(-4.95, 12, 0, 1.7, 80); planta(4.95, 11.6, 0, 1.6, 70); planta(-2.35, 12.28, 2.6, .5, 26)
    foco(1.1, 11.9, 3.5, 5, .3, 70, CALIDA, (0, .3, -1)); foco(0, -1, 3.2, 8, 2, 130 if noche else 230, NEUTRA, (0, .7, -.6))
    if noche: foco(-A + .3, 7, 2, 5, 2, 25, (.4, .55, 1), (1, 0, -.1))
    else: foco(-A + .35, 8.6, 2.1, 6, 2.2, 820, (1, .74, .5), (1, .1, -.45))
    cielo((.02, .02, .03), (.02, .02, .03), 1)

def museo(noche):
    prof = 15; losa = piezas((.52, .47, .41), (.4, .36, .31), (.2, .18, .16), 1.2, 1.2, grosor=.004, rug=.13, desfase=0, hondo=.1, barniz=.35, var=.3)
    rojo = yeso((.27, .045, .04), .8); A = sala(losa, rojo, rojo, 5.6, prof, yeso((.7, .67, .62)), 7.2); piedra = yeso((.68, .62, .54), .6); oro = liso((.75, .48, .18), .34, 1, .3); negro = NEGRO()
    caja(0, prof - .08, 0, 15, .1, .55, piedra, .02); caja(0, prof - .1, .55, 15, .14, .07, piedra, .02); caja(0, prof - .15, 4.6, 15, .3, .25, piedra, .04); caja(0, prof - .22, 4.85, 15, .45, .1, piedra, .03)
    for s in (-1, 1): caja(s * (A - .05), 6.5, 0, .1, 18, .55, piedra, .02); caja(s * (A - .1), 6.5, 4.6, .3, 18, .25, piedra, .04)
    for x, y in ((-5.7, 12.2), (5.7, 12.2), (-5.9, 7.6), (5.9, 7.6)):
        caja(x, y, 0, .95, .95, .25, piedra, .03); torno(x, y, .25, [(.42, 0), (.42, .08), (.36, .14), (.33, .2), (.31, 2), (.28, 3.9), (.33, 3.98), (.38, 4.1)], piedra, 48); caja(x, y, 4.35, .95, .95, .25, piedra, .03)
    # Cuadros
    for i, (x, z, w, h) in enumerate(((0, 1.45, 3.1, 2.1), (-3.3, 1.55, 1.5, 1.9), (3.3, 1.55, 1.5, 1.9))):
        marco(x, prof - .12, z, w, h, i + 4, oro); haz(x, prof - 2.2, 5.1, (x, prof, z + h / 2), 330 if noche else 260, NEUTRA, 52, .08)
    for y in (9.9, 5.4): marco(-A + .08, y, 1.5, 1.9, 1.5, int(y) + 3, oro, math.pi / 2); marco(A - .08, y, 1.5, 1.9, 1.5, int(y) + 6, oro, -math.pi / 2); [haz(s * (A - 2), y, 5.1, (s * A, y, 2.2), 220, NEUTRA, 50, .08) for s in (-1, 1)]
    # Vasija en su pedestal, con vitrina y cordón
    caja(-2.4, 11.2, 0, .8, .8, 1.05, piedra, .015); torno(-2.4, 11.2, 1.05, [(.1, 0), (.12, .03), (.09, .07), (.22, .3), (.25, .45), (.17, .62), (.09, .7), (.13, .78), (.11, .78)], liso((.42, .17, .08), .45), 56); torno(-2.4, 11.2, 1.38, [(.243, 0), (.255, .06), (.254, .12)], liso((.05, .04, .04), .5), 56); haz(-2.4, 10, 5.2, (-2.4, 11.2, 1.4), 240, NEUTRA, 24)
    caja(2.6, 11.4, 0, .7, .7, 1.15, piedra, .015); bronce = liso((.3, .19, .09), .35, 1, .4)
    torno(2.6, 11.4, 1.15, [(.16, 0), (.16, .04), (.07, .07), (.06, .16)], bronce); pts = [(2.6 + .24 * math.sin(t * 2.2) * (1 - t / 7), 11.4 + .12 * math.cos(t * 2.2), 1.33 + t * .125) for t in np.linspace(0, 6.2, 60)]; tubo(pts, .06, bronce); haz(2.6, 10, 5.2, (2.6, 11.4, 1.7), 240, NEUTRA, 24)
    cuerda = liso((.3, .03, .04), .85); ps = [(-1.6, 13.4), (-.0, 13.3), (1.6, 13.4)]
    for x, y in ps: torno(x, y, 0, [(.16, 0), (.15, .03), (.025, .05), (.022, .9), (.04, .92), (.03, .98)], oro)
    for (a, b), (c, d) in zip(ps, ps[1:]): tubo([(a + (c - a) * t, b + (d - b) * t, .88 - .22 * math.sin(math.pi * t)) for t in np.linspace(0, 1, 16)], .018, cuerda)
    banco = madera((.3, .16, .08)); caja(-4.3, 9.2, .4, .5, 1.7, .08, banco, .02); [caja(-4.3, 9.2 + d, 0, .42, .07, .4, negro) for d in (-.6, .6)]; caja(4.4, 9.4, .4, .5, 1.7, .08, banco, .02); [caja(4.4, 9.4 + d, 0, .42, .07, .4, negro) for d in (-.6, .6)]
    # Lucernario
    clara = luz_mat((.5, .62, 1) if noche else (1, .87, .72), .25 if noche else 5); caja(0, 8.5, 5.55, 5, 9, .03, clara, 0)
    for i in range(7): caja(0, 4 + i * 1.5, 5.45, 5.1, .07, .14, negro)
    for x in (-2.5, -.83, .83, 2.5): caja(x, 8.5, 5.45, .07, 9, .14, negro)
    foco(0, 8, 5.3, 5, 9, 50 if noche else 620, (.55, .68, 1) if noche else (1, .86, .7)); foco(0, -1, 4.5, 9, 2, 150 if noche else 260, NEUTRA, (0, .8, -.5)); cielo((.02, .02, .03), (.02, .02, .03), 1)

def laboratorio(noche):
    prof = 12; suelo = piezas((.27, .31, .33), (.24, .28, .3), (.12, .14, .15), 1.2, 1.2, grosor=.003, rug=.2, desfase=0, hondo=.05, var=.25, barniz=.3); pared = yeso((.42, .5, .52)); A = sala(suelo, yeso((.5, .56, .57)), pared, 3.3, prof, yeso((.62, .65, .65)), 5.9); blanco = liso((.62, .65, .65), .35, var=.05); tapa = liso((.06, .07, .08), .22); cromo = liso((.7, .71, .73), .2, 1, .05); negro = NEGRO(); azul = liso((.05, .2, .27), .4)
    def mesa(x, y, w, d=.8, giro=0.):
        caja(x, y, .08, w - .06, d - .06, .8, blanco, .006, giro); caja(x, y, .88, w, d, .04, tapa, .006, giro)
        c, s = math.cos(giro), math.sin(giro); n = max(1, round(w / .6))
        for i in range(n):
            u = -w / 2 + w * (i + .5) / n; f = d / 2 - .02
            caja(x + u * c + f * s, y + u * s - f * c, .13, w / n - .02, .02, .5, blanco, .004, giro); caja(x + u * c + f * s, y + u * s - f * c, .66, w / n - .02, .02, .18, azul if i % 2 else blanco, .004, giro); caja(x + u * c + (f + .025) * s, y + u * s - (f + .025) * c, .73, .16, .015, .015, cromo, .003, giro)
    def frasco(x, y, z, k=None):
        k = R.randrange(4) if k is None else k; liq = [(.05, .35, .5), (.6, .16, .08), (.75, .55, .1), (.1, .4, .2)][R.randrange(4)]; v = vidrio((.96, 1, 1), 0, False); q = vidrio(liq, .02, False)
        if k == 0: torno(x, y, z, [(.075, 0), (.08, .02), (.025, .15), (.025, .22), (.03, .225)], v, 28); torno(x, y, z + .005, [(.068, 0), (.071, .015), (.045, .07)], q, 28)
        elif k == 1: torno(x, y, z, [(.05, 0), (.05, .14), (.053, .145)], v, 28); torno(x, y, z + .005, [(.045, 0), (.045, .07)], q, 28)
        elif k == 2: torno(x, y, z, [(.04, 0), (.04, .16), (.018, .2), (.022, .23)], vidrio((.45, .2, .05), .03, False), 24)
        else: torno(x, y, z, [(.02, 0), (.02, .26), (.024, .265)], v, 20); torno(x, y, z + .005, [(.017, 0), (.017, .12)], q, 20)
    mesa(0, 11.55, 11.6, .8); mesa(-4.7, 8.5, 2.4, .9, math.pi / 2); mesa(4.7, 8.3, 2.6, .9, math.pi / 2); mesa(-1.9, 9.7, 2.6, .8); mesa(2.3, 9.9, 2.2, .8)
    for z in (1.55, 2.0): caja(-2.6, 11.75, z, 4.8, .32, .025, vidrio((.85, .97, .97)), 0); [caja(-5 + i * 1.6, 11.88, z - .06, .03, .2, .06, cromo) for i in range(4)]; [frasco(x + R.uniform(-.04, .04), 11.74, z + .026) for x in np.arange(-4.8, -.4, .23)]
    for i in range(4): caja(1.2 + i * .9, 11.72, 1.55, .86, .42, .85, blanco, .006); cuadro(1.2 + i * .9, 11.5, 1.62, .7, .7, vidrio((.75, .92, .95))); caja(1.55 + i * .9, 11.49, 1.85, .015, .02, .2, cromo, .003)
    for x in (-5, -4.6, -.2, .3, 1.1, 4.7, 5.1): frasco(x, 11.5, .92)
    for x, y in ((-2.8, 9.7), (-2.5, 9.6), (-1, 9.75), (3.1, 9.9), (2.9, 9.75), (-4.7, 9.2), (4.8, 9)): frasco(x, y, .92)
    monitor(1.4, 11.55, .92, 1, negro); monitor(2.1, 11.6, .92, 2, negro, -.15); monitor(-1.6, 11.6, .92, 5, negro, .1); monitor(2, 9.95, .92, 3, negro, .25, .5)
    # Microscopios
    for x, y in ((-1.8, 9.65), (-3.9, 11.45), (3.3, 11.45)):
        caja(x, y, .92, .2, .26, .03, blanco, .01); caja(x, y + .09, .95, .07, .06, .3, blanco, .02); caja(x, y, 1.07, .16, .16, .015, negro); caja(x, y + .02, 1.24, .09, .2, .07, blanco, .02); cil(x, y - .04, 1.12, .02, .13, cromo); tubo([(x, y - .02, 1.29), (x, y - .14, 1.42)], .022, negro)
    # Centrífuga, campana y taburetes
    torno(4.2, 11.5, .92, [(.2, 0), (.21, .2), (.17, .27), (.05, .29)], blanco); torno(-4.75, 8, .92, [(.18, 0), (.19, .18), (.15, .25), (.05, .27)], blanco)
    for x, y in ((-3.4, 9.1), (.6, 9.9), (3.7, 9.4)): torno(x, y, .6, [(.17, 0), (.18, .03), (.17, .06)], negro); tubo([(x, y, .06), (x, y, .6)], .025, cromo); [tubo([(x, y, .08), (x + .24 * math.cos(a), y + .24 * math.sin(a), .03)], .014, cromo) for a in np.arange(0, 6.2, 1.257)]
    caja(4.9, 11.6, .92, 1.1, .7, .04, blanco) ; caja(-5.4, 11.3, 0, .85, .85, 2.05, blanco, .02); cuadro(-5.4, 10.86, .3, .62, 1.55, luz_mat((.25, .6, .75), .8))
    for i in range(3):
        for x in (-3.3, 0, 3.3): caja(x, 4 + i * 3.1, 3.27, 1.5, .5, .04, luz_mat((.92, .97, 1), 2 if noche else 5), 0); foco(x, 4 + i * 3.1, 3.24, 1.5, .5, 13 if noche else 30, (.92, .97, 1))
    foco(-2.6, 11.7, 1.52, 4.6, .05, 14, (.7, .9, 1)); foco(3, 11.55, 1.52, 3.4, .05, 14, (.7, .9, 1))
    for y in (7, 10.1): ventanal(A - .06, y, 1.05, 2.8, 1.75, 3, 1, cromo, exterior(noche), -math.pi / 2)
    if not noche: foco(A - .35, 8.5, 2, 5.5, 1.7, 380, (1, .78, .56), (-1, 0, -.4))
    foco(0, -1, 3, 8, 2, 25 if noche else 70, (.92, .97, 1), (0, .7, -.5)); cielo((.02, .02, .03), (.02, .02, .03), 1)

def comisaria(noche):
    tomos(); prof = 12.5; suelo = piezas((.2, .21, .2), (.24, .25, .235), (.09, .09, .09), .6, .6, grosor=.003, rug=.3, desfase=0, hondo=.1, var=.4, barniz=.15)
    pared = yeso((.33, .39, .38)); A = sala(suelo, pared, pared, 3.4, prof, yeso((.5, .5, .48)), 5.8); negro = NEGRO(); roble = madera((.36, .22, .12)); gris = liso((.2, .23, .24), .42, .4); papel = liso((.75, .72, .64), .9); cromo = liso((.6, .6, .62), .3, 1)
    caja(0, prof - .02, 0, 13, .06, 1.1, madera((.2, .11, .06), 'z'), .01); caja(0, prof - .05, 1.1, 13, .1, .06, roble, .01)
    # Tablero de investigación
    corcho = piezas((.5, .33, .18), (.47, .31, .17), (.45, .3, .16), .02, .02, rug=.95, hondo=.3); caja(-.9, prof - .06, 1.3, 3.9, .06, 1.6, roble, .012); caja(-.9, prof - .1, 1.37, 3.76, .03, 1.46, corcho, 0); nodos = []; hilo = liso((.5, .03, .03), .8)
    for i in range(17):
        x, z = -2.55 + (i % 6) * .64 + R.uniform(-.1, .1), 1.5 + (i // 6) * .47 + R.uniform(-.05, .05); w = R.uniform(.2, .32); h = R.uniform(.24, .32); o = cuadro(x, prof - .13, z, w, h, papel if i % 3 else imagen_mat(paisaje(i + 20, 90, 70) * .8)); o.rotation_euler[1] = R.uniform(-.1, .1); nodos.append((x, prof - .15, z + h - .02)); torno(x, prof - .14, z + h - .035, [(.012, 0), (.012, .02)], hilo, 10)
        if i % 3: [cuadro(x, prof - .132, z + .05 + k * .035, w * .7, .008, negro) for k in range(5)]
    for a, b in ((0, 7), (7, 14), (7, 3), (3, 10), (10, 5), (14, 9), (9, 16)): tubo([nodos[a], nodos[b]], .0045, hilo)
    foco(-.9, prof - .9, 3.2, 3.6, .1, 60, NEUTRA, (0, .6, -1))
    # Puerta con cristal y archivadores
    caja(2.6, prof - .04, 0, 1.12, .1, 2.25, roble, .012); caja(2.6, prof - .09, .06, .95, .05, 2.12, madera((.26, .15, .08), 'z'), .01); cuadro(2.6, prof - .125, 1.1, .7, .9, luz_mat((1, .8, .55), 1.4 if noche else 1.)); texto('COMANDANTE', 2.6, prof - .14, 1.62, .1, negro, grueso=.001); torno(2.98, prof - .17, 1.0, [(.03, 0), (.035, .03), (.02, .06)], cromo)
    for i in range(4):
        x = 3.75 + i * .52; caja(x, prof - .35, 0, .5, .6, 1.38, gris, .008)
        for k in range(4): caja(x, prof - .66, .05 + k * .335, .45, .02, .31, gris, .006); caja(x, prof - .68, .23 + k * .335, .13, .02, .02, cromo, .004); cuadro(x, prof - .675, .27 + k * .335, .1, .05, papel)
    for i in range(5): caja(3.8 + R.uniform(0, 1.6), prof - .35, 1.38 + i * .035, .34, .26, .033, papel, .003, R.uniform(-.3, .3))
    caja(5.2, prof - .35, 1.38, .4, .32, .26, liso((.42, .3, .18), .9), .006)
    def puesto(x, y, giro, k):
        c, s = math.cos(giro), math.sin(giro); p = lambda u, v: (x + u * c - v * s, y + u * s + v * c)
        caja(*p(0, 0), .72, 1.6, .8, .04, roble, .008, giro); [caja(*p(u, 0), 0, .4, .7, .72, gris, .008, giro) for u in (-.55, .55)]
        monitor(*p(-.2, .15), .76, k, negro, giro + .1, .54, 1.6); caja(*p(-.2, -.18), .76, .42, .14, .015, negro, .004, giro); [caja(*p(.45, -.05), .76 + i * .02, .3, .22, .018, papel, .002, giro + R.uniform(-.2, .2)) for i in range(5)]
        torno(*p(.2, -.2), .76, [(.035, 0), (.04, .09), (.036, .09), (.03, .01)], liso([(.7, .68, .6), (.4, .08, .06), (.08, .16, .25)][k % 3], .35), 20); lx, ly = p(.65, .25); torno(lx, ly, .76, [(.09, 0), (.085, .02), (.012, .03)], negro, 24); q = p(.5, .05); tubo([(lx, ly, .78), (lx, ly, 1.12), (*q, 1.24)], .009, negro); torno(*q, 1.15, [(.085, 0), (.05, .09), (.02, .11)], liso((.05, .16, .13), .3), 24); haz(*q, 1.2, (*p(.4, -.1), .76), 26, CALIDA, 120, .04)
        libros(*p(-.6, .28), .76, .3, giro, .24)
        sx, sy = p(0, .75); torno(sx, sy, .44, [(.22, 0), (.25, .04), (.23, .08)], negro); caja(sx, sy + .2, .62, .42, .06, .5, negro, .03, giro); tubo([(sx, sy, .08), (sx, sy, .45)], .03, cromo)
    puesto(-3.3, 9.9, .12, 1); puesto(0, 10.4, 0, 2); puesto(3.7, 9.6, -.15, 3); 
    # Persianas
    lama = liso((.62, .57, .48), .5)
    for y in (7.4, 10.4):
        ventanal(-A + .04, y, 1.05, 2.5, 1.9, 2, 1, negro, exterior(noche), math.pi / 2)
        for i in range(34): o = caja(-A + .17, y, 1.08 + i * .055, .05, 2.5, .004, lama, 0); o.rotation_euler[1] = .55
    if not noche: foco(-A + .4, 8.6, 2, 5.4, 1.8, 330, (1, .62, .34), (1, .1, -.35))
    for x in (-3, 0, 3):
        for y in (5.5, 9): caja(x, y, 3.3, 1.25, .3, .06, luz_mat(NEUTRA, 1.2 if noche else 5), .01); foco(x, y, 3.28, 1.2, .3, 13 if noche else 55, NEUTRA)
    o = cil(-4.4, prof - .06, 2.3, .22, .05, negro, 48); o.rotation_euler[0] = math.pi / 2; o = cil(-4.4, prof - .1, 2.3, .195, .02, papel, 48); o.rotation_euler[0] = math.pi / 2; caja(-4.4, prof - .13, 2.3, .014, .01, .15, negro, 0); o = caja(-4.4, prof - .13, 2.3, .014, .01, .1, negro, 0); o.rotation_euler[1] = 2
    caja(-4.4, 12.2, 0, 1.6, .4, 1, roble, .01); libros(-4.4, 12.15, 1, 1.4, alto=.3); planta(-5.35, 11.9, 0, 1.4, 60)
    foco(0, -1, 3, 8, 2, 55 if noche else 150, NEUTRA, (0, .7, -.5)); cielo((.02, .02, .03), (.02, .02, .03), 1)

def juzgado(noche):
    prof = 14; suelo = marmol((.3, .27, .23), (.12, .1, .09), .16, .5); caoba = madera((.15, .072, .042), 'z', .3); caobah = madera((.17, .08, .046), 'x', .28); crema = yeso((.7, .63, .52)); A = sala(suelo, crema, crema, 5.4, prof, yeso((.72, .68, .6)), 6.1); oro = liso((.78, .52, .2), .3, 1, .2); negro = NEGRO()
    # Zócalo de paneles
    for x in np.arange(-6.5, 6.6, 1.0): caja(x, prof - .06, 0, .98, .1, 3, caoba, .01); caja(x, prof - .13, .35, .72, .05, .75, caoba, .02); caja(x, prof - .13, 1.3, .72, .05, 1.5, caoba, .02)
    caja(0, prof - .12, 3, 14, .24, .16, caobah, .03)
    for s in (-1, 1):
        for y in np.arange(4, 14, 1.0): caja(s * (A - .06), y, 0, .1, .98, 1.5, caoba, .01); caja(s * (A - .13), y, .3, .05, .72, .9, caoba, .02)
        caja(s * (A - .1), 8, 1.5, .2, 13, .1, caobah, .02)
    # Estrado y alfombra
    caja(0, 7.4, 0, 3.4, 7.4, .015, yeso((.13, .022, .025), .95), .004); [caja(x, 7.4, .001, .1, 7.2, .0165, liso((.5, .33, .13), .8), 0) for x in (-1.5, 1.5)]
    caja(0, 12.3, 0, 8.2, 3, .3, caobah, .015); caja(0, 11.9, .3, 3.9, .22, 1.2, caoba, .012); caja(0, 11.95, 1.5, 4.2, .62, .07, caobah, .015); [caja(x, 11.76, .48, .82, .05, .85, caoba, .02) for x in (-1.45, -.48, .48, 1.45)]; caja(0, 11.74, .3, 4.0, .08, .1, caobah, .015)
    [caja(x, 13.4, .3, .55, .45, 3.3, caoba, .02) for x in (-1.7, 1.7)]; caja(0, 13.45, 3.4, 4.2, .5, .28, caobah, .04); caja(0, 13.42, 3.68, 4.5, .6, .1, caobah, .03)
    o = torno(0, 13.75, 2.65, [(.46, 0), (.46, .04), (.4, .06), (.38, .04)], oro, 64); o.rotation_euler[0] = math.pi / 2; tubo([(0, 13.66, 2.35), (0, 13.66, 2.93)], .018, oro); tubo([(-.24, 13.66, 2.83), (.24, 13.66, 2.83)], .013, oro)
    for s in (-1, 1): tubo([(s * .24, 13.66, 2.83), (s * .34, 13.66, 2.6)], .005, oro); tubo([(s * .24, 13.66, 2.83), (s * .14, 13.66, 2.6)], .005, oro); torno(s * .24, 13.66, 2.55, [(.03, 0), (.11, .05), (.105, .05), (.03, .01)], oro, 32)
    caja(0, 13.1, .3, .75, .14, 1.75, liso((.13, .03, .03), .45, barniz=.2), .06)
    torno(.9, 11.9, 1.57, [(.09, 0), (.09, .03), (.07, .04)], caobah); o = cil(.86, 11.85, 1.66, .035, .13, caobah); o.rotation_euler = (0, math.pi / 2, .4); tubo([(.92, 11.87, 1.66), (1.12, 11.72, 1.63)], .01, caobah); [caja(-.8, 11.9, 1.57 + i * .05, .3, .22, .045, liso(c, .6), .004, .1 * i) for i, c in enumerate([(.2, .05, .05), (.06, .1, .16), (.25, .2, .1)])]
    # Testigos, mesas de las partes y barandilla
    caja(-3.2, 11.7, 0, 1.4, .1, 1.15, caoba, .012); caja(-3.9, 12.2, 0, .1, 1, 1.15, caoba, .012); caja(-3.2, 11.66, 1.15, 1.6, .2, .05, caobah, .012); caja(-3.2, 11.6, .25, 1.1, .05, .7, caoba, .02); caja(-3.2, 12.4, .75, .5, .1, .75, caoba, .02)
    for x in (-3.9, 3.9): caja(x, 9.6, .74, 2.1, .85, .05, caobah, .012); [caja(x + d, 9.6, 0, .08, .7, .74, caoba, .01) for d in (-.9, .9)]; caja(x, 9.3, .2, 1.8, .03, .5, caoba, .01); [caja(x + R.uniform(-.7, .7), 9.55, .79 + i * .012, .22, .3, .01, liso((.78, .75, .68), .9), 0, R.uniform(-.4, .4)) for i in range(6)]; torno(x + .8, 9.7, .79, [(.035, 0), (.04, .1)], vidrio((1, 1, 1), 0, False), 24)
    for s in (-1, 1):
        for i in range(12): torno(s * (2.9 + i * .33), 7.9, .08, [(.035, 0), (.035, .06), (.02, .12), (.036, .3), (.02, .5), (.035, .62), (.035, .7)], caobah, 16)
        caja(s * 4.8, 7.9, .78, 4.1, .12, .07, caobah, .02); caja(s * 4.8, 7.9, 0, 4.1, .12, .08, caobah, .015); caja(s * 2.75, 7.9, 0, .16, .16, 1.0, caoba, .015); torno(s * 2.75, 7.9, 1.0, [(.05, 0), (.08, .06), (.07, .13), (.01, .17)], caobah, 24)
    # Palco del jurado
    caja(4.9, 11.2, 0, .1, 3.2, 1.0, caoba, .012); caja(4.86, 11.2, 1.0, .22, 3.3, .06, caobah, .015); [caja(4.82, 9.9 + i * .85, .2, .05, .65, .6, caoba, .02) for i in range(4)]
    for s in (-1, 1):
        for y in (8.6, 11.8): ventanal(s * (A - .06), y, 1.9, 1.7, 2.9, 2, 4, caobah, exterior(noche), -s * math.pi / 2)
    for x in (-3.4, 3.4):
        tubo([(x, 9.8, 4.1), (x, 9.8, 5.4)], .015, oro); torno(x, 9.8, 4.0, [(.02, 0), (.09, .06), (.04, .14), (.03, .3)], oro)
        for a in np.arange(0, 6.2, 1.047): px, py = x + .5 * math.cos(a), 9.8 + .5 * math.sin(a); tubo([(x, 9.8, 4.1), (x + .25 * math.cos(a), 9.8 + .25 * math.sin(a), 3.98), (px, py, 4.08)], .012, oro); torno(px, py, 4.09, [(.05, 0), (.09, .07), (.085, .14), (.05, .17)], luz_mat((1, .78, .5), 16 if noche else 8), 20); punto(px, py, 4.35, 20 if noche else 9, CALIDA, .08)
    foco(0, 12.6, 5.2, 4, .5, 170 if noche else 110, NEUTRA, (0, .25, -1)); foco(0, -1, 4.5, 9, 2, 170 if noche else 230, NEUTRA, (0, .8, -.5))
    if noche: foco(-A + .3, 8, 3.2, 6, 2.5, 40, (.4, .55, 1), (1, 0, -.4))
    else: foco(-A + .35, 10, 3.3, 5, 2.6, 1100, (1, .72, .46), (1, .1, -.55)); foco(A - .35, 10, 3.3, 5, 2.6, 200, (.8, .88, 1), (-1, .1, -.5))
    cielo((.02, .02, .03), (.02, .02, .03), 1)

def plaza(noche):
    adoq = piezas((.36, .31, .27), (.27, .235, .21), (.1, .085, .075), .24, .15, grosor=.012, rug=.55, hondo=1., var=.9); malla([(-45, -4, 0), (45, -4, 0), (45, 70, 0), (-45, 70, 0)], [(0, 1, 2, 3)], adoq)
    piedra = yeso((.62, .55, .46), .75); negro = liso((.03, .035, .035), .4, .5); teja = piezas((.42, .16, .08), (.33, .12, .06), (.12, .05, .03), .22, .32, rug=.8, hondo=1.); mh = hoja((.1, .2, .06)); mt = yeso((.3, .23, .17)); blanco = liso((.75, .7, .62), .6); luces = [interior_mat(3.2, k) for k in range(6)]; encendida = lambda p: R.choice(luces) if R.random() < p else oscuro; oscuro = liso((.05, .07, .08), .12); puerta = madera((.2, .1, .05), 'z')
    # Fachadas con soportales alrededor de la plaza
    def casa(x, w, h, color, pisos, arcos, y=24., giro=0.):
        g = bpy.data.objects.new('casa', None); bpy.context.collection.objects.link(g); antes = set(bpy.data.objects); m = yeso(color, .85); alto_b = 3.6
        caja(0, 4.4, 0, w, 6, h, m, .02); caja(0, 1.1, alto_b, w, .6, h - alto_b, m, .02); caja(0, .82, alto_b - .08, w + .1, .2, .16, piedra, .03); caja(0, .75, h - .12, w + .2, .5, .2, piedra, .04); caja(0, .85, h + .08, w + .06, .22, .5, m, .02); caja(0, .85, h + .58, w + .14, .3, .07, piedra, .02)
        pw = w / arcos
        for i in range(arcos + 1): caja(-w / 2 + pw * i, 1.1, 0, .42, .5, 2.55, piedra, .02); caja(-w / 2 + pw * i, 1.1, 2.5, .54, .58, .1, piedra, .02)
        for i in range(arcos):
            cx = -w / 2 + pw * (i + .5); r = pw / 2 - .2; vs, n = [], 20
            for k in range(n + 1): a = math.pi * k / n; vs += [(cx - r * math.cos(a), .82, 2.6 + min(r, .95) * math.sin(a)), (cx - r + 2 * r * k / n, .82, alto_b)]
            [caja(cx + q * (pw / 2 - .1), 1.1, 2.6, .21, .56, alto_b - 2.6, m, 0) for q in (-1, 1)]
            malla(vs, [(2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1) for k in range(n)], m); malla([(p[0], q, p[2]) for p in vs[::2] for q in (.82, 1.36)], [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(n)], piedra)
            caja(cx, 1.38, 0, pw * .6, .06, 2.5, puerta if i % 2 else oscuro, .01); cuadro(cx, 1.33, .5, pw * .45, 1.7, encendida(.8 if noche else 0))
        for p in range(1, pisos):
            z = alto_b + (h - alto_b) * (p - 1) / (pisos - 1) + .42; hv = (h - alto_b) / (pisos - 1) * .64
            for i in range(arcos):
                cx = -w / 2 + pw * (i + .5); caja(cx, .8, z - .07, 1.12, .1, hv + .2, piedra, .02); cuadro(cx, .74, z, .9, hv, encendida(.5 if noche else 0)); [caja(cx + d, .73, z, .035, .04, hv, blanco, 0) for d in (-.43, 0, .43)]; caja(cx, .73, z + hv * .55, .9, .04, .035, blanco, 0)
                [caja(cx + s * .74, .77, z - .02, .4, .05, hv + .04, liso((.07, .16, .14), .55), .01) for s in (-1, 1)]
                if p == 1:
                    caja(cx, .5, z - .16, 1.7, .7, .09, piedra, .02); [caja(cx - .8 + k * .1, .18, z - .07, .014, .014, .85, negro, 0) for k in range(17)]; caja(cx, .18, z + .78, 1.66, .04, .03, negro, .004)
                    if R.random() < .5: planta(cx + R.choice((-.5, .5)), .35, z - .07, .55, 22, mh)
        for o in set(bpy.data.objects) - antes - {g}:
            if o.parent is None: o.parent = g
        g.location = (x, y, 0); g.rotation_euler[2] = giro
    casa(-13.6, 8.6, 8.6, (.72, .4, .22), 3, 4); casa(-4.6, 9.2, 7.6, (.72, .6, .4), 2, 4); casa(4.8, 9.4, 9.4, (.6, .24, .17), 3, 4); casa(14, 8.8, 7.9, (.35, .5, .5), 2, 4); casa(-17.5, 11, 8.8, (.66, .52, .42), 3, 5, 15, math.pi / 2); casa(17.5, 11, 8.6, (.7, .5, .27), 3, 5, 15, -math.pi / 2)
    # Fuente
    fx, fy = 0, 14.8; marm = yeso((.66, .61, .53), .5); torno(fx, fy, 0, [(2.35, 0), (2.35, .1), (2.2, .14), (2.15, .46), (2.3, .5), (2.3, .58), (2.0, .58), (1.97, .3)], marm, 72); agua = liso((.05, .11, .12), .04, 0, .3); cil(fx, fy, .44, 1.99, .015, agua, 72); torno(fx, fy, .4, [(.42, 0), (.3, .12), (.2, .3), (.24, .7), (.17, 1.0), (.3, 1.1), (1.0, 1.32), (1.04, 1.4), (.94, 1.4), (.2, 1.3), (.13, 1.6), (.17, 1.9), (.1, 2.05), (.42, 2.2), (.44, 2.25), (.36, 2.25), (.06, 2.2), (.09, 2.4), (.02, 2.6)], marm, 64)
    chorro = vidrio((.93, .97, 1), .06, False)
    for a in np.arange(0, 6.28, .3927): c, s = math.cos(a), math.sin(a); tubo([(fx + (1.0 + .35 * t) * c, fy + (1.0 + .35 * t) * s, 1.8 - 1.32 * t * t) for t in np.linspace(0, 1, 9)], .011, chorro)
    # Farolas, bancos, macetones y palmeras
    for x, y in ((-4.6, 11.6), (4.6, 11.6), (-8.2, 17.6), (8.2, 17.6)):
        torno(x, y, 0, [(.2, 0), (.2, .12), (.1, .2), (.08, .7), (.05, .8), (.04, 3), (.07, 3.06), (.03, 3.12)], negro, 24); torno(x, y, 3.14, [(.1, 0), (.16, .32), (.155, .33)], luz_mat((1, .7, .38), 16 if noche else 1.5), 6); torno(x, y, 3.47, [(.2, 0), (.05, .14), (.01, .24)], negro, 6)
        if noche: punto(x, y - .3, 3.2, 400, CALIDA, .12)
    tabla = madera((.3, .17, .09))
    for x, y, g in ((-5.9, 12.9, .5), (5.9, 12.9, -.5), (-3.9, 17.4, 0), (3.9, 17.4, 0)):
        c, s = math.cos(g), math.sin(g); [caja(x - v * s, y + v * c, .43, 1.8, .09, .035, tabla, .008, g) for v in (-.16, -.05, .06, .17)]; [caja(x - .25 * s, y + .25 * c, z, 1.8, .03, .09, tabla, .008, g) for z in (.58, .71, .84)]; [caja(x + u * c, y + u * s, 0, .05, .45, .43, negro, .008, g) for u in (-.75, .75)]
    for x, y, h, g in ((-7.4, 13.4, 5.6, 1), (7.6, 13.8, 6.2, -1), (-9.6, 19.8, 6.8, .5), (10, 20, 6.4, -.6), (-2.9, 20.4, 5.8, .4)): torno(x, y, 0, [(.8, 0), (.8, .34), (.72, .36), (.7, .28)], piedra, 40); palmera(x, y, h, mh, mt, g); [planta(x + .4 * math.cos(a), y + .4 * math.sin(a), -.05, .6, 26, mh) for a in (0, 2.1, 4.2)]
    # Cielo con nubes
    n, l, c = cielo((.05, .055, .09) if noche else (1, .5, .25), (.006, .011, .03) if noche else (.16, .3, .6), 1. if noche else 1.15)
    g = n.new('ShaderNodeMapping'); g.inputs['Scale'].default_value = (1.4, 1.4, 6); l.new(c.outputs['Generated'], g.inputs['Vector']); f = _ruido(n, l, g.outputs['Vector'], 2.1, 12, .6); r = _rampa(n, l, f, [(.5, (0, 0, 0)), (.72, (1, 1, 1))])
    x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; previo = n['Background'].inputs['Color'].links[0].from_socket; l.new(r, x.inputs['Factor']); l.new(previo, x.inputs['A']); x.inputs['B'].default_value = (.03, .035, .055, 1) if noche else (1, .56, .36, 1); l.new(x.outputs['Result'], n['Background'].inputs['Color'])
    if noche: sol((.4, .6, -1), .1, (.55, .68, 1), 3)
    else: sol((.75, .62, -.52), 4.2, (1, .68, .4), 1.6)
    foco(0, -2, 5, 12, 4, 160 if noche else 420, CALIDA if noche else (1, .8, .62), (0, .8, -.5))

LUGARES = dict(comisaria=comisaria, juzgado=juzgado, plaza=plaza, museo=museo, cafe=cafe, laboratorio=laboratorio)

def renderizar(lugar, luz, salida, ancho, muestras):
    R.seed(7); bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
    LUGARES[lugar](luz == 'noche')
    d = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', d); s.collection.objects.link(o); s.camera = o
    o.location = (0, 0, 1.55); o.rotation_euler = (math.pi / 2, 0, 0); d.lens = 35; d.sensor_width = 36; d.shift_y = .005
    d.dof.use_dof = True; d.dof.focus_distance = 8.2; d.dof.aperture_fstop = 2.2
    r = s.render; r.engine = 'CYCLES'; r.resolution_x = ancho; r.resolution_y = round(ancho * .625); c = s.cycles
    c.samples = muestras; c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'
    c.max_bounces = 8; c.transparent_max_bounces = 12; c.caustics_reflective = False; c.caustics_refractive = False; c.sample_clamp_indirect = 4
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = EXPO.get((lugar, luz), 0)
    r.image_settings.file_format = 'PNG'; r.filepath = os.path.join(salida, f'{lugar}-{luz}.png'); bpy.ops.render.render(write_still=True)

# Ajuste de exposición por lugar, en pasos de diafragma
EXPO = {('cafe', 'dia'): .35, ('laboratorio', 'dia'): -.2, ('juzgado', 'dia'): .2,
        ('plaza', 'noche'): .25, ('museo', 'noche'): .6, ('comisaria', 'noche'): .5, ('laboratorio', 'noche'): .2, ('cafe', 'noche'): .25}
if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('salida'); p.add_argument('--lugar', choices=LUGARES); p.add_argument('--luz', choices=['dia', 'noche']); p.add_argument('--ancho', type=int, default=1920); p.add_argument('--muestras', type=int, default=160)
    a = p.parse_args(); os.makedirs(a.salida, exist_ok=True)
    for l in ([a.lugar] if a.lugar else LUGARES):
        for z in ([a.luz] if a.luz else ['dia', 'noche']): renderizar(l, z, os.path.abspath(a.salida), a.ancho, a.muestras)
