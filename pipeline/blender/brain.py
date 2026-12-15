"""Build the Lamina brain from the HRA reference brain and BodyParts3D.

blender -b --factory-startup -P pipeline/blender/brain.py -- \
    <sources_dir> <manifest.json> <structures.json> <out_dir>

* HRA meshes are mirrored in x so that +x is the patient's left. As shipped,
  nodes labelled _L sit at -x while anterior is -y and superior +z, which is a
  mirror image of BodyParts3D's frame; mirroring keeps every label on its side.
* BodyParts3D arteries, optic nerves and retinae are placed on the HRA brain by
  a similarity transform fitted to shared landmarks (optic chiasm, anterior
  commissure, cerebral aqueduct, optic tracts). Vessels are then nudged out of
  the parenchyma so none cuts through the cortex.
* Meninges, dural folds, venous sinuses, the choroid plexus, the atrium of the
  lateral ventricle, the optic radiation and the olfactory bulb are built here.

Works in millimetres; exports metres centred on the brain (glTF +Y superior,
+Z anterior, +X patient left).
"""
import collections
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *  # noqa: E402,F401,F403

SRC, MANIFEST, STRUCTURES, OUT = script_args()[:4]
BP3D = os.path.join(SRC, 'bp3d')
VOXEL = 0.6

man = read_json(MANIFEST)
structures = {s['id']: s for s in read_json(STRUCTURES)}

spec = {}
for slug, sp in man['paired'].items():
    for side, pre in (('L', 'brain.l.'), ('R', 'brain.r.')):
        spec[pre + slug] = dict(sp, side=side, slug=slug)
for slug, sp in man['midline'].items():
    spec['brain.' + slug] = dict(sp, side=None, slug=slug)

missing = sorted(set(structures) - set(spec))
extra = sorted(set(spec) - set(structures))
if missing:
    fail(f'structures without a manifest entry: {missing}')
if extra:
    fail(f'manifest entries without structure data: {extra}')


def layer_of(mid):
    return structures[mid]['layer']


def normalize_rows(A):
    n = np.linalg.norm(A, axis=1, keepdims=True)
    n[n == 0] = 1
    return A / n


reset_scene()

# ---------------------------------------------------------------------------
# HRA brain
# ---------------------------------------------------------------------------

bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, 'hra', '3d-allen-f-brain.glb'))
hra = {}
for o in list(bpy.data.objects):
    if o.type == 'MESH':
        V, T = mesh_arrays(o)
        V = V * 1000.0
        V[:, 0] *= -1.0
        hra[o.name] = (V, T[:, [0, 2, 1]].copy())
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
log('HRA mesh nodes', len(hra))


def hra_get(name):
    if name not in hra:
        fail(f'HRA node {name} missing')
    used_nodes.add(name)
    return hra[name]


used_nodes = set()
src = {}
hints = {}
for mid, sp in spec.items():
    sides = [sp['side']] if sp['side'] else ['L', 'R']
    if 'hra' in sp:
        src[mid] = join_arrays([hra_get(f'Allen_{b}_{s}') for b in sp['hra'] for s in sides])
    elif 'hraNode' in sp:
        src[mid] = hra_get(sp['hraNode'])
    for b in sp.get('hraHint', []):
        hints[mid] = join_arrays([hra_get(f'Allen_{b}_{s}') for s in sides])[0].mean(axis=0)

# Mislabelled nodes: each face joins the nearest structure of the given kind
for base, kind in man['mergeIntoNeighbor'].items():
    for side in ('L', 'R'):
        V, T = hra_get(f'Allen_{base}_{side}')
        layers_ok = ('cortex',) if kind == 'cortex' else ('cortex', 'white-matter', 'deep', 'ventricles')
        cands = [m for m in src if spec[m]['side'] in (None, side) and layer_of(m) in layers_ok and not m.endswith(('cerebellar-hemisphere', 'paravermis'))]
        pts = np.concatenate([P_[:: 2] for P_ in (src[m][0] for m in cands)])
        owner = np.concatenate([np.full(len(src[m][0][:: 2]), i) for i, m in enumerate(cands)])
        kd = kd_from_points(pts)
        face_c = V[T].mean(axis=1)
        nearest = np.array([owner[kd.find(p)[1]] for p in face_c])
        summary = []
        for i in np.unique(nearest):
            part = compact(V, T[nearest == i])
            src[cands[i]] = join_arrays([src[cands[i]], part])
            summary.append(f'{cands[i]}:{int((nearest == i).sum())}')
        log('merged', f'Allen_{base}_{side}', '->', ', '.join(summary))

unused = sorted(n for n in hra if n not in used_nodes and len(hra[n][0]))
if unused:
    fail(f'HRA nodes not assigned to any structure: {unused}')

for mid, (V, T) in list(src.items()):
    if 0 < len(V) < 40:
        c, axes, w = principal_axes(V)
        radii = np.maximum(np.sqrt(np.maximum(w, 0)) * 1.8, 0.8)
        src[mid] = ellipsoid(c, axes, radii)
        log('refit degenerate', mid, len(V), 'verts -> ellipsoid', np.round(radii, 1))

# ---------------------------------------------------------------------------
# BodyParts3D: registration onto the HRA brain
# ---------------------------------------------------------------------------

element_dirs = [os.path.join(BP3D, 'isa', 'isa_BP3D_4.0_obj_99'), os.path.join(BP3D, 'partof', 'partof_BP3D_4.0_obj_99')]


def load_elements(eids):
    parts = []
    for e in eids:
        path = next((os.path.join(d, e + '.obj') for d in element_dirs if os.path.exists(os.path.join(d, e + '.obj'))), None)
        if not path:
            fail(f'BodyParts3D element {e} not found')
        o = import_obj(path, e)
        parts.append(mesh_arrays(o))
        delete_object(o)
    return join_arrays(parts)


def hra_points(names, side=None):
    sides = [side] if side else ['L', 'R']
    out = []
    for n in names:
        if n in hra:
            out.append(hra[n][0])
        else:
            out.extend(hra[f'Allen_{n}_{s}'][0] for s in sides)
    return np.concatenate(out)


def subsample(V, n, seed=0):
    if len(V) <= n:
        return V
    return V[np.random.default_rng(seed).choice(len(V), n, replace=False)]


# Matched surfaces: (BodyParts3D points, HRA points) per gyrus and side
reg = man['registration']
surfaces = []
for item in reg['surfaces']:
    b = item['bp3d']
    if isinstance(b, list):
        surfaces.append((load_elements(b)[0], hra_points(item['hra'])))
    else:
        for side, key in (('L', 'left'), ('R', 'right')):
            surfaces.append((load_elements(b[key])[0], hra_points(item['hra'], side)))
centroid_pairs = [(load_elements(p['bp3d'])[0].mean(axis=0), np.concatenate([hra[n][0] for n in p['hra']]).mean(axis=0)) for p in reg['pairs']]

