"""Atto secondo e terzo: nemici, meccanismi, scenografie, la Gran Sveglia, Mezzanotte e le loro mappe."""
from kit import *

GOLD, DARK, WHITE = '#ffc83d', '#2a1638', '#ffffff'

def enemies(empty, eye, cone):
    # saltino: budino che rimbalza
    r = empty('saltino'); m = Model('saltino_body', (0, 0, 0), r)
    m.lathe([(.02, 0), (.44, 0), (.5, .07), (.46, .3), (.38, .56), (.26, .7), (.02, .74)], (0, 0, 0), '#ff7a9e', col2='#ffc2d2', seg=30, em=.06)
    m.lathe([(.02, .60), (.30, .58), (.41, .46), (.43, .36), (.36, .50), (.28, .72), (.14, .81), (.01, .82)], (0, 0, 0), '#7a3420', col2='#b45a34', seg=30, bump=.03, bf=6)
    m.sph(.12, (0, 0, .9), '#ff2f4f', seg=16, em=.15); m.tube([(0, 0, .98), (.03, 0, 1.08), (.1, 0, 1.13)], .014, '#4a8a3a', seg=5)
    for s in (-1, 1): eye(m, s * .15, -.42, .36, .06, 1.25); m.sph((.05, .03, .03), (s * .27, -.4, .24), '#ff4a7a', seg=8)
    m.tube([(-.06, -.47, .22), (0, -.485, .19), (.06, -.47, .22)], .014, DARK, seg=5); m.build(ao=.4, dist=.3, ground=True)
    # medusa: campana luminosa, ci si rimbalza sopra
    r = empty('medusa'); m = Model('medusa_body', (0, 0, .5), r)
    m.lathe([(.02, .72), (.2, .68), (.42, .5), (.52, .24), (.5, .1), (.4, .06), (.3, .16), (.02, .3)], (0, 0, .2), '#ff7ad0', col2='#c8a0ff', seg=32, em=.35, em2=.15)
    for i in range(12): a = i / 12 * TAU; m.sph(.055, (.5 * math.cos(a), .5 * math.sin(a), .29), '#fff0a8', seg=8, em=.7)
    for i in range(5): a = i * 2.4; m.sph(.05 + .02 * (i % 2), (.27 * math.cos(a), .27 * math.sin(a), .8 - .06 * (i % 3)), '#fff0fa', seg=8, em=.4)
    for s in (-1, 1): eye(m, s * .15, -.47, .5, .055, 1.25)
    m.build(ao=.2, dist=.3)
    t = Model('medusa_tent', (0, 0, .25), r)
    for i in range(7): a = i / 7 * TAU; c, q = math.cos(a) * .26, math.sin(a) * .26; t.tube([(c, q, .3), (c * 1.3, q, .05), (c * .9, q, -.2), (c * 1.25, q, -.48)], [.05, .04, .03, .006], '#c08aff', col2='#ffb0e8', seg=6, em=.3)
    t.build(ao=0)
    # palla: pesce riccio
    r = empty('palla'); m = Model('palla_body', (0, 0, .5), r)
    m.sph((.46, .42, .43), (0, 0, .5), '#fff0c8', col2='#ff9a3a', seg=30)
    for i in range(34):
        z = 1 - 2 * (i + .5) / 34; a = i * 2.39996; q = math.sqrt(1 - z * z); d = Vector((q * math.cos(a), q * math.sin(a), z))
        if d.y < -.72 and -.4 < d.z < .55: continue
        m.bm(cone(.055, 0, .22, 7), loc=Vector((0, 0, .5)) + Vector((d.x * .44, d.y * .4, d.z * .41)), rot=tuple(d.to_track_quat('Z', 'Y').to_euler()), col='#c23a1e', col2='#fff2d0')
    for s in (-1, 1): eye(m, s * .16, -.37, .6, .08, 1.1); m.tube([(s * .27, -.37, .76), (s * .1, -.42, .71)], .02, DARK, seg=5)
    m.torus(.055, .022, (0, -.43, .4), '#e0502a', seg=14, s2=6, rot=(math.pi / 2, 0, 0)); m.sph((.2, .06, .12), (0, .46, .52), '#ff7a2a', seg=12); m.build(ao=.4, dist=.25)
    for s, n in ((-1, 'L'), (1, 'R')): w = Model('palla_fin' + n, (s * .42, 0, .5), r); w.sph((.17, .04, .13), (s * .56, 0, .5), '#ff7a2a', col2='#ffc46a', seg=12); w.build(ao=0)
    # ombra: brandello di notte
    r = empty('ombra'); m = Model('ombra_body', (0, 0, 0), r)
    N = 28; prof = [(.02, 1.02), (.2, .98), (.34, .82), (.4, .6), (.42, .36), (.46, .12)]; v, f = [], []
    for j, (q, z) in enumerate(prof):
        for i in range(N): a = i / N * TAU; w = q * (1 + (.12 * math.sin(a * 5) if j > 3 else 0) * (j - 3)); v.append((w * math.cos(a), w * .8 * math.sin(a), z + (.1 * math.sin(a * 5 + 1) if j == 5 else 0)))
    for j in range(5):
        for i in range(N): a, b = j * N + i, j * N + (i + 1) % N; f.append((a, a + N, b + N, b))
    f.append(tuple(range(N))); f.append(tuple(range(5 * N, 6 * N))[::-1])
    m.raw(v, f, '#5a3ad0', col2='#1c1244', em=.35, em2=0)
    for s in (-1, 1): m.sph((.075, .05, .11), (s * .13, -.27, .7), '#fff6d8', seg=14, em=.9); m.tube([(s * .33, -.05, .62), (s * .5, -.18, .5), (s * .46, -.34, .42)], [.08, .06, .02], '#2a1a66', seg=8)
    for i in range(9): a = i * 2.4; m.sph(.018, (.4 * math.cos(a), .33 * math.sin(a) - .02, .25 + .06 * i), '#c8d8ff', seg=6, em=.9)
    m.build(ao=0)

