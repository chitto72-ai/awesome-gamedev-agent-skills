"""Piccola cassetta degli attrezzi per modellare a codice in Blender.
Convenzioni: X destra, Z alto, il fronte guarda -Y. Un solo materiale: il colore sta nei vertici
(lineare) e l'alfa dice quanto un vertice NON emette luce (1 = normale, 0 = acceso)."""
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

class Model:
    """Accumula pezzi, poi diventa un unico oggetto con colori e occlusione."""
    def __init__(self, name, origin=(0, 0, 0), parent=None):
        self.name, self.origin, self.parent = name, Vector(origin), parent
        self.v, self.f, self.c, self.n = [], [], [], 0

    def raw(self, v, f, col, col2=None, em=0.0, em2=None, axis=2, var=0.0, fn=None, bump=0.0, bf=2.0):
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
        self.v.append(v); self.c.append(rgba)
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
        r = (r, r, r) if not hasattr(r, '__len__') else r
        b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=seg, v_segments=max(6, seg * 5 // 8), radius=1)
        return self.bm(b, loc=loc, scale=r, col=col, **k)

    def ico(self, r, loc, col, sub=2, **k):
        r = (r, r, r) if not hasattr(r, '__len__') else r
        b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=sub, radius=1)
        return self.bm(b, loc=loc, scale=r, col=col, **k)

    def box(self, size, loc, col, bev=.05, seg=2, **k):
        b = bmesh.new(); bmesh.ops.create_cube(b, size=1)
        for v in b.verts: v.co = Vector((v.co[i] * size[i] for i in range(3)))
        if bev: bmesh.ops.bevel(b, geom=b.edges[:], offset=min(bev, min(size) * .49), segments=seg, affect='EDGES', profile=.5)
        return self.bm(b, loc=loc, col=col, **k)

    def lathe(self, prof, loc, col, seg=20, **k):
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
        pts = [Vector(p) for p in pts]; rad = list(rad) if hasattr(rad, '__len__') else [rad] * len(pts)
        if smooth and len(pts) > 2:  # Catmull-Rom: curve morbide da pochi punti
            q, r = [], []
            for i in range(len(pts) - 1):
                a, b, c, d = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
                for s in range(smooth):
                    t = s / smooth; r.append(rad[i] * (1 - t) + rad[i + 1] * t)
                    q.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
            pts, rad = q + [pts[-1]], r + [rad[-1]]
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

    def cull(self, balls, k=.86):
        """Toglie le facce nascoste dentro altre sfere (chiome e nuvole): metà dei triangoli, stessa immagine."""
        v = np.concatenate(self.v); keep = []
        for q in self.f:
            p = v[list(q)]
            if not any(((p - (x, y, z)) ** 2).sum(1).max() < (r * k) ** 2 for x, y, z, r in balls): keep.append(q)
        self.f = keep; return self

    def build(self, ao=.75, dist=1.0, rays=20, sharp=.75, ground=False, shade='#5a4a9a'):
        v, c = np.concatenate(self.v), np.concatenate(self.c)
        me = bpy.data.meshes.new(self.name)
        me.from_pydata([tuple(p - np.array(self.origin)) for p in v], [], self.f)
        me.update(); me.validate()
        me.shade_smooth(); me.set_sharp_from_angle(angle=sharp)
        if ao:
            c = bake_ao(v, self.f, np.array([n.vector for n in me.vertex_normals]), c, ao, dist, rays, ground, shade)
        at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        at.data.foreach_set('color', np.clip(c, 0, 1).astype(np.float32).ravel())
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
    out = c.copy()
    for i, p in enumerate(v):
        n = Vector(nrm[i]); q = n.to_track_quat('Z', 'Y').to_matrix(); o = Vector(p) + n * dist * .015; h = 0
        for d in dirs:
            r = q @ Vector(d); t = bvh.ray_cast(o, r, dist)[3]
            if ground and r.z < 0:
                tg = -o.z / r.z
                if 0 <= tg < dist and (t is None or tg < t): t = tg
            if t is not None: h += 1 - t / dist
        occ = min(1, k * 1.5 * h / rays) * c[i, 3]
        out[i, :3] = c[i, :3] * ((1 - occ) + occ * tint * .35)
    return out

_mat = None
def material():
    global _mat
    try:
        if _mat and _mat.name: return _mat
    except ReferenceError: pass
    m = _mat = bpy.data.materials.new('Favilla'); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .75
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Color'
    nt.links.new(a.outputs['Color'], b.inputs['Base Color'])
    s = nt.nodes.new('ShaderNodeMath'); s.operation = 'SUBTRACT'; s.inputs[0].default_value = 1
    nt.links.new(a.outputs['Alpha'], s.inputs[1])
    x = nt.nodes.new('ShaderNodeMath'); x.operation = 'MULTIPLY'; x.inputs[1].default_value = 4
    nt.links.new(s.outputs[0], x.inputs[0])
    nt.links.new(a.outputs['Color'], b.inputs['Emission Color']); nt.links.new(x.outputs[0], b.inputs['Emission Strength'])
    return m

def export(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_materials='NONE',
        export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False, export_texcoords=False, export_apply=False)
