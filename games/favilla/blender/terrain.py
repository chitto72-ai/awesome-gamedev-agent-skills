"""Scolpisce il terreno di un livello dagli stessi rettangoli che usa la fisica.
uso: python terrain.py livelli.json indice uscita.glb"""
import sys, json, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

THEMES = {  # erba chiara, erba scura, bordo, roccia alta, roccia bassa, vena
    'meadow': ('#8fd14a', '#4fa83c', '#c5ea62', '#d99a62', '#7c4a5c', '#f0c088'),
    'forest': ('#2fa08c', '#176b72', '#6fe0b0', '#6b5a94', '#2c2352', '#8f7cc4'),
    'castle': ('#fff3f6', '#e9c4e4', '#ffffff', '#a78bd0', '#4f3a86', '#d8bcf0'),
    'boss': ('#4a5fb0', '#3a4a96', '#ffcf5a', '#5a6ab8', '#1f2a5e', '#8b9be0'),
}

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

def island(m, x, w, top, thick, T, deep, seed, theme):
    g1, g2, edge, r1, r2, vein = [lin(c) for c in T]
    d = 6.2 if deep else min(5.0, 2.6 + w * .4); cy = d / 2 - 1.7; cx = x + w / 2
    n = max(40, int((w + d) * 5)); R = ring(w, d, n); per = np.arange(n)
    H = min(7 + w * .28, 13) if deep else 1.4 + w * .42
    steps = 15 if deep else 10; rings = []
    for j in range(steps + 1):
        t = j / steps; z = -.25 - t * H
        sh = 1 - .02 - (max(0, t - (.32 if deep else .12)) ** 1.45) * (.8 if deep else .98)
        q = R * max(sh, .05)
        P = np.stack([q[:, 0] + cx, q[:, 1] + cy, np.full(n, top + z)], 1)
        ang = np.arctan2(R[:, 1], R[:, 0])
        for i in range(n):
            s = P[i]; a = nz(s, .55, seed) * .55 + nz(s, 1.5, seed) * .26
            a += .16 * math.floor((nz((s[0], s[1], s[2] * .35), 1.1, seed) + .5) * 4) / 4
            amp = min(1, t * 5) * (1 if t > .28 else .5)
            nrm = np.array([math.cos(ang[i]), math.sin(ang[i])])
            P[i, :2] += nrm * (a - .12) * amp
            P[i, 2] += nz(s, .8, seed + 5) * 1.3 * t * (1 if j < steps else 1.4)
        rings.append(P)
    v, f = loft(rings)
    def rock(p, c):
        t = min(1, max(0, (top - p[2]) / H))
        col = r1 * (1 - t) + r2 * t
        band = math.sin(p[2] * 3.1 + nz(p, .5, seed) * 5)
        if theme in ('castle', 'boss'):
            row = math.floor(p[2] / .8); off = .5 * (row % 2)
            brick = min(abs((p[0] / 1.6 + off) % 1 - .5) * 2, abs((p[2] / .8) % 1 - .5) * 2)
            col = col * (.92 + .16 * nz((math.floor(p[0] / 1.6 + off), row, 3), .77, 2))
        elif band > .55: col = col * .72 + vein * .28 * (1 - t * .6)
        col = col * (1 + .3 * nz(p, 1.2, seed + 2))
        em = 0
        if theme == 'forest' and nz(p, 1.9, seed + 7) > .5: col = lin('#3fe0d0'); em = .45
        return (*col, 1 - em)
    m.raw(v, f, '#ffffff', fn=rock)
    # cappa d'erba (o di nuvola) che cola oltre il bordo
    rs = np.random.default_rng(seed); ph = rs.random(3) * 9
    drip = .30 + .20 * np.abs(np.sin(per * .55 + ph[0])) + .22 * np.maximum(0, np.sin(per * .21 + ph[1])) + .08 * np.sin(per * 1.3)
    puffy = theme == 'castle'
    if puffy: drip = .34 + .26 * np.abs(np.sin(per * .30 + ph[0]))
    if theme == 'boss': drip = np.full(n, .42)
    out = R / np.maximum(1e-6, np.linalg.norm(R, axis=1, keepdims=True))
    caps = []
    def cap(off, z, scale=1.0): caps.append(np.stack([R[:, 0] * scale + out[:, 0] * off + cx, R[:, 1] * scale + out[:, 1] * off + cy, np.broadcast_to(top + z, n).copy()], 1))
    b = .30 if puffy else .17
    for s, dz in ((.08, .0), (.35, .02), (.6, .02), (.8, .01), (.92, 0)): cap(0, dz, s)
    cap(0, 0); cap(b * .75, -.05); cap(b, -.16); cap(b * 1.08, -drip * .62); cap(b * .8, -drip * .93); cap(b * .25, -drip); cap(-.12, -drip * .8)
    v, f = loft(caps)
    def grass(p, c):
        k = nz(p, .45, seed) + .5 * nz(p, 1.6, seed); col = g1 * (.5 + min(.5, max(-.5, k))) + g2 * (.5 - min(.5, max(-.5, k)))
        dz = top - p[2]
        if .08 < dz < .2: col = col * .35 + edge * .65
        elif dz >= .2: col = col * (.92 - .5 * min(1, (dz - .2) * 1.6))
        if theme == 'boss' and abs(p[1] - .0) < 1.0 and dz < .05: col = lin('#d8527f')
        return (*col, 1)
    m.raw(v, f, '#ffffff', fn=grass)