def machines(empty, eye, cone):
    # soffione: fiore-cannone, la bocca guarda in su (+Z)
    r = empty('soffione'); m = Model('soffione_body', (0, 0, 0), r)
    m.lathe([(.02, -.62), (.3, -.58), (.44, -.36), (.42, -.1), (.34, .12), (.4, .36), (.6, .56), (.63, .6), (.52, .57), (.3, .3), (.02, .2)], (0, 0, 0), '#e0457a', col2='#ff9a5a', seg=32)
    m.torus(.6, .065, (0, 0, .58), GOLD, em=.3, seg=32); m.torus(.36, .05, (0, 0, .1), GOLD, em=.15, seg=26)
    for i in range(9): a = i / 9 * TAU; m.sph((.3, .13, .05), (.8 * math.cos(a), .8 * math.sin(a), .5), '#fff0f6', col2='#ffc0dc', seg=12, rot=(0, -.35, a), em=.12)
    for s in (-1, 1): eye(m, s * .15, -.4, -.2, .062, 1.2)
    m.build(ao=.45, dist=.4)
    # piattaforme del tic e del tac, larghe 1
    for n, c1, c2, c3 in (('tic', '#2a62e0', '#7ac8ff', '#e8fbff'), ('tac', '#e0601a', '#ffc04a', '#fff6d0')):
        m = Model(n); m.box((1, .62, .2), (0, 0, -.1), c1, col2=c2, bev=.06, seg=3, em=.2); m.box((.86, .5, .03), (0, 0, .0), c3, bev=.01, em=.45)
        m.build(ao=.2, dist=.2)
        g = Model(n + '_no')
        for y in (-.28, .28): g.box((1, .045, .035), (0, y, -.02), c2, bev=0, em=.5); g.box((1, .045, .035), (0, y, -.2), c2, bev=0, em=.5)
        for x in (-.485, .485): g.box((.03, .6, .035), (x, 0, -.02), c2, bev=0, em=.5)
        g.build(ao=0)
    # getto: bocca di pietra e fiamma (alta 1)
    m = Model('getto'); m.lathe([(.62, -.12), (.6, .06), (.46, .16), (.34, .17), (.3, .05), (.02, .02)], (0, 0, 0), '#4a3340', col2='#8a5a58', seg=18, bump=.05, bf=4)
    m.sph((.3, .3, .06), (0, 0, .07), '#ff7a1a', seg=16, em=.8); m.build(ao=.4, dist=.3)
    m = Model('getto_fuoco'); m.lathe([(.02, 0), (.34, .02), (.46, .2), (.42, .45), (.3, .7), (.14, .9), (.004, 1.0)], (0, 0, 0), '#ff3a10', col2='#ffd040', seg=20, em=.6, em2=.8); m.build(ao=0)
    m = Model('mozzo'); m.lathe([(.02, -.2), (.42, -.2), (.5, -.1), (.5, .1), (.42, .2), (.02, .2)], (0, 0, 0), '#a8602a', col2=GOLD, seg=24, rot=(math.pi / 2, 0, 0)); m.sph((.2, .12, .2), (0, -.22, 0), '#fff0a8', seg=14, em=.3); m.build(ao=.3, dist=.3)
    # bersagli dei boss
    m = Model('campana'); m.lathe([(.02, .5), (.14, .48), (.3, .3), (.36, .05), (.52, -.28), (.56, -.36), (.46, -.33), (.26, 0), (.02, .3)], (0, 0, 0), '#0a86e0', col2='#b8fbff', seg=30, em=.42); m.sph(.13, (0, 0, -.38), '#ffe08a', seg=12); m.torus(.12, .035, (0, 0, .58), GOLD, seg=16, rot=(math.pi / 2, 0, 0)); m.build(ao=.2, dist=.3)
    r = empty('lume'); m = Model('lume_body', (0, 0, 0), r)
    m.lathe([(.02, .62), (.1, .58), (.42, .34), (.44, .29), (.02, .3)], (0, 0, 0), '#5a4a9a', col2='#a890e0', seg=10); m.lathe([(.02, -.42), (.3, -.42), (.34, -.34), (.3, -.28), (.02, -.28)], (0, 0, 0), '#5a4a9a', col2='#a890e0', seg=10); m.torus(.1, .03, (0, 0, .7), GOLD, seg=14, rot=(math.pi / 2, 0, 0))
    for i in range(5): a = i / 5 * TAU + .3; m.tube([(.29 * math.cos(a), .29 * math.sin(a), -.3), (.37 * math.cos(a), .37 * math.sin(a), .31)], .022, GOLD, seg=5)
    m.build(ao=.3, dist=.3)
    m = Model('lume_fuoco', (0, 0, -.2), r); m.lathe([(.01, 0), (.15, .06), (.18, .17), (.1, .34), (.004, .48)], (0, 0, -.24), '#ff7a1a', col2='#fff4b0', seg=14, em=.85); m.build(ao=0)
    # lancetta gigante: dal perno lungo +X, 13.5 unità
    m = Model('lancetta'); m.poly([(-1.1, -.16), (-1.1, .16), (.9, .2), (9.6, .2), (9.9, .62), (13.5, 0), (9.9, -.62), (9.6, -.2), (.9, -.2)], .26, (0, 0, 0), '#ff8a1a', col2='#fff0a0', bev=.04, em=.5); m.torus(1.25, .1, (6.4, 0, 0), '#ffd84a', seg=30, em=.5, rot=(math.pi / 2, 0, 0), scale=(.5, .5, 1)); m.lathe([(.02, -.3), (.6, -.3), (.6, .3), (.02, .3)], (0, 0, 0), GOLD, seg=26, rot=(math.pi / 2, 0, 0), em=.2); m.build(ao=0)

