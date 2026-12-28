"""Piccola cassetta degli attrezzi per modellare a codice in Blender.
Convenzioni: X destra, Z alto, il fronte guarda -Y. Un solo materiale: il colore sta nei vertici
(lineare) e l'alfa dice quanto un vertice NON emette luce (1 = normale, 0 = acceso).
I motivi (strisce, pois, pance) stanno nell'attributo _PAT: secondo colore + distanza con segno dal
bordo (negativa = dentro). La distanza si interpola bene, quindi il bordo resta tondo e nitido."""
import bpy, bmesh, math, random
import numpy as np
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree

TAU = math.tau

def lin(c):
    if isinstance(c, str):
        c = [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return np.array([(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in c])

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def nz(p, f=1.0, o=0.0):
    return noise.noise(Vector((p[0] * f + o, p[1] * f - o, p[2] * f + o * .5)))

def morbido(prof, n=3):
    """Profilo di tornio: curve al posto degli spigoli dolci, smusso tondo su quelli vivi."""
    P = [Vector(p) for p in prof]; out = [P[0]]; m = len(P)
    if m < 3: return prof
    tg = [None] * m
    for i in range(1, m - 1):
        a, b = P[i] - P[i - 1], P[i + 1] - P[i]
        if a.length < 1e-6 or b.length < 1e-6: continue
        if a.angle(b) < 1.0: tg[i] = (a.normalized() * b.length + b.normalized() * a.length) / (a.length + b.length)
    # smussa gli spigoli vivi in tre punti
    Q, T = [P[0]], [None]
    for i in range(1, m - 1):
        a, b = P[i] - P[i - 1], P[i + 1] - P[i]
        if tg[i] is not None or a.length < 1e-6 or b.length < 1e-6 or P[i].x < .03: Q.append(P[i]); T.append(tg[i]); continue
        r = min(a.length, b.length) * .3; r = min(r, .09); p0, p1 = P[i] - a.normalized() * r, P[i] + b.normalized() * r
        Q += [p0, (p0 + p1) * .25 + P[i] * .5, p1]; T += [a.normalized(), (a.normalized() + b.normalized()).normalized() if (a.normalized() + b.normalized()).length > .1 else None, b.normalized()]
    Q.append(P[-1]); T.append(None); out = [Q[0]]
    for i in range(len(Q) - 1):
        a, b = Q[i], Q[i + 1]; l = (b - a).length; k = n if l > .1 else 1
        if T[i] is None and T[i + 1] is None: out.append(b); continue
        d = (b - a); la = min(l, 1.6 * (Q[i] - Q[i - 1]).length) if i else l; lb = min(l, 1.6 * (Q[i + 2] - Q[i + 1]).length) if i + 2 < len(Q) else l; ta = (T[i] * la) if T[i] is not None else d; tb = (T[i + 1] * lb) if T[i + 1] is not None else d
        for s in range(1, k + 1):
            t = s / k; out.append(a * (2 * t ** 3 - 3 * t * t + 1) + ta * (t ** 3 - 2 * t * t + t) + b * (3 * t * t - 2 * t ** 3) + tb * (t ** 3 - t * t))
    return [(max(q.x, 1e-3), q.y) for q in out]

class Model:
    """Accumula pezzi, poi diventa un unico oggetto con colori e occlusione."""
    def __init__(self, name, origin=(0, 0, 0), parent=None):
        self.name, self.origin, self.parent = name, Vector(origin), parent
        self.v, self.f, self.c, self.p, self.n = [], [], [], [], 0

    def raw(self, v, f, col, col2=None, em=0.0, em2=None, axis=2, var=0.0, fn=None, pat=None, bump=0.0, bf=2.0):
        v = np.asarray(v, float)
        if bump:
            c0 = v.mean(0); d = v - c0; ln = np.linalg.norm(d, axis=1, keepdims=True) + 1e-6
            v = v + d / ln * np.array([[bump * nz(p, bf, 3.1)] for p in v])
        a, b = lin(col), lin(col2 if col2 is not None else col)
        lo, hi = v[:, axis].min(), v[:, axis].max()
        t = ((v[:, axis] - lo) / max(hi - lo, 1e-6))[:, None]
        rgb = a * (1 - t) + b * t
        if var:
            rgb = rgb * (1 + var * np.array([[nz(p, 1.7, 9.0)] for p in v]))
        e2 = em if em2 is None else em2
        al = 1 - (em * (1 - t) + e2 * t)
        rgba = np.concatenate([rgb, al], 1)
        if fn is not None:
            for i, p in enumerate(v):
                r = fn(p, rgba[i])
                if r is not None: rgba[i] = r
        pt = np.tile([0., 0., 0., 1.], (len(v), 1))
        if pat is not None:
            for i, p in enumerate(v):
                q = pat(p)
                if q is not None: pt[i, :3] = q[0] if isinstance(q[0], np.ndarray) else lin(q[0]); pt[i, 3] = max(-1, min(1, q[1]))
        self.v.append(v); self.c.append(rgba); self.p.append(pt)
        self.f += [tuple(i + self.n for i in q) for q in f]
        self.n += len(v)
        return self

    def bm(self, bm, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), subsurf=0, bend=None, **k):
        if subsurf:
            me = bpy.data.meshes.new('t'); bm.to_mesh(me); o = bpy.data.objects.new('t', me)
            bpy.context.scene.collection.objects.link(o)
            m = o.modifiers.new('s', 'SUBSURF'); m.levels = subsurf
            ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
            bm2 = bmesh.new(); bm2.from_mesh(ev); bm.free(); bm = bm2
            bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
        M = Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*scale, 1))
        vs = [v.co.copy() for v in bm.verts]
        if bend: vs = [Vector(bend(v)) for v in vs]
        vs = [M @ v for v in vs]
        bm.verts.index_update()
        fs = [tuple(v.index for v in f.verts) for f in bm.faces]
        bm.free()
        return self.raw(vs, fs, **k)

    def sph(self, r, loc, col, seg=20, **k):
        r = (r, r, r) if not hasattr(r, '__len__') else r; seg = max(10, int(seg * 1.25)) if max(r) > .05 else seg
        b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=seg, v_segments=max(6, seg * 5 // 8), radius=1)
        return self.bm(b, loc=loc, scale=r, col=col, **k)

    def guscio(self, size, loc, col, e=.6, seg=48, **k):
        """Superellissoide: un cubo gonfio, senza facce piatte né spigoli."""
        b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=seg, v_segments=seg * 5 // 8, radius=1); f = lambda c, q: math.copysign(abs(c) ** q, c)
        for v in b.verts:
            z = max(-1, min(1, v.co.z)); r = math.sqrt(max(0, 1 - z * z)); a = math.atan2(v.co.y, v.co.x)
            v.co = Vector((f(r, e) * f(math.cos(a), e) * size[0] / 2, f(r, e) * f(math.sin(a), e) * size[1] / 2, f(z, e) * size[2] / 2))
        return self.bm(b, loc=loc, col=col, **k)

    def ico(self, r, loc, col, sub=2, **k):
        r = (r, r, r) if not hasattr(r, '__len__') else r
        b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=sub, radius=1)
        return self.bm(b, loc=loc, scale=r, col=col, **k)

    def box(self, size, loc, col, bev=.05, seg=2, **k):
        if bev: bev = max(bev, min(bev * 1.8, min(size) * .32)); seg = max(3, seg)
        b = bmesh.new(); bmesh.ops.create_cube(b, size=1)
        for v in b.verts: v.co = Vector((v.co[i] * size[i] for i in range(3)))
        if bev: bmesh.ops.bevel(b, geom=b.edges[:], offset=min(bev, min(size) * .49), segments=seg, affect='EDGES', profile=.5)
        return self.bm(b, loc=loc, col=col, **k)

    def lathe(self, prof, loc, col, seg=20, soft=True, **k):
        if soft and seg > 10: prof = morbido(prof); seg = int(seg * 1.2)
        v, f = [], []
        for r, z in prof:
            for i in range(seg): v.append((max(r, 1e-4) * math.cos(i / seg * TAU), max(r, 1e-4) * math.sin(i / seg * TAU), z))
        for j in range(len(prof) - 1):
            for i in range(seg): a, b = j * seg + i, j * seg + (i + 1) % seg; f.append((a, b, b + seg, a + seg))
        f.append(tuple(range(seg))[::-1]); n = (len(prof) - 1) * seg; f.append(tuple(range(n, n + seg)))
        b = bmesh.new(); vs = [b.verts.new(p) for p in v]
        for q in f: b.faces.new([vs[i] for i in q])
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        return self.bm(b, loc=loc, col=col, **k)

    def tube(self, pts, rad, col, seg=10, smooth=3, **k):
        if seg > 6: seg = max(10, seg); smooth = smooth and max(5, smooth)
        pts = [Vector(p) for p in pts]; rad = list(rad) if hasattr(rad, '__len__') else [rad] * len(pts)
        if smooth and len(pts) > 2:  # Catmull-Rom: curve morbide da pochi punti
            q, r = [], []
            for i in range(len(pts) - 1):
                a, b, c, d = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
                for s in range(smooth):
                    t = s / smooth; r.append(rad[i] * (1 - t) + rad[i + 1] * t)
                    q.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
            pts, rad = q + [pts[-1]], r + [rad[-1]]
        if seg > 6 and smooth:  # estremità tonde
            for e in (0, -1):
                R = rad[e]
                if R < .03: continue
                a = pts[e]; d = (a - pts[1 if e == 0 else -2]).normalized(); cap = [(a + d * R * h, R * w) for h, w in ((.38, .92), (.68, .72), (.88, .42))]
                if e == 0: pts, rad = [c[0] for c in cap[::-1]] + pts, [c[1] for c in cap[::-1]] + rad
                else: pts, rad = pts + [c[0] for c in cap], rad + [c[1] for c in cap]
        n = len(pts); v, f = [], []
        up = Vector((0, 1, 0.01))
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
            a = d.cross(up)
            a = (a if a.length > .05 else d.cross(Vector((1, 0, 0)))).normalized(); b = d.cross(a)
            for j in range(seg): v.append(p + (a * math.cos(j / seg * TAU) + b * math.sin(j / seg * TAU)) * rad[i])
        for i in range(n - 1):
            for j in range(seg): a, b = i * seg + j, i * seg + (j + 1) % seg; f.append((a, b, b + seg, a + seg))
        f += [tuple(range(seg))[::-1], tuple(range((n - 1) * seg, n * seg))]
        b = bmesh.new(); vs = [b.verts.new(p) for p in v]
        for q in f: b.faces.new([vs[i] for i in q])
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        return self.bm(b, col=col, **k)

    def torus(self, R, r, loc, col, seg=28, s2=8, **k):
        seg = max(seg, 40 if R > .4 else 28); s2 = max(s2, 12 if r > .06 else 8)
        v, f = [], []
        for i in range(seg):
            for j in range(s2):
                a, b = i / seg * TAU, j / s2 * TAU
                v.append(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)))
        for i in range(seg):
            for j in range(s2): f.append((i * s2 + j, ((i + 1) % seg) * s2 + j, ((i + 1) % seg) * s2 + (j + 1) % s2, i * s2 + (j + 1) % s2))
        b = bmesh.new(); vs = [b.verts.new(p) for p in v]
        for q in f: b.faces.new([vs[i] for i in q])
        return self.bm(b, loc=loc, col=col, **k)

    def poly(self, pts, depth, loc, col, bev=.04, seg=2, **k):
        """Sagoma 2D (x,z) estrusa in Y con bordi smussati."""
        b = bmesh.new(); f = b.faces.new([b.verts.new((x, -depth / 2, z)) for x, z in pts])
        r = bmesh.ops.extrude_face_region(b, geom=[f])
        for e in r['geom']:
            if isinstance(e, bmesh.types.BMVert): e.co.y += depth
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        if bev: bmesh.ops.bevel(b, geom=b.edges[:], offset=bev, segments=seg, affect='EDGES', profile=.5)
        return self.bm(b, loc=loc, col=col, **k)

    def blob(self, balls, col, vox=.09, lisci=8, tris=1500, **k):
        """Sfere fuse in un'unica massa liscia (chiome, nuvole, panna)."""
        b = bmesh.new()
        for x, y, z, r in balls:
            r = r if hasattr(r, '__len__') else (r, r * .95, r * .9)
            bmesh.ops.create_icosphere(b, subdivisions=3, radius=1, matrix=Matrix.Translation((x, y, z)) @ Matrix.Diagonal((*r, 1)))
        me = bpy.data.meshes.new('t'); b.to_mesh(me); b.free(); o = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(o)
        m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = vox
        m = o.modifiers.new('s', 'SMOOTH'); m.iterations = lisci; m.factor = .5
        ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); n = len(ev.polygons) * 2
        m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris / max(1, n))
        ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = [tuple(q.co) for q in ev.vertices]; f = [tuple(q.vertices) for q in ev.polygons]
        bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
        return self.raw(v, f, col, **k)

    def lobi(self, balls, c1, c2, vox=.08, lisci=3, tris=2600, giu=.45, **k):
        """Massa di lobi tondi: ogni lobo prende luce in cima e ombra sotto, come dipinto a mano."""
        a, b = lin(c1), lin(c2); B = [(Vector(q[:3]), sum(q[3]) / 3 if hasattr(q[3], '__len__') else q[3]) for q in balls]; zs = [q[0].z for q in B]; lo, hi = min(zs), max(zs)
        def fn(p, c):
            w = s = 0
            for o, r in B: d = Vector(p) - o; e = math.exp(-6 * (d.length / r - .8) ** 2 * (1 if d.length < r * 1.4 else 3)); s += e * d.z / max(d.length, 1e-3); w += e
            t = giu * (s / max(w, 1e-6) * .5 + .5) + (1 - giu) * min(1, max(0, (p[2] - lo) / max(.01, hi - lo) * .8 + .1)); t = min(1, max(0, t * 1.15 - .05)); return (*(a * (1 - t) + b * t), 1)
        return self.blob(balls, c1, vox=vox, lisci=lisci, tris=tris, fn=fn, **k)

    def cull(self, balls, k=.86):
        """Toglie le facce nascoste dentro altre sfere (chiome e nuvole): metà dei triangoli, stessa immagine."""
        v = np.concatenate(self.v); keep = []
        for q in self.f:
            p = v[list(q)]
            if not any(((p - (x, y, z)) ** 2).sum(1).max() < (r * k) ** 2 for x, y, z, r in balls): keep.append(q)
        self.f = keep; return self

    def build(self, ao=.75, dist=1.0, rays=20, sharp=.75, ground=False, shade='#5a4a9a'):
        v, c, pt = np.concatenate(self.v), np.concatenate(self.c), np.concatenate(self.p); al = c[:, 3].copy()
        me = bpy.data.meshes.new(self.name)
        me.from_pydata([tuple(p - np.array(self.origin)) for p in v], [], self.f)
        me.update(); me.validate()
        me.shade_smooth(); me.set_sharp_from_angle(angle=sharp)
        if ao:
            c, q = bake_ao(v, self.f, np.array([n.vector for n in me.vertex_normals]), c, ao, dist, rays, ground, shade)
            if not self.name.startswith('terrain'): pt[:, :3] *= q
        at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        at.data.foreach_set('color', np.clip(c, 0, 1).astype(np.float32).ravel())
        if (pt[:, 3] < 1).any():
            q = me.attributes.new('_PAT', 'FLOAT_COLOR', 'POINT'); q.data.foreach_set('color', pt.astype(np.float32).ravel())
        me.color_attributes.active_color = at
        me.materials.append(material())
        o = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(o)
        o.location = self.origin
        if self.parent:
            o.parent = self.parent; o.location = self.origin - self.parent.matrix_world.translation
        bpy.context.view_layer.update()
        return o

