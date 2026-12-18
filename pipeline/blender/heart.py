"""Build the Lamina heart from BodyParts3D.

blender -b --factory-startup -P pipeline/blender/heart.py -- \
    <sources_dir> <manifest.json> <structures.json> <out_dir>

Writes one GLB per layer into <out_dir>/raw/, plus <out_dir>/meta.json
(landmarks, chamber axes, valve geometry, section planes, flow paths) and
<out_dir>/ids.json (every mesh ID written).

Coordinates: BodyParts3D millimetres (x = patient left, -y = anterior,
z = superior) while building; exported in metres centred on the heart, which
glTF stores as +X left, +Y superior, +Z anterior.
"""
import collections
import csv
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *  # noqa: E402,F401,F403
from heart_parts import (Ring, chordae_set, circ_mean, flat_tube, perp, plane_basis, purkinje_tree,  # noqa: E402
                         semilunar_valve as build_semilunar, tree_tubes, unit, worley3, wrap_after)
from heart_parts import av_valve as build_av  # noqa: E402
from vessels import build_tree as build_vessel_tree, split_tree, tree_normals  # noqa: E402

SRC, MANIFEST, STRUCTURES, OUT = script_args()[:4]
BP3D = os.path.join(SRC, 'bp3d')
VOXEL = 0.6

manifest = read_json(MANIFEST)['meshes']
structures = {s['id']: s for s in read_json(STRUCTURES)}

missing = sorted(set(structures) - set(manifest))
extra = sorted(set(manifest) - set(structures))
if missing:
    fail(f'structures without a manifest entry: {missing}')
if extra:
    fail(f'manifest entries without structure data: {extra}')

reset_scene()

# ---------------------------------------------------------------------------
# Source loading
# ---------------------------------------------------------------------------

element_dirs = [os.path.join(BP3D, 'partof', 'partof_BP3D_4.0_obj_99'), os.path.join(BP3D, 'isa', 'isa_BP3D_4.0_obj_99')]


def element_path(eid):
    for d in element_dirs:
        p = os.path.join(d, eid + '.obj')
        if os.path.exists(p):
            return p
    fail(f'BodyParts3D element {eid} not found')


_concepts = None


def concept_elements(cid):
    global _concepts
    if _concepts is None:
        _concepts = collections.defaultdict(set)
        with open(os.path.join(BP3D, 'partof_element_parts.txt')) as f:
            for row in csv.reader(f, delimiter='\t'):
                if row[0] != 'concept id':
                    _concepts[row[0]].add(row[2])
    return _concepts[cid]


def load_elements(eids):
    parts = []
    for e in sorted(eids):
        o = import_obj(element_path(e), e)
        parts.append(mesh_arrays(o))
        delete_object(o)
    return join_arrays(parts)


def components(V, T):
    n = len(V)
    parent = np.arange(n)

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for a, b in np.concatenate([T[:, [0, 1]], T[:, [1, 2]]]):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb
    roots = np.array([find(i) for i in range(n)])
    return roots



def clip_plane(V, T, n, d0):
    """Keep the part of a mesh where V @ n >= d0, splitting the triangles that
    cross the plane so the cut is a clean planar loop (the source vessels are
    low-poly, and dropping whole crossing triangles frayed their ends)."""
    s = V @ np.asarray(n, dtype=np.float64) - d0
    inside = s >= 0
    cnt = inside[T].sum(axis=1)
    out_T = [T[cnt == 3]]
    extra, cache, tris = [], {}, []

    def cut(a, b):
        key = (min(a, b), max(a, b))
        if key not in cache:
            t = s[a] / (s[a] - s[b])
            extra.append(V[a] + t * (V[b] - V[a]))
            cache[key] = len(V) + len(extra) - 1
        return cache[key]

    for tri in T[(cnt == 1) | (cnt == 2)]:
        poly = []
        for k in range(3):
            a, b = int(tri[k]), int(tri[(k + 1) % 3])
            if inside[a]:
                poly.append(a)
            if inside[a] != inside[b]:
                poly.append(cut(a, b))
        tris += [[poly[0], poly[k], poly[k + 1]] for k in range(1, len(poly) - 1)]
    if extra:
        V = np.vstack([V, np.array(extra)])
        out_T.append(np.array(tris, dtype=np.int32))
    return V, np.concatenate(out_T).astype(np.int32)


def trim(V, T, z_min=None, z_max=None):
    if z_min is not None:
        V, T = clip_plane(V, T, [0, 0, 1.0], z_min)
    if z_max is not None:
        V, T = clip_plane(V, T, [0, 0, -1.0], -z_max)
    V2, T2 = compact(V, T)
    roots = components(V2, T2)
    face_root = roots[T2[:, 0]]
    ids = np.unique(face_root)
    # keep the piece that stays attached to the heart: the largest of the pieces
    # reaching lowest when the top was trimmed, or highest when the bottom was
    # (small flat end caps reach as far as the vessel itself)
    def reach(r):
        P = V2[np.unique(T2[face_root == r])]
        return -P[:, 2].min() if z_max is not None else P[:, 2].max()
    top = max(reach(r) for r in ids)
    best = max((r for r in ids if reach(r) >= top - 3.0), key=lambda r: int(np.count_nonzero(face_root == r)))
    V2, T2 = compact(V2, T2[face_root == best])
    return cap_holes(V2, T2)


src = {}
pending_filter = []
for mid, spec in manifest.items():
    if 'bp3d' in spec:
        V, T = load_elements(spec['bp3d'])
    elif 'concept' in spec:
        inc = set().union(*[concept_elements(c) for c in spec['concept']['include']])
        exc = set().union(*[concept_elements(c) for c in spec['concept'].get('exclude', [])]) if spec['concept'].get('exclude') else set()
        els = inc - exc
        if not els:
            fail(f'{mid}: concept resolved to no elements')
        V, T = load_elements(els)
    else:
        continue
    if 'trim' in spec:
        V, T = trim(V, T, spec['trim'].get('zMin'), spec['trim'].get('zMax'))
    src[mid] = (V, T)
    if 'concept' in spec:
        pending_filter.append(mid)
    log('loaded', mid, len(V), 'verts')


def S(mid):
    return src[mid]