def props(puffs, cone):
    # --- dolci
    for n, c1, c2, h in (('lecca_a', '#ff4a80', '#fff0f4', 2.5), ('lecca_b', '#35b8d8', '#fffbe0', 1.8)):
        m = Model(n); m.tube([(0, 0, -.2), (0, 0, h)], .075, '#fff4e4', seg=10); K, N = 11, 44; v, f = [], []
        def swirl(p, h=h, c1=c1): d = math.hypot(p[0], p[2] - h - .7); a = math.atan2(p[2] - h - .7, p[0]); return (c1, -math.sin(a * 2 + d * 8.5) * .28)
        m.sph((.95, .27, .95), (0, 0, h + .7), WHITE, col2=c2, seg=64, pat=swirl); m.torus(.93, .10, (0, 0, h + .7), c1, seg=48, s2=10, rot=(math.pi / 2, 0, 0))
        for s in (-1, 1): m.sph((.24, .07, .14), (s * .2, -.1, h - .32), c1, col2=c2, seg=12, rot=(0, s * .5, 0))
        m.build(ao=.3, dist=.8, ground=True)
    m = Model('bastoncino')
    m.tube([(0, 0, -.2), (0, 0, 1.0), (0, 0, 2.2), (.12, 0, 2.75), (.5, 0, 3.0), (.88, 0, 2.75), (.98, 0, 2.35)], .2, WHITE, seg=20, smooth=9, pat=lambda p: ('#f0304a', (.1 - math.sin((p[2] if p[0] < .3 else 5.6 - p[2]) * 6.5 + math.atan2(p[1], p[0] - (0 if p[0] < .3 else .5)))) * .2)); m.build(ao=.3, dist=.6, ground=True)
    m = Model('pasticcino')
    m.lathe([(.02, 0), (.55, 0), (.78, .75), (.02, .75)], (0, 0, 0), '#b86a34', col2='#eab070', seg=108, bend=lambda v: (v.x * (1 + .035 * math.sin(math.atan2(v.y, v.x) * 18)), v.y * (1 + .035 * math.sin(math.atan2(v.y, v.x) * 18)), v.z))
    for i, (q, z) in enumerate(((.62, .9), (.46, 1.2), (.27, 1.46))): m.torus(q, .24 - i * .03, (0, 0, z), '#ff8ab8', col2='#fff0f6', seg=36, s2=10, bump=.04, bf=3)
    m.ico((.3, .3, .3), (0, 0, 1.66), '#ffc8dc', col2=WHITE, sub=2); m.sph(.18, (0, 0, 2.0), '#ff2f4f', seg=16, em=.15)
    for i in range(16): a, z = i * 2.4, .95 + .035 * i; q = .85 - .035 * i; m.sph((.035, .035, .09), (q * math.cos(a), q * math.sin(a), z + .06), ('#7af0ff', '#ffe45a', '#a07aff')[i % 3], seg=6, rot=(i, i * 2, 0), em=.2)
    m.build(ao=.5, dist=.6, ground=True)
    m = Model('gelato'); m.lathe([(.03, -.1), (.12, .1), (.245, .5), (.37, .85), (.495, 1.18), (.62, 1.5), (.66, 1.56), (.02, 1.56)], (0, 0, 0), '#c8803a', col2='#f4c07a', seg=64, pat=lambda p: ('#a8602a', (min(abs(math.sin(math.atan2(p[1], p[0]) * 5 + p[2] * 6)), abs(math.sin(math.atan2(p[1], p[0]) * 5 - p[2] * 6))) - .2) * .3))
    m.lobi([(-.3, 0, 1.85, .5), (.32, .05, 1.85, .5), (0, -.12, 2.05, .48)], '#5ccf9e', '#e4fff2', vox=.06, lisci=3, tris=1000); m.sph(.5, (0, 0, 2.5), '#ff86b4', col2='#ffe8f2', seg=26); m.tube([(.2, 0, 2.6), (.55, 0, 3.4)], .08, '#8a4a24', seg=8); m.build(ao=.5, dist=.7, ground=True)
    m = Model('cioccolato')
    for x, y, z, s, a in ((0, 0, .22, .62, .1), (.5, -.1, .16, .44, .5), (-.45, .1, .18, .48, -.4), (.1, 0, .55, .42, .3)): m.box((s, s * .9, s * .7), (x, y, z), '#5a2614', col2='#a85a30', bev=.07, seg=2, rot=(.05, .08, a))
    m.build(ao=.5, dist=.4, ground=True)
    for n, c1, c2 in (('gelatina_a', '#ff5a8a', '#ffc0d0'), ('gelatina_b', '#5ac86a', '#e0ffb0'), ('gelatina_c', '#ffa62e', '#fff0a0')): m = Model(n); m.lathe([(.02, 0), (.2, 0), (.22, .05), (.17, .22), (.09, .31), (.01, .33)], (0, 0, 0), c1, col2=c2, seg=14, em=.12); m.build(ao=.3, dist=.2, ground=True)
    # --- mare
    for n, c1, c2, seed in (('corallo_a', '#e0355a', '#ffa08a', 3), ('corallo_b', '#8a4ae0', '#f0a8ff', 7)):
        m = Model(n); rs = random.Random(seed)
        def ramo(p, d, l, r, k):
            q = p + d * l; m.tube([p, p.lerp(q, .5) + Vector((rs.uniform(-.06, .06), 0, 0)), q], [r, r * .85, r * .72], c1, col2=c2, seg=8)
            if k == 0: return m.sph(r * .95, q, c2, seg=8, em=.25)
            for s in (-1, 1): ramo(q, (d + Vector((s * rs.uniform(.45, .8), rs.uniform(-.35, .35), rs.uniform(0, .2)))).normalized(), l * .74, r * .72, k - 1)
        ramo(Vector((0, 0, -.1)), Vector((0, 0, 1)), .85, .17, 3); m.build(ao=.5, dist=.6, ground=True)
    m = Model('palma'); m.tube([(0, 0, -.2), (.12, 0, 1.0), (.42, 0, 2.0), (.95, 0, 2.9)], [.22, .16, .13, .11], '#9a6238', col2='#e0ac6c', seg=10, smooth=6, bump=.02, bf=7)
    for i in range(8): a = i / 8 * TAU + .2; c, q = math.cos(a), math.sin(a); m.tube([(.95, 0, 2.9), (.95 + c * .6, q * .6, 3.25), (.95 + c * 1.2, q * 1.2, 3.0), (.95 + c * 1.55, q * 1.55, 2.4)], [.06, .2, .19, .01], '#1f8a4a', col2='#a8f06a', seg=6)
    for i in range(3): a = i * 2.1; m.sph(.14, (.95 + .17 * math.cos(a), .17 * math.sin(a), 2.78), '#7a4424', seg=10)
    m.build(ao=.5, dist=.8, ground=True)
    m = Model('spugna')
    for x, y, h, r_ in ((0, 0, 1.3, .3), (.5, -.1, .85, .24), (-.45, .1, 1.0, .26), (.15, -.35, .6, .2)): m.lathe([(r_ * .7, -.1), (r_, h * .3), (r_ * 1.05, h * .8), (r_ * 1.15, h), (r_ * .8, h * .98), (r_ * .6, h * .7), (.01, h * .6)], (x, y, 0), '#e08a1a', col2='#ffe07a', seg=16, bump=.04, bf=4)
    m.build(ao=.7, dist=.6, ground=True)
    m = Model('alga')
    for i in range(6): a = i * 2.4; x, y = .22 * math.cos(a), .22 * math.sin(a); h = 1.7 + .9 * ((i * .618) % 1); m.tube([(x, y, -.1), (x + .16, y, h * .3), (x - .1, y, h * .62), (x + .14, y, h)], [.07, .12, .1, .01], '#157a5a', col2='#8af08a', seg=6, scale=(1, .5, 1))
    m.build(ao=.3, dist=.5, ground=True)
    m = Model('conchiglia'); v, f = [], []; N, K = 40, 9
    for s, tilt in ((1, -.05), (-1, .75)):
        m.lathe([(.01, .0), (.3, .05), (.55, .16), (.68, .3), (.66, .32), (.4, .16), (.01, .1)], (0, .1 if s < 0 else 0, .3), '#ff9aa8', col2='#fff4e8', seg=96, scale=(1, .9, s * .9), rot=(tilt, 0, 0), bend=lambda v: (v.x, v.y, v.z + .025 * math.sin(math.atan2(v.y, v.x) * 14) * min(1, 2 * math.hypot(v.x, v.y))))
    m.sph(.2, (0, -.18, .42), '#fff8ff', seg=18, em=.55); m.build(ao=.5, dist=.4, ground=True)
    m = Model('stellamare'); pts = [((.34 if i % 2 == 0 else .15) * math.sin(i / 10 * TAU), (.34 if i % 2 == 0 else .15) * math.cos(i / 10 * TAU)) for i in range(10)]; m.poly(pts, .1, (0, 0, .06), '#ff7a3a', col2='#ffc06a', bev=.04, rot=(-1.45, 0, .4)); m.build(ao=.3, dist=.2, ground=True)
    # --- orologi
    m = Model('pendola'); m.box((1.1, .7, 3.0), (0, 0, 1.5), '#6a2f3a', col2='#b0604a', bev=.08); m.box((1.35, .85, .3), (0, 0, .15), '#8a4438', bev=.07); m.box((1.35, .85, .2), (0, 0, 2.0), '#8a4438', bev=.06); m.poly([(-.75, 0), (.75, 0), (.45, .55), (0, .8), (-.45, .55)], .85, (0, 0, 2.95), '#8a4438', col2='#d08a5a', bev=.07)
    m.lathe([(.01, 0), (.44, 0), (.44, .05), (.01, .06)], (0, -.36, 2.5), '#fff4d8', seg=30, rot=(math.pi / 2, 0, 0), em=.35); m.torus(.45, .05, (0, -.38, 2.5), GOLD, seg=30, rot=(math.pi / 2, 0, 0))
    for i in range(12): a = i / 12 * TAU; m.box((.04, .03, .09), (.35 * math.sin(a), -.43, 2.5 + .35 * math.cos(a)), DARK, bev=0, rot=(0, a, 0))
    m.tube([(0, -.45, 2.5), (.02, -.45, 2.78)], .022, DARK, seg=5); m.tube([(0, -.45, 2.5), (.2, -.45, 2.4)], .026, DARK, seg=5); m.box((.7, .06, 1.35), (0, -.34, 1.1), '#ffd98a', bev=.03, em=.45); m.tube([(0, -.42, 1.75), (.12, -.42, .95)], .025, GOLD, seg=6); m.sph((.16, .06, .16), (.13, -.42, .85), GOLD, seg=14, em=.2); m.build(ao=.6, dist=.6, ground=True)
    m = Model('clessidra')
    for z in (.08, 1.72): m.lathe([(.02, -.08), (.58, -.08), (.62, 0), (.58, .08), (.02, .08)], (0, 0, z), '#a8602a', col2=GOLD, seg=24)
    m.lathe([(.46, .16), (.5, .34), (.36, .68), (.07, .9), (.36, 1.12), (.5, 1.46), (.46, 1.64)], (0, 0, 0), '#a8e0ff', col2='#e8f8ff', seg=24, em=.12); m.lathe([(.02, .17), (.44, .17), (.4, .34), (.1, .6), (.01, .64)], (0, 0, 0), '#ffb83a', seg=20, em=.3, scale=(1.13, 1.13, 1))
    for i in range(3): a = i / 3 * TAU + .5; m.tube([(.53 * math.cos(a), .53 * math.sin(a), .1), (.53 * math.cos(a), .53 * math.sin(a), 1.7)], .045, GOLD, seg=8)
    m.build(ao=.5, dist=.5, ground=True)
    m = Model('mollone'); T = 90; m.tube([(.36 * math.cos(i / 15 * TAU), .36 * math.sin(i / 15 * TAU), .05 + 1.5 * i / T) for i in range(T)], .06, '#7a86a8', col2='#e0ecff', seg=6, smooth=0); m.lathe([(.02, 0), (.46, 0), (.44, .09), (.02, .1)], (0, 0, 1.52), GOLD, seg=20); m.build(ao=.4, dist=.3, ground=True)
    m = Model('bullone'); m.lathe([(.02, 0), (.2, 0), (.2, .13), (.02, .16)], (0, 0, 0), '#a87a3a', col2='#ffe08a', seg=6); m.build(ao=.3, dist=.2, sharp=.4, ground=True)
    m = Model('quadrante')  # gran quadrante di sfondo, raggio 1
    m.lathe([(.01, 0), (.93, 0), (.93, .06), (.01, .07)], (0, 0, 0), '#ffe8b8', col2='#fff8e0', seg=56, rot=(math.pi / 2, 0, 0), em=.22); m.torus(.97, .07, (0, -.03, 0), '#a8602a', col2=GOLD, seg=56, rot=(math.pi / 2, 0, 0))
    for i in range(12): a = i / 12 * TAU; m.box((.05 if i % 3 else .09, .05, .16 if i % 3 else .22), (.76 * math.sin(a), -.08, .76 * math.cos(a)), '#5a2a5a', bev=0, rot=(0, a, 0))
    m.build(ao=.2, dist=.2)
    # --- ghiaccio
    m = Model('pino_neve'); m.tube([(0, 0, -.2), (0, 0, 1.2)], [.24, .16], '#6a4a5a')
    for i in range(4): q = .95 - i * .19; m.lathe([(.05, -.05), (q, 0), (q * .95, .1), (q * .47, .55), (.03, 1.1)], (0, 0, .9 + i * .72), '#22708f', col2='#7ad0dc', seg=24, bump=.06, bf=2.); m.lathe([(q * .93, .13), (q * .84, .27), (q * .4, .66), (.02, 1.18)], (0, 0, .9 + i * .72), '#e4f4ff', col2=WHITE, seg=24, bump=.05, bf=2.)
    m.build(dist=1.2, ground=True, sharp=1., shade='#5a7ae0')
    m = Model('ghiaccio')
    for x, y, r_, h, t in ((0, 0, .26, 1.9, .05), (.38, -.08, .18, 1.2, .35), (-.36, .05, .2, 1.4, -.3), (.1, -.3, .13, .8, .1), (-.15, -.25, .11, .6, -.2)): m.lathe([(r_ * .8, -.15), (r_, h * .2), (r_ * .8, h * .78), (.01, h)], (x, y, 0), '#5ac8f0', col2='#f4ffff', seg=6, rot=(0, t, 0), em=.12, em2=.35)
    m.build(ao=.35, dist=.5, sharp=.2, ground=True)
    m = Model('pupazzo'); m.sph((.55, .5, .5), (0, 0, .42), '#dcecff', col2=WHITE, seg=26); m.sph(.36, (0, 0, 1.08), '#e8f4ff', col2=WHITE, seg=24); m.bm(cone(.06, 0, .3, 10), loc=(0, -.33, 1.08), rot=(math.pi / 2, 0, 0), col='#ff7a1a')
    for s in (-1, 1): m.sph(.04, (s * .12, -.32, 1.2), DARK, seg=8); m.tube([(s * .45, 0, .6), (s * .8, -.05, .9), (s * .98, -.05, .86)], .03, '#6a3a2a', seg=5)
    for z in (.3, .5, .68): m.sph(.04, (0, -.5 + (z - .42) ** 2 * .9, z), DARK, seg=8)
    m.torus(.3, .075, (0, 0, .85), '#ff3f6e', seg=24); m.tube([(.2, -.25, .82), (.3, -.42, .62), (.28, -.46, .42)], .07, '#ff3f6e', seg=8); m.lathe([(.02, 0), (.42, 0), (.42, .05), (.26, .06), (.24, .4), (.02, .42)], (0, 0, 1.36), '#3a2a6a', seg=22); m.torus(.25, .035, (0, 0, 1.46), GOLD, seg=22); m.build(ao=.5, dist=.5, ground=True, shade='#5a7ae0')
    m = Model('cumulo'); m.blob([(0, 0, .1, .42), (.4, .05, .06, .3), (-.42, 0, .06, .32)], '#cfe4ff', col2='#ffffff', vox=.06, lisci=5, tris=500); m.build(ao=.4, dist=.5, ground=True, shade='#5a7ae0')
    # --- fucina
    m = Model('basalto'); rs = random.Random(5)
    for i, (x, y) in enumerate(((0, 0), (.42, .1), (-.42, .12), (.2, -.36), (-.22, -.36), (.62, -.28), (-.62, -.3))): h = [2.4, 1.6, 1.9, 1.1, 1.4, .6, .8][i]; m.lathe([(.25, -.2), (.25, h - .05), (.21, h), (.01, h)], (x, y, 0), '#33222e', col2='#7a5560', seg=6, fn=lambda p, c: (*lin('#ff6a1a'), .3) if nz(p, 2.3, 4) > .42 else None)
    m.build(ao=.6, dist=.6, sharp=.4, ground=True)
    m = Model('crogiolo'); m.lathe([(.3, .15), (.62, .3), (.72, .7), (.64, 1.02), (.7, 1.1), (.58, 1.1), (.5, .92), (.01, .9)], (0, 0, 0), '#3a2a3a', col2='#7a5a62', seg=28); m.lathe([(.01, .98), (.55, .98)], (0, 0, 0), '#ffb02a', seg=26, em=.8)
    for i in range(3): a = i / 3 * TAU + .4; m.tube([(.4 * math.cos(a), .4 * math.sin(a), .3), (.62 * math.cos(a), .62 * math.sin(a), -.05)], .08, '#33222e', seg=6)
    m.tube([(.6, -.2, 1.05), (.76, -.32, .8), (.75, -.32, .45)], [.09, .08, .05], '#ff8a1a', seg=8, em=.75); m.build(ao=.5, dist=.5, ground=True)
    m = Model('incudine'); m.box((.62, .5, .3), (0, 0, .15), '#4a3a4a', bev=.06); m.box((.34, .32, .4), (0, 0, .45), '#4a3a4a', bev=.05); m.box((1.1, .46, .3), (.05, 0, .76), '#5a4a5c', col2='#a08a9a', bev=.05); m.bm(cone(.2, .03, .5, 14), loc=(.55, 0, .78), rot=(0, math.pi / 2, 0), col='#8a7486'); star = [((.24 if i % 2 == 0 else .11) * math.sin(i / 10 * TAU), (.24 if i % 2 == 0 else .11) * math.cos(i / 10 * TAU)) for i in range(10)]; m.poly(star, .12, (-.1, 0, 1.14), '#ffd84a', col2='#fff8d0', bev=.03, em=.7); m.build(ao=.5, dist=.4, ground=True)
    m = Model('brace'); [m.ico((q, q, q * .8), (x, y, .06), '#2a1a24', col2='#5a3a40', sub=1, bump=q * .4, bf=6, fn=lambda p, c: (*lin('#ff7a1a'), .2) if nz(p, 5, 2) > .2 else None) for x, y, q in ((0, 0, .15), (.2, .05, .1), (-.17, -.03, .11))]; m.build(ao=.3, dist=.2, ground=True)
    # --- notte
    m = Model('albero_notte'); rs = random.Random(11); leaf = []
    def arm(p, d, l, r_, k):
        q = p + d * l; mid = p.lerp(q, .5) + Vector((rs.uniform(-.12, .12), rs.uniform(-.1, .1), .05)); m.tube([p, mid, q], [r_, r_ * .85, r_ * .65], '#241a4e', col2='#6a52b8', seg=8)
        if k == 0: return leaf.append(q)
        for s in (-1, 1): arm(q, (d + Vector((s * rs.uniform(.5, .95), rs.uniform(-.4, .4), rs.uniform(-.05, .25)))).normalized(), l * .72, r_ * .62, k - 1)
    arm(Vector((0, 0, -.2)), Vector((.05, 0, 1)).normalized(), 1.5, .26, 3)
    for i, p in enumerate(leaf): m.sph(.09, p + Vector((0, 0, -.12)), ('#ffd070', '#a8c0ff')[i % 2], seg=8, em=.85)
    m.build(ao=.4, dist=.8, ground=True)
    m = Model('lampione'); m.lathe([(.26, 0), (.28, .1), (.12, .25), (.07, .5), (.06, 2.4), (.1, 2.5)], (0, 0, 0), '#2a2258', col2='#5a4aa0', seg=14); m.lathe([(.12, 2.5), (.26, 2.62), (.32, 3.05), (.02, 3.06)], (0, 0, 0), '#ffe08a', seg=8, em=.75); m.lathe([(.4, 3.02), (.36, 3.1), (.08, 3.36), (.01, 3.5)], (0, 0, 0), '#2a2258', col2='#5a4aa0', seg=8); m.build(ao=.3, dist=.4, ground=True)
    # --- luna
    m = Model('cratere'); m.lathe([(.98, -.08), (.8, .14), (.62, .24), (.5, .2), (.36, .03), (.01, .01)], (0, 0, 0), '#8a86b8', col2='#e8e6ff', seg=32, bump=.05, bf=2); m.build(ao=.7, dist=.5, ground=True)
    m = Model('fiore_luna'); m.tube([(0, 0, -.05), (.1, 0, .5), (-.02, -.02, 1.1), (.16, -.05, 1.5)], [.05, .04, .035, .03], '#4a7ab0', col2='#8ae0d8', seg=7)
    for i in range(7): a = i / 7 * TAU; m.sph((.3, .12, .04), (.16 + .26 * math.cos(a), -.05 + .26 * math.sin(a), 1.6 + .02), '#a8b8ff', col2='#f4f0ff', seg=12, rot=(0, -.55, a), em=.35)
    m.sph(.12, (.16, -.05, 1.62), '#fff0a0', seg=12, em=.8); [m.sph((.24, .09, .04), (s * .2, 0, .42 + s * .1), '#6ab8c8', seg=10, rot=(0, -s * .5, 0)) for s in (-1, 1)]; m.build(ao=.2, dist=.3, ground=True)
    m = Model('razzo'); m.lathe([(.3, .4), (.42, .7), (.45, 1.3), (.34, 1.9), (.16, 2.3), (.01, 2.5)], (0, 0, 0), '#fff4e8', col2=WHITE, seg=30, pat=lambda p: ('#ff4a5a', min(1.85 - p[2], p[2] - .55))); m.torus(.17, .05, (0, -.4, 1.35), GOLD, seg=20, rot=(math.pi / 2, 0, 0)); m.sph((.16, .06, .16), (0, -.4, 1.35), '#7ae0ff', seg=14, em=.4)
    for i in range(3): a = i / 3 * TAU - math.pi / 2 + .5; m.poly([(0, .9), (.42, .35), (.46, 0), (0, .45)], .09, (.34 * math.cos(a), .34 * math.sin(a), 0), '#ff4a5a', col2='#ff9a7a', bev=.02, rot=(0, 0, a))
    m.build(ao=.5, dist=.5, ground=True)
    m = Model('erba_luna')
    for i in range(6): a = i * 2.4; q = .12 * ((i * .618) % 1 + .4); h = .3 + .2 * ((i * .37) % 1); m.tube([(q * math.cos(a), q * math.sin(a), -.03), (q * 2 * math.cos(a), q * 2 * math.sin(a), h)], [.022, .014], '#6a9ad0', seg=4); m.sph(.045, (q * 2 * math.cos(a), q * 2 * math.sin(a), h), '#c8f4ff', seg=6, em=.7)
    m.build(ao=.2, dist=.2, ground=True)
    m = Model('isle_c'); N, K = 40, 12; v, f = [], []
    for j in range(K):
        t = j / (K - 1); q = 3.2 * (1 - t) ** .75 + .1
        for i in range(N): an = i / N * TAU; p = (q * math.cos(an), q * .8 * math.sin(an), -t * 5); w = 1 + .45 * nz(p, .6, 21); v.append((p[0] * w, p[1] * w, p[2] + .5 * nz(p, .9, 21)))
    for j in range(K - 1):
        for i in range(N): x, y = j * N + i, j * N + (i + 1) % N; f.append((x, x + N, y + N, y))
    f.append(tuple(range(N))); m.raw(v, f, '#8a8a9a', col2='#d8d8e4', var=.4); m.lathe([(.01, .5), (1.6, .45), (2.8, .2), (3.25, -.1), (3.2, -.45), (2.8, -.5)], (0, 0, 0), '#e0e0ea', col2=WHITE, seg=48, scale=(1, .8, 1), bump=.35, bf=.8, var=.2); m.build(dist=2)