src_c = np.array([s.mean(axis=0) for s, _ in surfaces] + [a for a, _ in centroid_pairs])
dst_c = np.array([d.mean(axis=0) for _, d in surfaces] + [b for _, b in centroid_pairs])
X = np.hstack([src_c, np.ones((len(src_c), 1))])
A_aff = np.linalg.lstsq(X, dst_c, rcond=None)[0]  # 4x3
resid = np.linalg.norm(X @ A_aff - dst_c, axis=1)
inl = resid < max(2.5 * np.median(resid), 6.0)
log('registration outlier pairs dropped:', [i for i in range(len(resid)) if not inl[i]])
A_aff = np.linalg.lstsq(X[inl], dst_c[inl], rcond=None)[0]
resid = np.linalg.norm(X @ A_aff - dst_c, axis=1)
log('affine registration on', len(src_c), 'pairs; residual mm median', round(float(np.median(resid)), 2), 'max', round(float(resid.max()), 2))
log('affine singular values', np.round(np.linalg.svd(A_aff[:3])[1], 3))


def affine(V):
    return np.hstack([V, np.ones((len(V), 1))]) @ A_aff


# Carried geometry: everything that comes from BodyParts3D
carried = {}
for mid, sp in spec.items():
    if 'bp3d' in sp:
        b = sp['bp3d']
        V, T = load_elements(b if isinstance(b, list) else b['left' if sp['side'] == 'L' else 'right'])
        carried[mid] = [affine(V), T]
surf_src = [affine(subsample(s, 800, i)) for i, (s, _) in enumerate(surfaces)]
surf_dst = [subsample(d, 800, 100 + i) for i, (_, d) in enumerate(surfaces)]
surf_kd_dst = [kd_from_points(d) for d in surf_dst]


def warp_field(points, disp, sigma, query, chunk=400):
    """Gaussian-weighted (Nadaraya-Watson) displacement at query points."""
    points = points.astype(np.float32)
    disp = disp.astype(np.float32)
    out = np.zeros((len(query), 3), dtype=np.float64)
    inv = np.float32(-0.5 / sigma ** 2)
    p2 = (points ** 2).sum(1)
    for i in range(0, len(query), chunk):
        q = query[i:i + chunk].astype(np.float32)
        d2 = (q ** 2).sum(1)[:, None] + p2[None, :] - 2 * q @ points.T
        w = np.exp(np.maximum(d2, 0) * inv)
        out[i:i + chunk] = (w @ disp) / (w.sum(1, keepdims=True) + 1e-12)
    return out


def apply_warp(points, disp, sigma, V):
    # evaluate on a coarse lattice around V and interpolate (fast for big meshes)
    lo_, hi_ = V.min(0) - 4, V.max(0) + 4
    step = max(sigma / 3.0, 1.5)
    axes = [np.arange(lo_[k], hi_[k] + step, step) for k in range(3)]
    Gq = np.stack(np.meshgrid(*axes, indexing='ij'), -1).reshape(-1, 3)
    field = warp_field(points, disp, sigma, Gq).reshape(len(axes[0]), len(axes[1]), len(axes[2]), 3)
    idx = (V - lo_) / step
    i0 = np.clip(np.floor(idx).astype(int), 0, np.array(field.shape[:3]) - 2)
    f = np.clip(idx - i0, 0, 1)
    out = np.zeros_like(V)
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out += w[:, None] * field[i0[:, 0] + dx, i0[:, 1] + dy, i0[:, 2] + dz]
    return V + out


def surface_error():
    return float(np.mean(np.concatenate([[kd.find(p)[2] for p in s[:: 5]] for s, kd in zip(surf_src, surf_kd_dst)])))


log('surface error after affine mm', round(surface_error(), 2))
for sigma in (16.0, 11.0, 8.0, 6.0):
    for _ in range(2):
        P_src, P_dsp = [], []
        for s, d, kd_d in zip(surf_src, surf_dst, surf_kd_dst):
            near = np.array([kd_d.find(p)[0] for p in s])
            P_src.append(s)
            P_dsp.append(near - s)
            kd_s = kd_from_points(s)
            back = np.array([kd_s.find(p)[0] for p in d])
            P_src.append(back)
            P_dsp.append(d - back)
        P_src, P_dsp = np.concatenate(P_src), np.concatenate(P_dsp) * 0.7
        for mid in carried:
            carried[mid][0] = apply_warp(P_src, P_dsp, sigma, carried[mid][0])
        surf_src = [s + warp_field(P_src, P_dsp, sigma, s) for s in surf_src]
    log(f'surface error after warp sigma {sigma:g} mm', round(surface_error(), 2))

for mid, (V, T) in carried.items():
    src[mid] = (V, T)
reg_s = float(np.cbrt(abs(np.linalg.det(A_aff[:3]))))


def P(mid):
    return src[mid][0]


def C(mid):
    return src[mid][0].mean(axis=0)


# ---------------------------------------------------------------------------
# Brain field
# ---------------------------------------------------------------------------

x_mid = float(np.mean([C('brain.third-ventricle')[0], C('brain.cerebral-aqueduct')[0], C('brain.optic-chiasm')[0]]))
brain_ids = [m for m in src if layer_of(m) in ('cortex', 'white-matter', 'deep', 'ventricles')]
allV = np.concatenate([P(m) for m in brain_ids])
lo, hi = allV.min(0), allV.max(0)
log('brain extent mm', np.round(hi - lo, 1), 'midline x', round(x_mid, 2))

grid = Grid(lo - 12, hi + 12, VOXEL, band=16.0)
B = redistance(grid, grid.sdf(*join_arrays([src[m] for m in brain_ids])))

cerebellum_ids = [m for m in src if m.endswith(('cerebellar-hemisphere', 'paravermis', 'cerebellar-vermis'))]
cerebrum_ids = [m for m in brain_ids if layer_of(m) == 'cortex' and m not in cerebellum_ids] + ['brain.l.cerebral-white-matter', 'brain.r.cerebral-white-matter']
stem_ids = [m for m in src if any(k in m for k in ('crus-cerebri', 'midbrain-tegmentum', 'basilar-pons', 'pontine-tegmentum', 'medullary', 'substantia-nigra', 'red-nucleus', 'colliculus'))]
D_cer = grid.sdf(*join_arrays([src[m] for m in cerebrum_ids]))
D_cbl = grid.sdf(*join_arrays([src[m] for m in cerebellum_ids]))
D_stem = grid.sdf(*join_arrays([src[m] for m in stem_ids]))

