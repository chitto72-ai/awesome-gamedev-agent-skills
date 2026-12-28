"""Scolpisce il terreno di un livello dagli stessi rettangoli che usa la fisica.
uso: python terrain.py livelli.json indice uscita.glb"""
import sys, json, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

BRICK = ('castle', 'boss', 'clock', 'clockboss', 'void', 'echo')
ICING = ('candy', 'ice', 'castle', 'dawn')   # il bordo cola in gocce tonde

def ring(w, d, n, p=5.0):
    """Superellisse: quasi un rettangolo, con gli angoli morbidi."""
    out = []
    for i in range(n):
        a = (i + .5) / n * TAU; c, s = math.cos(a), math.sin(a)
        k = (abs(c / (w / 2)) ** p + abs(s / (d / 2)) ** p) ** (-1 / p)
        out.append((c * k, s * k))
    # ridistribuisci in modo uniforme sul perimetro
    P = np.array(out + out[:1]); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    t = np.linspace(0, L[-1], n, endpoint=False)
    return np.stack([np.interp(t, L, P[:, 0]), np.interp(t, L, P[:, 1])], 1)

def loft(rings):
    n = len(rings[0]); v = np.concatenate(rings); f = []
    for j in range(len(rings) - 1):
        for i in range(n):
            a, b = j * n + i, j * n + (i + 1) % n; f.append((a, a + n, b + n, b))
    f.append(tuple(range(n))); k = (len(rings) - 1) * n; f.append(tuple(range(k, k + n))[::-1])
    return v, f

def segna(m, kind, top=0):
    """_PAT per lo shader del terreno: tipo (0 roccia, .5 cappa, 1 assi) e profondità sotto il bordo."""
    v = m.v[-1]; m.p[-1] = np.stack([np.full(len(v), kind, float), np.clip((top - v[:, 2]) / 16, 0, 1), np.zeros(len(v)), np.full(len(v), .99)], 1)

def segna_assi(m, q): m.p[q] = np.tile([1., 0., 0., .99], (len(m.v[q]), 1))

def island(m, x, w, top, thick, deep, seed, theme, col=False, nuda=False):
    d = 3.4 if col else 6.2 if deep else min(5.0, 2.6 + w * .4); cy = d / 2 - 1.7; cx = x + w / 2
    n = max(48, int((w + d) * 6)); R = ring(w, d, n); per = np.arange(n) * 5 / 6
    H = thick - .25 if col else min(7 + w * .28, 13) if deep else 1.4 + w * .42
    steps = max(3, int(H / 1.2)) if col else 11 if deep else 10; rings = []
    for j in range(steps + 1):
        t = j / steps; z = -.25 - t * H
        sh = 1 - .02 - (max(0, t - (.32 if deep else .12)) ** 1.45) * (.8 if deep else .98)
        if col: sh = .98  # pilastro: pareti dritte, come nella fisica
        q = R * max(sh, .05)
        P = np.stack([q[:, 0] + cx, q[:, 1] + cy, np.full(n, top + z)], 1)
        ang = np.arctan2(R[:, 1], R[:, 0])
        for i in range(n):
            s = P[i]; a = nz(s, .55, seed) * .55 + nz(s, 1.5, seed) * .26
            a += .16 * math.floor((nz((s[0], s[1], s[2] * .35), 1.1, seed) + .5) * 4) / 4
            amp = min(1, t * 5) * (1 if t > .28 else .5)
            nrm = np.array([math.cos(ang[i]), math.sin(ang[i])])
            P[i, :2] += nrm * (a - (.3 if col else .12)) * amp * (.3 if col else 1)
            if not col: P[i, 2] += nz(s, .8, seed + 5) * 1.3 * t * (1 if j < steps else 1.4)
        rings.append(P)
    v, f = loft(rings)
    if nuda: v = v + np.array([0, 1.3, 0])
    m.raw(v, f, '#ffffff'); segna(m, 0, top)
    if nuda: return
    # cappa d'erba (o di nuvola) che cola oltre il bordo
    rs = np.random.default_rng(seed); ph = rs.random(3) * 9
    drip = .30 + .20 * np.abs(np.sin(per * .55 + ph[0])) + .22 * np.maximum(0, np.sin(per * .21 + ph[1])) + .08 * np.sin(per * 1.3)
    puffy = theme in ICING
    if puffy: drip = .34 + .26 * np.abs(np.sin(per * .30 + ph[0]))
    if theme == 'candy': drip = .34 + .62 * np.maximum(0, np.sin(per * .42 + ph[0])) ** 2 + .22 * np.maximum(0, np.sin(per * .23 + ph[1]))
    if theme in ('boss', 'clock', 'clockboss', 'void', 'echo'): drip = np.full(n, .42)
    if theme == 'forge': drip = .24 + .12 * np.abs(np.sin(per * .9 + ph[0]))
    if col and theme not in ('clock',): drip = drip * .8
    out = R / np.maximum(1e-6, np.linalg.norm(R, axis=1, keepdims=True))
    caps = []
    def cap(off, z, scale=1.0): caps.append(np.stack([R[:, 0] * scale + out[:, 0] * off + cx, R[:, 1] * scale + out[:, 1] * off + cy, np.broadcast_to(top + z, n).copy()], 1))
    b = .36 if puffy else .24; k = .16 if theme in BRICK else .24  # labbro tondo, goccia tonda
    for s, dz in ((.08, .0), (.4, .02), (.7, .02), (.9, .005)): cap(0, dz, s)
    cap(-.1, 0)
    for a in (.2, .45, .7, .95): cap(b * math.sin(a * math.pi / 2) - .1 * (1 - a), -k * (1 - math.cos(a * math.pi / 2)))
    cap(b * 1.06, -k - (drip - k) * .4); cap(b * 1.08, -k - (drip - k) * .72); cap(b * .92, -k - (drip - k) * .92); cap(b * .55, -drip * 1.02); cap(b * .1, -drip); cap(-.14, -drip * .8)
    v, f = loft(caps)
    m.raw(v, f, '#ffffff'); segna(m, .5, top)

