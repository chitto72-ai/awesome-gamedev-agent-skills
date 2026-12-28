"""Atto quarto: liane, ponti di luce, il balenotto, l'Eco nella sua conca e le loro scenografie."""
from kit import *

GOLD, DARK, WHITE = '#ffc83d', '#2a1638', '#ffffff'

def machines(empty, eye):
    # liana lunga 1 (si allunga nel gioco), con l'origine in alto
    m = Model('liana'); m.tube([(.05 * math.cos(i * 1.9), .05 * math.sin(i * 1.9), -i / 12) for i in range(13)], .062, '#2f7a3a', col2='#8fd64a', seg=8, smooth=2)
    m.tube([(.055 * math.cos(i * 1.9 + 3.1), .055 * math.sin(i * 1.9 + 3.1), -i / 12) for i in range(13)], .036, '#c8f06a', seg=6, smooth=2, em=.12); m.build(ao=0)
    # il bocciolo a cui ci si aggrappa: brilla, si vede da lontano
    m = Model('liana_fiore'); m.torus(.27, .062, (0, 0, -.12), '#ffb02a', col2='#fff0a0', em=.4, seg=30, rot=(math.pi / 2, 0, 0)); m.sph((.11, .11, .13), (0, 0, .2), '#3f9a3e', seg=12)
    for i in range(6): a = i / 6 * TAU; m.sph((.17, .045, .08), (.17 * math.cos(a), .17 * math.sin(a) * .7, .27), '#ff6a9a', col2='#ffd0e0', seg=12, rot=(0, -.5, a), em=.1)
    for s in (-1, 1): m.sph((.24, .05, .1), (s * .3, .03, .42), '#3fa04a', col2='#b8ec5a', seg=12, rot=(0, s * .5, 0))
    m.build(ao=.2, dist=.2)
    # fiore-campana: lo tocchi e accende il ponte
    r = empty('campanula'); m = Model('campanula_body', (0, 0, 0), r)
    m.tube([(0, .1, -1.4), (-.22, .1, -.7), (-.16, .08, 0), (0, .02, .42)], [.075, .06, .05, .05], '#2f8a5a', col2='#8ae07a', seg=8)
    for s, z in ((-1, -.95), (1, -.72)): m.sph((.36, .07, .13), (s * .34 - .1, .1, z), '#2f9a5e', col2='#a8f08a', seg=14, rot=(0, s * -.45, 0))
    m.lathe([(.02, .50), (.13, .48), (.27, .34), (.33, .08), (.42, -.16), (.60, -.30), (.55, -.31), (.36, -.14), (.25, .06), (.02, .26)], (0, 0, 0), '#6a5af0', col2='#b8f4ff', seg=36, em=.22, bend=lambda v: (v.x, v.y, v.z + .05 * math.sin(math.atan2(v.y, v.x) * 6) * min(1, max(0, (math.hypot(v.x, v.y) - .3) * 4))))
    for s in (-1, 1): eye(m, s * .13, -.31, .12, .05, 1.2)
    m.build(ao=.2, dist=.3)
    m = Model('campanula_luce', (0, 0, -.2), r); m.sph((.17, .17, .2), (0, 0, -.24), '#ffd24a', col2='#fffbe0', seg=18, em=.95); m.build(ao=0)
    # ponte di luce, largo 1, e la sua traccia quando è spento
    m = Model('ponte'); m.box((1, .9, .16), (0, 0, -.08), '#19b8c8', col2='#a8fff0', bev=.06, seg=3, em=.45); m.box((.94, .16, .03), (0, 0, .0), '#ffffff', bev=.01, em=.8); m.build(ao=0)
    m = Model('ponte_no')
    for y in (-.4, .4): m.box((1, .035, .03), (0, y, -.08), '#4a9ac0', bev=0, em=.35)
    for x in (-.485, .485): m.box((.022, .8, .03), (x, 0, -.08), '#4a9ac0', bev=0, em=.35)
    m.build(ao=0)
    # nuvoletta che regge le lanterne in volo
    m = Model('cuscino_nube'); m.lobi([(-.6, 0, -.3, .42), (0, -.05, -.26, .56), (.62, .05, -.32, .4), (.3, -.3, -.36, .34), (-.3, .3, -.34, .36)], '#ffc8c0', '#fffaf0', vox=.06, tris=900); m.build(ao=.3, dist=.6)

