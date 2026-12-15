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



def trim(V, T, z_min=None, z_max=None):
    keep = np.ones(len(T), dtype=bool)
    if z_min is not None:
        keep &= (V[T].min(axis=1)[:, 2] >= z_min)
    if z_max is not None:
        keep &= (V[T].max(axis=1)[:, 2] <= z_max)
    V2, T2 = compact(V, T[keep])
    roots = components(V2, T2)
    face_root = roots[T2[:, 0]]
    ids = np.unique(face_root)
    # keep the piece that stays attached to the heart: lowest piece when the
    # top was trimmed, highest piece when the bottom was trimmed
    def score(r):
        P = V2[np.unique(T2[face_root == r])]
        return -P[:, 2].min() if z_max is not None else P[:, 2].max()
    best = max(ids, key=score)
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
    valve_cuts = np.minimum(valve_cuts, grid.cylinder(v['center'], away, v['radius'] * 0.98, -1.5, 45.0))

ENDO = 1.0


def orifice(v):
    return grid.cylinder(v['center'], v['axis'], v['radius'] * 0.98, -1.5, 3.0)


M = subtract(U, D['lv'] - ENDO, D['rv'] - ENDO, D['la'] - 0.5, D['ra'] - 0.5, D['law'], D['raw'], D['ao'] + 0.3, D['pt'] + 0.3,
             valve_cuts, F_skel - 0.3, D['cor'] - 0.2, D['pap'] - 0.2)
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
F_endo = subtract(F_endo, intersect(valve_cuts, union(D['lv'], D['rv']) - 6.0), orifice(valves['mitral']), orifice(valves['tricuspid']), D['leaf'], F_skel)

# Atrial walls re-meshed so they do not overlap the endocardium.
ATRIAL = 2.4
orifices_la = union(D['pv'] + 0.2, orifice(valves['mitral']))
orifices_ra = union(D['cav_v'] + 0.2, orifice(valves['tricuspid']), D['cor'] + 0.2)
F_law = subtract(blur(union(D['law'], D['la'] - ATRIAL), 1, passes=1), D['la'] - ENDO, F_skel, orifices_la, U_outer + 0.6, D['ao'] + 0.3, D['pt'] + 0.3)
F_raw = subtract(blur(union(D['raw'], D['ra'] - ATRIAL), 1, passes=1), D['ra'] - ENDO, F_skel, orifices_ra, U_outer + 0.6, D['ao'] + 0.3, D['pt'] + 0.3)

# ---------------------------------------------------------------------------
# Epicardial fat and epicardium
# ---------------------------------------------------------------------------

H = union(M, F_sep, F_law, F_raw)
H = union(H, D['lv'] - LV_WALL + 0.5, D['rv'] - RV_WALL + 0.5)  # outer envelope incl. endocardium
# the atria are hollow in H; fill them (walls + cavities, closed over the gap between the source
# cavity and wall meshes) so no fat is grown inside an atrium
A_solid = closing(grid, union(F_law, F_raw, D['la'], D['ra']), 5.0)
H = union(H, A_solid)
del A_solid
main_groove_ids = ['heart.coronary.left-main', 'heart.coronary.rca', 'heart.coronary.circumflex', 'heart.coronary.lad',
                   'heart.coronary.posterior-interventricular', 'heart.vein.great-cardiac', 'heart.vein.middle-cardiac', 'heart.coronary-sinus']
D_main = grid.sdf(*join_arrays([S(m) for m in main_groove_ids]))
groove = subtract(closing(grid, H, 6.0), H)
sleeve = intersect(D_main - 1.8, H - 3.2)
F_fat = union(groove, sleeve)
F_fat = blur(F_fat, 2, passes=2)
F_fat = intersect(F_fat, H - 5.5)
F_fat = subtract(F_fat, H, D['cor'], D['ao'], D['pt'], D['cav_v'], D['pv'], D['la'], D['ra'])
del D_main, groove, sleeve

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