left_hemi = np.concatenate([P(m) for m in cerebrum_ids if m.startswith('brain.l.')])
right_hemi = np.concatenate([P(m) for m in cerebrum_ids if m.startswith('brain.r.')])
kd_r = kd_from_points(right_hemi[:: 3])
gaps = np.array([kd_r.find(p)[2] for p in left_hemi[np.abs(left_hemi[:, 0] - x_mid) < 3][:: 5]])
log('interhemispheric gap mm: median', round(float(np.median(gaps)), 2), 'p10', round(float(np.percentile(gaps, 10)), 2))
cbl_pts = np.concatenate([P(m) for m in cerebellum_ids])
kd_c = kd_from_points(np.concatenate([P(m) for m in cerebrum_ids])[:: 3])
cgaps = np.array([kd_c.find(p)[2] for p in cbl_pts[cbl_pts[:, 2] > np.percentile(cbl_pts[:, 2], 80)][:: 4]])
log('cerebrum-cerebellum gap mm: median', round(float(np.median(cgaps)), 2), 'p10', round(float(np.percentile(cgaps, 10)), 2))

# ---------------------------------------------------------------------------
# Arteries and optic nerves: on the surface, never through the parenchyma
# ---------------------------------------------------------------------------

cc = P('brain.corpus-callosum')
slab_mid = np.abs(grid.mask_halfspace([x_mid, 0, 0], [1, 0, 0]))
fissure = intersect(slab_mid - 1.6, -grid.mask_halfspace([0, 0, cc[:, 2].max() - 4.0], [0, 0, 1]))
B_vessel = subtract(B, fissure)
del fissure


def mesh_edges(T):
    return np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])


def graph_dilate(vals, edges, steps):
    for _ in range(steps):
        m = vals.copy()
        np.maximum.at(m, edges[:, 0], vals[edges[:, 1]])
        np.maximum.at(m, edges[:, 1], vals[edges[:, 0]])
        vals = m
    return vals


def graph_smooth(vecs, edges, steps):
    n = len(vecs)
    cnt = np.zeros(n)
    np.add.at(cnt, edges[:, 0], 1)
    np.add.at(cnt, edges[:, 1], 1)
    cnt = np.maximum(cnt, 1)[:, None]
    for _ in range(steps):
        acc = np.zeros_like(vecs)
        np.add.at(acc, edges[:, 0], vecs[edges[:, 1]])
        np.add.at(acc, edges[:, 1], vecs[edges[:, 0]])
        vecs = 0.5 * vecs + 0.5 * acc / cnt
    return vecs


def tube_axis(V, T):
    """Per-vertex tube radius and axis point, by casting inward to the far wall."""
    N = vertex_normals(V, T)
    bvh = bvh_from_arrays(V, T)
    r = np.full(len(V), 0.6)
    for i in range(len(V)):
        hit = bvh.ray_cast(Vector(V[i] - N[i] * 0.02), Vector(-N[i]), 16.0)
        if hit[0] is not None:
            r[i] = hit[3] / 2 + 0.01
    r = np.clip(r, 0.15, 6.0)
    return r, N


PULL_FROM_WILLIS = 26.0  # mm: beyond this, cortical branches are drawn onto the pia
distal = ('anterior-cerebral-artery', 'middle-cerebral-artery', 'posterior-cerebral-artery', 'superior-cerebellar-artery', 'anterior-inferior-cerebellar-artery')
willis = C('brain.optic-chiasm') + np.array([0, 8.0, -4.0])


def conform(mid, field, clearance=0.3, iters=4, pull=False):
    """Move each tube ring as a unit so its axis sits clearance + radius outside
    the brain: rings inside are pushed out; with pull, distal rings floating
    above the surface are drawn back onto it."""
    V, T = src[mid]
    V = V.copy()
    edges = mesh_edges(T)
    shift = np.zeros(len(V))
    for it in range(iters):
        r, N = tube_axis(V, T)
        r = graph_smooth(r[:, None], edges, 3)[:, 0]
        axis_pt = V - N * r[:, None]
        d = grid.sample(field, axis_pt)
        g = grid.gradient(field, axis_pt)
        target = r + clearance
        delta = np.where(d < target, target - d, 0.0)
        if pull:
            far = np.linalg.norm(axis_pt - willis, axis=1) > PULL_FROM_WILLIS
            floating = far & (d > target + 0.4) & (d < target + 14.0)
            delta = np.where(floating, -(d - target), delta)
        disp = graph_smooth(g * np.clip(delta, -4.0, 4.0)[:, None], edges, 4)
        V += disp
        shift += np.linalg.norm(disp, axis=1)
        if it == 0:
            inside0 = float(np.mean(d < r * 0.5))
            float0 = float(np.mean(d > target + 0.4))
    r, N = tube_axis(V, T)
    d = grid.sample(field, V - N * r[:, None])
    src[mid] = (V, T)
    log(f'conformed {mid}: axis inside {inside0 * 100:.0f}% -> {np.mean(d < r * 0.5) * 100:.0f}%, '
        f'floating {float0 * 100:.0f}% -> {np.mean(d > r + clearance + 0.4) * 100:.0f}%, max shift {shift.max():.1f} mm')


def cap_small_holes(V, T, max_extent=14.0):
    V = V.copy()
    parts = [T]
    for loop in boundary_loops(T):
        pts = V[loop]
        if np.ptp(pts, axis=0).max() > max_extent:
            log('left open a boundary of', len(loop), 'vertices')
            continue
        ci = len(V)
        V = np.vstack([V, pts.mean(axis=0)])
        parts.append(np.array([[loop[(i + 1) % len(loop)], loop[i], ci] for i in range(len(loop))], dtype=np.int32))
    return V, np.concatenate(parts)


# Cut the cervical ICA and vertebral arteries below the skull base, where they run vertically
z_skull_base = P('brain.l.medullary-pyramid')[:, 2].min() - 14.0
for mid in [m for m in src if layer_of(m) == 'arteries']:
    V, T = src[mid]
    if V[:, 2].min() < z_skull_base:
        keep = V[T].min(axis=1)[:, 2] >= z_skull_base
        V, T = remove_small_components(*compact(V, T[keep]), 30)
        src[mid] = cap_small_holes(V, T, 22.0)
        log('trimmed extracranial part of', mid)
    conform(mid, B_vessel, pull=spec[mid]['slug'] in distal)

chiasm_V = P('brain.optic-chiasm')
for side, sgn in (('l', 1.0), ('r', -1.0)):
    mid = f'brain.{side}.optic-nerve'
    V, T = src[mid]
    eye = C(f'brain.{side}.retina')
    dist = np.linalg.norm(V - eye, axis=1)
    far = V[dist > np.percentile(dist, 97)].mean(axis=0)
    side_pts = chiasm_V[(chiasm_V[:, 0] - x_mid) * sgn > 0]
    corner = side_pts[np.argmax(-side_pts[:, 1] + 0.6 * (side_pts[:, 0] - x_mid) * sgn)]
    target = corner + normalize(C('brain.optic-chiasm') - corner) * 1.5
    t = np.clip((dist - dist.min()) / (dist.max() - dist.min()), 0, 1) ** 2
    src[mid] = (V + t[:, None] * (target - far), T)
    log('optic nerve', side, 'end moved', round(float(np.linalg.norm(target - far)), 1), 'mm onto the chiasm')
    conform(mid, B, clearance=0.2)