def bake_ao(v, f, nrm, c, k, dist, rays, ground, shade):
    bvh = BVHTree.FromPolygons([Vector(p) for p in v], f, all_triangles=False)
    rng = np.random.default_rng(4); u, w = rng.random(rays), rng.random(rays) * TAU
    dirs = np.stack([np.sqrt(u) * np.cos(w), np.sqrt(u) * np.sin(w), np.sqrt(1 - u)], 1)
    tint = lin(shade); tint = tint / tint.max()
    out = c.copy(); fac = np.ones((len(v), 3))
    for i, p in enumerate(v):
        n = Vector(nrm[i]); q = n.to_track_quat('Z', 'Y').to_matrix(); o = Vector(p) + n * dist * .015; h = 0
        for d in dirs:
            r = q @ Vector(d); t = bvh.ray_cast(o, r, dist)[3]
            if ground and r.z < 0:
                tg = -o.z / r.z
                if 0 <= tg < dist and (t is None or tg < t): t = tg
            if t is not None: h += 1 - t / dist
        occ = min(1, k * 1.5 * h / rays) * c[i, 3]
        fac[i] = (1 - occ) + occ * tint * .35; out[i, :3] = c[i, :3] * fac[i]
    return out, fac

_mat = None
def material():
    global _mat
    try:
        if _mat and _mat.name: return _mat
    except ReferenceError: pass
    m = _mat = bpy.data.materials.new('Favilla'); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .75
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Color'
    w = nt.nodes.new('ShaderNodeAttribute'); w.attribute_name = '_PAT'; g = nt.nodes.new('ShaderNodeMapRange'); g.inputs['From Min'].default_value = -.004; g.inputs['From Max'].default_value = -.03
    mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; nt.links.new(w.outputs['Alpha'], g.inputs['Value']); nt.links.new(g.outputs['Result'], mx.inputs['Factor']); nt.links.new(a.outputs['Color'], mx.inputs[6]); nt.links.new(w.outputs['Color'], mx.inputs[7]); nt.links.new(mx.outputs[2], b.inputs['Base Color'])
    s = nt.nodes.new('ShaderNodeMath'); s.operation = 'SUBTRACT'; s.inputs[0].default_value = 1
    nt.links.new(a.outputs['Alpha'], s.inputs[1])
    x = nt.nodes.new('ShaderNodeMath'); x.operation = 'MULTIPLY'; x.inputs[1].default_value = 4
    nt.links.new(s.outputs[0], x.inputs[0])
    nt.links.new(mx.outputs[2], b.inputs['Emission Color']); nt.links.new(x.outputs[0], b.inputs['Emission Strength'])
    return m

def export(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_materials='NONE',
        export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False, export_texcoords=False, export_apply=False, export_attributes=True)
