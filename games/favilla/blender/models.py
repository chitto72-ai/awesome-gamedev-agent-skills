"""Modella personaggi e oggetti di scena. uso: python models.py uscita.glb [uscita.blend]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import models2 as due
import models3 as tre

SKIN, SKIN2, FIRE1, FIRE2, TEAL, GOLD = '#ffd9a8', '#ffe9c8', '#ff5a1a', '#ffd84a', '#0fa3a3', '#ffc83d'
DARK, WHITE = '#2a1638', '#ffffff'

def empty(name, loc=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(o); o.location = loc
    if parent: o.parent = parent; o.location = Vector(loc) - parent.matrix_world.translation
    bpy.context.view_layer.update(); return o

def eye(m, x, y, z, r, tall=1.25, col=DARK, seg=16, tilt=0):
    m.sph((r, r * .55, r * tall), (x, y, z), col, seg=seg, col2='#150a22')
    m.sph(r * .36, (x - r * .28, y - r * .46, z + r * tall * .42), WHITE, seg=10, em=.5)
    m.sph(r * .18, (x + r * .34, y - r * .5, z - r * tall * .3), WHITE, seg=8, em=.3)

def hero():
    root = empty('hero')
    m = Model('hero_body', (0, 0, .16), root)
    m.lathe([(.02, .10), (.25, .10), (.285, .14), (.27, .2), (.215, .32), (.15, .44), (.10, .50), (.02, .52)], (0, 0, 0), TEAL, col2='#2fd0b8', seg=28)
    m.torus(.272, .028, (0, 0, .135), GOLD, em=.12); m.torus(.205, .026, (0, 0, .335), '#7a3b1e')
    m.sph(.045, (0, -.215, .335), GOLD, seg=12, em=.3); m.torus(.12, .05, (0, 0, .485), '#ff3f6e')
    m.build(ao=.5, dist=.3)
    h = Model('hero_head', (0, 0, .5), root)
    def cheeks(p, c):
        d = min(math.dist(p, (sx * .2, -.23, .64)) for sx in (-1, 1))
        if d < .085: k = 1 - d / .085; return (*(c[:3] * (1 - k * .75) + lin('#ff7a5c') * k * .75), 1)
    h.sph((.325, .30, .295), (0, 0, .74), SKIN, col2=SKIN2, seg=46, fn=cheeks)
    for s in (-1, 1): h.bm(cone_bm(.085, .0, .26, 12), loc=(s * .29, .02, .77), rot=(0, s * 1.15, 0), scale=(1, .55, 1), col=SKIN, col2='#ff9a5c')
    h.tube([(-.05, -.284, .652), (-.022, -.292, .634), (.022, -.292, .634), (.05, -.284, .652)], .010, '#7a2a2a', seg=6)
    head = h.build(ao=.35, dist=.25)
    e = Model('hero_eyes', (0, 0, .75), head)
    for s in (-1, 1): eye(e, s * .118, -.262, .755, .062, 1.4)
    for s in (-1, 1): e.tube([(s * .17, -.262, .895), (s * .12, -.285, .912), (s * .07, -.287, .902)], .014, '#c23a12', seg=6)
    e.build(ao=0)
    f = Model('hero_flame', (0, .03, .92), head)
    prof = [(.01, -.06), (.2, -.03), (.265, .05), (.25, .14), (.18, .27), (.10, .40), (.04, .50), (.004, .56)]
    f.lathe(prof, (0, .05, .92), FIRE1, col2=FIRE2, seg=24, em=.45, em2=.75, bend=lambda v: (v.x + .12 * v.z ** 2 * 1.4, v.y + .55 * v.z ** 2, v.z))
    for x, y, s, r in ((-.17, .03, .62, -.45), (.18, .06, .56, .5), (-.05, -.12, .5, -.2), (.07, .2, .7, .15)):
        f.lathe(prof, (x, y, .92), FIRE1, col2='#ffb02e', seg=14, em=.45, em2=.7, scale=(s * .8, s * .8, s), rot=(-.25, r, 0))
    f.build(ao=0)
    for s, n in ((-1, 'L'), (1, 'R')):
        g = Model('hero_hand' + n, (s * .33, -.02, .36), root)
        g.sph((.085, .085, .09), (s * .33, -.02, .36), '#fff1dc', seg=16); g.sph((.035, .04, .05), (s * .33 - s * .06, -.07, .385), '#fff1dc', seg=10)
        g.torus(.062, .024, (s * .33, -.02, .425), GOLD, seg=16); g.build(ao=.3, dist=.15)
        b = Model('hero_foot' + n, (s * .12, 0, .07), root)
        b.sph((.09, .145, .085), (s * .12, -.035, .065), '#8a4022', col2='#b4602e', seg=18); b.lathe([(.07, .05), (.085, .15), (.06, .16)], (s * .12, .02, 0), '#8a4022', seg=14)
        b.torus(.08, .022, (s * .12, .02, .155), '#ffe2b0', seg=16); b.build(ao=.3, dist=.15)

def cone_bm(r1, r2, h, seg):
    b = bmesh.new(); bmesh.ops.create_cone(b, cap_ends=True, segments=seg, radius1=r1, radius2=max(r2, .004), depth=h, matrix=Matrix.Translation((0, 0, h / 2))); return b

def enemies():
    r = empty('sonno'); m = Model('sonno_body', (0, 0, 0), r)
    m.guscio((1.06, .84, .80), (0, 0, .42), '#7d52d0', col2='#cdaaff', e=.74, seg=44, pat=lambda p: ('#efe2ff', (math.hypot(p[0] / .36, (p[2] - .32) / .25) - 1) * .3) if p[1] < -.1 else None)
    pass
    for s in (-1, 1):
        m.tube([(s * .3, -.385, .56), (s * .2, -.425, .51), (s * .1, -.43, .56)], .024, DARK, seg=6)
        m.sph((.06, .03, .035), (s * .33, -.38, .42), '#ff8fc0', seg=10); m.sph((.17, .22, .1), (s * .24, -.06, .08), '#5a3aa8', seg=14)
    m.sph((.055, .04, .075), (0, -.44, .36), '#4a1f5c', seg=12); m.build(ao=.6, dist=.5, ground=True)
    c = Model('sonno_cap', (0, 0, .78), r)
    c.lathe([(.36, 0), (.33, .1), (.22, .32), (.12, .5), (.05, .62)], (0, 0, .76), '#2f6fe0', col2='#66b4ff', seg=20, bend=lambda v: (v.x + 1.0 * v.z ** 2, v.y, v.z - .55 * v.z ** 2.4))
    c.torus(.36, .07, (0, 0, .78), WHITE); c.sph(.1, (.41, 0, 1.21), WHITE, seg=14, bump=.02); c.build(ao=.5, dist=.3)
    r = empty('falena'); m = Model('falena_body', (0, 0, .4), r)
    m.sph((.3, .28, .33), (0, 0, .42), '#f2a64a', col2='#fff0c0', seg=28); m.sph((.2, .1, .16), (0, -.24, .33), '#fff6de', seg=16)
    for s in (-1, 1):
        eye(m, s * .13, -.27, .5, .085, 1.15); m.tube([(s * .08, 0, .7), (s * .16, -.05, .92), (s * .3, -.08, 1.0)], .018, '#7a4a2a', seg=6); m.sph(.05, (s * .3, -.08, 1.0), '#7affea', seg=10, em=.8)
    m.build(ao=.3, dist=.3)
    for s, n in ((-1, 'L'), (1, 'R')):
        w = Model('falena_wing' + n, (s * .22, .05, .5), r)
        w.sph((.42, .035, .3), (s * .6, .05, .72), '#ff9a5a', col2='#ffe28a', seg=30); w.sph((.17, .045, .17), (s * .68, .045, .74), '#fff6de', seg=20); w.sph((.1, .055, .1), (s * .68, .04, .74), '#ff4a90', seg=18, em=.35); w.sph((.26, .03, .24), (s * .45, .06, .34), '#ff7a7a', col2='#ffb45a', seg=20); w.build(ao=.2, dist=.2)
    r = empty('riccio'); m = Model('riccio_body', (0, 0, .5), r)
    b = bmesh.new(); bmesh.ops.create_cone(b, cap_ends=True, segments=36, radius1=.44, radius2=.44, depth=.42); bmesh.ops.bevel(b, geom=b.edges[:], offset=.05, segments=3, affect='EDGES')
    m.bm(b, loc=(0, 0, .55), rot=(math.pi / 2, 0, 0), col='#c22a4a', col2='#ff5a6a')
    m.lathe([(.01, 0), (.36, 0), (.36, .03), (.01, .035)], (0, -.2, .55), '#fff4d8', seg=32, rot=(math.pi / 2, 0, 0))
    for i in range(12): a = i / 12 * TAU; m.box((.025, .02, .07), (.29 * math.sin(a), -.24, .55 + .29 * math.cos(a)), DARK, bev=0, rot=(0, a, 0))
    for s in (-1, 1):
        eye(m, s * .13, -.25, .6, .07, 1.2); m.tube([(s * .22, -.27, .76), (s * .06, -.27, .70)], .022, DARK, seg=6)
        m.sph((.14, .12, .1), (s * .28, 0, .98), GOLD, col2='#fff0a0', seg=16); m.sph((.12, .19, .1), (s * .2, -.04, .08), '#5a2a3a', seg=14)
    m.tube([(-.08, -.255, .43), (0, -.255, .47), (.08, -.255, .43)], .02, DARK, seg=6)
    for i in range(9):
        a = -1.45 + i / 8 * 2.9
        for y in (-.05, .14): m.bm(cone_bm(.085, 0, .3, 8), loc=(.42 * math.sin(a), y, .55 + .42 * math.cos(a)), rot=(0, a, 0), col='#ffe6c0', col2='#fffdf5')
    m.build(ao=.5, dist=.4, ground=True)

def pois(m, c, rx, rz, n, r):
    """Pallini schiacciati sulla cupola di un fungo, a spirale aurea."""
    for i in range(n):
        z = .97 - .72 * (i + .3) / n; a = i * 2.4; q = math.sqrt(1 - z * z); d = Vector((q * math.cos(a), q * math.sin(a), z)); s = r * (.65 + .5 * ((i * .618) % 1))
        nr = Vector((d.x / rx, d.y / rx, d.z / rz)).normalized(); e = nr.to_track_quat('Z', 'Y').to_euler()
        m.sph((s, s, s * .28), (c[0] + d.x * rx * .985, c[1] + d.y * rx * .985, c[2] + d.z * rz * .985), '#fffbe6', seg=9, rot=tuple(e), em=.3)

def puffs(m, pts, c1, c2, bump=.14, sub=3, **k):
    for x, y, z, r in pts: m.ico((r, r * .95, r * .88), (x, y, z), c1, col2=c2, sub=sub, bump=r * bump, bf=2.2 / r, var=.15, **k)
    m.cull([(x, y, z, r * .86) for x, y, z, r in pts])

def chioma(m, balls, c1, c2, tris=2600, vox=.08, seed=5):
    # lobi grandi più una corona di lobi piccoli: tonda da lontano, viva da vicino
    rs = random.Random(seed); extra = []
    for x, y, z, r in balls:
        for i in range(5):
            a = i * 2.4 + rs.random(); h = rs.uniform(-.35, .8); q = math.sqrt(max(0, 1 - h * h)); s = r * rs.uniform(.36, .5); extra.append((x + math.cos(a) * q * r * .78, y + math.sin(a) * q * r * .7, z + h * r * .74, s))
    m.lobi(list(balls) + extra, c1, c2, vox=vox, tris=tris)

def props():
    m = Model('tree_a')
    m.tube([(0, 0, -.2), (.08, 0, .7), (-.05, .05, 1.5), (.08, 0, 2.4)], [.34, .22, .17, .12], '#7a4a34', col2='#a8683e', seg=12, bump=.03)
    m.tube([(0, 0, 1.3), (.5, -.1, 2.0)], [.1, .06], '#a8683e')
    chioma(m, [(0, 0, 3.0, 1.05), (.85, -.1, 2.55, .72), (-.85, .1, 2.6, .76), (.1, -.6, 2.5, .68), (.38, .1, 3.75, .62), (-.38, 0, 3.6, .56)], '#1f7f3c', '#b4ea48'); m.build(dist=1.6, ground=True)
    m = Model('tree_b')
    m.tube([(0, 0, -.2), (-.1, 0, .9), (.1, 0, 2.0)], [.28, .17, .1], '#8a5038', col2='#b8764a', seg=12)
    chioma(m, [(0, 0, 2.7, .8), (.6, 0, 2.35, .56), (-.6, -.1, 2.4, .6), (0, -.45, 2.25, .5), (0, .05, 3.35, .52)], '#d83a74', '#ffc6d6', 2000, seed=9)
    m.build(dist=1.4, ground=True, shade='#a04aa0')
    m = Model('pine')
    m.tube([(0, 0, -.2), (0, 0, 1.2)], [.24, .16], '#5a3a5a')
    for i in range(4): m.lathe([(.05, -.05), (.95 - i * .19, 0), (.9 - i * .19, .1), (.45 - i * .1, .55), (.03, 1.1)], (0, 0, .9 + i * .72), '#12586a', col2='#46cca6', seg=26, bump=.07, bf=2.0)
    m.build(dist=1.2, ground=True, sharp=.9)
    for name, c1, c2, hh, rr in (('mush_a', '#e0357a', '#ff8ab0', 2.6, 1.3), ('mush_b', '#3a5fe0', '#7ad0ff', 1.7, .8)):
        m = Model(name)
        m.tube([(0, 0, -.2), (.1, 0, hh * .35), (-.06, 0, hh * .7), (0, 0, hh)], [rr * .26, rr * .17, rr * .14, rr * .2], '#e8dcff', col2='#fff4e8', seg=14)
        m.lathe([(rr * .16, -rr * .02), (rr * .6, -rr * .1), (rr * .97, -rr * .12), (rr * 1.02, -rr * .02), (rr * .9, rr * .28), (rr * .6, rr * .56), (rr * .25, rr * .7), (.01, rr * .73)], (0, 0, hh), c1, col2=c2, seg=40, subsurf=1)
        pois(m, (0, 0, hh - rr * .1), rr * 1.0, rr * .84, 13, rr * .17)
        m.lathe([(rr * .18, -.02), (rr * .9, -rr * .115), (rr * .18, -.05)], (0, 0, hh - .02), '#ffe9a0', seg=40, em=.7)
        m.build(dist=1.0, ground=True)
    m = Model('bush'); chioma(m, [(0, 0, .35, .5), (.5, .05, .25, .37), (-.52, 0, .27, .41), (.1, -.28, .22, .34)], '#1f7a3c', '#a8e448', 900, .05, 7); m.build(dist=.7, ground=True)
    m = Model('rock')
    for x, y, z, r in ((0, 0, .22, .5), (.5, -.1, .12, .3), (-.42, .15, .1, .25)): m.ico((r, r * .85, r * .75), (x, y, z), '#8f7a94', col2='#d8c8d0', sub=3, bump=r * .28, bf=1.1 / r)
    m.build(dist=.6, ground=True, sharp=1.2)
    m = Model('grass')
    for i in range(11):
        a, q = i * 2.4, .05 + .19 * ((i * .618) % 1); h = .26 + .24 * ((i * .37) % 1); x, y = q * math.cos(a), q * math.sin(a)
        m.tube([(x, y, -.03), (x * 1.5, y * 1.5, h * .6), (x * 2.5, y * 2.4, h)], [.034, .026, .004], '#4ba23c', col2='#cdf06a', seg=4)
    m.build(ao=.3, dist=.3, ground=True)
    for n, pc, cc in (('flower_a', '#ffffff', '#ffc83d'), ('flower_b', '#ff6a9a', '#fff0a0'), ('flower_c', '#8a7aff', '#ffe28a')):
        m = Model(n); m.tube([(0, 0, -.03), (.03, 0, .2), (0, -.04, .42)], .018, '#4aa03c', seg=5); m.sph((.1, .03, .03), (.08, 0, .14), '#6cc04a', seg=8)
        for i in range(6): a = i / 6 * TAU; m.sph((.085, .05, .035), (.1 * math.cos(a), -.07 + .02 * math.sin(a), .43 + .1 * math.sin(a)), pc, seg=10, rot=(math.pi / 2, 0, 0))
        m.sph((.055, .04, .055), (0, -.1, .43), cc, seg=10, em=.2); m.build(ao=.25, dist=.2)
    m = Model('fern')
    for i in range(7):
        a = i / 7 * TAU + .3; c, s = math.cos(a), math.sin(a)
        m.tube([(0, 0, 0), (c * .2, s * .2, .42), (c * .5, s * .5, .55), (c * .8, s * .8, .36)], [.03, .09, .10, .005], '#1f7f7a', col2='#66f0c0', seg=5, em2=.15)
    m.build(ao=.4, dist=.4, ground=True)
    m = Model('crystal')
    for x, y, r, h, t in ((0, 0, .2, 1.1, 0), (.28, -.05, .13, .7, .4), (-.26, .05, .14, .8, -.35), (.05, -.22, .1, .5, .1)): m.lathe([(r * .7, -.1), (r, h * .25), (r * .85, h * .75), (.01, h)], (x, y, 0), '#5a4af0', col2='#8affff', seg=6, rot=(0, t, 0), em=.25, em2=.7)
    m.build(ao=.3, sharp=.2, dist=.5, ground=True)
    m = Model('thorn')
    rs = random.Random(3)
    for i in range(5):
        x0 = -.45 + i * .2; h = .45 + rs.random() * .2; s = rs.choice((-1, 1)); pts = [(x0, rs.uniform(-.3, .3), -.05), (x0 + s * .1, 0, h * .6), (x0 + s * .32, rs.uniform(-.3, .3), h), (x0 + s * .55, .1, h * .35)]
        m.tube(pts, [.075, .07, .055, .02], '#5a1f4a', col2='#a83a6a', seg=7)
        for q in range(1, 9):
            t = q / 9 * 3; j = min(2, int(t)); p = Vector(pts[j]).lerp(Vector(pts[j + 1]), t - j); m.bm(cone_bm(.045, 0, .2, 5), loc=p, rot=(rs.uniform(-1.2, 1.2), rs.uniform(-1.3, 1.3), 0), col='#ff6a7a', col2='#ffe6d0')
    m.build(ao=.6, dist=.5, ground=True)
    # interattivi
    m = Model('spring', ); m.lathe([(.28, 0), (.22, .1), (.18, .35), (.24, .5)], (0, 0, 0), '#fff0dc', seg=20)
    m.lathe([(.2, .42), (.8, .36), (.98, .44), (.95, .56), (.7, .76), (.3, .85), (.01, .86)], (0, 0, 0), '#ff4a5a', col2='#ff9a4a', seg=36); pois(m, (0, 0, .42), .93, .45, 11, .13)
    m.torus(.93, .05, (0, 0, .42), '#ffe28a', em=.4); m.build(ao=.5, dist=.5, ground=True)
    r = empty('lantern'); m = Model('lantern_post', (0, 0, 0), r)
    m.lathe([(.36, 0), (.38, .1), (.2, .2), (.12, .35), (.08, .5), (.075, 1.5), (.12, 1.56), (.05, 1.62)], (0, 0, 0), '#4a3a6a', col2='#7a62a8', seg=16)
    m.tube([(0, 0, 1.55), (.02, 0, 1.95), (.3, 0, 2.15), (.52, 0, 2.0)], .045, '#7a62a8'); m.lathe([(.02, .2), (.24, .06), (.26, 0), (.02, .02)], (.52, 0, 1.78), GOLD, seg=8); m.lathe([(.02, 0), (.2, 0), (.2, .06), (.02, .06)], (.52, 0, 1.26), GOLD, seg=8)
    for i in range(4): a = i / 4 * TAU + .78; m.tube([(.52 + .17 * math.cos(a), .17 * math.sin(a), 1.3), (.52 + .21 * math.cos(a), .21 * math.sin(a), 1.8)], .016, GOLD, seg=5)
    m.build(ao=.5, dist=.4, ground=True)
    m = Model('lantern_fire', (.52, 0, 1.36), r); m.lathe([(.01, 0), (.1, .05), (.12, .13), (.06, .27), (.003, .4)], (.52, 0, 1.34), '#ff7a1a', col2='#fff09a', seg=14, em=.8); m.build(ao=0)
    m = Model('note'); m.sph((.185, .12, .145), (-.1, 0, -.2), '#ff9a12', col2='#ffe45a', seg=22, em=.3, rot=(0, -.35, 0)); m.tube([(.045, 0, -.18), (.045, 0, .3)], .035, '#ffd23f', em=.45, seg=8)
    m.tube([(.045, 0, .3), (.16, 0, .2), (.26, 0, .1), (.22, 0, -.04)], [.05, .06, .045, .01], '#ffe45a', em=.45, seg=8); m.build(ao=0)
    pts = [((.5 if i % 2 == 0 else .24) * math.sin(i / 10 * TAU), (.5 if i % 2 == 0 else .24) * math.cos(i / 10 * TAU)) for i in range(10)]
    m = Model('star'); m.poly(pts, .2, (0, 0, 0), '#7af0ff', col2='#fdffff', bev=.06, seg=3, em=.5)
    for s in (-1, 1): m.sph((.035, .03, .06), (s * .09, -.11, .03), DARK, seg=8)
    m.build(ao=0)
    m = Model('ember'); m.lathe([(.01, -.34), (.2, -.14), (.27, 0), (.2, .14), (.01, .34)], (0, 0, 0), '#ff3f1a', col2='#ffc02e', seg=6, em=.55); m.build(ao=0, sharp=.2)
    m = Model('ember_ring'); m.torus(.46, .035, (0, 0, 0), '#ffd84a', em=.7, seg=36); m.build(ao=0)
    m = Model('wall')
    rs = random.Random(8)
    for i in range(9): z = .2 + (i // 3) * .36; r = .3; x = -.36 + (i % 3) * .36; m.lathe([(r * .5, -.45), (r * .85, -.2), (r * .7, .25), (.01, .5)], (x, rs.uniform(-.2, .2), z), '#c02a9a', col2='#ffb0f0', seg=6, rot=(rs.uniform(-.4, .4), rs.uniform(-.5, .5), rs.random()), em=.2, em2=.5)
    m.box((1.1, .8, 1.1), (0, 0, .55), '#8a2a9a', col2='#e05ac8', bev=.2, em=.12); m.build(ao=.5, dist=.4, sharp=.25)
    m = Model('mover'); puffs(m, [(-.32, 0, -.2, .2), (0, -.05, -.24, .25), (.32, 0, -.2, .2), (.16, -.22, -.2, .16), (-.16, .2, -.2, .18)], '#a8d8ff', '#ffffff', sub=3, bump=.05); m.box((1.0, .62, .13), (0, 0, -.065), '#ffc83d', col2='#fff0a8', bev=.05, seg=3, em=.1); m.build(ao=.4, dist=.3)
    m = Model('crumble')
    for i, x in enumerate((-.33, 0, .33)): m.box((.35, .62, .15), (x, 0, -.075), '#d07a4a', col2='#ffcf9a', bev=.045, seg=3, rot=(0, (.04, -.03, .02)[i], 0))
    for i in range(12): m.sph((.02, .03, .02), (-.42 + i * .076, -.12 + .24 * ((i * .618) % 1), .0), '#6a2f2a', seg=6)
    m.build(ao=.5, dist=.2)
    r = empty('carillon'); m = Model('carillon_box', (0, 0, 0), r)
    m.box((2.2, 1.5, .95), (0, 0, .55), '#a02a5a', col2='#f05a7a', bev=.12, seg=3); m.box((2.4, 1.7, .16), (0, 0, .1), GOLD, bev=.06); m.box((2.4, 1.7, .16), (0, 0, 1.02), GOLD, bev=.06)
    for s in (-1, 1): m.sph(.16, (s * 1.0, -.65, .08), '#fff0a0', seg=12); m.sph(.13, (s * .62, -.78, .56), '#7af0ff', seg=12, em=.6)
    m.poly([(p[0] * .7, p[1] * .7) for p in pts], .1, (0, -.78, .56), '#ffe45a', em=.4, bev=.02); m.build(ao=.6, dist=.8, ground=True)
    b = Model('carillon_bell', (0, 0, 2.6), r); b.lathe([(.02, .95), (.2, .92), (.38, .7), (.46, .35), (.62, .08), (.66, 0), (.56, .02), (.3, .3), (.02, .6)], (0, 0, 1.6), '#ffb31a', col2='#fff0a0', seg=32, em=.12); b.sph(.13, (0, 0, 1.58), '#c2601a', seg=12); b.build(ao=.5, dist=.4)
    a = Model('carillon_arch', (0, 0, 0), r)
    a.tube([(-1.0, 0, 1.0), (-1.02, 0, 2.0), (-.7, 0, 2.7), (0, 0, 2.95), (.7, 0, 2.7), (1.02, 0, 2.0), (1.0, 0, 1.0)], .1, GOLD, seg=12); a.poly([(p[0] * .9, p[1] * .9) for p in pts], .16, (0, 0, 3.3), '#fff0a0', em=.6, bev=.04); a.build(ao=.3)
    # signature di scenario
    m = Model('house'); m.box((1.5, 1.3, 1.2), (0, 0, .6), '#fff0d8', col2='#ffe0b8', bev=.08); m.poly([(-1.05, 0), (1.05, 0), (.15, 1.15), (-.1, 1.18)], 1.7, (0, 0, 1.12), '#e0503a', col2='#ff9a5a', bev=.09)
    m.box((.38, .1, .7), (.3, -.66, .36), '#7a4a34', bev=.04); m.box((.36, .08, .36), (-.35, -.66, .72), '#ffe08a', bev=.03, em=.75); m.box((.22, .25, .7), (.55, .2, 1.9), '#a8786a', bev=.04); m.build(dist=1.2, ground=True)
    m = Model('tower')
    m.lathe([(1.15, -.3), (1.05, .2), (.92, .5), (.86, 3.4), (1.15, 3.7), (1.15, 4.1), (.9, 4.12)], (0, 0, 0), '#8f74c8', col2='#e0c8f8', seg=24)
    m.lathe([(1.3, 4.1), (1.2, 4.2), (.62, 5.3), (.2, 6.4), (.01, 7.0)], (0, 0, 0), '#3f4ad0', col2='#8a7aff', seg=24); m.sph(.16, (0, 0, 7.05), GOLD, seg=12, em=.4)
    for i in range(8): a = i / 8 * TAU; m.box((.32, .32, .34), (1.05 * math.cos(a), 1.05 * math.sin(a), 4.2), '#e0c8f8', bev=.05, rot=(0, 0, a))
    for z, x in ((1.4, -.2), (2.6, .25)): m.sph((.2, .12, .34), (x, -.88, z), '#ffd86a', seg=14, em=.8); m.torus(.27, .05, (x, -.9, z), '#c8a8f0', seg=20, scale=(1, 1.35, 1), rot=(math.pi / 2, 0, 0))
    m.build(dist=1.5, ground=True)
    m = Model('pillows')
    for z, w, c1, c2, rz in ((.25, 1.7, '#e05a8a', '#ffb0c8', .1), (.68, 1.4, '#4a7ae0', '#a0d0ff', -.2), (1.06, 1.05, '#f0b03a', '#fff0a8', .3)): m.guscio((w * 1.05, w * .8, .56), (0, 0, z), c1, col2=c2, e=.45, seg=40, rot=(0, 0, rz)); [m.sph(.09, (sx * w * .5, sy * w * .37, z), WHITE, seg=8, rot=(0, 0, rz)) for sx in (-1, 1) for sy in (-1, 1)]
    m.build(dist=.8, ground=True)
    m = Model('gear')
    k = 14; pg = []
    for i in range(k * 4): a = i / (k * 4) * TAU; q = 1.0 if i % 4 in (0, 1) else .8; pg.append((q * math.sin(a), q * math.cos(a)))
    m.poly(pg, .25, (0, 0, 0), '#c8862a', col2='#ffd86a', bev=.03); m.torus(.5, .09, (0, -.13, 0), '#8a4a2a', rot=(math.pi / 2, 0, 0)); m.sph((.2, .15, .2), (0, -.15, 0), '#fff0a8', seg=14); m.build(ao=.5, dist=.5)
    m = Model('moonlamp'); N = 15
    m.tube([(.62 * math.cos(math.pi * (.32 + 1.36 * i / N)), 0, .62 * math.sin(math.pi * (.32 + 1.36 * i / N))) for i in range(N + 1)], [.015 + .24 * math.sin(math.pi * i / N) ** .8 for i in range(N + 1)], '#ffd05a', col2='#fff3b8', seg=16, em=.45)
    m.tube([(-.72, -.2, -.02), (-.62, -.235, -.07), (-.5, -.2, -.02)], .022, '#8a4a1a', seg=6); m.build(ao=0)
    for n, seed in (('cloud_a', 1), ('cloud_b', 5), ('cloud_c', 9)):
        rs = random.Random(seed); m = Model(n); balls = []
        for i in range(7):
            x = -2.4 + i * .8; q = math.sin((i + .7) / 7.4 * math.pi); r = .42 + .62 * q * rs.uniform(.85, 1.15); y = rs.uniform(-.25, .25); balls.append((x, y, r * .5, (r * 1.02, r * .95, r)))
            if q > .55: balls.append((x + rs.uniform(-.3, .3), y - .15, r * 1.2 + rs.uniform(0, .3), (r * .78, r * .75, r * .76)))
            balls.append((x + rs.uniform(-.3, .3), y - r * .75, r * .35, (r * .55, r * .5, r * .5)))
        m.lobi(balls, '#b8c2f2', '#ffffff', vox=.10, lisci=3, tris=2600, giu=.55)
        v = m.v[-1]; v[:, 2] = np.where(v[:, 2] < 0, v[:, 2] * .5, v[:, 2]); m.build(ao=.4, dist=1.2, shade='#9a8ae0', sharp=3)
    for n, a, b, c, seed in (('isle_a', '#6cc04a', '#c4ea62', '#a8705a', 3), ('isle_b', '#8a7ac8', '#e0c0f0', '#6a4a9a', 8)):
        m = Model(n); v, f = [], []; N, K = 40, 12
        for j in range(K):
            t = j / (K - 1); r = 3.2 * (1 - t) ** .75 + .1
            for i in range(N): an = i / N * TAU; p = (r * math.cos(an), r * .8 * math.sin(an), -t * 5); q = 1 + .45 * nz(p, .6, seed); v.append((p[0] * q, p[1] * q, p[2] + .5 * nz(p, .9, seed)))
        for j in range(K - 1):
            for i in range(N): x, y = j * N + i, j * N + (i + 1) % N; f.append((x, x + N, y + N, y))
        f.append(tuple(range(N)))
        m.raw(v, f, '#4a3560', col2=c, var=.4); m.lathe([(.01, .5), (1.6, .45), (2.8, .2), (3.25, -.1), (3.2, -.45), (2.8, -.5)], (0, 0, 0), a, col2=b, seg=48, scale=(1, .8, 1), bump=.35, bf=.8, var=.3)
        m.build(dist=2)

def boss():
    r = empty('re'); m = Model('re_body', (0, 0, 0), r)
    def belly(p):
        d = math.sqrt((p[0] / 3.0) ** 2 + ((p[2] - 2.2) / 2.1) ** 2)
        if p[1] < -1 and d < 1.12: return ('#eedcff', (d - 1) * .8)
        return ('#5a2fb8', (abs((p[0] + p[2] * .15) % 1.5 - .75) - .15) * .8) if p[2] < 5.6 else ('#5a2fb8', .5)
    m.guscio((10.2, 5.9, 8.9), (0, 0, 3.95), '#5a35b0', col2='#ae82f6', e=.62, seg=96, pat=belly, bump=.2, bf=.4)
    for s in (-1, 1):
        for z in (.3, 7.7): m.lathe([(.05, 0), (.55, .5), (.75, 1.1), (.3, 1.3)], (s * 3.55, 0, 1.0 if z < 1 else 7.0), GOLD, seg=14, rot=(0, s * (2.3 if z < 1 else .8), 0))
    for i in range(31):
        a = math.pi * (i / 30); m.ico(.42, (-3.7 * math.cos(a), -2.05 - .95 * math.sin(a), 2.75 - .75 * math.sin(a)), '#ff9ac4', col2='#ffe4f0', sub=2, bump=.05, bf=3)
    m.sph((.5, .3, .5), (0, -3.35, 1.75), GOLD, col2='#fff0a0', seg=20, em=.15); m.sph((.24, .14, .24), (0, -3.6, 1.75), '#7af0ff', seg=14, em=.6)
    m.sph((.62, .6, .55), (0, -3.0, 5.0), '#ff8ab0', col2='#ffc0d4', seg=24)
    for s in (-1, 1):
        m.sph((1.12, .5, .5), (s * 1.75, -2.38, 5.25), '#7a4ac0', col2='#8f60d8', seg=24)  # borse sotto gli occhi
        m.sph((.95, .55, 1.1), (s * 1.7, -2.3, 6.1), '#fffaf0', seg=30)
        m.tube([(s * .15, -3.05, 4.62), (s * .9, -3.15, 4.35), (s * 1.8, -3.0, 4.5), (s * 2.5, -2.75, 5.0), (s * 2.35, -2.8, 5.35)], [.28, .38, .3, .18, .05], '#efe6ff', col2=WHITE, seg=12)
        m.sph((.38, .2, .22), (s * 3.0, -2.5, 4.95), '#ff7ab0', seg=12)
    m.build(dist=2.5, ao=.7)
    for s, n in ((-1, 'L'), (1, 'R')):
        p = Model('re_pupil' + n, (s * 1.6, -2.75, 6.0), r); p.sph((.36, .16, .42), (s * 1.6, -2.78, 6.0), '#8a2ad0', col2='#d060ff', seg=20, em=.25); p.sph((.17, .1, .21), (s * 1.6, -2.92, 6.0), '#120820', seg=14); p.sph(.08, (s * 1.6 - .1, -3.0, 6.16), WHITE, seg=8, em=.5); p.build(ao=0)
        l = Model('re_lid' + n, (s * 1.7, -2.3, 6.1), r)
        b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=30, v_segments=18, radius=1); bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=(0, 0, 0), plane_no=(0, 0, 1), clear_inner=True)
        l.bm(b, loc=(s * 1.7, -2.3, 6.1), scale=(1.06, .78, 1.2), col='#7a48c8', col2='#a87af0'); l.tube([(s * 1.7 + 1.06 * math.cos(q / 12 * math.pi), -2.3 - .78 * math.sin(q / 12 * math.pi), 6.1) for q in range(13)], .07, '#4a2590', seg=8); l.build(ao=0)
        w = Model('re_brow' + n, (s * 1.7, -2.7, 7.35), r); w.tube([(s * .85, -2.85, 7.3), (s * 1.7, -2.85, 7.6), (s * 2.6, -2.6, 7.35)], [.12, .24, .1], '#efe6ff', col2=WHITE, seg=10); w.build(ao=0)
        h = Model('re_hand' + n, (s * 7, -3, 0), r); H = Vector((s * 7, -3, 0))
        h.guscio((2.6, 2.2, 1.8), H + Vector((0, 0, .9)), '#ffe6cc', col2=WHITE, e=.75, seg=36)
        for i in range(4): h.sph((.38, .62, .5), H + Vector((-.95 + i * .63, -.95, .55)), '#ffe8d0', col2=WHITE, seg=16)
        h.sph((.42, .6, .45), H + Vector((-s * 1.35, -.2, .9)), '#ffe8d0', col2=WHITE, seg=16, rot=(0, 0, s * .4)); h.torus(1.0, .3, H + Vector((0, .1, 1.9)), '#5a35b0', col2='#a87af0'); h.torus(.95, .16, H + Vector((0, .1, 2.2)), GOLD); h.build(ao=.6, dist=1)
    o = Model('re_mouth', (0, -2.7, 4.0), r); o.sph((.95, .5, .8), (0, -2.78, 3.85), '#2a0f38', col2='#5a1f5c', seg=28); o.sph((.55, .3, .3), (0, -3.12, 3.45), '#ff6a8a', seg=16); o.build(ao=0)
    c = Model('re_crown', (0, 0, 7.9), r); pts = []
    c.lathe([(1.75, 0), (1.9, .1), (1.9, .5), (1.75, .6), (1.65, .5), (1.65, .1)], (0, 0, 7.95), GOLD, col2='#ffe88a', seg=36)
    for i in range(8):
        a = i / 8 * TAU + .2; q = (1.78 * math.cos(a), 1.78 * math.sin(a)); c.bm(cone_bm(.42, .06, 1.25, 10), loc=(*q, 8.4), rot=(0, 0, a), scale=(.45, 1, 1), col=GOLD, col2='#fff0a0'); c.sph(.17, (*q, 9.72), '#ff5a8a', seg=12, em=.5); c.sph((.16, .16, .2), (1.92 * math.cos(a), 1.92 * math.sin(a), 8.25), ('#7af0ff', '#ff7ad0')[i % 2], seg=12, em=.5)
    c.lathe([(1.6, .3), (1.5, .8), (1.0, 1.3), (.01, 1.5)], (0, 0, 7.95), '#c22a5a', col2='#ff6a8a', seg=28); c.build(dist=1)
    m = Model('pillow'); m.guscio((1.8, .95, 1.32), (0, 0, 0), '#ff6aa6', col2='#ffd0e4', e=.55, seg=36, pat=lambda p: ('#fff4fa', (abs((p[0] + p[2]) % .56 - .28) - .07) * .9))
    for sx in (-1, 1):
        for sz in (-1, 1): m.sph(.13, (sx * .82, 0, sz * .58), GOLD, seg=10)
    m.build(ao=.3, dist=.4)
    m = Model('bubble_z'); m.poly([(-.28, .3), (.28, .3), (.28, .17), (-.06, -.17), (.28, -.17), (.28, -.3), (-.28, -.3), (-.28, -.17), (.06, .17), (-.28, .17)], .14, (0, 0, 0), '#b0a0ff', col2=WHITE, bev=.03, em=.4); m.build(ao=0)

def whale():
    r = empty('balena'); m = Model('balena_body', (0, 0, 0), r)
    N, K = 150, 72; v, f = [], []
    for j in range(K + 1):
        t = j / K; x = -13 + 27 * t
        rad = 4.9 * (math.sin(min(1, t / .42) * math.pi / 2) ** .62 if t < .42 else (max(0, math.cos((t - .42) / .58 * math.pi / 2)) ** 1.25 * .93 + .07)); zc = .0 + 3.2 * max(0, t - .55) ** 2 * 5
        for i in range(N): a = i / N * TAU; cz = math.sin(a); v.append((x, rad * 1.12 * math.cos(a), zc + rad * (.82 if cz > 0 else .9) * cz))
    for j in range(K):
        for i in range(N): a, b = j * N + i, j * N + (i + 1) % N; f.append((a, b, b + N, a + N))
    f.append(tuple(range(N))[::-1]); f.append(tuple(range(K * N, K * N + N)))
    def skin(p, c): k = p[2] / 4.5; return (*(lin('#2456c0') * (1 - max(0, min(1, k * 1.1))) + lin('#6cb8fa') * max(0, min(1, k * 1.1))), 1)
    def pancia(p):
        t = (p[0] + 13) / 27; k = p[2] / 4.5; g = math.sin(math.atan2(p[1], -p[2]) * 13)
        return (lin('#f4f7ff') * (.80 + .20 * max(-1, min(1, g * 1.6))), k + .25 + max(0, t - .4) * 1.7)
    m.raw(v, f, WHITE, fn=skin, pat=pancia)
    for s in (-1, 1):
        m.sph((.62, .3, .7), (-9.3, s * 4.25, -.2), WHITE, seg=24); m.sph((.42, .26, .5), (-9.45, s * 4.42, -.22), '#1c1440', seg=20); m.sph(.15, (-9.6, s * 4.68, .05), WHITE, seg=10, em=.5)
        m.tube([(-10.1, s * 4.2, .85), (-9.3, s * 4.5, 1.05), (-8.5, s * 4.6, .8)], .1, '#1f48a0', seg=8)
        m.tube([(-12.7, s * 1.8, -1.5), (-11.5, s * 3.3, -1.65), (-10, s * 4.35, -1.4), (-8.6, s * 4.75, -.95)], .07, '#1f3f90', seg=8); m.sph((.5, .15, .28), (-8.3, s * 4.72, -1.3), '#ff9ac0', seg=14)
    rs = random.Random(12)
    for i in range(46):
        x = rs.uniform(-9, 9); s = rs.choice((-1, 1)); a = rs.uniform(-.1, .85); t = (x + 13) / 27; rad = 4.9 * (math.sin(min(1, t / .42) * math.pi / 2) ** .62 if t < .42 else max(0, math.cos((t - .42) / .58 * math.pi / 2)) ** 1.25 * .93 + .07); zc = 16 * max(0, t - .55) ** 2
        p = Vector((x, s * rad * 1.12 * math.cos(a), zc + rad * .82 * math.sin(a))); nr = Vector((0, s * math.cos(a) / 1.12, math.sin(a) / .82)).normalized(); r_ = rs.uniform(.1, .34)
        m.sph((r_, r_, .05), p, '#a8e4ff', seg=14, rot=tuple(nr.to_track_quat('Z', 'Y').to_euler()))
    m.build(dist=3, ao=.5)
    t = Model('balena_tail', (12.4, 0, 2.6), r)
    for s in (-1, 1): t.sph((1.7, 3.0, .32), (14.2, s * 2.3, 3.3), '#2f62c8', col2='#6ab8ff', seg=30, rot=(0, -.2, s * -.55))
    t.sph((1.8, .9, .6), (13, 0, 2.95), '#3a74d8', seg=20); t.build(ao=.3)
    for s, n in ((-1, 'L'), (1, 'R')): w = Model('balena_fin' + n, (-4.5, s * 4.6, -1.8), r); w.sph((1.5, 3.2, .35), (-3.6, s * 7.0, -2.6), '#2f62c8', col2='#5aa8f0', seg=28, rot=(s * -.28, .1, s * .35)); w.build(ao=.2)
    # le isole sul dorso (la mappa): X = posizione dei nodi
    def cap(x, y, z, rx, ry, a, b, seed): i.lathe([(.01, .42), (.5, .38), (.86, .2), (1.0, -.05), (1.02, -.3), (.9, -.7), (.6, -1.2)], (x, y, z), a, col2=b, seg=48, scale=(rx, ry, 1), bump=.22, bf=.9, var=.35)
    i = Model('balena_isole', (0, 0, 0), r)
    cap(-8.2, -.6, 3.75, 2.9, 2.9, '#3f9a3a', '#b0e050', 1); cap(-2.4, -.4, 4.15, 3.0, 3.1, '#145f66', '#3cc0a0', 2); cap(3.6, -.3, 4.25, 3.0, 3.0, '#a87ac8', '#fff0f8', 3); cap(8.8, 0, 4.2, 2.3, 2.3, '#3a2468', '#8a4ac0', 4)
    i.build(dist=2.5)

def main():
    a = sys.argv[1:]; reset(); hero(); enemies(); props(); boss(); whale(); due.enemies(empty, eye, cone_bm); due.machines(empty, eye, cone_bm); due.props(puffs, cone_bm); due.sveglia(empty); due.mezzanotte(empty, cone_bm); due.maps(puffs); tre.machines(empty, eye); tre.props(empty, eye); tre.balenotto(empty, eye); tre.eco(empty, eye); tre.mappa(due.isle)
    tot = sum(len(o.data.vertices) for o in bpy.data.objects if o.type == 'MESH'); print('modelli', len(bpy.data.objects), 'oggetti', tot, 'vertici')
    export(a[0])
    if len(a) > 1: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(a[1]), compress=True)
if __name__ == '__main__': main()