# ---------------------------------------------------------------------------
# Eyes: a 24 mm globe on the end of each optic nerve, which leaves it
# posteromedially; sclera, cornea, iris and the optic part of the retina
# ---------------------------------------------------------------------------

EYE_R = 12.0
fwd = np.array([0.0, -1.0, 0.0])  # anterior


def eye_parts(c, lateral):
    """Meshes for one eye centred at ``c``, optic axis forward."""
    th_l = math.acos(10.5 / EYE_R)  # the limbus: where the cornea meets the sclera
    arc = lambda r, t0, t1, n=28: [(r * math.cos(t), r * math.sin(t)) for t in np.linspace(t0, t1, n)]
    sclera = arc(EYE_R, th_l, math.pi) + arc(EYE_R - 0.8, math.pi, th_l + 0.02)
    d_c = 10.5 - math.sqrt(7.8 ** 2 - 5.8 ** 2)  # cornea sphere centre along the axis
    cornea = [(d_c + x, y) for x, y in arc(7.8, 0.0, math.asin(5.8 / 7.8), 18)] + \
             [(d_c + x, y) for x, y in arc(7.25, math.asin(5.55 / 7.25), 0.0, 18)]
    iris = [(8.0, 2.0), (8.3, 3.6), (8.15, 5.65), (7.6, 5.65), (7.75, 3.6), (7.45, 2.0)]
    retina = arc(EYE_R - 0.85, math.radians(62), math.pi, 24) + arc(EYE_R - 1.15, math.pi, math.radians(62), 24)
    return {k: revolve(pr, c, fwd, 56) for k, pr in (('eyeball', sclera), ('cornea', cornea), ('iris', iris), ('retina', retina))}


eye_centres = {}
for side, sgn in (('l', 1.0), ('r', -1.0)):
    nid = f'brain.{side}.optic-nerve'
    Vn, Tn = src[nid]
    old_eye = C(f'brain.{side}.retina')
    d_old = np.linalg.norm(Vn - old_eye, axis=1)
    ne = Vn[d_old < d_old.min() + 1.5].mean(axis=0)  # anterior end of the nerve
    lateral = np.array([sgn, 0.0, 0.0])
    # the nerve meets the globe about 3 mm nasal to the posterior pole
    c = ne + fwd * math.sqrt(EYE_R ** 2 - 3.0 ** 2) + lateral * 3.0
    # keep the globe clear of the frontal lobe: move it down (and the nerve end with it)
    for _ in range(8):
        probe = c + np.array([[0, 0, 1.0], [0, -0.7, 0.7], [0.7 * sgn, 0, 0.7], [0, 0.7, 0.7], [-0.7 * sgn, 0, 0.7]]) * EYE_R
        gap = float(grid.sample(B, probe).min())
        if gap > 2.5:
            break
        c = c + np.array([0.0, -0.4, -1.0]) * (2.5 - gap + 0.5)
    ne_new = c - fwd * math.sqrt(EYE_R ** 2 - 3.0 ** 2) - lateral * 3.0
    shift = ne_new - ne
    if np.linalg.norm(shift) > 0.05:
        fall = np.clip(1.0 - (d_old - d_old.min()) / 18.0, 0, 1) ** 2
        src[nid] = (Vn + fall[:, None] * shift, Tn)
        log('eye', side, 'moved', round(float(np.linalg.norm(shift)), 1), 'mm clear of the frontal lobe')
    eye_centres[side] = c
    for k, (V, T) in eye_parts(c, lateral).items():
        src[f'brain.{side}.{k}'] = (V, T)
    log('eye', side, 'centre', np.round(c, 1))

# ---------------------------------------------------------------------------
# Built structures inside the brain
# ---------------------------------------------------------------------------

def slices(V, axis, n):
    h = V @ axis
    edges = np.linspace(h.min(), h.max(), n + 1)
    return [V[(h >= edges[i]) & (h <= edges[i + 1])] for i in range(n)]


def pick(Vs, score):
    return np.array([S[np.argmax(score(S))] for S in Vs if len(S)])


