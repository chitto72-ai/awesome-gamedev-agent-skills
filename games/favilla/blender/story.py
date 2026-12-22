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
bpy.ops.preferences.addon_enable(module='cycles'); S.render.engine = 'CYCLES'; S.cycles.samples = spp; S.cycles.use_denoising = True; S.cycles.max_bounces = 5
S.render.resolution_x, S.render.resolution_y = 1920, 1080; S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'; S.render.threads_mode = 'FIXED'; S.render.threads = 4
S.render.image_settings.file_format = 'JPEG'; S.render.image_settings.quality = 84; S.render.filepath = os.path.abspath(out); bpy.ops.render.render(write_still=True)