def sveglia(empty):
    r = empty('sveglia'); m = Model('sveglia_body', (0, 0, 0), r); C = 4.6
    m.lathe([(.01, -1.5), (3.2, -1.5), (3.9, -1.1), (4.15, 0), (4.0, 1.0), (3.7, 1.35), (.01, 1.35)], (0, 0, C), '#b01f3f', col2='#ff5a5a', seg=72, rot=(math.pi / 2, 0, 0))
    m.torus(3.72, .34, (0, -1.4, C), '#c8781a', col2='#ffe08a', seg=72, s2=12, rot=(math.pi / 2, 0, 0), em=.05)
    m.lathe([(.01, 0), (3.5, 0), (3.5, .1), (.01, .16)], (0, -1.38, C), '#ffe6b4', col2='#fffaf0', seg=64, rot=(math.pi / 2, 0, 0), em=.08)
    for i in range(12): a = i / 12 * TAU; m.box((.16 if i % 3 else .3, .12, .42 if i % 3 else .62), (2.95 * math.sin(a), -1.56, C + 2.95 * math.cos(a)), '#5a2350', bev=.03, rot=(0, a, 0))
    for s in (-1, 1):
        m.tube([(s * 2.1, 0, 1.7), (s * 2.7, -.1, .8), (s * 2.9, -.3, .3)], [.42, .34, .3], '#c8781a', col2=GOLD, seg=12); m.sph((.75, .95, .42), (s * 3.0, -.45, .3), '#7a1f3a', col2='#c23a4a', seg=22)
        m.sph((.72, .3, .82), (s * 1.18, -1.55, C + .85), WHITE, seg=28); m.sph((.46, .16, .26), (s * 2.0, -1.55, C - .55), '#ff9a9a', seg=16)
    m.tube([(0, 0, C + 4.0), (0, 0, C + 4.7)], .22, GOLD, seg=10); m.sph((.34, .3, .26), (0, -1.75, C + .1), '#ff7a5a', col2='#ffb08a', seg=16); m.build(ao=.55, dist=1.6)
    for s, n in ((-1, 'L'), (1, 'R')):
        b = Model('sveglia_bell' + n, (s * 1.9, 0, C + 3.7), r); b.lathe([(.01, 1.25), (.6, 1.18), (1.15, .8), (1.45, .2), (1.5, 0), (1.3, .02), (.01, .5)], (s * 1.9, 0, C + 3.75), '#e08a1a', col2='#fff0a0', seg=36, rot=(0, s * .42, 0), em=.06); b.sph(.22, (s * 2.42, 0, C + 4.95), '#c2501a', seg=12); b.build(ao=.3, dist=.8)
        p = Model('sveglia_pupil' + n, (s * 1.12, -1.8, C + .8), r); p.sph((.3, .14, .36), (s * 1.12, -1.82, C + .8), '#a8321a', col2='#ff8a2a', seg=18, em=.2); p.sph((.15, .1, .2), (s * 1.12, -1.92, C + .8), '#1a0818', seg=12); p.sph(.08, (s * 1.12 - .1, -2.0, C + .95), WHITE, seg=8, em=.5); p.build(ao=0)
        l = Model('sveglia_lid' + n, (s * 1.18, -1.5, C + .85), r); q = bmesh.new(); bmesh.ops.create_uvsphere(q, u_segments=26, v_segments=16, radius=1); bmesh.ops.bisect_plane(q, geom=q.verts[:] + q.edges[:] + q.faces[:], plane_co=(0, 0, 0), plane_no=(0, 0, 1), clear_inner=True); l.bm(q, loc=(s * 1.18, -1.5, C + .85), scale=(.8, .5, .92), col='#c8781a', col2='#ffd070'); l.build(ao=0)
    h = Model('sveglia_hammer', (0, 0, C + 4.6), r); h.tube([(0, 0, C + 4.6), (0, 0, C + 5.5)], .11, '#8a4a2a', seg=8); h.box((.95, .5, .5), (0, 0, C + 5.55), '#7a86a8', col2='#e0ecff', bev=.14, seg=3); h.build(ao=.2, dist=.3)
    o = Model('sveglia_mouth', (0, -1.6, C - 1.1), r); o.sph((.75, .2, .5), (0, -1.6, C - 1.1), '#3a0f28', col2='#6a1f3c', seg=26); o.sph((.45, .16, .2), (0, -1.72, C - 1.32), '#ff6a7a', seg=14); o.build(ao=0)
    k = Model('sveglia_key', (0, 1.6, C), r); k.torus(.6, .16, (0, 2.4, C + .6), GOLD, seg=20, rot=(math.pi / 2, 0, 0)); k.torus(.6, .16, (0, 2.4, C - .6), GOLD, seg=20, rot=(math.pi / 2, 0, 0)); k.tube([(0, 1.3, C), (0, 2.4, C)], .18, GOLD, seg=8); k.build(ao=0)