GOLD = '#ffcf5a'
def plank(m, x, w, top, theme, seed):
    KIT = {'cave': ('#1f3a7a', '#4ab8c8', '#8affe8'), 'dawn': ('#e08a8a', '#fff0d8', '#ffd86a'), 'echo': ('#1a4a80', '#5ac8d0', '#c8fff0'), 'clock': ('#8a3a2a', '#d88a4a', GOLD), 'clockboss': ('#8a3a2a', '#d88a4a', GOLD), 'void': ('#33257a', '#7a68e0', GOLD), 'night': ('#33307e', '#7a86e0', '#ffe08a'), 'ice': ('#4aa0dc', '#d8f4ff', '#ffffff'), 'moon': ('#8078c0', '#e4e0ff', '#c8f4ff'), 'forge': ('#4a3038', '#b06a4a', '#ff8a2a')}
    if theme == 'candy':  # wafer farcito
        for z, c, h in ((-.09, '#e0a05a', .16), (-.24, '#fff0e0', .16), (-.39, '#c8803a', .16)): m.box((w + (.06 if h == .16 and z == -.24 else 0), 1.8, h), (x + w / 2, 0, top + z), c, bev=.05, seg=2)
    elif theme == 'sea':  # conchiglia piatta
        m.lathe([(.05, -.6), (.5, -.45), (.95, -.14), (1.0, -.05), (.93, 0), (.01, 0)], (x + w / 2, 0, top), '#ff8a9a', col2='#fff0e4', seg=130, scale=(w / 2 + .06, 1.15, 1), bend=lambda v: (v.x, v.y, v.z + .035 * math.sin(math.atan2(v.y, v.x) * 22) * min(1, math.hypot(v.x, v.y)) - .035))
    elif theme in KIT:
        a, b, c = KIT[theme]; m.box((w + .06, 1.85, .34), (x + w / 2, 0, top - .17), a, col2=b, bev=.08, seg=3)
        for y in (-.93, .93): m.box((w + .02, .06, .1), (x + w / 2, y, top - .17), c, bev=.02, em=.35)
        for sx in (.0, w): m.sph(.2, (x + sx, 0, top - .19), c, seg=12, em=.25)
    elif theme in ('castle', 'boss'):  # cuscino / tappeto volante
        m.box((w + .1, 1.9, .36), (x + w / 2, 0, top - .2), '#7e4fc0' if theme == 'castle' else '#8a2f78', col2='#c79af0' if theme == 'castle' else '#d65a9c', bev=.17, seg=4)
        for sx in (0, w): m.sph(.17, (x + sx, -.85, top - .2), '#ffcf5a', seg=10); m.sph(.17, (x + sx, .85, top - .2), '#ffcf5a', seg=10)
    elif theme == 'forest':  # mensola di fungo
        m.lathe([(.05, -.75), (.22, -.7), (.3, -.45), (.9, -.36), (1.0, -.2), (.93, -.06), (.6, .0), (.01, .0)], (x + w / 2, 0, top), '#e0a0d8', col2='#c0479a', seg=80, scale=(w / 2 + .08, 1.15, 1),
            fn=lambda p, c: (*lin('#8ff5e6'), .35) if top - .72 < p[2] < top - .3 and abs(math.sin(math.atan2((p[1]), p[0] - x - w / 2) * 16)) > .4 else ((*lin('#ffd9f2'), 1) if nz(p, 1.4, seed) > .3 and p[2] > top - .1 else None))
    else:
        k = max(3, int(w / .62))
        for i in range(k):
            r = random.Random(seed + i); m.box((w / k * .94, 1.8 + r.random() * .25, .2), (x + (i + .5) * w / k, 0, top - .1), '#b87840', col2='#eab070', bev=.05, rot=(0, r.uniform(-.02, .02), r.uniform(-.04, .04)))
        for y in (-.6, .6): m.tube([(x - .15, y, top - .26), (x + w + .15, y, top - .26)], .07, '#8a5236')
        for sx in (.1, w - .1): m.sph((.2, .5, .16), (x + sx, .5, top + .0), '#62b83e', seg=10)

def main(js, i, out):
    L = json.load(open(js))[i]; reset(); th = L['theme']; m = Model('terrain')
    for k, (x, w, t) in enumerate(L.get('g', [])): island(m, x, w, t, 40, True, 11 + k * 7, th)
    G = sorted(L.get('g', []))  # dove due terre si toccano, un riempimento chiude la fessura
    for a, b in zip(G, G[1:]):
        if abs(a[0] + a[1] - b[0]) < .1: t = min(a[2], b[2]); island(m, b[0] - 1.3, 2.6, t - .7, 11, False, 7, th, True, True)
    for k, (x, w, t, h) in enumerate(L.get('b', [])): island(m, x, w, t, h, False, 411 + k * 3, th, True)
    for k, (x, w, t, *_) in enumerate(L.get('f', [])): island(m, x, w, t, 1.1, False, 211 + k * 5, th)
    for k, (x, w, t) in enumerate(L.get('o', [])): k0 = len(m.v); plank(m, x, w, t, th, 31 + k); [segna_assi(m, q) for q in range(k0, len(m.v))]
    o = m.build(ao=.95, dist=3.2, rays=22, sharp=.9)
    print('terreno', L['id'], len(o.data.vertices), 'vertici'); export(out)

a = sys.argv[-3:]; main(a[0], int(a[1]), a[2])