v3 = P('brain.third-ventricle')
v3_front = v3[np.argmin(v3[:, 1] - 0.6 * v3[:, 2])]
landmarks = {}
for side, pre, sgn in (('L', 'brain.l.', 1.0), ('R', 'brain.r.', -1.0)):
    lat = np.array([sgn, 0.0, 0.0])
    body = P(pre + 'lateral-ventricle-body')
    occ = P(pre + 'lateral-ventricle-occipital-horn')
    tmp = P(pre + 'lateral-ventricle-temporal-horn')
    front = P(pre + 'lateral-ventricle-frontal-horn')

    # Atrium (trigone): where body, occipital horn and temporal horn meet
    body_post = body[np.argmax(body[:, 1] - 0.3 * body[:, 2])]
    occ_ant = occ[np.argmin(occ[:, 1])]
    tmp_post = tmp[np.argmax(tmp[:, 1] + 0.5 * tmp[:, 2])]
    hub = (body_post + occ_ant + tmp_post) / 3.0
    F = union(grid.capsule(body_post + [0, -4, 0], hub, 5.0), grid.capsule(hub, occ_ant + [0, 4, 0], 4.5), grid.capsule(hub, tmp_post + [0, 0, 4], 4.0))
    F = blur(F, 2, passes=2)
    neighbours = [pre + s for s in ('pulvinar', 'hippocampus-tail', 'caudate-tail', 'caudate-body', 'thalamus', 'fornix')] + ['brain.corpus-callosum']
    F = subtract(F, grid.sdf(*join_arrays([src[m] for m in neighbours])) - 0.3)
    src[pre + 'lateral-ventricle-atrium'] = grid.to_mesh(F, 0.0, smooth=2)
    landmarks[f'atrium{side}'] = hub

    # Interventricular foramen and the choroid plexus
    lv = np.concatenate([front, body])
    foramen = lv[np.argmin(np.linalg.norm(lv - v3_front, axis=1))]
    body_axis = normalize(body_post - foramen)
    floor = pick(slices(body, body_axis, 8), lambda S: -S[:, 2] - 0.5 * np.abs(S[:, 0] - x_mid))
    floor = floor + [0, 0, 1.6]
    tmp_ant = tmp[np.argmin(tmp[:, 1] + 0.3 * tmp[:, 2])]
    tmp_axis = normalize(tmp_ant - tmp_post)
    roof = pick(slices(tmp, tmp_axis, 8), lambda S: S[:, 2] - 0.6 * np.abs(S[:, 0] - x_mid))
    roof = roof - [0, 0, 1.4]
    roof = roof[np.linalg.norm(roof - tmp_ant, axis=1) > 12.0]
    ctrl = np.vstack([foramen + [0, 1.5, 0.5], floor[1:], hub[None], roof])
    pts = resample_polyline(smooth_polyline(catmull_rom(ctrl, 8), 3), 0.8)
    s = np.linspace(0, 1, len(pts))
    gpos = np.argmin(np.linalg.norm(pts - hub, axis=1)) / max(len(pts) - 1, 1)
    rng = np.random.default_rng(3 if side == 'L' else 4)
    radius = 1.2 + 2.4 * np.exp(-((s - gpos) / 0.1) ** 2) + 0.3 * np.sin(s * 80 + rng.random() * 6) ** 2
    src[pre + 'choroid-plexus'] = tube(pts, radius, sides=14)
    landmarks[f'foramen{side}'] = foramen
    landmarks[f'choroid{side}'] = pts

    # Optic radiation: three bundles from the LGN to the calcarine cortex
    lgn = C(pre + 'lateral-geniculate-body')
    cun, lin = C(pre + 'cuneus'), C(pre + 'lingual-gyrus')
    calc = (cun + lin) / 2.0
    calc_x = np.percentile(np.concatenate([P(pre + 'cuneus'), P(pre + 'lingual-gyrus')])[:, 0] * sgn, 15) * sgn
    calc[0] = calc_x + sgn * 4.0
    occ_lat = pick(slices(occ, np.array([0, 1.0, 0]), 5), lambda S: (S[:, 0] - x_mid) * sgn)
    tmp_roof_lat = pick(slices(tmp, tmp_axis, 6), lambda S: S[:, 2] + 0.8 * (S[:, 0] - x_mid) * sgn)
    tip = tmp_roof_lat[-1] + lat * 3.0 + [0, 0, 2.0]
    meyer = np.vstack([lgn, lgn + lat * 5 + [0, -7, -2], tip + [0, -3, 0], tmp_roof_lat[-3] + lat * 4 + [0, 0, 2.5], tmp_post + lat * 6 + [0, 0, 1.5], occ_lat[2:] + lat * 3.5 + [0, 0, -3.0], calc + [0, 0, -5.0]])
    central = np.vstack([lgn, lgn + lat * 6 + [0, 4, 1], hub + lat * 7, occ_lat[1:] + lat * 4.0, calc])
    dorsal = np.vstack([lgn, lgn + lat * 4 + [0, 5, 4], hub + lat * 6 + [0, 0, 6], occ_lat[1:] + lat * 3.0 + [0, 0, 4.0], calc + [0, 0, 5.0]])
    bundles = [resample_polyline(smooth_polyline(catmull_rom(b, 8), 4), 1.0) for b in (meyer, central, dorsal)]
    F = union(*[grid.sdf(*tube(b, 1.8, sides=10)) for b in bundles])
    F = subtract(blur(F, 1, passes=1), grid.sdf(*join_arrays([src[pre + 'lateral-ventricle-occipital-horn'], src[pre + 'lateral-ventricle-temporal-horn'], src[pre + 'lateral-ventricle-atrium']])) - 0.6)
    src[pre + 'optic-radiation'] = grid.to_mesh(F, 0.0, smooth=2)
    landmarks.update({f'meyer{side}': bundles[0], f'radiationCentral{side}': bundles[1], f'radiationDorsal{side}': bundles[2], f'calcarine{side}': calc, f'lgn{side}': lgn})

    # Olfactory bulb at the front of the olfactory tract, near the HRA hint
    tract = P(pre + 'olfactory-tract')
    a = tract[np.argmin(tract[:, 1])]
    b = tract[np.argmax(tract[:, 1])]
    d = normalize(a - b)
    c = a + d * 4.5
    if pre + 'olfactory-bulb' in hints:
        c = (c + hints[pre + 'olfactory-bulb']) / 2
    u = normalize(np.cross(d, [0, 0, 1.0]))
    src[pre + 'olfactory-bulb'] = ellipsoid(c, np.array([u, np.cross(d, u), d]), [2.6, 1.8, 5.5])
    log('built ventricle atrium, choroid plexus, optic radiation, olfactory bulb', side)

# ---------------------------------------------------------------------------
# Meninges
# ---------------------------------------------------------------------------

z_floor = P('brain.l.medullary-pyramid')[:, 2].min() + 1.0
above = grid.mask_halfspace([0, 0, z_floor], [0, 0, 1])  # negative below the foramen magnum level
PIA, ARA, DURA, SAS_MIN = 0.6, 0.7, 1.2, 1.8

art_ids = [m for m in src if layer_of(m) == 'arteries']
D_art = grid.sdf(*join_arrays([src[m] for m in art_ids]))
inner_nerves = ['brain.optic-chiasm', 'brain.l.optic-tract', 'brain.r.optic-tract', 'brain.l.olfactory-tract', 'brain.r.olfactory-tract', 'brain.l.olfactory-bulb', 'brain.r.olfactory-bulb']
D_nerve_in = grid.sdf(*join_arrays([src[m] for m in inner_nerves]))
D_nerve_all = union(D_nerve_in, grid.sdf(*join_arrays([src[m] for m in ('brain.l.optic-nerve', 'brain.r.optic-nerve')])))
envelope = union(B, intersect(D_art, B - 9.0), D_nerve_in)
A_in = closing(grid, envelope, 4.0) - SAS_MIN
del envelope
D_in = A_in - ARA
log('envelopes ready')

# Falx cerebri: midline sheet down to a free edge arching over the corpus callosum
yc = grid.point_coords()[1]
zc = grid.point_coords()[2]
cc_y = np.linspace(cc[:, 1].min() + 2, cc[:, 1].max() - 2, 24)
cc_top = np.array([cc[np.abs(cc[:, 1] - yy) < 4.0][:, 2].max() for yy in cc_y])
rectus = np.concatenate([P('brain.l.gyrus-rectus'), P('brain.r.gyrus-rectus')])
y_front = rectus[:, 1].min() + 3.0
z_crista = rectus[:, 2].min() + 2.0
spl = cc[cc[:, 1] > cc[:, 1].max() - 8.0]
apex = np.array([x_mid, spl[:, 1].max() + 6.0, spl[:, 2].min() - 1.0])


def ray_hit(field, origin, direction, tmax=140.0, step=0.25):
    direction = normalize(np.asarray(direction, dtype=float))
    ts = np.arange(0, tmax, step)
    pts = np.asarray(origin, dtype=float)[None, :] + ts[:, None] * direction[None, :]
    vals = grid.sample(field, pts)
    idx = np.where(vals > 0)[0]
    return pts[idx[0]] if len(idx) else pts[-1]