def mezzanotte(empty, cone):
    r = empty('notte'); m = Model('notte_body', (0, 0, 0), r); rs = random.Random(4)
    N = 72; prof = [(6.4, -1.0), (5.2, .6), (4.0, 2.2), (2.9, 3.8), (2.2, 5.0), (1.85, 5.8), (1.5, 6.4), (.8, 6.85), (.02, 6.95)]; v, f = [], []
    P = []; 
    for a, b in zip(prof, prof[1:]): P += [(a[0] + (b[0] - a[0]) * t / 3, a[1] + (b[1] - a[1]) * t / 3) for t in range(3)]
    P.append(prof[-1])
    for q, z in P:
        k = max(0, 1 - (z + 1) / 6.5)
        for i in range(N): a = i / N * TAU; w = q * (1 + .11 * k * math.sin(a * 9 + z * .5) + .05 * k * math.sin(a * 17)); v.append((w * math.cos(a), w * .72 * math.sin(a), z))
    for j in range(len(P) - 1):
        for i in range(N): a, b = j * N + i, j * N + (i + 1) % N; f.append((a, b, b + N, a + N))
    def cloak(p, c): t = min(1, max(0, (p[2] + 1) / 7.5)); return (*(lin('#5a4ae0') * (1 - t) ** 1.6 + lin('#15103c') * (1 - (1 - t) ** 1.6)), 1 - .25 * (1 - t) ** 2)
    m.raw(v, f, WHITE, fn=cloak)
    for i in range(120):
        j = rs.randrange(4, len(P) - 4); a = rs.uniform(math.pi, TAU); q, z = P[j]; k = max(0, 1 - (z + 1) / 6.5); w = q * (1 + .11 * k * math.sin(a * 9 + z * .5) + .05 * k * math.sin(a * 17)) * 1.005; s = rs.choice((.03, .04, .05, .09)); m.sph((s, s * .5, s), (w * math.cos(a), w * .72 * math.sin(a), z), '#fff0c0' if i % 3 else '#a8d8ff', seg=6, em=.95)
    m.torus(1.55, .2, (0, 0, 6.2), '#ffd98a', col2='#fff6d8', seg=36, em=.2, scale=(1, .75, 1)); m.poly([(.34 * math.sin(a / 10 * TAU) * (1 if a % 2 == 0 else .45), .34 * math.cos(a / 10 * TAU) * (1 if a % 2 == 0 else .45)) for a in range(10)], .16, (0, -1.25, 6.05), '#8af0ff', col2=WHITE, bev=.03, em=.7); m.build(ao=.5, dist=1.6)
    h = Model('notte_head', (0, 0, 7.2), r); Z = 8.55; h.lathe([(.7, 6.6), (.5, 7.0), (.5, 7.6)], (0, 0, 0), '#b8bcff', col2='#e8e8ff', seg=20)
    def viso(p, c):
        d = min(math.dist(p, (s * .85, -1.25, Z - .45)) for s in (-1, 1)); return (*(c[:3] * .75 + lin('#b08aff') * .25), c[3]) if d < .4 else None
    h.sph((1.55, 1.4, 1.62), (0, 0, Z), '#c8ccff', col2='#fbfaff', seg=56, em=.1, fn=viso)
    # capelli: notte liquida che scende ai lati e si alza dietro
    h.sph((1.78, 1.5, 1.82), (0, .42, Z + .22), '#241a66', col2='#0e0a30', seg=40)
    for s in (-1, 1):
        for i in range(5): x = 1.25 + i * .16; h.tube([(s * .15, -.7 + i * .25, Z + 1.75), (s * 1.3, -.75 + i * .25, Z + 1.0), (s * (x + .35), -.5 + i * .22, Z - .5), (s * (x + .75), -.35 + i * .2, Z - 2.4), (s * (x + 1.3 + i * .1), -.3 + i * .2, Z - 3.6 - i * .3)], [.3, .42, .4, .3, .03], '#4a3ac0', col2='#140e3e', seg=9, em=.12, em2=0)
    h.tube([(-.32, -1.36, Z - .78), (0, -1.42, Z - .86), (.32, -1.36, Z - .78)], .045, '#5a3a9a', seg=6); h.sph((.1, .1, .09), (0, -1.47, Z - .38), '#dcdcff', seg=10)
    for i in range(5): a = -.7 + i * .35; h.sph(.1 if i != 2 else .17, (1.3 * math.sin(a), -1.18 + abs(a) * .35, Z + 1.05 + .3 * math.cos(a)), '#fff0b0', seg=10, em=.9)
    head = h.build(ao=.35, dist=.9)
    for s, n in ((-1, 'L'), (1, 'R')):
        e = Model('notte_eye' + n, (s * .6, -1.18, Z + .02), head); e.sph((.44, .22, .56), (s * .6, -1.18, Z + .04), '#120a34', seg=22); e.sph((.31, .16, .42), (s * .59, -1.29, Z), '#5a6aff', col2='#b0f0ff', seg=18, em=.55); e.sph((.14, .1, .21), (s * .59, -1.41, Z + .02), '#0a0524', seg=12); e.sph(.1, (s * .59 - .12, -1.45, Z + .22), WHITE, seg=8, em=.8)
        for q in range(3): e.tube([(s * (.8 + q * .06), -1.2 + q * .03, Z + .28 - q * .1), (s * (1.05 + q * .06), -1.14 + q * .05, Z + .42 - q * .14)], [.035, .006], '#120a34', seg=5)
        e.build(ao=0)
        l = Model('notte_lid' + n, (s * .6, -1.18, Z + .02), head); l.sph((.5, .26, .6), (s * .6, -1.2, Z + .04), '#b4b4f4', col2='#e4e2ff', seg=22); l.tube([(s * .26, -1.36, Z - .02), (s * .6, -1.44, Z - .2), (s * .96, -1.32, Z - .02)], .04, '#2a1a66', seg=6); l.build(ao=0)
        g = Model('notte_hand' + n, (s * 7, -3, 0), r); H = Vector((s * 7, -3, 0)); g.tube([H + Vector((s * .6, 1.6, 3.6)), H + Vector((s * .45, .7, 2.4)), H + Vector((s * .1, .1, 1.3))], [.95, .62, .36], '#1a1248', col2='#4a3ac8', seg=16); g.torus(.42, .1, H + Vector((s * .16, .2, 1.5)), GOLD, seg=20, em=.2)
        g.sph((.55, .32, .6), H + Vector((0, 0, .85)), '#dcdcff', col2=WHITE, seg=20, em=.06)
        for i in range(4): x = (-.36 + i * .24); g.tube([H + Vector((x, -.05, .5)), H + Vector((x * 1.35, -.22, 0)), H + Vector((x * 1.5, -.12, -.5 + abs(i - 1.5) * .12))], [.15, .13, .03], '#dcdcff', col2=WHITE, seg=9, em=.06)
        g.tube([H + Vector((-s * .45, -.05, .9)), H + Vector((-s * .82, -.25, .55)), H + Vector((-s * .85, -.3, .1))], [.17, .14, .04], '#dcdcff', seg=9, em=.06); g.build(ao=.3, dist=.6)
    c = Model('notte_halo', (0, 1.6, 8.9), r); c.torus(3.3, .09, (0, 1.6, 8.9), '#ffd98a', col2='#fff6d8', seg=72, s2=8, rot=(math.pi / 2, 0, 0), em=.6); c.torus(2.7, .04, (0, 1.6, 8.9), '#a8b8ff', seg=72, s2=6, rot=(math.pi / 2, 0, 0), em=.6)
    for i in range(12): a = i / 12 * TAU; c.bm(cone(.13, .01, .85 if i % 3 else 1.5, 6), loc=(3.35 * math.sin(a), 1.6, 8.9 + 3.35 * math.cos(a)), rot=(0, a, 0), col='#ffd98a', col2='#ffffff', em=.6)
    c.build(ao=0)