def field_mesh(mid, F, target, smooth=2):
    V, T = grid.to_mesh(F, 0.0, smooth=smooth)
    return add_mesh(mid, V, T, target)


field_mesh('heart.lv.myocardium', F_lvw, 60000)
field_mesh('heart.rv.myocardium', F_rvw, 40000)
field_mesh('heart.septum.muscular', F_sep, 26000)
field_mesh('heart.la.wall', F_law, 30000)
field_mesh('heart.ra.wall', F_raw, 30000)
field_mesh('heart.endocardium', F_endo, 60000, smooth=1)
field_mesh('heart.epicardial-fat', F_fat, 40000)
field_mesh('heart.epicardium', F_epi, 50000, smooth=1)
field_mesh('heart.pericardium.serous-parietal', F_ser, 26000, smooth=1)
field_mesh('heart.pericardium.fibrous', F_fib, 26000, smooth=1)
field_mesh('heart.fibrous-skeleton', F_skel, 14000)
del F_fat, F_epi, F_ser, F_fib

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


# Sinuatrial node: anterolateral SVC–RA junction, subepicardial, along the crista terminalis
Vsvc = S('heart.svc')[0]
svc_low = Vsvc[Vsvc[:, 2] <= np.percentile(Vsvc[:, 2], 8)].mean(axis=0)
Vivc = S('heart.ivc')[0]
ivc_top = Vivc[Vivc[:, 2] >= np.percentile(Vivc[:, 2], 92)].mean(axis=0)
anterolateral = normalize(np.array([-0.75, -0.65, 0.0]))
sa_head = svc_low + anterolateral * 9.0
sa_tail = sa_head + normalize(ivc_top - svc_low) * 14.0
sa_pts = project_to_surface(bvh_raw, resample_polyline(np.array([sa_head, (sa_head + sa_tail) / 2, sa_tail]), 1.0), -1.2)
sa_pts = smooth_polyline(sa_pts, 2)
r_sa = np.linspace(2.4, 1.1, len(sa_pts))
sa_mesh = tube(sa_pts, r_sa, sides=12)
landmarks['saNode'] = sa_pts[0]

# Coronary sinus ostium: CS vertex nearest the RA cavity
Vcs = S('heart.coronary-sinus')[0]
cs_ost = Vcs[np.argmin([bvh_ra.find_nearest(Vector(p))[3] for p in Vcs])]
sept = valves['tricuspid']['leaflets']['heart.tricuspid.septal-cusp']['annulus']
ao_c = valves['aortic']['center']
sept_ant = sept[np.argmin(np.linalg.norm(sept - ao_c, axis=1))]
av_c = cs_ost + 0.72 * (sept_ant - cs_ost)
av_c = project_to_surface(bvh_ra, [av_c], 1.6)[0]
av_dir = normalize(sept_ant - cs_ost)
av_side = normalize(np.cross(av_dir, valves['tricuspid']['axis']))
av_mesh = ellipsoid(av_c, np.array([av_side, normalize(np.cross(av_dir, av_side)), av_dir]), [2.2, 1.4, 4.0])
landmarks['avNode'] = av_c
landmarks['csOstium'] = cs_ost

# Septal crest under the membranous septum: septum vertex closest to the aortic valve
crest = Vsep[np.argmin(np.linalg.norm(Vsep - ao_c, axis=1))]
his_pts = resample_polyline(catmull_rom([av_c, right_trigone, crest], 8), 1.0)
his_mesh = tube(smooth_polyline(his_pts, 2), 1.15, sides=10)
landmarks['hisEnd'] = crest

# Bundle branches
lv_sep_dir = normalize(C['rv'] - C['lv'])
def lv_septal_point(frac, lateral):
    p = valves['mitral']['center'] + (lv_apex_cav - valves['mitral']['center']) * frac
    side = normalize(np.cross(lv_axis, lv_sep_dir))
    return p + lv_sep_dir * 30.0 + side * lateral

