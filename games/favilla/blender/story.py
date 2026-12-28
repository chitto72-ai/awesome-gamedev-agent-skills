"""Illustrazioni della storia, renderizzate con Cycles. uso: python story.py modelli.blend numero uscita.jpg [campioni]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

blend, n, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]; spp = int(sys.argv[4]) if len(sys.argv) > 4 else 48
bpy.ops.wm.open_mainfile(filepath=blend); S = bpy.context.scene; LIB = {o.name: o for o in bpy.data.objects}; R = random.Random(n)
stage = bpy.data.collections.new('scena'); S.collection.children.link(stage)
for o in LIB.values(): o.hide_render = True
def put(name, loc, s=1.0, rot=(0, 0, 0)):
    out_ = {}
    def cp(o, par):
        c = o.copy(); stage.objects.link(c); c.hide_render = False; out_[o.name] = c
        if par: c.parent = par; c.matrix_parent_inverse = Matrix.Identity(4); c.location = o.location
        for k in o.children: cp(k, c)
        return c
    r = cp(LIB[name], None); r.location = loc; r.scale = (s,) * 3 if not hasattr(s, '__len__') else s; r.rotation_euler = rot; return out_
def cam(loc, at, lens=45, dof=None):
    c = bpy.data.cameras.new('c'); c.lens = lens; o = bpy.data.objects.new('c', c); S.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); c.clip_end = 900; S.camera = o
    if dof: c.dof.use_dof = True; c.dof.focus_distance = (Vector(dof) - Vector(loc)).length; c.dof.aperture_fstop = .7
def light(kind, loc, col, e, size=3.0, at=(0, 0, 0)):
    l = bpy.data.lights.new('l', kind); l.color = lin(col); l.energy = e
    if kind == 'AREA': l.size = size
    elif kind == 'SUN': l.angle = .06
    else: l.shadow_soft_size = size
    o = bpy.data.objects.new('l', l); S.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
def sky(stops, k=1.0):
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; t = w.node_tree; N = t.nodes; tc = N.new('ShaderNodeTexCoord'); sp = N.new('ShaderNodeSeparateXYZ'); mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = -.35; mr.inputs['From Max'].default_value = .75
    rp = N.new('ShaderNodeValToRGB'); e = rp.color_ramp.elements
    for i, (p, c) in enumerate(stops): x = e[i] if i < 2 else e.new(p); x.position = p; x.color = (*lin(c), 1)
    t.links.new(tc.outputs['Generated'], sp.inputs[0]); t.links.new(sp.outputs['Z'], mr.inputs['Value']); t.links.new(mr.outputs[0], rp.inputs[0]); t.links.new(rp.outputs[0], N['Background'].inputs[0]); N['Background'].inputs[1].default_value = k
def clouds(cnt, X, Y, Z, s0, s1):
    for i in range(cnt): s = R.uniform(s0, s1); put('cloud_' + 'abc'[i % 3], (R.uniform(*X), R.uniform(*Y), R.uniform(*Z)), (s * 1.3, s, s), (0, 0, R.uniform(-.3, .3)))
def stars(cnt, X, Y, Z, s=.12):
    for i in range(cnt): q = put('star', (R.uniform(*X), R.uniform(*Y), R.uniform(*Z)), s * R.uniform(.3, 1.2), (0, R.random() * 6, 0))
def island_deco():
    for i, (x, y, z, kinds) in enumerate([(-8.2, -.6, 4.12, ['tree_a', 'house', 'tree_b', 'bush']), (-2.4, -.4, 4.5, ['pine', 'mush_a', 'mush_b', 'crystal']), (3.6, -.3, 4.62, ['tower', 'pillows', 'tower', 'tree_b']), (8.8, 0, 4.55, ['tower', 'tower'])]):
        for j in range(11): a = R.random() * TAU; q = R.uniform(.5, 2.2 if i < 3 else 1.4); k = kinds[j % len(kinds)]; yield k, (x + q * math.cos(a), y + q * math.sin(a), z - .1), {'tower': .36, 'house': .5, 'crystal': .55, 'pillows': .42, 'bush': .7}.get(k, .46) * R.uniform(.85, 1.2)

if n in (1, 4):
    p = put('balena', (0, 0, 0)); root = p['balena']
    for k, l, s in island_deco():
        q = put(k, l, s, (0, 0, R.random() * .8)); q[k].parent = root
    if n == 1:
        sky([(0, '#ffcf8a'), (1, '#1f3fa8'), (.32, '#ffb08a'), (.5, '#e07fb0'), (.72, '#5a5ad0')], .95); root.rotation_euler = (.0, .05, .35)
        light('SUN', (-30, -26, 16), '#ffd29a', 4.2); light('SUN', (20, 30, 12), '#ff7ab0', 1.6)
        clouds(46, (-55, 55), (-6, 80), (-19, -9), 2.2, 5.5); clouds(12, (-60, 60), (30, 90), (2, 26), 1.5, 4)
        for i in range(18): t = i / 17; put('note', (-13 - 9 * t, -9 + 2 * math.sin(t * 7), 1 + 8 * t + 1.6 * math.sin(t * 9)), 2.0 - .6 * t, (0, R.uniform(-.3, .3), .3))
        cam((-20, -44, 9), (-1, 0, 2.6), 42)
    else:
        for o in list(stage.objects):
            if o.name.startswith('balena') or o.parent: o.hide_render = True
        sky([(0, '#4a3a9a'), (1, '#070620'), (.3, '#7a4fb0'), (.5, '#33307e'), (.72, '#141245')], .75)
        b = put('re', (0, 6, -2.0), 1, (0, .06, 0)); b['re_lidL'].rotation_euler.x = b['re_lidR'].rotation_euler.x = 1.62; b['re_mouth'].scale = (.6, 1, .5); b['re_handL'].location = (-5.8, -4.4, 1.0); b['re_handR'].location = (4.6, -10.4, 2.6); b['re_crown'].rotation_euler = (.1, .34, 0); b['re_browL'].rotation_euler.y = .2; b['re_browR'].rotation_euler.y = -.2
        h = put('hero', (4.45, -4.4, 2.45), 1.7, (.0, -.1, -.2)); h['hero_eyes'].scale.z = .1; h['hero_head'].rotation_euler = (.12, -.18, 0)
        clouds(30, (-26, 26), (-3, 34), (-7, -3.5), 1.6, 3.4); clouds(7, (-24, 24), (16, 40), (6, 18), 1.2, 2.6); stars(120, (-50, 50), (50, 60), (0, 40), .5)
        q = put('moonlamp', (-13.5, 24, 14.5), 3.4, (0, -.3, 0))
        for s in ('sonno', 'sonno'): put(s, (-7.4 if s else 0, -3.4, -2.4), 1.2, (0, 0, .4)); break
        light('AREA', (-12, -14, 16), '#c8b8ff', 2600, 9, (0, 3, 3)); light('POINT', (4.0, -6.6, 5.4), '#ffb060', 240, .4); light('AREA', (14, 14, 12), '#ff8ad0', 1800, 6, (0, 4, 4)); cam((-1.5, -23, 4.4), (0.2, 2, 3.5), 40)
if n == 2:
    sky([(0, '#7a3a9a'), (1, '#0a0628'), (.32, '#5a2f90'), (.55, '#2a1a66'), (.8, '#120b40')], .8)
    b = put('re', (0, 6, -1.0), 1, (0, 0, .0)); b['re_lidL'].rotation_euler.x = .5; b['re_lidR'].rotation_euler.x = .28; b['re_mouth'].scale = (1.0, 1, 1.55); b['re_browL'].rotation_euler.y = -.3; b['re_browR'].rotation_euler.y = .3
    b['re_handL'].location = (-6.6, -5.4, 4.2); b['re_handR'].location = (6.6, -5.4, 4.6); b['re_handL'].rotation_euler = (.3, -.45, 0); b['re_handR'].rotation_euler = (.3, .45, 0)
    for i in range(26): t = i / 25; a = t * 7.5; put('note', (-2.2 - 7.8 * math.sin(t * 2.4) + 3 * t, -5.5 + 2 * t, .2 + 9.6 * t + math.sin(a * 1.6) * .7), 2.1 - .8 * t, (0, R.uniform(-.4, .4), 0))
    for s in (-1, 1): put('tower', (s * 13, 18, -4), 2.3); put('tower', (s * 20, 26, -5), 2.7)
    put('moonlamp', (-11, 26, 15), 3.0); clouds(32, (-30, 30), (-4, 40), (-7.5, -3.2), 1.6, 3.6); stars(110, (-55, 55), (55, 65), (-2, 42), .5)
    light('POINT', (0, -6, 1.6), '#ffc04a', 1500, 1.5); light('AREA', (-16, -8, 16), '#8a7aff', 2600, 8, (0, 4, 4)); light('AREA', (14, 16, 14), '#ff5ab0', 3000, 6, (0, 4, 5)); cam((3.5, -25, 1.4), (0, 2, 4.3), 34)
if n == 3:
    sky([(0, '#2a3a8a'), (1, '#050618'), (.34, '#27408a'), (.55, '#141c54'), (.8, '#090b30')], .55)
    m = Model('suolo'); g = []
    b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=120, v_segments=60, radius=1); m.bm(b, loc=(0, 0, -6.05), scale=(12, 9, 6), col='#0f4a50', col2='#2f9a7a', bump=.12, bf=.7, var=.4); o = m.build(ao=0); stage.objects.link(o)
    l = put('lantern', (.6, .6, -.1), 1.75, (0, 0, math.pi)); h = put('hero', (.1, -1.5, 0), 1.1, (0, 0, .28)); h['hero_handL'].location = Vector((-.4, -.12, .36)); h['hero_handR'].location = Vector((.36, -.12, .56)); h['hero_head'].rotation_euler = (-.12, .06, .1)
    G = lambda x, y: -6.05 + 6 * math.sqrt(max(.01, 1 - (x / 12) ** 2 - (y / 9) ** 2))
    for k, x, y, s in (('mush_a', -4.6, 3, 1.5), ('mush_b', -3.0, 1.3, 1.1), ('pine', 4.4, 4.2, 1.5), ('pine', 6.2, 2.4, 1.2), ('pine', -7, 4.4, 1.6), ('mush_b', 3.3, .7, .9), ('crystal', 2.7, -.8, .8), ('crystal', -2.6, -1.0, .6), ('rock', 4.4, -1, .9), ('mush_a', 8, 1.5, 1.2), ('house', -.9, 5.8, 1.1)): put(k, (x, y, G(x, y) - .05), s, (0, 0, R.random() * 2 if k != 'house' else .1))
    for i in range(150): x, y = R.uniform(-7, 7), R.uniform(-3.4, 3); put(R.choice(['grass', 'grass', 'fern', 'flower_c', 'flower_a']), (x, y, G(x, y) - .02), R.uniform(.5, .95), (0, 0, R.random() * 6))
    for i in range(60): m = put('ember', (R.gauss(-.3, 2.6), R.gauss(-.5, 2), abs(R.gauss(1.5, 1.7)) + .3), R.uniform(.03, .09))
    clouds(20, (-40, 40), (14, 50), (-9, -2), 2, 4); stars(110, (-45, 45), (55, 62), (2, 40), .45)
    light('POINT', (-.35, .4, 2.75), '#ff9a3a', 620, .25); light('POINT', (.1, -1.6, 1.75), '#ffb04a', 70, .15); light('AREA', (9, 10, 11), '#6a9aff', 1500, 5, (0, 0, 1)); light('AREA', (-3.5, -7, 3.2), '#ffc89a', 210, 2.5, (.1, -1.5, .9)); cam((1.9, -8.8, 1.35), (-.15, 0, 1.5), 40, (.1, -1.5, 1))
def spot(name, loc, s=1, rot=(0, 0, 0)): return put(name, loc, s, rot)
def veglia(c, lid=.5, y0=8.59):  # palpebre di Mezzanotte: 0 aperte, 1 chiuse
    for k in ('notte_lidL', 'notte_lidR'): c[k].scale.z = lid; c[k].location.z += (1 - lid) * .56
if n == 5:   # il Re dorme e i sogni escono
    sky([(0, '#ffb0a0'), (1, '#2a2090'), (.32, '#f08ac0'), (.52, '#a86ae0'), (.76, '#4a3ac0')], .85)
    b = put('re', (0, 7, -2.4), 1.05, (.0, .1, 0)); b['re_lidL'].rotation_euler.x = b['re_lidR'].rotation_euler.x = 1.62; b['re_mouth'].scale = (.8, 1, .9); b['re_handL'].location = (-6.4, -3.4, .8); b['re_handR'].location = (6.4, -3.4, .8); b['re_crown'].rotation_euler = (.05, .3, 0)
    ks = [('lecca_a', .9), ('medusa', 1.5), ('quadrante', 1.1), ('gelato', .9), ('palla', 1.4), ('pendola', .8), ('pasticcino', 1.1), ('corallo_a', 1.1), ('clessidra', 1.0), ('conchiglia', 1.3), ('bastoncino', .9), ('saltino', 1.4), ('palma', .8), ('gear', .9), ('stellamare', 2.2), ('moonlamp', 1.2), ('lecca_b', .9), ('medusa', 1.2)]
    for i, (k, s) in enumerate(ks): t = i / (len(ks) - 1); a = .9 + t * 8.2; q = 1.2 + 11.5 * t; put(k, (q * math.cos(a) * 1.05 + 1.0, 1 + 5.5 * math.sin(a) * t, 1.0 + 11.5 * t ** .8), s * (.75 + .5 * t), (R.uniform(-.4, .4), R.uniform(-.5, .5), R.uniform(-.3, .3)))
    for i in range(70): t = R.random(); a = .9 + t * 8.2 + R.gauss(0, .2); q = 1.2 + 11.5 * t; put('star', (q * math.cos(a) * 1.05 + 1 + R.gauss(0, .5), 1 + 5.5 * math.sin(a) * t, 1 + 11.5 * t ** .8 + R.gauss(0, .5)), R.uniform(.08, .28), (0, R.random() * 6, 0))
    clouds(34, (-28, 28), (0, 36), (-8.6, -5), 1.7, 3.6); clouds(8, (-34, 34), (22, 44), (6, 22), 1.4, 3)
    light('AREA', (-14, -14, 16), '#ffd8e8', 3400, 9, (0, 3, 4)); light('AREA', (16, 8, 16), '#8ac8ff', 3000, 7, (0, 4, 6)); light('POINT', (0, -5, 2.2), '#ffd08a', 700, 1.4); cam((-3, -25, 3.2), (.2, 2, 5.0), 34)
if n == 6:   # Favilla salta nel sogno
    sky([(0, '#fff0c0'), (1, '#4a5ae0'), (.32, '#ffb8d8'), (.52, '#ff9ad0'), (.76, '#8a8af0')], .72)
    m = Model('dolce'); m.lathe([(.01, .5), (3.2, .4), (5.2, .1), (5.9, -.5), (5.6, -1.2), (.01, -1.4)], (0, 0, 0), '#ff9ac4', col2='#fff2f8', seg=64, bump=.3, bf=.7); m.lathe([(5.3, -1.0), (4.6, -2.4), (2.4, -4.6), (.1, -6)], (0, 0, 0), '#5a2614', col2='#d08a50', seg=48, bump=.6, bf=.8); o = m.build(ao=.3, dist=2); stage.objects.link(o); o.location = (5.6, 9, -1.6)
    for k, x, y, s in (('lecca_a', 2.6, 8.4, 1.1), ('gelato', 5.0, 10.5, 1.4), ('pasticcino', 7.2, 7.6, 1.3), ('bastoncino', 8.8, 9.4, 1.2), ('lecca_b', 6.4, 11.5, 1.6), ('cioccolato', 4.4, 6.4, 1.1), ('gelatina_a', 5.6, 5.6, 1.6), ('gelatina_b', 3.4, 6.0, 1.5), ('saltino', 6.2, 5.9, .9)): put(k, (x, y, -1.3), s, (0, 0, R.uniform(-.3, .3)))
    for k, l, s in (('isle_a', (-15, 26, -2), 1.3), ('palma', (-15.8, 24.5, -1.6), 1.7), ('palma', (-13.6, 25.5, -1.6), 1.4), ('isle_b', (17, 34, 6), 1.4), ('pendola', (16, 32, 6.5), 1.7), ('quadrante', (18.6, 32, 9.6), 2.1), ('gear', (14, 34, 11), 1.6), ('medusa', (-9, 12, 5), 1.7), ('medusa', (-12, 17, 2.4), 1.5)): put(k, l, s, (0, 0, R.uniform(-.3, .3)))
    h = put('hero', (-2.7, -1.2, 1.5), 1.55, (-.35, .3, .75)); h['hero_handL'].location = Vector((-.42, -.1, .82)); h['hero_handR'].location = Vector((.5, -.2, .78)); h['hero_footL'].location = Vector((-.14, .12, .02)); h['hero_footR'].location = Vector((.14, -.2, .16)); h['hero_flame'].rotation_euler.x += .35
    for i in range(40): t = R.random(); put('star', (-2.9 - 5 * t + R.gauss(0, .3), -1 - 1.5 * t, 1.6 - 1.7 * t * t + R.gauss(0, .35)), R.uniform(.05, .2), (0, R.random() * 6, 0))
    clouds(26, (-26, 26), (2, 40), (-9, -5), 1.7, 3.6); clouds(9, (-30, 30), (24, 46), (4, 18), 1.4, 3); put('cloud_a', (-6.4, -1, -1.9), 1.1)
    light('SUN', (-20, -24, 22), '#ffe4c8', 2.3); light('AREA', (12, -8, 8), '#ff9ad8', 1100, 6, (0, 2, 1)); light('POINT', (-2.4, -2.6, 3.6), '#ffc060', 130, .3); cam((-3.4, -11.5, 1.9), (.6, 2, 1.5), 32)
if n == 7:   # Mezzanotte si alza dietro il Re
    sky([(0, '#5a3aa8'), (1, '#030214'), (.32, '#3a2a90'), (.52, '#1c1458'), (.76, '#0a0630')], .7)
    q = put('notte', (0, 15, -3.2), 1.75, (0, 0, 0)); veglia(q, .55); q['notte_handL'].location = (-5.6, -5, 1.0); q['notte_handR'].location = (5.6, -5, 1.0); q['notte_head'].rotation_euler = (.16, 0, 0)
    b = put('re', (0, 3.6, -3.4), .62, (0, .08, 0)); b['re_lidL'].rotation_euler.x = b['re_lidR'].rotation_euler.x = 1.62; b['re_mouth'].scale = (.6, 1, .5); b['re_crown'].rotation_euler = (.05, .3, 0); b['re_handL'].location = (-5.6, -3.6, .6); b['re_handR'].location = (5.6, -3.6, .6)
    h = put('hero', (5.0, -4.6, -.75), 1.25, (0, 0, 2.6)); h['hero_head'].rotation_euler = (-.3, 0, 0)
    put('cloud_a', (5.2, -4.4, -1.75), .8); clouds(34, (-28, 28), (-2, 34), (-7.6, -4.8), 1.6, 3.2); stars(150, (-60, 60), (55, 65), (-6, 44), .5)
    light('POINT', (0, 6, 2.5), '#7a5aff', 1500, 2); light('AREA', (-15, -10, 18), '#a8b0ff', 3400, 8, (0, 12, 8)); light('AREA', (14, 26, 18), '#c07aff', 4200, 6, (0, 14, 9)); light('POINT', (4.6, -5.8, 1.2), '#ffa050', 110, .3); cam((1.8, -21, 1.0), (0, 6, 5.6), 34)
if n == 8:   # spegne la Luna
    sky([(0, '#3a2a80'), (1, '#02020e'), (.34, '#241a68'), (.55, '#0e0a38'), (.8, '#050318')], .6)
    q = put('notte', (-3.4, 3, -5.0), 1.0, (0, 0, .62)); veglia(q, .62); q['notte_handL'].location = (-3.6, -2.6, 2.6); q['notte_handR'].location = (4.6, -2.4, 6.2); q['notte_handR'].rotation_euler = (3.0, .3, 0); q['notte_head'].rotation_euler = (.05, .1, .12)
    put('luna_nera', (8.6, 13, -3.2), .62, (0, -.9, 0)); l = put('lantern', (4.6, 1.4, 3.6), .001)
    for i in range(46): a = R.random() * TAU; put('ember', (4.4 + R.gauss(0, 1.5), 3 + R.gauss(0, 1), 4.4 + R.gauss(0, 1.5)), R.uniform(.05, .16))
    clouds(26, (-26, 26), (0, 34), (-10, -6), 1.6, 3.4); stars(170, (-55, 55), (50, 60), (-10, 40), .42)
    light('POINT', (4.2, 0, 4.6), '#ffd890', 620, .8); light('AREA', (-14, -9, 12), '#8a90ff', 1900, 7, (-3, 3, 3)); light('AREA', (6, 16, 12), '#b080ff', 2600, 5, (-3, 3, 3)); cam((.6, -17.5, 2.2), (.6, 3, 2.3), 36)
if n == 9:   # faccia a faccia
    sky([(0, '#8a5ac0'), (1, '#050418'), (.34, '#4a3aa8'), (.55, '#241c70'), (.8, '#0c0a34')], .7)
    q = put('notte', (3.3, 3.4, -8.1), 1.0, (0, 0, -.62)); veglia(q, .6); q['notte_head'].rotation_euler = (.2, -.06, 0); q['notte_handL'].location = q['notte_handR'].location = (6, 9, -9)
    h = put('hero', (-2.45, -1.7, -.92), 1.25, (0, 0, .95)); h['hero_head'].rotation_euler = (-.16, 0, 0); h['hero_handR'].location = Vector((.3, -.32, .5)); h['hero_handL'].location = Vector((-.2, -.34, .5)); put('cloud_b', (-3.0, -1.2, -1.75), .62)
    for i in range(54): put('star', (R.uniform(-8, 8), R.uniform(-1, 9), R.uniform(-3, 5)), R.uniform(.03, .13), (0, R.random() * 6, 0))
    clouds(20, (-22, 24), (8, 32), (-8, -4), 1.6, 3.2); stars(130, (-50, 50), (50, 60), (-6, 40), .42)
    light('POINT', (-1.9, -2.6, 1.0), '#ffa850', 260, .5); light('AREA', (-8, -9, 6), '#ffcf9a', 700, 4, (2, 2, 1)); light('AREA', (12, 10, 9), '#9a8aff', 2200, 5, (3, 3, 1)); cam((-1.0, -11.5, .7), (.35, 0, .62), 38)
if n == 10:  # tutti insieme sotto la Luna accesa
    sky([(0, '#ffb08a'), (1, '#12185c'), (.3, '#e07ab8'), (.5, '#7a5ad0'), (.74, '#2c2a90')], .85)
    p = put('balena', (-1.5, 24, -5.5), .78, (0, -.08, .3)); root = p['balena']
    for k, l, s in island_deco(): q = put(k, l, s, (0, 0, R.random() * .8)); q[k].parent = root
    m = put('luna_nera', (8.6, 14, 1.5), .5, (0, -.5, .0)); lm = m['luna_nera']; mt = bpy.data.materials.new('luna'); mt.use_nodes = True; bs = mt.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = (1, .86, .5, 1); bs.inputs['Emission Color'].default_value = (1, .78, .4, 1); bs.inputs['Emission Strength'].default_value = 1.15; lm.data = lm.data.copy(); lm.data.materials.clear(); lm.data.materials.append(mt)
    q = put('notte', (9.0, 11.2, 4.9), .42, (0, 0, -.25)); veglia(q, .75); q['notte_handL'].location = (-2.6, -2.8, 2.6); q['notte_handR'].location = (2.6, -2.8, 2.6)
    h = put('hero', (6.3, 9.0, 4.45), 1.15, (0, 0, .25)); h['hero_eyes'].scale.z = .12
    b = put('re', (-9.6, 4, -5.4), .62, (0, .14, .3)); b['re_lidL'].rotation_euler.x = b['re_lidR'].rotation_euler.x = 1.62; b['re_mouth'].scale = (.7, 1, .7); b['re_crown'].rotation_euler = (.05, .34, 0); b['re_handL'].location = (-5.8, -3.6, .6); b['re_handR'].location = (5.8, -3.6, .6)
    for i in range(26): t = i / 25; put('note', (-9 + 17 * t, 9 - 3 * math.sin(t * 5), -1.5 + 4.6 * t + 1.7 * math.sin(t * 9)), 1.3, (0, R.uniform(-.3, .3), .2))
    clouds(36, (-34, 34), (-2, 50), (-11, -6.5), 1.8, 4); stars(130, (-60, 60), (58, 66), (4, 44), .5)
    light('SUN', (-24, -26, 18), '#ffd8c0', 2.7); light('POINT', (8.0, 7.5, 6.8), '#ffd890', 420, 1.0); light('AREA', (18, 20, 18), '#ff9ad8', 3200, 8, (0, 10, 0)); cam((-.5, -18, 2.0), (.2, 8, 1.4), 32)
if n == 11:  # copertina: il centro 5:4 resta leggibile, il titolo va in alto
    sky([(0, '#ffc07a'), (1, '#1c1a6e'), (.3, '#ff9a90'), (.5, '#d86ab8'), (.74, '#5a3ab8')], .9)
    p = put('balena', (1.4, 21, -2.7), .84, (0, -.05, .42)); root = p['balena']
    for k, l, s in island_deco(): q = put(k, l, s, (0, 0, R.random() * .8)); q[k].parent = root
    h = put('hero', (-.35, -4.2, -.75), 2.0, (-.25, .2, .5)); h['hero_handL'].location = Vector((-.5, -.2, .86)); h['hero_handR'].location = Vector((.52, -.3, .6)); h['hero_footL'].location = Vector((-.16, .14, .02)); h['hero_footR'].location = Vector((.16, -.24, .2)); h['hero_flame'].rotation_euler.x += .25
    for i in range(12): t = i / 11; a = -1.75 + 2.45 * t; put('note', (4.6 * math.cos(a) * (.75 + .5 * t) + .2, -2 + 5 * t, .3 + 2.6 * math.sin(a) + 2.2 * t), .8 + .5 * t, (0, R.uniform(-.3, .3), R.uniform(-.2, .3)))
    for i in range(46): t = R.random(); put('ember' if i % 2 else 'star', (-.6 - 3.6 * t + R.gauss(0, .35), -3.8 + 1.5 * t, -.1 - .35 * t + R.gauss(0, .3)), R.uniform(.05, .17), (0, R.random() * 6, 0))
    put('moonlamp', (-8.2, 26, 9.6), 2.6, (0, -.3, 0)); clouds(38, (-32, 32), (3, 50), (-12.5, -8.6), 1.8, 4); clouds(9, (-34, 34), (26, 50), (5, 20), 1.4, 3.2); stars(90, (-60, 60), (58, 66), (12, 44), .5)
    light('SUN', (-24, -26, 18), '#ffe0c0', 3.0); light('POINT', (-.6, -6.6, 2.6), '#ffc060', 170, .4); light('AREA', (9, 0, 6), '#ff8ad8', 900, 5, (0, -4, 0)); cam((-.2, -14.5, .4), (.1, 2, 1.75), 34)
def radura(col, col2, c=(0, 0, -6.05), sc=(12, 9, 6), bump=.12):
    m = Model('suolo'); b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=120, v_segments=60, radius=1); m.bm(b, loc=c, scale=sc, col=col, col2=col2, bump=bump, bf=.7, var=.4); o = m.build(ao=0); stage.objects.link(o)
def occhi_eco(c, a):
    for k in ('eco_lidL', 'eco_lidR'): c[k].rotation_euler.x = a - .9
if n == 12:  # la voce che risponde da sotto le nuvole
    sky([(0, '#ffd27a'), (1, '#10124e'), (.26, '#ff9a8a'), (.42, '#b05ab8'), (.62, '#4a3aa8'), (.8, '#201c78')], .8)
    p = put('balena', (-2, 26, 7.5), .72, (0, -.1, .34)); root = p['balena']
    for k, l, s in island_deco(): q = put(k, l, s, (0, 0, R.random() * .8)); q[k].parent = root
    for i in range(13): t = i / 12; put('note', (-9.5 + 11 * t + math.sin(t * 9) * 1.0, 10 - 3 * t, 6.5 - 9.5 * t), 1.5, (0, R.uniform(-.3, .3), .2))
    for i in range(12): t = i / 11; q = put('note', (3.2 + 5.4 * t, 3.5 - 2.5 * t, -4.6 + 5.6 * t + math.sin(t * 8) * .55), 1.1 + .2 * t, (0, R.uniform(-.6, .6), 0)); q['note'].data = q['note'].data.copy(); mt = bpy.data.materials.new('eco'); mt.use_nodes = True; bs = mt.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = (.12, .8, .8, 1); bs.inputs['Emission Color'].default_value = (.15, .9, .9, 1); bs.inputs['Emission Strength'].default_value = 1.1; q['note'].data.materials.clear(); q['note'].data.materials.append(mt)
    clouds(50, (-34, 34), (3, 56), (-10.5, -7), 1.9, 4.2); put('cloud_a', (-6.2, -3.4, -4.3), 1.0); h = put('hero', (-5.4, -4.2, -1.95), 1.35, (0, 0, .75)); h['hero_handR'].location = Vector((.3, -.24, .86)); h['hero_head'].rotation_euler = (.12, .16, 0); stars(120, (-60, 60), (58, 66), (8, 44), .5)
    light('POINT', (3.4, 3, -3.2), '#5affea', 900, 1.0); light('SUN', (-22, -26, 18), '#ffd8b8', 2.4); light('AREA', (18, 20, 20), '#c08aff', 3600, 8, (0, 20, 6)); cam((.5, -17, 1.6), (.4, 8, 1.7), 32)
if n == 13:  # il tuffo oltre il bordo del cielo
    sky([(0, '#fff2a0'), (1, '#1a4a9a'), (.3, '#a8e8a0'), (.5, '#4ab0b0'), (.75, '#2a78b0')], .75)
    p = put('balena', (-9, 20, 7.5), .62, (.1, .12, .5)); root = p['balena']
    for k, l, s in island_deco(): q = put(k, l, s, (0, 0, R.random() * .8)); q[k].parent = root
    h = put('hero', (.3, -3.2, .5), 1.5, (.95, .35, .5)); h['hero_handL'].location = Vector((-.5, -.1, .78)); h['hero_handR'].location = Vector((.5, -.1, .78)); h['hero_footL'].location = Vector((-.14, .1, .0)); h['hero_footR'].location = Vector((.14, -.14, .1))
    for i in range(60): t = R.random(); put('ember' if i % 2 else 'star', (.2 - 2.6 * t + R.gauss(0, .3), -3 + 2 * t, .9 + 4.4 * t + R.gauss(0, .3)), R.uniform(.04, .15), (0, R.random() * 6, 0))
    for x, y, z, s, k in ((-9, 8, -7, 1.9, 'radice_a'), (8.5, 7, -7.4, 2.1, 'radice_b'), (3.4, 13, -8.6, 2.2, 'radice_a'), (-3.5, 15, -9, 2.3, 'radice_b'), (13, 14, -6.5, 2.4, 'radice_a')): put(k, (x, y, z), s, (0, 0, R.uniform(-.4, .4)))
    for x, y, z, s in ((-5.5, 4, -5.2, 1.2), (5.4, 4, -5.4, 1.3), (-8, 3, -5, 1.0)): put('fiorone', (x, y, z), s, (-.2, 0, R.random()))
    clouds(16, (-24, 24), (8, 40), (-3, 4), 1.2, 2.8); clouds(14, (-26, 26), (16, 44), (-10, -7), 1.8, 3.4)
    light('SUN', (-18, -26, 20), '#fff0c8', 2.7); light('AREA', (0, 4, -9), '#e8ff8a', 2200, 9, (0, 2, 2)); light('POINT', (.2, -4.8, 2.2), '#ffb860', 120, .3); cam((.6, -12.5, 1.6), (.2, 2, .7), 32)
if n == 14:  # cantiamo insieme
    sky([(0, '#3ab0b0'), (1, '#030a28'), (.34, '#1a5a90'), (.56, '#0f3068'), (.8, '#071444')], .6); radura('#14406e', '#3aa0a8')
    q = put('eco', (1.8, 6.6, -1.6), .9, (0, 0, -.16)); occhi_eco(q, .12); q['eco_mouth'].scale = (1.1, 1, 1.0)
    h = put('hero', (-3.0, -1.6, -.2), 1.35, (0, 0, .95)); h['hero_handR'].location = Vector((.36, -.2, .66)); h['hero_handL'].location = Vector((-.3, -.3, .5)); h['hero_head'].rotation_euler = (-.2, 0, 0)
    for k, x, y, s in (('fungo_lume', -6.4, 1.5, 1.5), ('stalagmite_a', -8.4, 5, 1.7), ('stalagmite_a', 8.6, 3.4, 1.7), ('fungo_lume', 6.6, .4, 1.4), ('crystal', -5.0, 3.6, 1.0), ('stalagmite_b', 7.0, -1.2, .9), ('fungo_lume', -4.8, -1.8, .8)): put(k, (x, y, -6.1 + 6 * math.sqrt(max(.01, 1 - (x / 12) ** 2 - (y / 9) ** 2))), s, (0, 0, R.random()))
    for i in range(16): t = i / 15; put('note', (-2.6 + 5.4 * t, -1.8 + 3.2 * t, 2.2 + 1.8 * math.sin(t * 3.1) + .3 * math.sin(t * 14)), .8, (0, R.uniform(-.4, .4), 0))
    for i in range(60): put('star', (R.uniform(-9, 9), R.uniform(-1, 9), R.uniform(0, 8)), R.uniform(.03, .11), (0, R.random() * 6, 0))
    stars(110, (-50, 50), (50, 60), (-4, 40), .4); light('POINT', (-2.6, -2.9, 1.7), '#ffb050', 240, .4); light('AREA', (-10, -10, 11), '#a8f0ff', 1500, 6, (1, 4, 2)); light('AREA', (12, 14, 14), '#8a8aff', 2800, 6, (1, 6, 3)); light('AREA', (4, -6, 9), '#ffd8c0', 700, 4, (2, 5, 3)); cam((-1.0, -14.5, 1.9), (.5, 1, 2.35), 33)
if n == 15:  # l'abbraccio delle balene, all'alba
    sky([(0, '#fff0a8'), (1, '#4a78e0'), (.3, '#ffb8a0'), (.5, '#ff9ac0'), (.75, '#8a90f0')], .85)
    p = put('balena', (4.6, 15, -2.4), .8, (0, -.04, .3)); root = p['balena']
    for k, l, s in island_deco(): q = put(k, l, s, (0, 0, R.random() * .8)); q[k].parent = root
    b = put('balenotto', (-7.6, 5.4, 1.5), 1.05, (0, -.14, -.2)); b['balenotto_tail'].rotation_euler.y = .25
    h = put('hero', (-7.5, 5.0, 1.75), 1.15, (0, 0, .5)); h['hero_handL'].location = Vector((-.46, -.1, .85)); h['hero_handR'].location = Vector((.46, -.1, .85))
    e = put('eco', (8.2, 3.0, -4.6), .46, (0, 0, -.25)); occhi_eco(e, .1)
    for j, (c, z0) in enumerate(((None, 5.0), ('eco', 4.0))):
        for i in range(12): t = i / 11; q = put('note', (-9 + 18 * t + j * 1.0, 6, z0 + 1.0 * math.sin(t * 8 - j * .9)), 1.0, (0, R.uniform(-.3, .3), .1))
    clouds(44, (-34, 34), (6, 52), (-15, -9.5), 1.8, 4); clouds(8, (-34, 34), (28, 50), (6, 20), 1.4, 3)
    light('SUN', (-24, -26, 18), '#ffe4c0', 2.8); light('AREA', (18, 24, 16), '#ff9ac8', 3200, 8, (0, 10, 0)); light('POINT', (-6.6, 3, 4.2), '#ffc060', 160, .4); cam((-.6, -17, 1.6), (.2, 8, .9), 32)
bpy.ops.preferences.addon_enable(module='cycles'); S.render.engine = 'CYCLES'; S.cycles.samples = spp; S.cycles.use_denoising = True; S.cycles.max_bounces = 5
S.render.resolution_x, S.render.resolution_y = 1920, 1080; S.render.resolution_percentage = int(os.environ.get('SCALA', 100)); S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'; S.render.threads_mode = 'FIXED'; S.render.threads = 4
S.render.image_settings.file_format = 'JPEG'; S.render.image_settings.quality = 84; S.render.filepath = os.path.abspath(out); bpy.ops.render.render(write_still=True)