def maps(puffs):
    def isle(m, x, y, z, rx, a, b, c, d, seed):
        N, K = 36, 9; v, f = [], []
        for j in range(K):
            t = j / (K - 1); q = rx * (1 - t) ** .7 + .08
            for i in range(N): an = i / N * TAU; p = (q * math.cos(an), q * math.sin(an), -.5 - t * rx * 1.25); w = 1 + .4 * nz(p, .8, seed); v.append((x + p[0] * w, y + p[1] * w, z + p[2] + .3 * nz(p, 1.1, seed)))
        for j in range(K - 1):
            for i in range(N): u, w = j * N + i, j * N + (i + 1) % N; f.append((u, u + N, w + N, w))
        f.append(tuple(range(N))); m.raw(v, f, c, col2=d, var=.35)
        m.lathe([(.01, .42), (.5, .38), (.86, .2), (1.0, -.05), (1.03, -.35), (.94, -.75), (.7, -.8)], (x, y, z), a, col2=b, seg=48, scale=(rx, rx, 1), bump=.2, bf=.9, var=.3)
    m = Model('sogno_isole')
    isle(m, -9.5, -.6, 1.2, 2.9, '#ff9ac0', '#fff4f8', '#5a2614', '#c87a4a', 1); isle(m, -3.4, -.9, 3.2, 2.7, '#ffd88a', '#fff6d0', '#1f6a90', '#5ad0d8', 2); isle(m, 3.0, -.7, 2.2, 2.8, '#b87a4a', '#ffd890', '#4a2a5a', '#9a6a9a', 3); isle(m, 9.4, -.4, 4.2, 2.7, '#c23a4a', '#ff9a7a', '#4a1f3a', '#c8781a', 4)
    for (x0, y0, z0), (x1, y1, z1) in (((-9.5, -.6, 1.2), (-3.4, -.9, 3.2)), ((-3.4, -.9, 3.2), (3.0, -.7, 2.2)), ((3.0, -.7, 2.2), (9.4, -.4, 4.2))):
        for i in range(7): t = .30 + .4 * i / 6; m.sph((.2, .3, .09), (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t + .42 - .5 * math.sin((t - .3) / .4 * math.pi)), '#ffe8b0', col2='#fffbe8', seg=12, em=.35)
    m.build(dist=2)
    m = Model('luna_nera'); K = 46; pts, rad = [], []
    for i in range(K + 1): a = math.pi * (1.09 + .82 * i / K); pts.append((15.5 * math.cos(a), 0, 15.5 * math.sin(a) * .62 + 12.6)); rad.append(.12 + 3.1 * math.sin(math.pi * i / K) ** .7)
    def crat(p, c): return (*(c[:3] * (1 + .25 * nz(p, .5, 3) + .45 * max([0] + [1 - abs(math.dist(p, q[:3]) / q[3] - .95) * 4 for q in CR]))), c[3])
    def buche(p): return ('#3a3478', max(-1, min(math.dist(p, q[:3]) - q[3] * .74 for q in CR)))
    rs = random.Random(6); CR = []
    for i in range(26): t = rs.uniform(.12, .88); j = int(t * K); a = rs.uniform(-2.7, -.4); q = Vector(pts[j]); CR.append((q.x, -abs(rad[j] * math.cos(a * .5)), q.z + rad[j] * math.sin(a * .35), rs.uniform(.3, .95)))
    m.tube(pts, rad, '#4a4488', col2='#b8b0ee', seg=96, smooth=2, fn=crat, pat=buche)
    m.build(dist=2.5, ao=.4)
    m = Model('luna_isole')
    for x, y, z, a, b, c, d, s in ((-9.6, -.9, 8.0, '#bfe4ff', '#ffffff', '#3a6ab0', '#8ac8f0', 1), (-5.0, -1.4, 6.25, '#5a3340', '#a86a5a', '#241820', '#ff7a2a', 2), (0, -1.6, 5.75, '#3a3a90', '#8a8ae8', '#1a1850', '#4a48a8', 3), (5.0, -1.4, 6.25, '#a8a4d8', '#f0eeff', '#5a5690', '#a8a4d8', 4), (9.6, -.9, 8.0, '#241a5a', '#5a4ac8', '#0e0a30', '#3a2a90', 5)): isle(m, x, y, z, 1.75, a, b, c, d, s)
    m.build(dist=1.6)