# Keep only the pieces of concept-derived vessels that reach the heart
_core = np.concatenate([src[m][0] for m in ('heart.la.cavity', 'heart.ra.cavity', 'heart.pulmonary-trunk', 'heart.la.wall', 'heart.ra.wall')])
_core_kd = kd_from_points(_core[::3])
for mid in pending_filter:
    V, T = src[mid]
    roots = components(V, T)
    keep_roots = set()
    for r in np.unique(roots):
        P = V[roots == r]
        dmin = min(_core_kd.find(p)[2] for p in P[:: max(1, len(P) // 60)])
        if dmin < 30.0:
            keep_roots.add(r)
    keep = np.array([roots[t[0]] in keep_roots for t in T])
    src[mid] = cap_holes(*compact(V, T[keep]))
    log('filtered', mid, len(T), '->', int(keep.sum()), 'faces')


# ---------------------------------------------------------------------------
# Leaflets: separate sheet from the chordae strands modelled in BodyParts3D
# ---------------------------------------------------------------------------

def classify_strands(V, radius=3.2):
    kd = kd_from_points(V)
    lin = np.zeros(len(V))
    for i, p in enumerate(V):
        nb = kd.find_range(p, radius)
        if len(nb) < 6:
            lin[i] = 1.0
            continue
        P = np.array([n[0] for n in nb])
        w = np.sort(np.linalg.eigvalsh(np.cov((P - P.mean(0)).T)))[::-1]
        lin[i] = (w[0] - w[1]) / max(w[0], 1e-9)
    return lin


for mid, spec in manifest.items():
    if spec.get('leaflet'):
        V, T = src[mid]
        lin = classify_strands(V)
        sheet_v = lin < 0.6
        keep = sheet_v[T].sum(axis=1) >= 2
        V2, T2 = compact(V, T[keep])
        V2, T2 = remove_small_components(V2, T2, 200)
        log('leaflet', mid, 'kept', len(T2), 'of', len(T), 'faces')
        src[mid] = (V2, T2)

# ---------------------------------------------------------------------------
# Landmarks
# ---------------------------------------------------------------------------

def centroid(mid):
    return S(mid)[0].mean(axis=0)


C = {k: centroid(f'heart.{k}.cavity') for k in ('lv', 'rv', 'la', 'ra')}

mitral_ids = ['heart.mitral.anterior-cusp', 'heart.mitral.posterior-cusp']
tricuspid_ids = ['heart.tricuspid.anterior-cusp', 'heart.tricuspid.posterior-cusp', 'heart.tricuspid.septal-cusp']
aortic_ids = ['heart.aortic.right-cusp', 'heart.aortic.left-cusp', 'heart.aortic.posterior-cusp']
pulm_ids = ['heart.pulmonary-valve']


def farthest(V, p):
    return V[np.argmax(np.linalg.norm(V - p, axis=1))]


def basis_perp(n):
    u = normalize(np.cross(n, [0.0, 0.0, 1.0] if abs(n[2]) < 0.9 else [1.0, 0.0, 0.0]))
    return u, np.cross(n, u)


def angular_extremes(P, c, n, bins, pick_max=True):
    u, w = basis_perp(n)
    rel = P - c
    h = rel @ n
    rad = rel - np.outer(h, n)
    r = np.linalg.norm(rad, axis=1)
    ang = np.arctan2(rad @ w, rad @ u)
    out = []
    for b in range(bins):
        a0 = -np.pi + 2 * np.pi * b / bins
        sel = np.where((ang >= a0) & (ang < a0 + 2 * np.pi / bins))[0]
        if len(sel):
            out.append(sel[np.argmax(r[sel])] if pick_max else sel[np.argmin(r[sel])])
    return np.array(out, dtype=int)


def av_valve(ids, atrium, ventricle_cav):
    sheets = {i: S(i)[0] for i in ids}
    allV = np.concatenate(list(sheets.values()))
    c = allV.mean(axis=0)
    apex = farthest(S(ventricle_cav)[0], c)
    axis = normalize(C[atrium] - apex)
    for _ in range(3):
        rim = allV[angular_extremes(allV, c, axis, 48)]
        c_new, axes_r, _ = principal_axes(rim)
        n = axes_r[2]
        if n @ axis < 0:
            n = -n
        c, axis = c_new, n
    rel = rim - c
    radius = float(np.mean(np.linalg.norm(rel - np.outer(rel @ axis, axis), axis=1)))
    per = {}
    for i, Vl in sheets.items():
        idx = angular_extremes(Vl, c, axis, 48)
        ann = Vl[idx]
        rr = np.linalg.norm((ann - c) - np.outer((ann - c) @ axis, axis), axis=1)
        ann = ann[rr > radius * 0.75]
        fe = Vl[angular_extremes(Vl, c, axis, 48, pick_max=False)]
        per[i] = {'annulus': ann if len(ann) >= 3 else Vl[idx], 'free': fe}
    return {'center': c, 'axis': axis, 'radius': radius, 'annulus': rim, 'leaflets': per, 'apex': apex}


def depth_trim_leaflets(ids, v, limit):
    for i in ids:
        V, T = src[i]
        h = (V - v['center']) @ v['axis']
        keep = (h[T] > -limit).all(axis=1)
        V2, T2 = compact(V, T[keep])
        src[i] = remove_small_components(V2, T2, 200)


def semilunar_valve(ids, vessel_id):
    allV = np.concatenate([S(i)[0] for i in ids])
    c, axes, _ = principal_axes(allV)
    n = axes[2]
    if (centroid(vessel_id) - c) @ n < 0:
        n = -n
    rel = allV - c
    rel -= np.outer(rel @ n, n)
    radius = float(np.percentile(np.linalg.norm(rel, axis=1), 90))
    h = (allV - c) @ n
    base = allV[h <= np.percentile(h, 15)]
    return {'center': c, 'axis': n, 'radius': radius, 'annulus': base}


valves = {
    'mitral': av_valve(mitral_ids, 'la', 'heart.lv.cavity'),
    'tricuspid': av_valve(tricuspid_ids, 'ra', 'heart.rv.cavity'),
    'aortic': semilunar_valve(aortic_ids, 'heart.aorta.ascending'),
    'pulmonary': semilunar_valve(pulm_ids, 'heart.pulmonary-trunk'),
}
depth_trim_leaflets(mitral_ids, valves['mitral'], 24.0)
depth_trim_leaflets(tricuspid_ids, valves['tricuspid'], 26.0)
valves['mitral'] = av_valve(mitral_ids, 'la', 'heart.lv.cavity')
valves['tricuspid'] = av_valve(tricuspid_ids, 'ra', 'heart.rv.cavity')
for k, v in valves.items():
    log('valve', k, np.round(v['center'], 1), 'r', round(v['radius'], 1))

lv_apex_cav = valves['mitral']['apex']
rv_apex_cav = valves['tricuspid']['apex']
lv_axis = normalize(valves['mitral']['center'] - lv_apex_cav)  # apex -> base
rv_axis = normalize(valves['tricuspid']['center'] - rv_apex_cav)

# ---------------------------------------------------------------------------
# Signed distance fields
# ---------------------------------------------------------------------------

core_ids = [m for m in src if not m.startswith(('heart.aorta.arch', 'heart.aorta.descending', 'heart.brachiocephalic', 'heart.left-common', 'heart.left-subclavian', 'heart.pulmonary-artery', 'heart.pulmonary-vein'))]
allP = np.concatenate([src[m][0] for m in core_ids])
lo = allP.min(axis=0) - 16
hi = allP.max(axis=0) + 16
grid = Grid(lo, hi, VOXEL, band=24.0)

D = {}
for key, mid in [('lv', 'heart.lv.cavity'), ('rv', 'heart.rv.cavity'), ('la', 'heart.la.cavity'), ('ra', 'heart.ra.cavity')]:
    D[key] = grid.sdf(*S(mid))
D['law'] = grid.sdf(*S('heart.la.wall'))
D['raw'] = grid.sdf(*S('heart.ra.wall'))
D['ao'] = grid.sdf(*join_arrays([S('heart.aorta.ascending'), S('heart.aorta.arch'), S('heart.aorta.descending')]))
D['pt'] = grid.sdf(*join_arrays([S('heart.pulmonary-trunk'), S('heart.pulmonary-artery.right'), S('heart.pulmonary-artery.left')]))
D['cav_v'] = grid.sdf(*join_arrays([S('heart.svc'), S('heart.ivc')]))
D['pv'] = grid.sdf(*join_arrays([S(f'heart.pulmonary-vein.{k}') for k in ('right-superior', 'right-inferior', 'left-superior', 'left-inferior')]))
coronary_ids = [m for m in src if m.startswith(('heart.coronary', 'heart.vein.'))]
D['cor'] = grid.sdf(*join_arrays([S(m) for m in coronary_ids]))
D['leaf'] = grid.sdf(*join_arrays([S(m) for m in mitral_ids + tricuspid_ids + aortic_ids + pulm_ids]))
pap_ids = [m for m in src if '.papillary.' in m]
D['pap'] = grid.sdf(*join_arrays([S(m) for m in pap_ids]))
log('base fields ready')

# ---------------------------------------------------------------------------
# Fibrous skeleton: four annular rings, two trigones, aortomitral curtain
# ---------------------------------------------------------------------------

def ring_points(v, bins=40):
    A, c, n = v['annulus'], v['center'], v['axis']
    u = normalize(np.cross(n, [0.0, 0.0, 1.0] if abs(n[2]) < 0.9 else [1.0, 0.0, 0.0]))
    w = np.cross(n, u)
    rel = A - c
    ang = np.arctan2(rel @ w, rel @ u)
    pts = []
    for b in range(bins):
        a0 = -np.pi + 2 * np.pi * b / bins
        sel = (ang >= a0) & (ang < a0 + 2 * np.pi / bins)
        if sel.sum():
            pts.append(A[sel].mean(axis=0))
        else:
            pts.append(None)
    # Fill gaps by projecting the mean radius
    r = v['radius']
    out = []
    for b, p in enumerate(pts):
        if p is None:
            a = -np.pi + 2 * np.pi * (b + 0.5) / bins
            p = c + r * (np.cos(a) * u + np.sin(a) * w)
        out.append(p)
    P = np.array(out)
    for _ in range(3):
        P = 0.25 * np.roll(P, 1, 0) + 0.5 * P + 0.25 * np.roll(P, -1, 0)
    return P


rings = {k: ring_points(v) for k, v in valves.items()}
F_skel = np.full(grid.shape, grid.band, dtype=np.float32)
for k, P in rings.items():
    rad = 1.4 if k in ('mitral', 'tricuspid') else 1.2
    for i in range(len(P)):
        F_skel = np.minimum(F_skel, grid.capsule(P[i], P[(i + 1) % len(P)], rad))
# Aortomitral continuity and trigones
mr, ar = rings['mitral'], rings['aortic']
dist_ma = np.array([np.min(np.linalg.norm(ar - p, axis=1)) for p in mr])
close = np.where(dist_ma < np.percentile(dist_ma, 22))[0]
for i in close:
    j = np.argmin(np.linalg.norm(ar - mr[i], axis=1))
    F_skel = np.minimum(F_skel, grid.capsule(mr[i], ar[j], 1.1))
tri_c = valves['tricuspid']['center']
ends = [mr[close[0]], mr[close[-1]]]
ends.sort(key=lambda p: np.linalg.norm(p - tri_c))
right_trigone = (ends[0] + rings['tricuspid'][np.argmin(np.linalg.norm(rings['tricuspid'] - ends[0], axis=1))]) / 2
left_trigone = ends[1]
F_skel = np.minimum(F_skel, grid.sphere(right_trigone, 3.6))
F_skel = np.minimum(F_skel, grid.sphere(left_trigone, 2.6))
landmarks = {'rightTrigone': right_trigone, 'leftTrigone': left_trigone}

# ---------------------------------------------------------------------------
# Valves rebuilt as smooth parametric leaflets and cusps on the measured annuli
# (the BodyParts3D leaflets only place them: their angles, size and depth)
# ---------------------------------------------------------------------------

def angle_about(c, n, P):
    e1, e2 = plane_basis(n)
    rel = np.asarray(P) - c
    return circ_mean(np.arctan2(rel @ e2, rel @ e1))


ring_m = Ring(rings['mitral'], valves['mitral']['center'], valves['mitral']['axis'])
th_ant = angle_about(ring_m.c, ring_m.n, S('heart.mitral.anterior-cusp')[0])
half = math.radians(64.0)  # the anterior leaflet holds about a third of the annulus
leaflets = build_av(ring_m, valves['mitral']['radius'],
                    [('heart.mitral.anterior-cusp', th_ant - half, th_ant + half),
                     ('heart.mitral.posterior-cusp', th_ant + half, th_ant - half + 2 * math.pi)],
                    'line', depth=4.8, scallops=('heart.mitral.posterior-cusp',))
ring_t = Ring(rings['tricuspid'], valves['tricuspid']['center'], valves['tricuspid']['axis'])
ta = sorted([(m, angle_about(ring_t.c, ring_t.n, S(m)[0])) for m in tricuspid_ids], key=lambda x: x[1])
t_ang = [a for _, a in ta]
t_comm = [(t_ang[i] + wrap_after(t_ang[(i + 1) % 3], t_ang[i])) / 2 for i in range(3)]
tri_spans = []
for i, (m, _) in enumerate(ta):
    t0 = t_comm[i - 1]
    tri_spans.append((m, t0, wrap_after(t_comm[i], t0)))
leaflets.update(build_av(ring_t, valves['tricuspid']['radius'], tri_spans, 'point', depth=4.2))


def cusp_frame(v, parts):
    allV = np.concatenate(parts)
    h = (allV - v['center']) @ v['axis']
    z0 = float(np.percentile(h, 4))
    hc = float(np.clip(np.percentile(h, 97) - z0, 0.7 * v['radius'], 1.1 * v['radius']))
    v['z0'], v['hc'] = z0, hc
    return z0, hc


ao_v, pv_v = valves['aortic'], valves['pulmonary']
z0, hc = cusp_frame(ao_v, [S(m)[0] for m in aortic_ids])
ao_angles = [(m, angle_about(ao_v['center'], ao_v['axis'], S(m)[0])) for m in aortic_ids]
cusps, ao_v['commissures'] = build_semilunar(ao_v['center'], ao_v['axis'], ao_v['radius'], ao_angles, z0, hc)
ao_v['cuspAngles'] = dict(ao_angles)
pv_parts = [load_elements([e]) for e in manifest['heart.pulmonary-valve']['bp3d']]
z0, hc = cusp_frame(pv_v, [P for P, _ in pv_parts])
pv_angles = [(f'p{i}', angle_about(pv_v['center'], pv_v['axis'], P)) for i, (P, _) in enumerate(pv_parts)]
pv_cusps, pv_v['commissures'] = build_semilunar(pv_v['center'], pv_v['axis'], pv_v['radius'], pv_angles, z0, hc)
pv_v['cuspAngles'] = dict(pv_angles)
log('valves rebuilt: mitral', len(leaflets) - 3, 'tricuspid 3, aortic', len(cusps), 'pulmonary', len(pv_cusps))

# ---------------------------------------------------------------------------
# Trabeculae carneae: an interlacing meshwork of muscle ridges on the inner wall
# of both ventricles, tallest towards the apex and fading out below the valves.
# Carved out of the cavity fields, so the myocardium and its lining follow them.
# ---------------------------------------------------------------------------

def trabeculate(key, apex, axis, base_c, h_apex, h_base, cell, half_w, seed):
    near = np.where((D[key] > -(h_apex + 1.0)) & (D[key] < 1.2))
    if not len(near[0]):
        return
    gx, gy, gz = grid.point_coords()
    P = np.stack([gx[near[0]], gy[near[1]], gz[near[2]]], axis=1)
    q = P - apex
    a = q @ axis
    L = float((base_c - apex) @ axis)
    t = np.clip(a / L, 0, 1)
    e1, e2 = plane_basis(axis)
    # cells stretched along the long axis: the ridges run mostly from apex to base, cross-linked
    f1, f2 = worley3(np.stack([q @ e1, q @ e2, a * 0.42], axis=1), cell, seed=seed)
    ridge = (f2 - f1) * 0.5 - half_w
    h = h_apex + (h_base - h_apex) * np.clip((t - 0.15) / 0.65, 0, 1)
    h = np.where(t > 0.86, 0.0, h)
    d = D[key][near]
    T = np.maximum(-(d + h), ridge)
    D[key][near] = np.maximum(d, -T).astype(np.float32)


trabeculate('lv', lv_apex_cav, lv_axis, valves['mitral']['center'], 3.4, 0.5, 6.5, 1.05, 21)
trabeculate('rv', rv_apex_cav, rv_axis, valves['tricuspid']['center'], 2.4, 0.6, 5.5, 0.9, 23)
log('trabeculae carved')

# ---------------------------------------------------------------------------
# Ventricular myocardium
# ---------------------------------------------------------------------------

LV_WALL, RV_WALL = 8.0, 3.2
U = smooth_union(D['lv'] - LV_WALL, D['rv'] - RV_WALL, 3.0)
U = closing(grid, U, 2.5)
U = blur(U, 2, passes=2)
U_outer = U.copy()

valve_cuts = np.full(grid.shape, grid.band, dtype=np.float32)
for k, v in valves.items():
    away = v['axis']
    # the AV orifices open slightly wider than the annulus, so no muscle rim overlaps the leaflets
    rr = 1.04 if k in ('mitral', 'tricuspid') else 0.98
    valve_cuts = np.minimum(valve_cuts, grid.cylinder(v['center'], away, v['radius'] * rr, -1.5, 45.0))

ENDO = 1.0


def orifice(v):
    return grid.cylinder(v['center'], v['axis'], v['radius'] * 0.98, -1.5, 3.0)


# the rebuilt atrioventricular leaflets, closed: muscle and lining keep clear of them, so the wall
# never pokes through a leaflet near its annulus (seen from above as a sawtooth edge)
D_lf = grid.sdf(*join_arrays([lf.mesh()[:2] for lf in leaflets.values()]))
M = subtract(U, D['lv'] - ENDO, D['rv'] - ENDO, D['la'] - 0.5, D['ra'] - 0.5, D['law'], D['raw'], D['ao'] + 0.3, D['pt'] + 0.3,
             valve_cuts, F_skel - 0.3, D['cor'] - 0.2, D['pap'] - 0.2, D_lf - 0.5)
sep_region = intersect(D['lv'] - 13.0, D['rv'] - 13.0)
F_sep = intersect(M, sep_region)
F_lvw = subtract(intersect(M, D['lv'] - 12.5), sep_region)
F_rvw = subtract(M, D['lv'] - 12.5, sep_region)
log('myocardium fields ready')

# Endocardium: 1 mm lining outside each cavity where there is wall behind it.
def lining(cav, wall_near):
    return intersect(np.maximum(cav - ENDO, -cav), wall_near)


F_endo = union(
    lining(D['lv'], U_outer + 0.5),
    lining(D['rv'], U_outer + 0.5),
    lining(D['la'], D['law'] - 2.0),
    lining(D['ra'], D['raw'] - 2.0),
)
F_endo = subtract(F_endo, intersect(valve_cuts, union(D['lv'], D['rv']) - 6.0), orifice(valves['mitral']), orifice(valves['tricuspid']), D['leaf'], F_skel, D_lf - 0.4)

# Atrial walls re-meshed so they do not overlap the endocardium.
ATRIAL = 2.4
orifices_la = union(D['pv'] + 0.2, orifice(valves['mitral']))
orifices_ra = union(D['cav_v'] + 0.2, orifice(valves['tricuspid']), D['cor'] + 0.2)
F_law = subtract(blur(union(D['law'], D['la'] - ATRIAL), 1, passes=1), D['la'] - ENDO, F_skel, orifices_la, U_outer + 0.6, D['ao'] + 0.3, D['pt'] + 0.3, D_lf - 0.5)
F_raw = subtract(blur(union(D['raw'], D['ra'] - ATRIAL), 1, passes=1), D['ra'] - ENDO, F_skel, orifices_ra, U_outer + 0.6, D['ao'] + 0.3, D['pt'] + 0.3, D_lf - 0.5)
del D_lf

# ---------------------------------------------------------------------------
# Epicardial fat and epicardium
# ---------------------------------------------------------------------------

H = union(M, F_sep, F_law, F_raw)
H = union(H, D['lv'] - LV_WALL + 0.5, D['rv'] - RV_WALL + 0.5)  # outer envelope incl. endocardium
# the atria are hollow in H; fill them (walls + cavities, closed over the gap between the source
# cavity and wall meshes) so no fat is grown inside an atrium
A_solid = closing(grid, union(F_law, F_raw, D['la'], D['ra']), 5.0)
H = union(H, A_solid)
ax_x, ax_y, ax_z = grid.point_coords()
L_ax = float((valves['mitral']['center'] - lv_apex_cav) @ lv_axis)
axial = ((ax_x[:, None, None] - lv_apex_cav[0]) * lv_axis[0] + (ax_y[None, :, None] - lv_apex_cav[1]) * lv_axis[1]
         + (ax_z[None, None, :] - lv_apex_cav[2]) * lv_axis[2]) / L_ax
taper = np.clip(axial, 0, 1).astype(np.float32)  # 0 at the apex, 1 at the base
del axial
# 0 over the apical fifth, rising to 1 by the middle of the ventricles
fade = np.clip((taper - 0.22) / 0.45, 0, 1).astype(np.float32)


def smax(a, b, k):
    return -smooth_union(-a, -b, k)


# Epicardial fat lies in the grooves under the visceral pericardium: it fills the coronary
# sulcus, where the atria and the roots of the great arteries meet the ventricles, and the
# interventricular grooves where the two ventricles meet, narrowing towards the apex and gone
# over its last fifth; a narrow strip follows the acute margin. The free walls stay bare.
# Each groove is a region around the crease between two envelopes (within ``w`` mm of both).
J_av = np.maximum(union(A_solid, D['ao'] - 0.5, D['pt'] - 0.5), U_outer)
del A_solid
J_iv = np.maximum(D['lv'] - LV_WALL, D['rv'] - RV_WALL)
R_av = J_av - 6.5
R_iv = J_iv - (7.0 * fade - 1.0)
del J_av, J_iv
# measured from a smoothed wall, so small bumps in the muscle do not break the fat into crumbs
Hs = blur(H, 2, passes=2)
# the grooves fill level with the walls on either side, then a soft pad stands a little proud
fill = np.maximum(closing(grid, H, 6.0), -(H + 0.4))
F_av = smax(np.minimum(fill, Hs - 1.3), R_av, 1.5)
F_iv = smax(np.minimum(fill, Hs - (0.2 + 0.9 * fade)), R_iv, 1.5)
# the coronary vessels in the grooves run in the fat; their branches over the free walls do not
av_ids = ['heart.coronary.left-main', 'heart.coronary.rca', 'heart.coronary.circumflex', 'heart.coronary-sinus']
iv_ids = ['heart.coronary.posterior-interventricular', 'heart.vein.great-cardiac', 'heart.vein.middle-cardiac']
D_av = np.maximum(grid.sdf(*join_arrays([S(m) for m in av_ids])), 0)
band = smax(D_av - (2.4 + 2.2 * taper), Hs - (0.8 + 0.8 * taper), 1.2)
F_cor = smax(band, np.minimum(R_av, R_iv) - 2.5, 1.5)
# Posterior groove, thinning towards the apex.
D_iv = np.maximum(grid.sdf(*join_arrays([S(m) for m in iv_ids])), 0)
F_ivs = smax(D_iv - (1.5 + 2.6 * fade), np.minimum(fill, Hs - (0.6 + 1.1 * fade)), 1.0)
F_ivs = smax(F_ivs, 1.0 - 6.0 * fade, 1.0)
# The LAD descends almost perpendicular to this model's LV axis. Taper
# along its own descent instead. Follow the widest lumen at each height
# so small diagonal branches do not grow loops over the free walls.
D_lad = grid.sdf(*S('heart.coronary.lad'))
depth = D_lad.min(axis=(0, 1))
levels = np.flatnonzero(depth < -0.45)
ix, iy = np.unravel_index(D_lad.reshape(-1, len(ax_z)).argmin(axis=0)[levels], grid.shape[:2])
spine = smooth_polyline(np.stack([ax_x[ix], ax_y[iy], ax_z[levels]], axis=1), 12)
z0, z1 = spine[0, 2], spine[-1, 2]
lad_fade = np.clip(((ax_z - z0) / (z1 - z0) - 0.24) / 0.50, 0, 1).astype(np.float32)
sx, sy = [np.interp(ax_z, spine[:, 2], a) for a in spine[:, :2].T]
radial = np.hypot(ax_x[:, None, None] - sx, ax_y[None, :, None] - sy).astype(np.float32)
radial = np.hypot(radial, np.maximum(ax_z - z1, 0).astype(np.float32))
pad = smax(radial - (3.4 + 3.2 * lad_fade), Hs - (0.8 + 1.0 * lad_fade), 1.6)
F_ivs = np.minimum(F_ivs, smax(pad, 1.0 - 6.0 * lad_fade, 1.0))
D_iv = np.minimum(D_iv, np.maximum(D_lad, 0))
del D_lad, radial, pad
del band, R_av, R_iv, fill
# the acute margin: a narrow, thin strip along the right marginal vessels, gone towards the apex
D_rm = np.maximum(grid.sdf(*join_arrays([S(m) for m in ('heart.coronary.right-marginal', 'heart.vein.right-marginal') if m in src])), 0)
F_rm = smax(D_rm - (1.6 + 1.4 * fade), Hs - (0.3 + 0.6 * fade), 1.0)
F_rm = smax(F_rm, 1.5 - 9.0 * fade, 1.0)
del D_rm, taper, fade
F_fat = union(F_av, F_iv, F_cor, F_ivs, F_rm)
del F_av, F_iv, F_cor, F_ivs, F_rm
# outside the heart wall (overlapping it slightly so no seam opens at the border)
F_fat = smax(F_fat, -(H + 0.8), 0.8)
# the groove vessels lie in the fat with their crowns showing: over each one the fat falls
# away in a shallow trough (cut along the outward normal, widening with height above the vessel)
D_gv = np.minimum(D_av, D_iv)
del D_av, D_iv
near = np.where(F_fat < 2.0)
Pn = np.stack([ax_x[near[0]], ax_y[near[1]], ax_z[near[2]]], axis=1)
nrm = grid.gradient(Hs, Pn)
trough = np.full(len(Pn), 1e3, np.float32)
for h in np.arange(0.0, 8.01, 0.5):
    trough = np.minimum(trough, grid.sample(D_gv, Pn - nrm * h) - (0.12 + 0.16 * h))
F_fat[near] = smax(F_fat[near], -trough, 0.8).astype(np.float32)
del near, Pn, nrm, trough, D_gv, Hs
F_fat = blur(F_fat, 1, passes=3)
F_fat = subtract(F_fat, D['cor'] + 0.1, D['ao'], D['pt'], D['cav_v'], D['pv'], D['la'], D['ra'])
# soft lobulation: shallow, rounded creases between 7 mm lobules, under the smooth serous film
near = np.where(np.abs(F_fat) < 2.4)
Pn = np.stack([ax_x[near[0]], ax_y[near[1]], ax_z[near[2]]], axis=1)
f1, f2 = worley3(Pn, 7.0, seed=11)
crease = np.clip((f2 - f1) / 2.4, 0, 1)
crease = 1.0 - crease * crease * (3.0 - 2.0 * crease)
F_fat[near] += (0.07 * crease + 0.02 * (f1 / 7.0)).astype(np.float32)
del near, Pn, f1, f2, crease
E = blur(union(H, F_fat, D['cor'] - 0.15), 3, passes=2)
EPI = 1.0
F_epi = subtract(np.maximum(E - EPI, -E), D['ao'], D['pt'], D['cav_v'], D['pv'])
log('fat and epicardium ready')

# ---------------------------------------------------------------------------
# Pericardium: fibrous sac lined by parietal serous pericardium
# ---------------------------------------------------------------------------

z_cut = valves['aortic']['center'][2] + 36.0
_, _, zz = grid.point_coords()
vessels = union(D['ao'], D['pt'], D['cav_v'], D['pv'])
sleeve_thick = np.clip((z_cut - zz) / 18.0, 0.0, 1.0)[None, None, :] * 2.6  # tapers to zero at z_cut
roots = intersect(vessels - sleeve_thick, grid.mask_halfspace([0, 0, z_cut], [0, 0, 1]))
P_in = closing(grid, union(E - 2.6, roots), 7.0)
P_in = blur(P_in, 3, passes=3)
P_in = intersect(P_in, grid.mask_halfspace([0, 0, z_cut], [0, 0, 1]))
up = None
SER, FIB = 1.0, 1.6
F_ser = subtract(np.maximum(P_in - SER, -P_in), vessels)
F_fib = subtract(np.maximum(P_in - SER - FIB, -(P_in - SER)), vessels)
del P_in, up, roots

# ---------------------------------------------------------------------------
# Meshing helpers
# ---------------------------------------------------------------------------

coll = bpy.context.scene.collection
objects = {}


def add_mesh(mid, V, T, target=None):
    if len(T) == 0:
        fail(f'{mid}: empty mesh')
    o = make_object(mid, V, T, coll)
    if target:
        decimate(o, target)
    objects[mid] = o
    log('mesh', mid, len(o.data.vertices), 'verts', len(o.data.polygons), 'faces')
    return o


def field_mesh(mid, F, target, smooth=2, min_faces=60):
    V, T = grid.to_mesh(F, 0.0, smooth=smooth, min_faces=min_faces)
    return add_mesh(mid, V, T, target)


field_mesh('heart.lv.myocardium', F_lvw, 90000)
field_mesh('heart.rv.myocardium', F_rvw, 60000)
field_mesh('heart.septum.muscular', F_sep, 26000)
field_mesh('heart.la.wall', F_law, 30000)
field_mesh('heart.ra.wall', F_raw, 30000)
field_mesh('heart.endocardium', F_endo, 60000, smooth=1)
field_mesh('heart.epicardial-fat', F_fat, 90000, smooth=3, min_faces=1500)
field_mesh('heart.epicardium', F_epi, 50000, smooth=1)
field_mesh('heart.pericardium.serous-parietal', F_ser, 26000, smooth=1)
field_mesh('heart.pericardium.fibrous', F_fib, 26000, smooth=1)
field_mesh('heart.fibrous-skeleton', F_skel, 14000)
del F_fat, F_epi, F_ser, F_fib

# ---------------------------------------------------------------------------
# Great vessels: hollow walls welded into trees (vessels.py). The arterial roots
# carry the three sinuses of Valsalva and open at the valve, the aortic sinuses
# the coronary ostia; veins open into their atrium; every free end is cut square
# with a rounded lip that shows the wall
# ---------------------------------------------------------------------------

def coronary_ostium(mid, v):
    """Where a coronary artery leaves the aortic root: its vertex nearest the root axis."""
    Vc = S(mid)[0]
    rel = Vc - v['center']
    h = rel @ v['axis']
    r = np.linalg.norm(rel - np.outer(h, v['axis']), axis=1)
    p = Vc[np.argmin(r + np.abs(h - (v['z0'] + 0.55 * v['hc'])) * 0.5)]
    return p


def sinuses(v):
    c, n, R = v['center'], v['axis'], v['radius']
    e1, e2 = plane_basis(n)
    centres = [c + (math.cos(th) * e1 + math.sin(th) * e2) * R * 0.42 + n * (v['z0'] + 0.48 * v['hc']) for th in v['cuspAngles'].values()]
    return lambda g: [g.sphere(p, R * 0.74) for p in centres]


def root_cut(v):
    # the vessel below the valve plane, within reach of the root
    return (v['center'], v['axis'], v['radius'] * 1.6, v['z0'] - 0.2)


ostia, ostium_holes = {}, []
for key, cid, rad in (('left', 'heart.coronary.left-main', 2.1), ('right', 'heart.coronary.rca', 1.8)):
    c, n, R = ao_v['center'], ao_v['axis'], ao_v['radius']
    p = coronary_ostium(cid, ao_v)
    rel = p - c
    h = float(np.clip(rel @ n, ao_v['z0'] + 0.35 * ao_v['hc'], ao_v['z0'] + 0.8 * ao_v['hc']))
    d = unit(perp(rel, n))
    o = c + n * h + d * (R * 1.05)
    ostium_holes.append(lambda g, o=o, d=d, rad=rad: g.capsule(o - d * 6.0, o + d * 6.0, rad))
    ostia[key] = o
    log('ostium', key, 'offset from artery', round(float(np.linalg.norm(p - o)), 1), 'mm')
landmarks.update({f'ostium.{k}': p for k, p in ostia.items()})

AO, PA = 'heart.aorta.', 'heart.pulmonary-artery.'
aortic_tree = ['heart.aorta.ascending', 'heart.aorta.arch', 'heart.aorta.descending', 'heart.brachiocephalic-trunk', 'heart.left-common-carotid', 'heart.left-subclavian']
pulmonary_tree = ['heart.pulmonary-trunk', PA + 'right', PA + 'left']
vessel_trees = []
res, _ = build_vessel_tree({m: S(m) for m in aortic_tree}, 1.7, root_cuts=[root_cut(ao_v)], extra={AO + 'ascending': sinuses(ao_v)},
                           holes=ostium_holes, joins=[(AO + 'ascending', AO + 'arch'), (AO + 'arch', AO + 'descending')]
                           + [(AO + 'arch', m) for m in aortic_tree[3:]], label='aorta')
vessel_trees.append(res)
res, _ = build_vessel_tree({m: S(m) for m in pulmonary_tree}, 1.2, root_cuts=[root_cut(pv_v)], extra={'heart.pulmonary-trunk': sinuses(pv_v)},
                           joins=[(pulmonary_tree[0], m) for m in pulmonary_tree[1:]], label='pulmonary trunk')
vessel_trees.append(res)
for mid in ('heart.svc', 'heart.ivc'):
    res, _ = build_vessel_tree({mid: S(mid)}, 1.1, open_into=S('heart.ra.cavity'), label=mid)
    vessel_trees.append(res)
for k in ('right-superior', 'right-inferior', 'left-superior', 'left-inferior'):
    mid = f'heart.pulmonary-vein.{k}'
    res, _ = build_vessel_tree({mid: S(mid)}, 0.95, voxel=0.45, open_into=S('heart.la.cavity'), ends_min_len=6.0, label=mid)
    vessel_trees.append(res)

# each tree is decimated whole, then cut into its named segments, so the segments share their cut
vessel_faces = {AO + 'ascending': 20000, AO + 'arch': 18000, AO + 'descending': 12000, 'heart.brachiocephalic-trunk': 6000,
                'heart.left-common-carotid': 3000, 'heart.left-subclavian': 3000, 'heart.pulmonary-trunk': 16000,
                PA + 'right': 12000, PA + 'left': 12000, 'heart.svc': 8000, 'heart.ivc': 6000}
for tree in vessel_trees:
    tmp = make_object('vessel-tree', tree['V'], tree['T'], coll)
    decimate(tmp, sum(vessel_faces.get(m, 5000) for m in tree['parts']))
    Vt, Tt = mesh_arrays(tmp)
    delete_object(tmp)
    Gf, vgrid = tree['G'], tree['grid']
    for mid, (V, T, cap) in split_tree(Vt, Tt, tree['parts'], vgrid).items():
        o = add_mesh(mid, V, T)

        def normals(P, Q, T=T, cap=cap, Gf=Gf, vgrid=vgrid):
            if len(Q) != len(T) or not (Q == T).all():
                # Blender dropped or reordered faces: find each ring face by its corners
                rings = {tuple(sorted(t)) for t in T[cap].tolist()}
                cap = np.array([tuple(sorted(q)) in rings for q in Q.tolist()], bool)
            return tree_normals(P, Q, cap, Gf, vgrid)

        set_corner_normals(o, normals)
del vessel_trees, res

# each coronary artery leaves its sinus through the ostium: a short trunk from the wall to the artery
for key, cid, rad in (('left', 'heart.coronary.left-main', 2.0), ('right', 'heart.coronary.rca', 1.7)):
    Vc, Tc = src[cid]
    p = coronary_ostium(cid, ao_v)
    q = Vc[np.linalg.norm(Vc - p, axis=1) < 3.5].mean(axis=0) if (np.linalg.norm(Vc - p, axis=1) < 3.5).sum() > 3 else p
    o = ostia[key]
    d = unit(perp(o - ao_v['center'], ao_v['axis']))
    P = resample_polyline(catmull_rom([o + d * 0.4, o + d * 3.0, q], 8), 0.8)
    src[cid] = join_arrays([(Vc, Tc), tube(smooth_polyline(P, 2), rad, sides=16)])

# Valve leaflets and cusps, closed (base) and open (shape key)
for mid, lf in list(leaflets.items()) + list(cusps.items()):
    Vc, Tv, Vo = lf.mesh()
    add_shape_key(add_mesh(mid, Vc, Tv), 'open', Vo)
pv_meshes = [lf.mesh() for lf in pv_cusps.values()]
Vc, Tv = join_arrays([(a, t) for a, t, _ in pv_meshes])
Vo, _ = join_arrays([(o, t) for _, t, o in pv_meshes])
add_shape_key(add_mesh('heart.pulmonary-valve', Vc, Tv), 'open', Vo)

for mid in src:
    if mid in objects:
        continue
    V, T = src[mid]
    add_mesh(mid, V, T)

# ---------------------------------------------------------------------------
# Conduction system
# ---------------------------------------------------------------------------

def bvh_of(mid):
    o = objects[mid]
    V, T = mesh_arrays(o)
    return bvh_from_arrays(V, T), V


bvh_lv, Vlv = bvh_of('heart.lv.cavity')
bvh_rv, Vrv = bvh_of('heart.rv.cavity')
bvh_ra, Vra = bvh_of('heart.ra.cavity')
bvh_raw, _ = bvh_of('heart.ra.wall')
_, Vsep = bvh_of('heart.septum.muscular')


def surface_path(bvh, pts, offset, step=1.5, smooth=3):
    P = resample_polyline(catmull_rom(pts, 10), step)
    P = project_to_surface(bvh, P, offset)
    P = smooth_polyline(P, smooth)
    return P


def tubes(parts):
    return join_arrays(parts)


# Sinuatrial node: a crescent in the sulcus terminalis at the SVC–RA junction,
# subepicardial, curving from anteromedial to lateral and tailing down the crista terminalis
Vsvc = S('heart.svc')[0]
svc_low = Vsvc[Vsvc[:, 2] <= np.percentile(Vsvc[:, 2], 8)].mean(axis=0)
Vivc = S('heart.ivc')[0]
ivc_top = Vivc[Vivc[:, 2] >= np.percentile(Vivc[:, 2], 92)].mean(axis=0)
_, svc_axes, _ = principal_axes(Vsvc)
svc_up = svc_axes[0] if svc_axes[0][2] > 0 else -svc_axes[0]
svc_base = Vsvc[(Vsvc - svc_low) @ svc_up < 6.0]
svc_r = float(np.median(np.linalg.norm(perp(svc_base - svc_low, svc_up), axis=1)))


def around_svc(d, h):
    return svc_low + unit(perp(np.asarray(d, dtype=np.float64), svc_up)) * (svc_r + 0.5) + svc_up * h


crista = unit(ivc_top - svc_low)
sa_ctrl = [around_svc([0.3, -1.0, 0.0], 3.0), around_svc([-0.7, -0.75, 0.0], 0.8), around_svc([-1.0, -0.15, 0.0], -3.0)]
sa_ctrl.append(sa_ctrl[-1] + crista * 9.0)
sa_pts = resample_polyline(catmull_rom(sa_ctrl, 10), 0.8)
sa_pts = smooth_polyline(project_to_surface(bvh_raw, sa_pts, -1.0), 3)
sa_nrm = np.array([np.array(bvh_raw.find_nearest(Vector(p))[1]) for p in sa_pts])
s_sa = np.linspace(0, 1, len(sa_pts))
# an oval body at the junction of the superior vena cava and the right atrium, its long axis
# along the crista terminalis (the node is 1-2 cm long and a few millimetres wide)
k_sa = len(sa_pts) // 3
sa_c = sa_pts[k_sa]
sa_n = unit(sa_nrm[k_sa])
sa_dir = unit(perp(sa_pts[min(k_sa + 3, len(sa_pts) - 1)] - sa_pts[max(k_sa - 3, 0)], sa_n))
sa_mesh = ellipsoid(sa_c, np.array([np.cross(sa_n, sa_dir), sa_n, sa_dir]), [2.1, 1.2, 5.2])
landmarks['saNode'] = sa_c

# Coronary sinus ostium: CS vertex nearest the RA cavity
Vcs = S('heart.coronary-sinus')[0]
cs_ost = Vcs[np.argmin([bvh_ra.find_nearest(Vector(p))[3] for p in Vcs])]
sept = valves['tricuspid']['leaflets']['heart.tricuspid.septal-cusp']['annulus']
ao_c = valves['aortic']['center']
sept_ant = sept[np.argmin(np.linalg.norm(sept - ao_c, axis=1))]
# Atrioventricular node: a small flat oval at the apex of the triangle of Koch, near the central fibrous body
av_c = cs_ost + 0.72 * (sept_ant - cs_ost)
av_c = project_to_surface(bvh_ra, [av_c], 1.0)[0]
av_n = unit(np.array(bvh_ra.find_nearest(Vector(av_c))[1]))
av_dir = unit(perp(sept_ant - cs_ost, av_n))
av_mesh = ellipsoid(av_c, np.array([np.cross(av_n, av_dir), av_n, av_dir]), [2.6, 1.3, 4.0])
landmarks['avNode'] = av_c
landmarks['csOstium'] = cs_ost

# Bundle of His: from the AV node through the central fibrous body to the crest of the muscular septum
Vsep_crest = Vsep[np.argmin(np.linalg.norm(Vsep - ao_c, axis=1))]
crest = Vsep_crest
his_pts = smooth_polyline(resample_polyline(catmull_rom([av_c, right_trigone, crest], 8), 0.8), 2)
his_mesh = tube(his_pts, np.linspace(1.0, 0.85, len(his_pts)), sides=12)
landmarks['hisEnd'] = crest

# Left bundle: a short broad trunk down the LV septal surface that splits into
# anterior and posterior fascicles (to the papillary muscles) and a septal fascicle
lv_sep_dir = normalize(C['rv'] - C['lv'])
lv_side = normalize(np.cross(lv_axis, lv_sep_dir))


def lv_septal_point(frac, lateral):
    p = valves['mitral']['center'] + (lv_apex_cav - valves['mitral']['center']) * frac
    return p + lv_sep_dir * 30.0 + lv_side * lateral


Vpa = S('heart.lv.papillary.anterior')[0]
Vpp = S('heart.lv.papillary.posterior')[0]
pa_base = Vpa[np.argmin(np.linalg.norm(Vpa - lv_apex_cav, axis=1))]
pp_base = Vpp[np.argmin(np.linalg.norm(Vpp - lv_apex_cav, axis=1))]
ant_sign = 1.0 if (pa_base - valves['mitral']['center']) @ lv_side > 0 else -1.0
lbb_split = project_to_surface(bvh_lv, [lv_septal_point(0.24, 0.0)], 1.2)[0]
lbb_trunk = surface_path(bvh_lv, [crest, lv_septal_point(0.12, 0.0), lbb_split], 1.2)
lbb_ant = surface_path(bvh_lv, [lbb_split, lv_septal_point(0.45, 10.0 * ant_sign), pa_base], 1.2)
lbb_post = surface_path(bvh_lv, [lbb_split, lv_septal_point(0.45, -10.0 * ant_sign), pp_base], 1.2)
lbb_sept = surface_path(bvh_lv, [lbb_split, lv_septal_point(0.62, 0.0)], 1.2)
lbb_mesh = join_arrays([
    tube(lbb_trunk, np.linspace(1.05, 0.85, len(lbb_trunk)), sides=10),
    tube(lbb_ant, np.linspace(0.8, 0.42, len(lbb_ant)), sides=8),
    tube(lbb_post, np.linspace(0.8, 0.42, len(lbb_post)), sides=8),
    tube(lbb_sept, np.linspace(0.62, 0.36, len(lbb_sept)), sides=8),
])

# Right bundle: down the RV septal surface, across the moderator band to the anterior papillary muscle
Vra_pap = S('heart.rv.papillary.anterior')[0]
rv_pa_base = Vra_pap[np.argmin(np.linalg.norm(Vra_pap - rv_apex_cav, axis=1))]
mb_sept = valves['tricuspid']['center'] + (rv_apex_cav - valves['tricuspid']['center']) * 0.55
mb_sept = project_to_surface(bvh_rv, [mb_sept + lv_sep_dir * 25.0], -0.5)[0]
mb_pts = resample_polyline(catmull_rom([mb_sept, (mb_sept + rv_pa_base) / 2 + rv_axis * 2.0, rv_pa_base], 8), 1.0)
mb_mesh = tube(mb_pts, np.concatenate([np.linspace(3.2, 2.2, len(mb_pts) // 2), np.linspace(2.2, 2.8, len(mb_pts) - len(mb_pts) // 2)]), sides=14)
rbb_a = surface_path(bvh_rv, [crest, (crest + mb_sept) / 2 + lv_sep_dir * 5.0, mb_sept], 1.0)
rbb_pts = smooth_polyline(np.vstack([rbb_a, mb_pts[1:]]), 2)
rbb_mesh = tube(rbb_pts, np.linspace(0.85, 0.6, len(rbb_pts)), sides=10)
landmarks['moderatorBand'] = mb_pts[len(mb_pts) // 2]

# Purkinje network: a branching tree of fine fibres grown under the endocardium of
# both ventricles from the fascicles (LV) and the moderator band and right bundle (RV)
rng = np.random.default_rng(7)


def attractors(Vcav, axis, base_c, apex, avoid, spacing=3.0, top=0.82):
    h = (Vcav - apex) @ axis
    L = (base_c - apex) @ axis
    cand = Vcav[h < top * L]
    for a in avoid:
        cand = cand[np.linalg.norm(cand - a, axis=1) > 16.0]
    cand = cand[rng.permutation(len(cand))]
    keep = []
    for p in cand:
        if all(np.linalg.norm(p - q) > spacing for q in keep[-400:]):
            keep.append(p)
    return np.array(keep)


lv_roots = [lbb_ant[len(lbb_ant) // 2], lbb_ant[-1], lbb_post[len(lbb_post) // 2], lbb_post[-1], lbb_sept[-1]]
rv_roots = [mb_pts[-1], rbb_a[int(len(rbb_a) * 0.75)], rbb_a[-1]]
pk_parts = []
for bvh, Vcav, axis, base_c, apex, roots_, avoid in (
        (bvh_lv, Vlv, lv_axis, valves['mitral']['center'], lv_apex_cav, lv_roots, [valves['aortic']['center']]),
        (bvh_rv, Vrv, rv_axis, valves['tricuspid']['center'], rv_apex_cav, rv_roots, [valves['pulmonary']['center']])):
    A_pts = attractors(Vcav, axis, base_c, apex, avoid)
    nodes, parent = purkinje_tree(bvh, A_pts, project_to_surface(bvh, roots_, 0.7), offset=0.7)
    log('purkinje', len(A_pts), 'attractors ->', len(nodes), 'nodes')
    pk_parts.append(tree_tubes(nodes, parent))
pk_mesh = join_arrays(pk_parts)

add_mesh('heart.conduction.sa-node', *sa_mesh)
add_mesh('heart.conduction.av-node', *av_mesh)
add_mesh('heart.conduction.av-bundle', *his_mesh)
add_mesh('heart.conduction.left-bundle', *lbb_mesh)
add_mesh('heart.conduction.right-bundle', *rbb_mesh)
add_mesh('heart.conduction.purkinje', *pk_mesh)
add_mesh('heart.septomarginal-trabecula', *mb_mesh)

# ---------------------------------------------------------------------------
# Chordae tendineae: smooth tapering cords from the papillary tips to the free
# edges (paired, splitting near the leaflet) and to the leaflet undersurfaces
# ---------------------------------------------------------------------------

def tips(pap_id, axis):
    Vp = S(pap_id)[0]
    h = Vp @ axis
    return Vp[h >= np.percentile(h, 94)].mean(axis=0)


def attachments(edge_u, struts):
    out = []
    for mid, us in edge_u.items():
        lf = leaflets[mid]
        out += [(lf.underside(u, 0.93, 'closed', 0.15), lf.underside(u, 0.93, 'open', 0.15), 'edge',
                 lf.down(u, 0.93, 'closed'), lf.down(u, 0.93, 'open')) for u in us]
    for mid, uvs in struts.items():
        lf = leaflets[mid]
        out += [(lf.underside(u, v, 'closed', 0.15), lf.underside(u, v, 'open', 0.15), 'strut',
                 lf.down(u, v, 'closed'), lf.down(u, v, 'open')) for u, v in uvs]
    return out


chordae_specs = {
    'heart.chordae.mitral': (
        ['heart.lv.papillary.anterior', 'heart.lv.papillary.posterior'], valves['mitral']['axis'],
        {'heart.mitral.anterior-cusp': np.linspace(0.15, 0.85, 6), 'heart.mitral.posterior-cusp': np.linspace(0.1, 0.9, 8)},
        {'heart.mitral.anterior-cusp': [(0.3, 0.55), (0.7, 0.55)], 'heart.mitral.posterior-cusp': [(0.3, 0.4), (0.7, 0.4)]}),
    'heart.chordae.tricuspid': (
        ['heart.rv.papillary.anterior', 'heart.rv.papillary.posterior', 'heart.rv.papillary.septal'], valves['tricuspid']['axis'],
        {'heart.tricuspid.anterior-cusp': np.linspace(0.15, 0.85, 6), 'heart.tricuspid.posterior-cusp': np.linspace(0.15, 0.85, 6),
         'heart.tricuspid.septal-cusp': np.linspace(0.2, 0.8, 4)},
        {m: [(0.5, 0.45)] for m in tricuspid_ids}),
}
for cid, (paps, axis, edge_u, struts) in chordae_specs.items():
    Vc, Tc, Vo, ncords = chordae_set([tips(p, axis) for p in paps], attachments(edge_u, struts), axis)
    add_shape_key(add_mesh(cid, Vc, Tc), 'open', Vo)
    log('chordae', cid, ncords, 'cords')

# ---------------------------------------------------------------------------
# Runtime attributes
# ---------------------------------------------------------------------------

origin = np.mean([C['lv'], C['rv'], C['la'], C['ra']], axis=0)
sa = landmarks['saNode']
sep_field = F_sep

for mid, o in objects.items():
    V = obj_vertices(o)
    d = np.stack([np.clip(grid.sample(D[k], V), -24, 24) for k in ('lv', 'rv', 'la', 'ra')], axis=1)
    set_point_attribute(o, '_DCAV', d)
    tissue = structures[mid]['tissue']
    if tissue in ('myocardium', 'atrial-wall', 'papillary', 'conduction', 'endocardium', 'epicardium', 'fat'):
        # Transmural depth: 0 at the endocardium, 1 at the epicardium
        d_endo = np.maximum(np.minimum(d[:, 0], d[:, 1]), 0)
        d_epi = np.maximum(-grid.sample(U_outer, V), 0)
        depth = np.clip(d_endo / np.maximum(d_endo + d_epi, 1e-3), 0, 1)
        # Long-axis position: 0 at the mitral annulus plane, 1 at the LV apex
        L = (valves['mitral']['center'] - lv_apex_cav) @ lv_axis
        axial = np.clip(1 - ((V - lv_apex_cav) @ lv_axis) / L, -0.2, 1.2)
        d_sep = np.clip(grid.sample(sep_field, V), 0, 80)
        d_sa = np.linalg.norm(V - sa, axis=1)
        set_point_attribute(o, '_ELEC', np.stack([d_sa, axial, depth, d_sep], axis=1))
        if tissue in ('myocardium', 'papillary'):
            radial = V - lv_apex_cav
            radial -= np.outer(radial @ lv_axis, lv_axis)
            radial /= np.maximum(np.linalg.norm(radial, axis=1, keepdims=True), 1e-6)
            circ = np.cross(lv_axis[None, :], radial)
            alpha = np.radians(60.0 - 120.0 * depth)
            fiber = np.cos(alpha)[:, None] * circ + np.sin(alpha)[:, None] * lv_axis[None, :]
            set_point_attribute(o, '_FIBER', fiber)
        if tissue == 'atrial-wall':
            c = C['la'] if 'la.' in mid else C['ra']
            radial = V - c
            radial[:, 2] = 0
            radial /= np.maximum(np.linalg.norm(radial, axis=1, keepdims=True), 1e-6)
            set_point_attribute(o, '_FIBER', np.cross([0, 0, 1.0], radial))
    if mid == 'heart.epicardial-fat':
        # how far the fat stands out from the heart wall (mm): thin at its edges, where it fades into the muscle
        set_point_attribute(o, '_FATH', np.clip(grid.sample(H, V), 0, 8))
    if mid.startswith(('heart.coronary', 'heart.vein', 'heart.coronary-sinus')):
        ref = valves['aortic']['center'] if mid.startswith('heart.coronary.') else landmarks['csOstium']
        set_point_attribute(o, '_PATH', np.linalg.norm(V - ref, axis=1))

# ---------------------------------------------------------------------------
# Flow paths (centrelines) for blood particles
# ---------------------------------------------------------------------------

def vessel_centerline(mid, start_hint, step=2.0, max_steps=200):
    V, T = mesh_arrays(objects[mid])
    E = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    A, B = V[E[:, 0]], V[E[:, 1]]
    c, axes, _ = principal_axes(V)
    p = V[np.argmin(np.linalg.norm(V - start_hint, axis=1))]
    d = axes[0] if (c - p) @ axes[0] > 0 else -axes[0]
    pts, radii = [], []
    for _ in range(max_steps):
        q = p + d * step
        sa_ = (A - q) @ d
        sb_ = (B - q) @ d
        cross = (sa_ * sb_) < 0
        if not cross.any():
            break
        t = sa_[cross] / (sa_[cross] - sb_[cross])
        X = A[cross] + (B[cross] - A[cross]) * t[:, None]
        X = X[np.linalg.norm(X - q, axis=1) < 22.0]
        if len(X) < 6:
            break
        nc = X.mean(axis=0)
        r = float(np.median(np.linalg.norm(X - nc, axis=1)))
        nd = normalize(nc - (pts[-1] if pts else p))
        d = normalize(0.6 * d + 0.4 * nd)
        pts.append(nc)
        radii.append(r)
        p = nc
    return np.array(pts), np.array(radii)


def chamber_path(points, cav_field, step=2.0):
    P = resample_polyline(catmull_rom(points, 12), step)
    r = np.clip(-grid.sample(cav_field, P), 2.0, 22.0)
    return P, r


paths = {}
ao_pts, ao_r = vessel_centerline('heart.aorta.ascending', valves['aortic']['center'])
arch_pts, arch_r = vessel_centerline('heart.aorta.arch', ao_pts[-1] if len(ao_pts) else valves['aortic']['center'])
desc_pts, desc_r = vessel_centerline('heart.aorta.descending', arch_pts[-1] if len(arch_pts) else ao_c)
paths['aorta'] = (np.vstack([valves['aortic']['center'][None], ao_pts, arch_pts, desc_pts]), np.concatenate([[valves['aortic']['radius']], ao_r, arch_r, desc_r]))
pt_pts, pt_r = vessel_centerline('heart.pulmonary-trunk', valves['pulmonary']['center'])
paths['pulmonaryTrunk'] = (np.vstack([valves['pulmonary']['center'][None], pt_pts]), np.concatenate([[valves['pulmonary']['radius']], pt_r]))
for side in ('right', 'left'):
    pts, r = vessel_centerline(f'heart.pulmonary-artery.{side}', pt_pts[-1])
    paths[f'pa_{side}'] = (np.vstack([pt_pts[-1][None], pts]), np.concatenate([[pt_r[-1]], r]))
for key in ('right-superior', 'right-inferior', 'left-superior', 'left-inferior'):
    mid = f'heart.pulmonary-vein.{key}'
    Vv = S(mid)[0]
    far = farthest(Vv, C['la'])
    pts, r = vessel_centerline(mid, far)
    la_pts, la_r = chamber_path([pts[-1] if len(pts) else far, C['la'], valves['mitral']['center']], D['la'])
    paths[f'pv_{key}'] = (np.vstack([pts, la_pts]), np.concatenate([r, la_r]))
svc_pts, svc_r = vessel_centerline('heart.svc', farthest(Vsvc, C['ra']))
ivc_pts, ivc_r = vessel_centerline('heart.ivc', farthest(Vivc, C['ra']))
for key, (pts, r) in {'svc': (svc_pts, svc_r), 'ivc': (ivc_pts, ivc_r)}.items():
    ra_pts, ra_r = chamber_path([pts[-1], C['ra'], valves['tricuspid']['center']], D['ra'])
    paths[key] = (np.vstack([pts, ra_pts]), np.concatenate([r, ra_r]))
lv_mid = lv_apex_cav + 0.38 * (valves['mitral']['center'] - lv_apex_cav)
paths['lvInflow'] = chamber_path([valves['mitral']['center'], lv_mid + (valves['mitral']['center'] - valves['aortic']['center']) * 0.15, lv_apex_cav + lv_axis * 14.0], D['lv'])
paths['lvOutflow'] = chamber_path([lv_apex_cav + lv_axis * 14.0, lv_mid - (valves['mitral']['center'] - valves['aortic']['center']) * 0.2, valves['aortic']['center']], D['lv'])
rv_mid = rv_apex_cav + 0.4 * (valves['tricuspid']['center'] - rv_apex_cav)
paths['rvInflow'] = chamber_path([valves['tricuspid']['center'], rv_mid, rv_apex_cav + rv_axis * 10.0], D['rv'])
paths['rvOutflow'] = chamber_path([rv_apex_cav + rv_axis * 10.0, (rv_mid + valves['pulmonary']['center']) / 2, valves['pulmonary']['center']], D['rv'])

# Coronary paths: ostia outward (for the dashes and tracer particles)

# ---------------------------------------------------------------------------
# Standard section planes (model mm, normals point to the half that is cut away)
# ---------------------------------------------------------------------------

base_c = valves['mitral']['center']
apex_epi = lv_apex_cav - lv_axis * (LV_WALL + 1.0)
L_lv = float(np.linalg.norm(base_c - apex_epi))
n4 = normalize(np.cross(valves['tricuspid']['center'] - apex_epi, base_c - apex_epi))
if n4[1] > 0:
    n4 = -n4  # cut away the anterior half; view from the front


def rot_about(v, axis, ang):
    return rotate_about_axis([v], np.zeros(3), axis, ang)[0]


n2a = rot_about(n4, lv_axis, math.radians(60))
n2b = rot_about(n4, lv_axis, math.radians(-60))
def rv_cut_amount(n):
    Vr = S('heart.rv.cavity')[0]
    return np.mean(np.abs((Vr - base_c) @ n) < 4.0)
n2 = n2a if rv_cut_amount(n2a) < rv_cut_amount(n2b) else n2b
if n2[1] > 0:
    n2 = -n2
nplax = normalize(np.cross(valves['aortic']['center'] - apex_epi, base_c - apex_epi))
if (C['rv'] - base_c) @ nplax < 0:
    nplax = -nplax  # remove the side with the RV body so the LV long axis shows
sax_n = -lv_axis  # cut away the apical part; camera looks from the apex towards the base

# At mid-ventricle the LV cavity curves away from the mitral-to-apex
# line. Cut perpendicular to the cavity's own long axis, through the
# bellies of both muscles, just apical to the branching tips.
_, lv_axes, _ = principal_axes(S('heart.lv.cavity')[0])
pap_n = lv_axes[0] if lv_axes[0] @ sax_n > 0 else -lv_axes[0]


planes = {
    'four-chamber': {'point': (base_c + valves['tricuspid']['center'] + apex_epi) / 3, 'normal': n4},
    'two-chamber': {'point': (base_c + apex_epi) / 2, 'normal': n2},
    'plax': {'point': (base_c + valves['aortic']['center'] + apex_epi) / 3, 'normal': nplax},
    'sax-mitral': {'point': base_c - lv_axis * (0.14 * L_lv), 'normal': sax_n},
    'sax-papillary': {'point': base_c - lv_axis * (0.59 * L_lv), 'normal': pap_n},
    'sax-apical': {'point': base_c - lv_axis * (0.78 * L_lv), 'normal': sax_n},
}

# Superior view of the cardiac base: a plane fitted through the four valves and
# lifted just clear of the highest cusp, removing the atria and great vessels
nb = normalize(sum(normalize(v['axis']) for v in valves.values()))
sl_tops = [v['center'] + v['axis'] * (v['z0'] + v['hc']) for v in (ao_v, pv_v)]
_, b_axes, _ = principal_axes(np.vstack([rings['mitral'], rings['tricuspid'], rings['aortic'], rings['pulmonary']]))
nbase = b_axes[2] if b_axes[2] @ nb > 0 else -b_axes[2]
# The pulmonary valve sits higher than the aortic, so one plane square to the base would leave a tall
# aortic root standing over its cusps. Tilt the plane (as little as possible) about the line joining the
# two semilunar valve tops, so both roots are cut just above their cusps and both are seen nearly en face.
d_sl = normalize(sl_tops[1] - sl_tops[0])
n_cut = normalize(nbase - d_sl * (nbase @ d_sl))
cusp_pts = np.vstack([lf.closed.reshape(-1, 3) for lf in list(cusps.values()) + list(pv_cusps.values())] + sl_tops)
h_top = float((cusp_pts @ n_cut).max()) + 1.2
# the closed atrioventricular leaflets must stay whole below it
av_pts = np.vstack([lf.closed.reshape(-1, 3) for lf in leaflets.values()])
h_top = max(h_top, float((av_pts @ n_cut).max()) + 1.0)
log(f'base plane tilted {math.degrees(math.acos(float(np.clip(n_cut @ nbase, -1, 1)))):.1f} deg from the valve plane')
planes['base'] = {'point': n_cut * h_top, 'normal': n_cut}

# ---------------------------------------------------------------------------
# Export: centre, metres, one GLB per layer
# ---------------------------------------------------------------------------

S_M = 0.001
for o in objects.values():
    V = obj_vertices(o)
    o.data.vertices.foreach_set('co', ((V - origin) * S_M).astype(np.float32).ravel())
    if o.data.shape_keys:
        for kb in o.data.shape_keys.key_blocks:
            K = np.empty(len(kb.data) * 3, dtype=np.float64)
            kb.data.foreach_get('co', K)
            K = K.reshape(-1, 3)
            if kb.name == 'Basis':
                kb.data.foreach_set('co', ((V - origin) * S_M).astype(np.float32).ravel())
            else:
                kb.data.foreach_set('co', ((K - origin) * S_M).astype(np.float32).ravel())
    o.data.update()


def to_gltf(p):
    p = (np.asarray(p, dtype=np.float64) - origin) * S_M
    return np.array([p[..., 0], p[..., 2], -p[..., 1]]).T if p.ndim > 1 else np.array([p[0], p[2], -p[1]])


def dir_gltf(v):
    v = np.asarray(v, dtype=np.float64)
    return np.array([v[0], v[2], -v[1]])


layers = collections.defaultdict(list)
for mid, o in objects.items():
    layers[structures[mid]['layer']].append(o)
for layer, objs in layers.items():
    export_glb(os.path.join(OUT, 'raw', f'{layer}.glb'), objs)
    log('exported', layer, len(objs))

def vol(mid):
    return abs(mesh_volume(*S(mid))) / 1000.0


meta = {
    'units': 'm',
    'sourceUnitsToMeters': S_M,
    'chambers': {
        'lv': {'apex': to_gltf(lv_apex_cav), 'base': to_gltf(valves['mitral']['center']), 'axis': dir_gltf(lv_axis), 'restVolume': vol('heart.lv.cavity'), 'centroid': to_gltf(C['lv'])},
        'rv': {'apex': to_gltf(rv_apex_cav), 'base': to_gltf(valves['tricuspid']['center']), 'axis': dir_gltf(rv_axis), 'restVolume': vol('heart.rv.cavity'), 'centroid': to_gltf(C['rv'])},
        'la': {'centroid': to_gltf(C['la']), 'restVolume': vol('heart.la.cavity')},
        'ra': {'centroid': to_gltf(C['ra']), 'restVolume': vol('heart.ra.cavity')},
    },
    'valves': {k: {'center': to_gltf(v['center']), 'axis': dir_gltf(v['axis']), 'radius': v['radius'] * S_M, 'ring': to_gltf(rings[k])} for k, v in valves.items()},
    'landmarks': {k: to_gltf(v) for k, v in landmarks.items()},
    'planes': {k: {'point': to_gltf(v['point']), 'normal': dir_gltf(v['normal'])} for k, v in planes.items()},
    'paths': {k: {'points': to_gltf(p), 'radii': np.asarray(r) * S_M} for k, (p, r) in paths.items() if len(p) > 1},
    'wall': {'lv': LV_WALL, 'rv': RV_WALL},
    'lvLength': L_lv * S_M,
}
write_json(os.path.join(OUT, 'meta.json'), meta)
write_json(os.path.join(OUT, 'ids.json'), sorted(objects))
log('done', len(objects), 'meshes')