def props(empty, eye):
    # radice: un arco nodoso che esce dal terreno e ci rientra
    for n, sp, seed in (('radice_a', 1, 3), ('radice_b', -1, 8)):
        rs = random.Random(seed); m = Model(n); bark = lambda p, c: (*(c[:3] * (.82 + .34 * math.sin(p[2] * 5 + p[0] * 7 + 3 * nz(p, 1.1, seed)))), 1)
        m.tube([(-1.5 * sp, 0, -.3), (-1.35 * sp, .05, 1.1), (-.7 * sp, .1, 2.5), (.35 * sp, 0, 3.0), (1.25 * sp, -.1, 2.1), (1.5 * sp, 0, .7), (1.8 * sp, .05, -.3)], [.52, .4, .34, .3, .27, .27, .36], '#5a3040', col2='#b8764a', seg=22, smooth=7, bump=.07, bf=2.4, fn=bark)
        m.tube([(-.7 * sp, .1, 2.5), (-1.3 * sp, .3, 3.3), (-1.1 * sp, .3, 4.1), (-.5 * sp, .2, 4.4)], [.26, .17, .1, .03], '#7a4a48', col2='#c0824e', seg=14, smooth=6, fn=bark); m.tube([(1.25 * sp, -.1, 2.1), (2.0 * sp, -.25, 2.5), (2.2 * sp, -.2, 3.1)], [.17, .1, .03], '#7a4a48', col2='#c0824e', seg=12, smooth=6)
        for x, z, s in ((-.5 * sp, 4.45, .5), (2.2 * sp, 3.15, .4), (.3 * sp, 3.32, .42)): m.lobi([(x, .1, z, s), (x + s * .7, .05, z - s * .25, s * .7), (x - s * .7, .15, z - s * .2, s * .72)], '#1f7a3c', '#c8f04e', vox=.07, tris=500)
        for i in range(5): t = rs.uniform(-1, 1); fz = 1.9 - abs(t) * .5 - rs.random() * .5; m.tube([(t * .9 * sp, -.2, 2.9 - abs(t) * .5), (t * .9 * sp + .06, -.24, 2.3 - abs(t) * .5), (t * .9 * sp, -.2, fz)], [.03, .025, .015], '#6ab84a', seg=6); m.sph(.07, (t * .9 * sp, -.2, fz - .04), '#ffe07a', seg=10, em=.6)
        m.build(ao=.55, dist=.9, ground=True)
    # fiore gigante e foglione
    m = Model('fiorone'); m.tube([(0, 0, -.1), (.12, 0, .9), (-.05, 0, 1.8), (.05, -.1, 2.5)], [.12, .09, .08, .08], '#2f8a4a', col2='#8ad05a', seg=12)
    for k, (n, q, w, z, c1, c2) in enumerate(((9, .74, .34, 2.52, '#ff4a7a', '#ffc0b0'), (7, .46, .28, 2.62, '#ff8a4a', '#ffe8a0'))):
        for i in range(n): a = i / n * TAU + k * .4; m.sph((.46 if not k else .32, w * .62, .07), (q * math.cos(a) + .05, q * math.sin(a) * .9 - .1, z + .06), c1, col2=c2, seg=18, rot=(0, -.42, a), em=.06)
    m.sph((.27, .27, .2), (.05, -.1, 2.7), '#ffb01a', col2='#fff4a0', seg=20, em=.3)
    for s, z in ((-1, .7), (1, 1.15)): m.sph((.62, .24, .06), (s * .6, 0, z), '#2a8a46', col2='#a8e44a', seg=20, rot=(0, s * -.5, 0))
    m.build(ao=.4, dist=.5, ground=True)
    m = Model('foglione')
    for i in range(7):
        a = i / 7 * TAU + .3; c, s = math.cos(a), math.sin(a); L = 1.0 + .25 * (i % 3); pts = [(0, 0, 0), (c * .3 * L, s * .3 * L, .75 * L), (c * .85 * L, s * .85 * L, 1.0 * L), (c * 1.4 * L, s * 1.4 * L, .62 * L)]
        m.tube(pts, [.05, .24, .27, .02], '#1f7a4a', col2='#a4e452', seg=14, smooth=6)
    m.build(ao=.6, dist=.6, ground=True)
    # grotta
    for n, H, seed in (('stalagmite_a', 2.6, 2), ('stalagmite_b', 1.7, 5)):
        rs = random.Random(seed); m = Model(n)
        for x, y, h, q in ((0, 0, H, .62), (.72, .15, H * .58, .42), (-.62, -.1, H * .42, .38), (.2, -.5, H * .28, .26)): m.lathe([(q * 1.15, -.1), (q, .08), (q * .72, h * .28), (q * .58, h * .36), (q * .42, h * .62), (q * .34, h * .68), (q * .14, h * .95), (.01, h)], (x, y, 0), '#2a2a66', col2='#8a9ae8', seg=24, bump=.07, bf=1.9)
        for i in range(6): a = rs.uniform(3.3, 6.1); q = rs.uniform(.55, .9); m.sph((.07, .07, .1), (q * math.cos(a), q * math.sin(a), .06), '#5affe0', seg=10, em=.85)
        m.build(ao=.6, dist=.8, ground=True)
    m = Model('fungo_lume')
    for x, y, h, q in ((0, 0, .95, .42), (.5, .1, .6, .28), (-.42, -.08, .45, .24)):
        m.tube([(x * .7, y, -.05), (x * .9, y, h * .5), (x, y, h)], [.09 * q / .4, .07 * q / .4, .06 * q / .4], '#8ad8d8', col2='#e8fff8', seg=12, em=.2)
        m.lathe([(q * .12, -.02), (q * .7, -.05), (q, .0), (q * .96, q * .2), (q * .7, q * .5), (q * .3, q * .68), (.01, q * .72)], (x, y, h), '#1a9ab8', col2='#8affe8', seg=28, em=.5)
    m.build(ao=.2, dist=.4, ground=True)
    # alba
    m = Model('girasole'); m.tube([(0, 0, -.1), (.08, 0, .8), (0, -.05, 1.6)], [.07, .06, .055], '#4a9a3a', col2='#a8d84a', seg=10)
    for i in range(16): a = i / 16 * TAU; m.sph((.26, .05, .1), (.42 * math.cos(a), -.14 - .03 * (i % 2), 1.72 + .42 * math.sin(a)), '#ff9a1a', col2='#ffe25a', seg=12, rot=(0, -a, 0), em=.08)
    m.sph((.3, .13, .3), (0, -.16, 1.72), '#6a3020', col2='#b8683a', seg=22); eye(m, -.1, -.28, 1.76, .035, 1.2); eye(m, .1, -.28, 1.76, .035, 1.2); m.tube([(-.07, -.29, 1.64), (0, -.3, 1.61), (.07, -.29, 1.64)], .012, DARK, seg=5)
    for s, z in ((-1, .55), (1, .85)): m.sph((.34, .15, .045), (s * .34, 0, z), '#4a9a3a', col2='#b8e45a', seg=14, rot=(0, s * -.5, 0))
    m.build(ao=.4, dist=.3, ground=True)
    m = Model('mongolfiera'); m.lathe([(.3, .0), (.42, .3), (1.0, 1.1), (1.36, 2.0), (1.32, 2.7), (.92, 3.35), (.4, 3.62), (.01, 3.68)], (0, 0, 1.0), '#ff5a5a', col2='#ff8a6a', seg=48, pat=lambda p: ('#fff0d0', math.cos(math.atan2(p[1], p[0]) * 6) * .5 * math.hypot(p[0], p[1]) / 1.3))
    m.torus(1.37, .05, (0, 0, 3.05), GOLD, seg=48, em=.2); m.box((.62, .62, .46), (0, 0, .1), '#a8683a', col2='#e0a860', bev=.1, seg=3)
    for x in (-.26, .26):
        for y in (-.26, .26): m.tube([(x, y, .3), (x * 1.1, y * 1.1, 1.05)], .018, '#6a4030', seg=5)
    m.torus(.34, .05, (0, 0, .34), '#c88a4a', seg=24); m.build(ao=.35, dist=1.0)
    m = Model('nido'); m.lathe([(.02, .05), (.5, .08), (.78, .3), (.92, .42), (.98, .3), (.8, -.02), (.3, -.15)], (0, 0, .15), '#8a5a3a', col2='#e0b070', seg=30, bump=.09, bf=6)
    for x, y, c in ((-.25, -.1, '#8ae0ff'), (.22, -.18, '#ffc0d8'), (.02, .22, '#fff0b0')): m.sph((.24, .24, .32), (x, y, .52), c, col2=WHITE, seg=20)
    m.build(ao=.5, dist=.4, ground=True)