Vpa = S('heart.lv.papillary.anterior')[0]
Vpp = S('heart.lv.papillary.posterior')[0]
pa_base = Vpa[np.argmin((Vpa - lv_apex_cav) @ -lv_axis * -1)] if len(Vpa) else lv_apex_cav
pa_base = Vpa[np.argmin(np.linalg.norm(Vpa - lv_apex_cav, axis=1))]
pp_base = Vpp[np.argmin(np.linalg.norm(Vpp - lv_apex_cav, axis=1))]
lbb_parts, lbb_ends = [], []
for target in [pa_base, pp_base, lv_septal_point(0.82, 0.0)]:
    mid_pt = lv_septal_point(0.35, 0.0)
    P = surface_path(bvh_lv, [crest, mid_pt, target], 1.4)
    r = np.linspace(1.1, 0.55, len(P))
    lbb_parts.append(tube(P, r, sides=8))
    lbb_ends.append(P[-1])
# fan: extra thin fascicles
for frac, lat in [(0.5, -12), (0.55, 12), (0.65, -6), (0.7, 6)]:
    P = surface_path(bvh_lv, [crest, lv_septal_point(0.25, lat * 0.4), lv_septal_point(frac, lat)], 1.4)
    lbb_parts.append(tube(P, np.linspace(0.8, 0.4, len(P)), sides=6))
    lbb_ends.append(P[-1])
lbb_mesh = tubes(lbb_parts)