cbl_top = cbl_pts[cbl_pts[:, 1] > np.percentile(cbl_pts[:, 1], 85)][:, 2].max()
confluence = ray_hit(D_in, [x_mid, apex[1], cbl_top + 4.0], [0, 1, 0]) + np.array([0, 2.5, 0])
edge_y = np.concatenate([[y_front], cc_y, [apex[1]]])
edge_z = np.concatenate([[z_crista], cc_top + 6.0, [apex[2]]])
z_edge = np.interp(yc, edge_y, edge_z)
behind = yc > apex[1]
z_edge[behind] = apex[2] + (yc[behind] - apex[1]) * (confluence[2] - apex[2]) / max(confluence[1] - apex[1], 1e-3)
above_edge = (z_edge[:, None] - zc[None, :]).astype(np.float32)[None, :, :]
# The falx follows the mid-surface between the two hemispheres (sulci filled
# first, so gyri that don't face each other leave no holes), smoothed as a
# height field x = f(y, z).
D_hl = closing(grid, grid.sdf(*join_arrays([src[m] for m in cerebrum_ids if m.startswith('brain.l.')])), 3.0)
D_hr = closing(grid, grid.sdf(*join_arrays([src[m] for m in cerebrum_ids if m.startswith('brain.r.')])), 3.0)
xs_ = grid.point_coords()[0]
ix0, ix1 = np.searchsorted(xs_, x_mid - 10), np.searchsorted(xs_, x_mid + 10)
xm = xs_[ix0:ix1][np.argmin(np.abs(D_hl[ix0:ix1] - D_hr[ix0:ix1]), axis=0)]
del D_hl, D_hr
xm = blur(xm[None].astype(np.float32), 6, passes=3)[0]
mid_surface = (np.abs(xs_[:, None, None] - xm[None, :, :]) - 0.6).astype(np.float32)
F_falx = intersect(mid_surface, D_in, above_edge, grid.mask_halfspace([0, y_front - 2, 0], [0, -1, 0]))
del mid_surface

# Tentorium cerebelli: sheet between cerebrum and cerebellum, open around the midbrain
D_cer = closing(grid, D_cer, 3.0)
D_cbl = closing(grid, D_cbl, 3.0)
F_tent = intersect(np.abs(D_cer - D_cbl) - 0.6, D_cer - 10.0, D_cbl - 10.0, D_in, grid.mask_halfspace([0, apex[1] - 34.0, 0], [0, -1, 0]))
F_tent = subtract(F_tent, D_stem - 6.0)
del D_stem, slab_mid
log('falx and tentorium ready')

# ---------------------------------------------------------------------------
# Dural venous sinuses
# ---------------------------------------------------------------------------

def onto_level(pts, field, level, iters=4):
    pts = np.array(pts, dtype=float)
    for _ in range(iters):
        g = grid.gradient(field, pts)
        pts = pts - g * (grid.sample(field, pts) - level)[:, None]
    return pts


center = np.array([x_mid, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2 + 10.0])
start = math.atan2(z_crista + 8 - center[2], y_front - center[1])
end = math.atan2(confluence[2] - center[2], confluence[1] - center[1])
if end > start:
    end -= 2 * math.pi
sss = np.array([ray_hit(D_in, center, [0, math.cos(th), math.sin(th)]) for th in np.linspace(start, end, 90)])
sss = resample_polyline(smooth_polyline(sss, 4), 1.2)
sss_r = np.linspace(1.6, 4.2, len(sss))
sss = sss + normalize_rows(sss - center) * (sss_r * 0.75)[:, None]
sss[-1] = confluence

iss_y = np.linspace(cc_y[3], apex[1] - 2.0, 20)
iss = np.stack([np.full_like(iss_y, x_mid), iss_y, np.interp(iss_y, edge_y, edge_z) + 1.2], axis=1)
straight = resample_polyline(np.array([apex + [0, 0, 1.2], confluence]), 1.2)

med = np.concatenate([P('brain.l.medullary-tegmentum'), P('brain.r.medullary-tegmentum')])
sinus_paths = {
    'brain.superior-sagittal-sinus': (sss, sss_r),
    'brain.inferior-sagittal-sinus': (resample_polyline(iss, 1.2), 1.1),
    'brain.straight-sinus': (straight, np.linspace(2.2, 3.0, len(straight))),
}
cb_c = cbl_pts.mean(axis=0)
tc = np.array([x_mid, cb_c[1], confluence[2] - 4.0])
el0 = math.atan2(confluence[2] - tc[2], confluence[1] - tc[1])


def tent_mismatch(p):
    return float(abs(grid.sample(D_cer, [p])[0] - grid.sample(D_cbl, [p])[0]))


for side, sgn in (('l', 1.0), ('r', -1.0)):
    # Transverse sinus: follow the line where the tentorium meets the dura,
    # sweeping from the confluence laterally until level with the cerebellum's centre
    tr, el = [confluence], el0
    for phi in np.linspace(0.06, 1.9, 60):
        best = None
        for e in np.linspace(el - 0.06, el + 0.06, 7):
            d = np.array([sgn * math.sin(phi) * math.cos(e), math.cos(phi) * math.cos(e), math.sin(e)])
            p_hit = ray_hit(D_in, tc, d)
            score = tent_mismatch(p_hit) + 12.0 * abs(e - el)
            if best is None or score < best[0]:
                best = (score, e, p_hit)
        el = best[1]
        tr.append(best[2])
        if best[2][1] <= cb_c[1]:
            break
    tr = onto_level(smooth_polyline(np.array(tr), 12), D_in, 2.4)
    tr = smooth_polyline(tr, 6)
    tr[0] = confluence
    t_end = tr[-1]
    # Sigmoid sinus: down the wall of the posterior cranial fossa to the jugular foramen
    jug = np.array([x_mid + sgn * 24.0, med[:, 1].mean() - 4.0, z_floor + 5.0])
    a, b = normalize(t_end - cb_c), normalize(jug - cb_c)
    omega = math.acos(float(np.clip(a @ b, -1, 1)))
    sig = []
    for u in np.linspace(0, 1, 30):
        d = (math.sin((1 - u) * omega) * a + math.sin(u * omega) * b) / max(math.sin(omega), 1e-6)
        sig.append(ray_hit(D_in, cb_c, d))
    sig = onto_level(smooth_polyline(np.array(sig), 3), D_in, 2.2)
    sig = resample_polyline(np.vstack([t_end, sig[1:]]), 1.0)
    tr = resample_polyline(tr, 1.2)
    sinus_paths[f'brain.{side}.transverse-sinus'] = (tr, np.linspace(3.6, 3.2, len(tr)))
    sinus_paths[f'brain.{side}.sigmoid-sinus'] = (sig, np.linspace(3.2, 3.0, len(sig)))
    landmarks[f'transverse{side}'] = tr
    landmarks[f'sigmoid{side}'] = sig
    log(f'transverse sinus {side}: {len(tr)} pts, mean tentorium mismatch {np.mean([tent_mismatch(q) for q in tr[::5]]):.1f} mm')
del D_cer, D_cbl

for mid, (pts, r) in sinus_paths.items():
    src[mid] = tube(pts, r, sides=14)
src['brain.confluence-of-sinuses'] = ellipsoid(confluence, np.eye(3), [7.0, 4.5, 6.5])
D_sinus = grid.sdf(*join_arrays([src[m] for m in src if structures[m]['tissue'] == 'sinus']))