def plank(m, x, w, top, T, theme, seed):
    if theme in ('castle', 'boss'):  # cuscino / tappeto volante
        m.box((w + .1, 1.9, .36), (x + w / 2, 0, top - .2), '#7e4fc0' if theme == 'castle' else '#8a2f78', col2='#c79af0' if theme == 'castle' else '#d65a9c', bev=.17, seg=4)
        for sx in (0, w): m.sph(.17, (x + sx, -.85, top - .2), '#ffcf5a', seg=10); m.sph(.17, (x + sx, .85, top - .2), '#ffcf5a', seg=10)
    elif theme == 'forest':  # mensola di fungo
        m.lathe([(.05, -.75), (.22, -.7), (.3, -.45), (.9, -.36), (1.0, -.2), (.93, -.06), (.6, .0), (.01, .0)], (x + w / 2, 0, top), '#e0a0d8', col2='#c0479a', seg=32, scale=(w / 2 + .08, 1.15, 1),
            fn=lambda p, c: (*lin('#8ff5e6'), .35) if top - .72 < p[2] < top - .3 and abs(math.sin(math.atan2((p[1]), p[0] - x - w / 2) * 16)) > .4 else ((*lin('#ffd9f2'), 1) if nz(p, 1.4, seed) > .3 and p[2] > top - .1 else None))
    else:
        k = max(3, int(w / .62))
        for i in range(k):
            r = random.Random(seed + i); m.box((w / k * .94, 1.8 + r.random() * .25, .2), (x + (i + .5) * w / k, 0, top - .1), '#b87840', col2='#eab070', bev=.05, rot=(0, r.uniform(-.02, .02), r.uniform(-.04, .04)))
        for y in (-.6, .6): m.tube([(x - .15, y, top - .26), (x + w + .15, y, top - .26)], .07, '#8a5236')
        for sx in (.1, w - .1): m.sph((.2, .5, .16), (x + sx, .5, top + .0), '#62b83e', seg=10)

def main(js, i, out):
    L = json.load(open(js))[i]; reset(); th = L['theme']; T = THEMES[th]; m = Model('terrain')
    for k, (x, w, t) in enumerate(L.get('g', [])): island(m, x, w, t, 40, T, True, 11 + k * 7, th)
    for k, (x, w, t, *_) in enumerate(L.get('f', [])): island(m, x, w, t, 1.1, T, False, 211 + k * 5, th)
    for k, (x, w, t) in enumerate(L.get('o', [])): plank(m, x, w, t, T, th, 31 + k)
    o = m.build(ao=.95, dist=3.2, rays=22, sharp=.9)
    print('terreno', L['id'], len(o.data.vertices), 'vertici'); export(out)

a = sys.argv[-3:]; main(a[0], int(a[1]), a[2])