def balenotto(empty, eye):
    """Il piccolo di Nonna Balena: dorso piatto a quota 0, ci si sta sopra. Guarda a destra (+X)."""
    r = empty('balenotto'); m = Model('balenotto_body', (0, 0, 0), r); N, K = 72, 44; v, f = [], []; C = -1.32
    prof = lambda t: 1.62 * (math.sin(min(1, t / .46) * math.pi / 2) ** .55 if t < .46 else max(0, math.cos((t - .46) / .54 * math.pi / 2)) ** 1.1 * .9 + .1)
    for j in range(K + 1):
        t = j / K; x = 2.75 - 6.1 * t; q = prof(t); zc = C + 1.6 * max(0, t - .62) ** 1.6
        for i in range(N): a = i / N * TAU; cz = math.sin(a); z = zc + q * (1.12 if cz > 0 else .92) * cz; v.append((x, q * 1.02 * math.cos(a), min(z, -.02 - .05 * abs(math.cos(a)) + max(0, t - .72) * 1.2)))
    for j in range(K):
        for i in range(N): a, b = j * N + i, j * N + (i + 1) % N; f.append((a, a + N, b + N, b))
    f.append(tuple(range(N))); f.append(tuple(range(K * N, K * N + N))[::-1])
    skin = lambda p, c: (*(lin('#2f7ae0') * (1 - min(1, max(0, (p[2] + 2.2) / 2.1))) + lin('#8fe0ff') * min(1, max(0, (p[2] + 2.2) / 2.1))), 1)
    def pancia(p): return (lin('#fff6ee') * (.84 + .16 * max(-1, min(1, 1.6 * math.sin(math.atan2(p[1], -(p[2] - C)) * 11)))), (p[2] - C + .5) + max(0, -p[0] - .4) * .5)
    m.raw(v, f, WHITE, fn=skin, pat=pancia)
    for s in (-1, 1):
        m.sph((.34, .16, .4), (1.55, s * 1.42, -1.0), WHITE, seg=24); m.sph((.25, .13, .31), (1.62, s * 1.52, -1.0), '#1c1440', seg=20); m.sph(.09, (1.7, s * 1.63, -.86), WHITE, seg=10, em=.6); m.sph(.045, (1.54, s * 1.64, -1.12), WHITE, seg=8, em=.4)
        m.tube([(1.3, s * 1.42, -.50), (1.55, s * 1.47, -.42), (1.82, s * 1.38, -.52)], .045, '#2a5ab8', seg=8); m.sph((.24, .07, .14), (1.08, s * 1.56, -1.5), '#ff9ac0', seg=14, em=.08)
        m.tube([(2.62, s * .55, -1.62), (2.2, s * 1.12, -1.74), (1.72, s * 1.42, -1.62), (1.4, s * 1.52, -1.42)], .04, '#2450a8', seg=8)
    rs = random.Random(4)
    for i in range(16): x = rs.uniform(-1.6, 1.2); s = rs.choice((-1, 1)); a = rs.uniform(.05, .45); t = (2.75 - x) / 6.1; q = prof(t); n = Vector((0, s * math.cos(a), math.sin(a))); w = rs.uniform(.05, .14); m.sph((w, w, .03), (x, s * q * 1.02 * math.cos(a), C + q * 1.12 * math.sin(a)), '#c8f6ff', seg=12, rot=tuple(n.to_track_quat('Z', 'Y').to_euler()))
    # sella di fiori: dice dove si sta comodi
    m.torus(.0 + 1.0, .09, (.1, 0, .0), '#ff7aa8', col2='#ffd84a', seg=40, scale=(1.5, .95, .7), em=.12)
    for i in range(12): a = i / 12 * TAU; m.sph((.15, .15, .09), (.1 + 1.5 * math.cos(a), .95 * math.sin(a), .03), ('#ffffff', '#ffd84a', '#ff8ab8')[i % 3], seg=12, em=.12)
    m.build(ao=.45, dist=1.2)
    t = Model('balenotto_tail', (-3.0, 0, -.75), r)
    for s in (-1, 1): t.sph((.62, 1.0, .14), (-3.85, s * .8, -.5), '#3a8aec', col2='#9ae8ff', seg=24, rot=(0, .2, s * .55))
    t.sph((.7, .36, .26), (-3.3, 0, -.66), '#4a9af0', seg=18); t.build(ao=.2)
    for s, n in ((-1, 'L'), (1, 'R')): w = Model('balenotto_fin' + n, (.6, s * 1.45, -1.7), r); w.sph((.55, 1.0, .14), (.35, s * 2.2, -1.95), '#3a86e8', col2='#8ae0ff', seg=22, rot=(s * -.35, 0, s * .45)); w.build(ao=.1)