# ---------------------------------------------------------------------------
# Meningeal shells
# ---------------------------------------------------------------------------

folds = union(F_falx, F_tent) - 0.25
F_pia = intersect(np.maximum(B - PIA, -B), -above)
F_csf = subtract(intersect(A_in, -(B - PIA), -above), D_art, D_nerve_all, folds)
F_ara = subtract(intersect(np.maximum(A_in - ARA, -A_in), -above), D_art, D_nerve_all, folds, D_sinus)
F_dura = subtract(intersect(np.maximum(D_in - DURA, -D_in), -above), D_art, D_nerve_all)
log('meningeal fields ready')

coll = bpy.context.scene.collection
objects = {}


def add_mesh(mid, V, T, target=None):
    if len(T) == 0:
        fail(f'{mid}: empty mesh')
    o = make_object(mid, V, T, coll)
    if target and len(T) > target:
        decimate(o, target)
    objects[mid] = o
    return o


add_mesh('brain.pia-mater', *grid.to_mesh(F_pia, 0.0, smooth=1), 120000)
del F_pia
add_mesh('brain.subarachnoid-space', *grid.to_mesh(F_csf, 0.0, smooth=1), 120000)
del F_csf
add_mesh('brain.arachnoid-mater', *grid.to_mesh(F_ara, 0.0, smooth=1), 50000)
del F_ara
add_mesh('brain.dura-mater', *grid.to_mesh(F_dura, 0.0, smooth=1), 40000)
del F_dura
add_mesh('brain.falx-cerebri', *grid.to_mesh(F_falx, 0.0, smooth=2, min_faces=3000), 10000)
add_mesh('brain.tentorium-cerebelli', *grid.to_mesh(F_tent, 0.0, smooth=3, min_faces=3000), 10000)

built_targets = {'lateral-ventricle-atrium': 8000, 'optic-radiation': 12000}
for mid, (V, T) in src.items():
    if mid in objects:
        continue
    slug = spec[mid]['slug']
    if slug in built_targets:
        add_mesh(mid, V, T, built_targets[slug])
    elif layer_of(mid) == 'arteries':
        add_mesh(mid, V, T, 24000)
    else:
        add_mesh(mid, V, T)
log('meshes', len(objects), 'faces', sum(len(o.data.polygons) for o in objects.values()))

# ---------------------------------------------------------------------------
# Cortex attributes (_CTX): sulcal depth below a closed envelope of each
# hemisphere (mm); the nearest neighbouring gyrus (index into meta.cortexIds)
# and the distance to it (mm), for border-zone maps drawn at runtime
# ---------------------------------------------------------------------------

cortex_ids = sorted(m for m in objects if layer_of(m) == 'cortex')
cidx = {m: i for i, m in enumerate(cortex_ids)}
env = {
    'l': closing(grid, grid.sdf(*join_arrays([src[m] for m in cerebrum_ids if m.startswith('brain.l.')])), 7.0),
    'r': closing(grid, grid.sdf(*join_arrays([src[m] for m in cerebrum_ids if m.startswith('brain.r.')])), 7.0),
    'c': closing(grid, grid.sdf(*join_arrays([src[m] for m in cerebellum_ids])), 2.5),
}
cV = {m: obj_vertices(objects[m]) for m in cortex_ids}
allP = np.concatenate([cV[m] for m in cortex_ids])
allL = np.concatenate([np.full(len(cV[m]), cidx[m]) for m in cortex_ids])
kd_all = kd_from_points(allP)
# vertices that touch another gyrus, and which one
touch = np.full(len(allP), -1)
for i, p in enumerate(allP):
    for _, j, dist in kd_all.find_n(p, 10):
        if dist > 2.0:
            break
        if allL[j] != allL[i]:
            touch[i] = allL[j]
            break
off = 0
for m in cortex_ids:
    V = cV[m]
    n = len(V)
    key = 'c' if m in cerebellum_ids else ('l' if m.startswith('brain.l.') else 'r')
    depth = np.clip(-grid.sample(env[key], V), 0, 30)
    t = touch[off:off + n]
    border = np.where(t >= 0)[0]
    if len(border):
        kd_b = kd_from_points(V[border])
        nb = np.empty(n)
        nd = np.empty(n)
        for i, p in enumerate(V):
            _, j, dist = kd_b.find(p)
            nb[i] = t[border[j]]
            nd[i] = dist
    else:
        nb = np.full(n, -1.0)
        nd = np.full(n, 99.0)
    set_point_attribute(objects[m], '_CTX', np.stack([depth, nb, nd], axis=1))
    off += n
log('cortex attributes: max sulcal depth', round(float(max(np.clip(-grid.sample(env['l'], cV[m]), 0, 30).max() for m in cortex_ids if m.startswith('brain.l.'))), 1), 'mm')
del env

# ---------------------------------------------------------------------------
# Paths: CSF circulation, visual and motor pathways
# ---------------------------------------------------------------------------

def centreline(mid, axis, n=12):
    return np.array([S.mean(axis=0) for S in slices(P(mid), np.asarray(axis, dtype=float), n) if len(S)])


aq = centreline('brain.cerebral-aqueduct', normalize(np.array([0, 0.45, -0.9])), 8)
v4 = P('brain.fourth-ventricle')
v4_c = v4.mean(axis=0)
magendie = v4[np.argmax(v4[:, 1] * 0.6 - v4[:, 2])]
luschka = {s: v4[np.argmax((v4[:, 0] - x_mid) * sg + v4[:, 1] * 0.1 - v4[:, 2] * 0.2)] for s, sg in (('l', 1), ('r', -1))}

csf = {}
for side, S_ in (('l', 'L'), ('r', 'R')):
    ch = landmarks[f'choroid{S_}']
    csf[f'lateral_{side}'] = np.vstack([ch[::-1][::4], landmarks[f'foramen{S_}'][None]])
    csf[f'foramen_{side}'] = catmull_rom(np.array([landmarks[f'foramen{S_}'], (landmarks[f'foramen{S_}'] + v3_front) / 2, v3_front]), 6)
csf['third'] = catmull_rom(np.array([v3_front, v3.mean(axis=0), aq[0]]), 8)
csf['aqueduct'] = resample_polyline(aq, 1.0)
csf['fourth'] = catmull_rom(np.array([aq[-1], v4_c, magendie]), 8)
cisterna = magendie + np.array([0, 9.0, -7.0])
csf['magendie'] = catmull_rom(np.array([magendie, magendie + [0, 4, -3], cisterna]), 6)
for side in ('l', 'r'):
    csf[f'luschka_{side}'] = catmull_rom(np.array([v4_c, luschka[side], luschka[side] + (luschka[side] - v4_c) * 0.6 + [0, 0, -3]]), 6)


def sas_route(points):
    pts = resample_polyline(catmull_rom(np.array(points), 10), 2.0)
    pts = onto_level(pts, B, PIA + 0.9)
    return smooth_polyline(pts, 3)