Vra_pap = S('heart.rv.papillary.anterior')[0]
rv_pa_base = Vra_pap[np.argmin(np.linalg.norm(Vra_pap - rv_apex_cav, axis=1))]
rv_sep_dir = -lv_sep_dir
# Moderator band: from the RV septal surface (mid-level) to the anterior papillary muscle base
mb_sept = valves['tricuspid']['center'] + (rv_apex_cav - valves['tricuspid']['center']) * 0.55
mb_sept = project_to_surface(bvh_rv, [mb_sept + lv_sep_dir * 25.0], -0.5)[0]
mb_pts = resample_polyline(catmull_rom([mb_sept, (mb_sept + rv_pa_base) / 2 + rv_axis * 2.0, rv_pa_base], 8), 1.0)
mb_mesh = tube(mb_pts, np.concatenate([np.linspace(3.2, 2.2, len(mb_pts) // 2), np.linspace(2.2, 2.8, len(mb_pts) - len(mb_pts) // 2)]), sides=14)
rbb_a = surface_path(bvh_rv, [crest, (crest + mb_sept) / 2 + lv_sep_dir * 5.0, mb_sept], 1.0)
rbb_pts = np.vstack([rbb_a, mb_pts[1:]])
rbb_mesh = tube(smooth_polyline(rbb_pts, 2), 0.75, sides=8)
landmarks['moderatorBand'] = mb_pts[len(mb_pts) // 2]

# Purkinje network: subendocardial web over the lower two thirds of both ventricles
rng = np.random.default_rng(7)

def purkinje(bvh, Vcav, axis, base_c, apex, n, seeds):
    h = (Vcav - apex) @ axis
    L = (base_c - apex) @ axis
    cand = Vcav[h < 0.72 * L]
    idx = rng.choice(len(cand), size=min(n, len(cand)), replace=False)
    P = cand[idx]
    # thin out points closer than 4 mm
    keep = []
    for p in P:
        if all(np.linalg.norm(p - q) > 4.0 for q in keep):
            keep.append(p)
    P = np.array(keep + list(seeds))
    kd = kd_from_points(P)
    parts, seen = [], set()
    for i, p in enumerate(P):
        for (q, j, d) in kd.find_n(p, 4)[1:]:
            key = (min(i, j), max(i, j))
            if key in seen or d > 14.0:
                continue
            seen.add(key)
            seg = project_to_surface(bvh, resample_polyline(np.array([p, np.array(q)]), 1.6), 0.9)
            parts.append(tube(seg, 0.32, sides=5, caps=False))
    return parts

pk_parts = purkinje(bvh_lv, Vlv, lv_axis, valves['mitral']['center'], lv_apex_cav, 260, lbb_ends)
pk_parts += purkinje(bvh_rv, Vrv, rv_axis, valves['tricuspid']['center'], rv_apex_cav, 160, [mb_pts[-1]])
pk_mesh = tubes(pk_parts)

add_mesh('heart.conduction.sa-node', *sa_mesh)
add_mesh('heart.conduction.av-node', *av_mesh)
add_mesh('heart.conduction.av-bundle', *his_mesh)
add_mesh('heart.conduction.left-bundle', *lbb_mesh)
add_mesh('heart.conduction.right-bundle', *rbb_mesh)
add_mesh('heart.conduction.purkinje', *pk_mesh)
add_mesh('heart.septomarginal-trabecula', *mb_mesh)

# ---------------------------------------------------------------------------
# Chordae tendineae: papillary tips -> free edges of the AV leaflets
# ---------------------------------------------------------------------------

def tips(pap_id, axis):
    Vp = S(pap_id)[0]
    h = Vp @ axis
    return Vp[h >= np.percentile(h, 94)].mean(axis=0)


def free_edge(mid, v, n=12):
    fe = v['leaflets'][mid]['free']
    if len(fe) >= 3:
        pick = np.linspace(0, len(fe) - 1, min(n, len(fe))).astype(int)
        return fe[pick]
    Vl = src[mid][0]
    h = (Vl - v['center']) @ v['axis']
    rel = Vl - v['center']
    rel -= np.outer(rel @ v['axis'], v['axis'])
    # free edge: lowest (most ventricular) vertices of the sheet
    low = Vl[h <= np.percentile(h, 12)]
    order = np.argsort(np.arctan2(*(low[:, :2] - v['center'][:2]).T))
    low = low[order]
    pick = np.linspace(0, len(low) - 1, n).astype(int)
    return low[pick]


def chordae(leaflet_ids, pap_ids, v):
    tip_pts = [tips(p, v['axis']) for p in pap_ids]
    segs = []
    for lid in leaflet_ids:
        for q in free_edge(lid, v):
            t = tip_pts[int(np.argmin([np.linalg.norm(q - tp) for tp in tip_pts]))]
            segs.append((t, q, lid))
    return segs


chordae_sets = {
    'heart.chordae.mitral': chordae(mitral_ids, ['heart.lv.papillary.anterior', 'heart.lv.papillary.posterior'], valves['mitral']),
    'heart.chordae.tricuspid': chordae(tricuspid_ids, ['heart.rv.papillary.anterior', 'heart.rv.papillary.posterior', 'heart.rv.papillary.septal'], valves['tricuspid']),
}

# ---------------------------------------------------------------------------
# Valve motion: open/closed shape keys (base mesh = closed)
# ---------------------------------------------------------------------------

def leaflet_states(mid, v):
    Vl = obj_vertices(objects[mid])
    ann = v['leaflets'][mid]['annulus'] if 'leaflets' in v else v['annulus']
    hinge_c, hinge_axes, _ = principal_axes(ann)
    hinge_dir = hinge_axes[0]
    d_hinge = np.linalg.norm(np.cross(Vl - hinge_c, hinge_dir), axis=1)
    w = np.clip(d_hinge / max(d_hinge.max(), 1e-6), 0, 1) ** 0.8
    # Rotation sign: positive angle should move the free edge away from the valve centre (opening)
    free = Vl[np.argmax(d_hinge)]
    test = rotate_about_axis([free], hinge_c, hinge_dir, 0.3)[0]
    def radial(p):
        r = p - v['center']
        return np.linalg.norm(r - (r @ v['axis']) * v['axis'])
    sign = 1.0 if radial(test) > radial(free) else -1.0
    return Vl, hinge_c, hinge_dir, w, sign


valve_keys = {}
for mid in mitral_ids + tricuspid_ids:
    v = valves['mitral'] if mid in mitral_ids else valves['tricuspid']
    Vl, hc, hd, w, sign = leaflet_states(mid, v)
    closed = rotate_about_axis(Vl, hc, hd, -sign * 0.22 * w)
    opened = rotate_about_axis(Vl, hc, hd, sign * 0.95 * w)
    objects[mid].data.vertices.foreach_set('co', closed.astype(np.float32).ravel())
    add_shape_key(objects[mid], 'open', opened)
    valve_keys[mid] = (hc, hd, sign)

for mid in aortic_ids + pulm_ids:
    v = valves['aortic'] if mid in aortic_ids else valves['pulmonary']
    Vl = obj_vertices(objects[mid])
    rel = Vl - v['center']
    h = rel @ v['axis']
    radial = rel - np.outer(h, v['axis'])
    r = np.linalg.norm(radial, axis=1)
    R = v['radius'] * 1.02
    k = np.clip((r / max(R, 1e-6)), 0, 1)
    push = (R - r) * 0.82 * (1 - k * 0.2)
    dirn = radial / np.maximum(r, 1e-6)[:, None]
    opened = Vl + dirn * push[:, None] + np.outer(np.clip(R - r, 0, None) * 0.25, v['axis'])
    add_shape_key(objects[mid], 'open', opened)


def chordae_mesh(segs, state_open, counts):
    """Chordae as thin tubes. ``counts`` fixes the samples per chord so the
    open and closed meshes have matching vertices for the shape key."""
    parts = []
    for (t, q, lid), n in zip(segs, counts):
        if state_open:
            hc, hd, sign = valve_keys[lid]
            hd_q = np.linalg.norm(np.cross(q - hc, hd))
            Vl = obj_vertices(objects[lid])
            wmax = np.linalg.norm(np.cross(Vl - hc, hd), axis=1).max()
            ang = sign * 0.95 * (hd_q / wmax) ** 0.8 - (-sign * 0.22 * (hd_q / wmax) ** 0.8)
            q = rotate_about_axis([q], hc, hd, ang)[0]
        P = np.linspace(np.asarray(t, dtype=np.float64), np.asarray(q, dtype=np.float64), n)
        parts.append(tube(P, np.linspace(0.55, 0.3, n), sides=6))
    return join_arrays(parts)


for cid, segs in chordae_sets.items():
    # Move free-edge endpoints to the closed state first (leaflet base = closed)
    closed_segs = []
    for t, q, lid in segs:
        hc, hd, sign = valve_keys[lid]
        Vl0 = src[lid][0]
        wmax = np.linalg.norm(np.cross(Vl0 - hc, hd), axis=1).max()
        wq = (np.linalg.norm(np.cross(q - hc, hd)) / wmax) ** 0.8
        closed_segs.append((t, rotate_about_axis([q], hc, hd, -sign * 0.22 * wq)[0], lid))
    counts = [max(2, int(math.ceil(np.linalg.norm(np.asarray(q) - np.asarray(t)) / 2.0)) + 1) for t, q, _ in closed_segs]
    Vc, Tc = chordae_mesh(closed_segs, False, counts)
    Vo, _ = chordae_mesh(closed_segs, True, counts)
    assert len(Vc) == len(Vo), cid
    o = add_mesh(cid, Vc, Tc)
    add_shape_key(o, 'open', Vo)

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

planes = {
    'four-chamber': {'point': (base_c + valves['tricuspid']['center'] + apex_epi) / 3, 'normal': n4},
    'two-chamber': {'point': (base_c + apex_epi) / 2, 'normal': n2},
    'plax': {'point': (base_c + valves['aortic']['center'] + apex_epi) / 3, 'normal': nplax},
    'sax-mitral': {'point': base_c - lv_axis * (0.14 * L_lv), 'normal': sax_n},
    'sax-papillary': {'point': base_c - lv_axis * (0.50 * L_lv), 'normal': sax_n},
    'sax-apical': {'point': base_c - lv_axis * (0.78 * L_lv), 'normal': sax_n},
}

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