def eco(empty, eye):
    r = empty('eco'); m = Model('eco_body', (0, 0, 0), r); H = 3.3
    # la conchiglia: una spirale che si avvolge dietro la testa
    pts, rad = [], []; T = 64
    for i in range(T + 1):
        t = i / T; a = -1.9 - t * TAU * 2.25; R = 4.5 * math.exp(-2.35 * t); pts.append((.3 + R * math.cos(a) * 1.02, 1.9 - 1.9 * t ** .8, 7.0 + R * math.sin(a))); rad.append(.05 + R * .48)
    def righe(p):
        x, z = p[0] - .3, p[2] - 7.0; R = math.hypot(x, z); a = math.atan2(z, x); u = a * 3.2 + math.log(max(R, .05)) * 9
        return ('#ff8ab0', (math.sin(u) + .25) * .16 * max(.4, R * .5))
    m.tube(pts, rad, '#f0b8c8', col2='#fff6e4', seg=44, smooth=3, pat=righe, fn=lambda p, c: (*(c[:3] * (.9 + .12 * nz(p, .8, 2))), c[3]))
    # la creatura: tonda, timida, color laguna
    def pelle(p, c): t = min(1, max(0, (p[2] + .2) / 6)); return (*(lin('#0f5a86') * (1 - t) + lin('#6ae6dc') * t), 1 - .12 * t)
    m.sph((3.5, 2.5, 2.9), (0, -.2, H), WHITE, seg=64, fn=pelle, pat=lambda p: ('#d8fff2', math.hypot(p[0] / 2.2, (p[2] - 1.2) / 2.0) - 1 + (0 if p[1] < 0 else 2)))
    m.guscio((8.4, 5.2, 2.6), (0, .1, .2), '#0f4a78', e=.85, col2='#2f9ab0')
    for i in range(9): a = math.pi + (i + .5) / 9 * math.pi; m.sph((.75, .6, .55), (3.9 * math.cos(a), 2.4 * math.sin(a) + .2, -.75), '#1a6a98', col2='#7ae8dc', seg=18)
    for i in range(18): rs = random.Random(i * 7 + 1); x, z = rs.uniform(-2.9, 2.9), rs.uniform(3.6, 5.6); q = 1 - (x / 3.5) ** 2 - ((z - H) / 2.9) ** 2; w = rs.uniform(.08, .2); (m.sph((w, .05, w), (x, -.2 - 2.5 * math.sqrt(q), z), '#b8fff0', seg=12, em=.55) if q > .1 and (abs(x) > 2.0 or z > 5.0) else None)
    for s in (-1, 1): m.sph((.62, .16, .3), (s * 2.1, -2.12, 2.5), '#ff8ab8', col2='#ffc0d8', seg=20, em=.12)
    m.build(ao=.5, dist=1.8)
    for s, n in ((-1, 'L'), (1, 'R')):
        e = Model('eco_eye' + n, (s * 1.25, -2.35, H + .55), r); e.sph((.82, .3, .96), (s * 1.25, -2.36, H + .55), WHITE, seg=32, em=.05); e.build(ao=0)
        p = Model('eco_pupil' + n, (s * 1.2, -2.66, H + .5), r); p.sph((.5, .18, .62), (s * 1.2, -2.62, H + .5), '#2a1a7a', col2='#4ad0ff', seg=26, em=.3); p.sph((.27, .12, .36), (s * 1.2, -2.75, H + .5), '#0c0628', seg=18); p.sph(.15, (s * 1.2 - .16, -2.86, H + .76), WHITE, seg=12, em=.7); p.sph(.07, (s * 1.2 + .17, -2.86, H + .28), WHITE, seg=8, em=.5); p.build(ao=0)
        l = Model('eco_lid' + n, (s * 1.25, -2.0, H + .55), r); q = bmesh.new(); bmesh.ops.create_uvsphere(q, u_segments=30, v_segments=18, radius=1); bmesh.ops.bisect_plane(q, geom=q.verts[:] + q.edges[:] + q.faces[:], plane_co=(0, 0, 0), plane_no=(0, 0, 1), clear_inner=True); l.bm(q, loc=(s * 1.25, -2.0, H + .55), scale=(.98, 1.06, 1.12), col='#1f8aa8', col2='#7af0e0'); l.build(ao=0)
        # antenne con un lumicino in cima
        a = Model('eco_ant' + n, (s * 1.5, -1.0, H + 2.4), r); a.tube([(s * 1.5, -1.0, H + 2.3), (s * 2.1, -1.4, H + 3.4), (s * 3.0, -1.6, H + 3.9), (s * 3.6, -1.6, H + 3.6)], [.24, .16, .12, .1], '#2a9ab0', col2='#8af4e4', seg=14); a.sph(.34, (s * 3.75, -1.6, H + 3.45), '#ffd86a', col2='#fffbe0', seg=20, em=.85); a.build(ao=0)
    o = Model('eco_mouth', (0, -2.55, H - .85), r); o.sph((.46, .16, .34), (0, -2.58, H - .85), '#3a0f38', col2='#6a1f4c', seg=24); o.sph((.28, .12, .13), (0, -2.68, H - 1.0), '#ff7a9a', seg=14); o.build(ao=0)

def mappa(isle):
    m = Model('voce_isole')
    for x, y, z, rx, a, b, c, d, s in ((-9.4, -.7, 1.0, 2.7, '#2f8f4e', '#c0ee58', '#4a2a3e', '#a8663e', 1), (-3.2, -.9, 2.6, 2.6, '#2a3f86', '#5ad8d0', '#17163e', '#4a4a9e', 2), (3.2, -.7, 4.4, 2.6, '#ffb48a', '#fff4d8', '#7a4a8e', '#f0a0a0', 3), (9.4, -.5, 2.4, 2.7, '#24528a', '#8af4e4', '#101a44', '#3a6aa8', 4)): isle(m, x, y, z, rx, a, b, c, d, s)
    P = [(-9.4, -.7, 1.0), (-3.2, -.9, 2.6), (3.2, -.7, 4.4), (9.4, -.5, 2.4)]
    for (x0, y0, z0), (x1, y1, z1) in zip(P, P[1:]):
        for i in range(7): t = .30 + .4 * i / 6; m.sph((.2, .3, .09), (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t + .42 - .5 * math.sin((t - .3) / .4 * math.pi)), '#8af4e4', col2='#e8fffa', seg=12, em=.5)
    m.build(dist=2)