pons_front = (C('brain.l.basilar-pons') + C('brain.r.basilar-pons')) / 2 + np.array([0, -12.0, 0])
for i, (sg, frac, lift) in enumerate(((1, 0.55, 0), (-1, 0.55, 0), (1, 0.35, 15), (-1, 0.35, 15))):
    lateral = np.array([x_mid + sg * 55, (lo[1] + hi[1]) / 2 + (8 if lift == 0 else -22), (lo[2] + hi[2]) / 2 + 5 + lift])
    target = sss[int(len(sss) * frac)]
    csf[f'sas_{i}'] = sas_route([cisterna, cisterna + [sg * 22, -4, 14], lateral, (lateral + target) / 2 + [0, 0, 10], target])
for i, sg in enumerate((1, -1)):
    sylv = C('brain.l.short-insular-gyri' if sg > 0 else 'brain.r.short-insular-gyri') + np.array([sg * 16.0, 0, 0])
    target = sss[int(len(sss) * 0.45)]
    csf[f'sas_{4 + i}'] = sas_route([cisterna, pons_front, sylv, (sylv + target) / 2 + [sg * 10, 0, 15], target])
granulations = sss[int(len(sss) * 0.2): int(len(sss) * 0.7): 6]

visual = {}
for s, S_ in (('l', 'L'), ('r', 'R')):
    eye = C(f'brain.{s}.retina')
    nerve_axis = normalize(C(f'brain.{s}.optic-nerve') - eye)
    ret = P(f'brain.{s}.retina')
    visual[s] = {
        'disc': ret[np.argmax(ret @ nerve_axis)],
        'eye': eye,
        'nerve': centreline(f'brain.{s}.optic-nerve', nerve_axis, 14),
        'tract': centreline(f'brain.{s}.optic-tract', normalize(landmarks[f'lgn{S_}'] - C('brain.optic-chiasm')), 10),
    }

motor = {}
for s, sg in (('l', 1.0), ('r', -1.0)):
    m1 = P(f'brain.{s}.precentral-gyrus')
    hand = m1[np.argmin(np.abs((m1[:, 0] - x_mid) * sg - 36.0) + np.abs(m1[:, 2] - (m1[:, 2].max() - 20.0)))]
    thal = C(f'brain.{s}.thalamus')
    gpi = C(f'brain.{s}.globus-pallidus-internal')
    plic = thal * 0.45 + gpi * 0.55 + np.array([0, 4.0, 0])
    crus = C(f'brain.{s}.crus-cerebri')
    pons = C(f'brain.{s}.basilar-pons')
    pyr = P(f'brain.{s}.medullary-pyramid')
    pyr_top = pyr[np.argmax(pyr[:, 2])]
    pyr_bot = pyr[np.argmin(pyr[:, 2])]
    cross = np.array([x_mid, pyr_bot[1] + 2.0, pyr_bot[2] - 2.0])
    lateral_cst = np.array([x_mid - sg * 6.0, pyr_bot[1] + 7.0, pyr_bot[2] - 9.0])
    corona = hand + (plic - hand) * 0.45
    marks = {'cortex': hand, 'corona': corona, 'plic': plic, 'crus': crus, 'pons': pons, 'pyramid': (pyr_top + pyr_bot) / 2, 'decussation': cross, 'lateralCST': lateral_cst}
    motor[s] = {'points': resample_polyline(catmull_rom(np.array([hand, corona, plic, crus, pons, pyr_top, pyr_bot, cross, lateral_cst]), 10), 1.0), 'marks': marks}

# ---------------------------------------------------------------------------
# Export
# ---------------------------------------------------------------------------

origin = np.array([x_mid, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2])
S_M = 0.001
for o in objects.values():
    V = obj_vertices(o)
    o.data.vertices.foreach_set('co', ((V - origin) * S_M).astype(np.float32).ravel())
    o.data.update()


def to_gltf(p):
    p = (np.asarray(p, dtype=np.float64) - origin) * S_M
    if p.ndim == 1:
        return np.array([p[0], p[2], -p[1]])
    return np.stack([p[:, 0], p[:, 2], -p[:, 1]], axis=1)


layers = collections.defaultdict(list)
for mid, o in objects.items():
    layers[layer_of(mid)].append(o)
os.makedirs(os.path.join(OUT, 'raw'), exist_ok=True)
for layer, objs in layers.items():
    export_glb(os.path.join(OUT, 'raw', f'{layer}.glb'), objs)
    log('exported', layer, len(objs), 'meshes')

thal_c = (C('brain.l.thalamus') + C('brain.r.thalamus')) / 2
meta = {
    'units': 'm',
    'registration': {'scale': reg_s, 'residualsMm': resid},
    'planes': {
        'axial': {'point': to_gltf(thal_c), 'normal': [0, 1, 0]},
        'coronal': {'point': to_gltf(thal_c + [0, -4.0, 0]), 'normal': [0, 0, 1]},
        'sagittal': {'point': to_gltf(np.array([x_mid + 2.0, thal_c[1], thal_c[2]])), 'normal': [1, 0, 0]},
    },
    'csf': {k: to_gltf(v) for k, v in csf.items()},
    'cortexIds': cortex_ids,
    'eyes': {s: to_gltf(c) for s, c in eye_centres.items()},
    'granulations': to_gltf(granulations),
    'chiasm': to_gltf(C('brain.optic-chiasm')),
    'visual': {s: {
        'eye': to_gltf(visual[s]['eye']), 'disc': to_gltf(visual[s]['disc']), 'nerve': to_gltf(visual[s]['nerve']), 'tract': to_gltf(visual[s]['tract']),
        'lgn': to_gltf(landmarks[f'lgn{S_}']), 'meyer': to_gltf(landmarks[f'meyer{S_}']), 'central': to_gltf(landmarks[f'radiationCentral{S_}']),
        'dorsal': to_gltf(landmarks[f'radiationDorsal{S_}']), 'calcarine': to_gltf(landmarks[f'calcarine{S_}']),
    } for s, S_ in (('l', 'L'), ('r', 'R'))},
    'motor': {s: {'points': to_gltf(m['points']), 'marks': {k: to_gltf(v) for k, v in m['marks'].items()}} for s, m in motor.items()},
    'landmarks': {
        'confluence': to_gltf(confluence), 'aqueduct': to_gltf(aq.mean(axis=0)), 'aqueductTop': to_gltf(aq[0]), 'aqueductBottom': to_gltf(aq[-1]),
        'thirdVentricle': to_gltf(v3.mean(axis=0)), 'fourthVentricle': to_gltf(v4_c), 'magendie': to_gltf(magendie),
        'foramenL': to_gltf(landmarks['foramenL']), 'foramenR': to_gltf(landmarks['foramenR']),
    },
}
write_json(os.path.join(OUT, 'meta.json'), meta)
write_json(os.path.join(OUT, 'ids.json'), sorted(objects))
log('done', len(objects), 'meshes')
