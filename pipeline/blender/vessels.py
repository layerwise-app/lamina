"""Great vessels for heart.py: hollow welded walls with clean cut ends.

Each vessel tree (the aorta with its arch branches, the pulmonary trunk with both
pulmonary arteries, each vena cava, each pulmonary vein) is built as one signed
distance field on its own grid:

- the source segments are united with a smooth blend, which welds the joins;
- the solid is hollowed to a wall of the given thickness;
- the end at the heart is opened (a valve plane or the atrial cavity), and every
  free end, found by walking the lumen away from the heart, is cut square to the
  vessel just inside its ragged or rounded source end, with a rounded lip, so the
  cut shows the wall and the lumen.

The tree is meshed once from that field and decimated as a whole, then cut into
its named segments along the surface where the nearest source segment changes
(split_tree): neighbouring segments share the vertices of the cut, so they meet
without a seam, and every segment is closed by a ring across the wall, hidden
inside its neighbour, so a segment shown alone is still a closed solid. All of
it is shaded with the field gradient instead of its own face normals.

All inputs and outputs are in the build frame (BodyParts3D millimetres).
"""
import numpy as np

from lib import Grid, blur, boundary_loops, cap_holes, compact, log, redistance, remove_small_components, smooth_union


def smax(a, b, k):
    return -smooth_union(-a, -b, k)


def _grow(front, step):
    """One step of an octagonal metric: faces on odd steps, the full 3x3x3 box on even ones."""
    if step % 2:
        nb = front.copy()
        for ax in range(3):
            lo = [slice(None)] * 3
            hi = [slice(None)] * 3
            lo[ax], hi[ax] = slice(1, None), slice(None, -1)
            nb[tuple(lo)] |= front[tuple(hi)]
            nb[tuple(hi)] |= front[tuple(lo)]
        return nb
    nb = front
    for ax in range(3):
        cur = nb.copy()
        lo = [slice(None)] * 3
        hi = [slice(None)] * 3
        lo[ax], hi[ax] = slice(1, None), slice(None, -1)
        cur[tuple(lo)] |= nb[tuple(hi)]
        cur[tuple(hi)] |= nb[tuple(lo)]
        nb = cur
    return nb


def geodesic(mask, seed_field, max_steps=4000):
    """Walk distance (voxel steps, close to Euclidean) from the seeds through ``mask``.
    Pieces the seeds do not reach start again from their voxels with the lowest ``seed_field``."""
    dist = np.full(mask.shape, -1, np.int32)
    front = mask & (seed_field <= max(float(seed_field[mask].min()), 0.0) + 1.0)
    while front.any():
        dist[front] = 0
        reached = front.copy()
        step = 0
        while front.any() and step < max_steps:
            step += 1
            grown = _grow(reached, step) & mask
            front = grown & ~reached
            dist[front] = step
            reached = grown
        rest = mask & (dist < 0)
        if not rest.any():
            break
        front = rest & (seed_field <= float(seed_field[rest].min()) + 1.0)
    return dist


def persistent_peaks(mask, dist, min_pers, step=2):
    """Peaks of ``dist`` inside ``mask`` that stand at least ``min_pers`` above the
    level where their lobe joins a higher one (0-dimensional persistence, on a
    grid coarsened by ``step``). Returns fine-grid voxel indices, highest first."""
    m = mask[::step, ::step, ::step] & (dist[::step, ::step, ::step] >= 0)
    d = dist[::step, ::step, ::step]
    shape = m.shape
    flat = np.flatnonzero(m)
    dv = d.ravel()
    order = flat[np.argsort(-dv[flat], kind='stable')]
    parent = np.full(m.size, -1, np.int64)
    peak = {}
    strides = (shape[1] * shape[2], shape[2], 1)
    coords = np.stack(np.unravel_index(order, shape), 1)

    def find(a):
        r = a
        while parent[r] != r:
            r = parent[r]
        while parent[a] != r:
            parent[a], a = r, parent[a]
        return r

    peaks = []
    for v, (i, j, k) in zip(order.tolist(), coords.tolist()):
        parent[v] = v
        peak[v] = v
        for ax, c, n in ((0, i, shape[0]), (1, j, shape[1]), (2, k, shape[2])):
            for s in (-1, 1):
                if 0 <= c + s < n:
                    u = v + s * strides[ax]
                    if parent[u] < 0:
                        continue
                    ru, rv = find(u), find(v)
                    if ru == rv:
                        continue
                    pu, pv = peak[ru], peak[rv]
                    young, old = (ru, rv) if dv[pu] < dv[pv] else (rv, ru)
                    if dv[peak[young]] - dv[v] >= min_pers:
                        peaks.append((peak[young], int(dv[peak[young]] - dv[v])))
                    parent[young] = old
    roots = {find(v) for v in order.tolist()}
    peaks += [(peak[r], 10 ** 6) for r in roots if dv[peak[r]] >= min_pers]
    peaks.sort(key=lambda p: -dv[p[0]])
    return [(np.array(np.unravel_index(p, shape)) * step, pers) for p, pers in peaks]


def _component(sel, start, box):
    """Voxels of ``sel`` connected to ``start`` inside ``box`` (slices)."""
    sub = sel[box]
    st = tuple(int(i - b.start) for i, b in zip(start, box))
    reached = np.zeros_like(sub)
    if not sub[st]:
        return reached
    reached[st] = True
    while True:
        grown = _grow(reached, 1)
        grown &= sub
        if np.array_equal(grown, reached):
            return reached
        reached = grown


def find_ends(grid, mask, dist, min_len=12.0, label=''):
    """Free ends: peaks of the walk from the heart that stand out at least
    ``min_len`` from the rest of the tree, each with the plane that cuts it
    square, just inside the source end where the lumen is whole."""
    v = grid.voxel
    x, y, z = grid.point_coords()
    ends = []
    for i, pers in persistent_peaks(mask, dist, int(round(min_len / v))):
        tip = np.array([x[i[0]], y[i[1]], z[i[2]]])
        dt = int(dist[tuple(i)])
        # stop short of the level where this lobe joins the rest of the tree
        depth = min(int(0.85 * pers), int(round(22.0 / v)))
        h = int(round(34.0 / v))
        box = tuple(slice(max(0, c - h), min(n, c + h + 1)) for c, n in zip(i, mask.shape))
        lobe = _component(mask & (dist >= dt - depth), i, box)
        idx = np.argwhere(lobe)
        Q = np.stack([x[idx[:, 0] + box[0].start], y[idx[:, 1] + box[1].start], z[idx[:, 2] + box[2].start]], 1)
        Dq = dist[tuple((idx + np.array([b.start for b in box])).T)]
        near = Q[(Dq >= dt - int(0.35 * depth)) & (Dq < dt - int(0.15 * depth))]
        far = Q[Dq < dt - int(0.8 * depth)]
        if len(near) < 4 or len(far) < 8:
            log(f'vessel end {label}: too short to cut at {np.round(tip, 1)}, left as is')
            continue
        # the direction the lumen runs in over its last centimetre or two
        o = far.mean(0)
        a = near.mean(0) - o
        a /= np.linalg.norm(a)
        rf = far - o
        r_est = float(np.percentile(np.linalg.norm(rf - np.outer(rf @ a, a), axis=1), 95)) + v / 2
        rel = Q - o
        t = rel @ a
        t_max = float(t.max())

        def area(s):
            return np.count_nonzero(np.abs(t - (t_max - s)) < v / 2) * v * v

        steps = np.arange(0.6, max(t_max, 1.0), 0.3)
        A = np.array([area(s) for s in steps])
        ref_sel = (steps >= max(3.0, 0.9 * r_est)) & (steps <= t_max - 1.0)
        A_ref = float(np.median(A[ref_sel])) if ref_sel.sum() >= 3 else float(A.max())
        ok = A >= 0.93 * A_ref
        s_cut = None
        for k in range(len(steps) - 2):
            if ok[k] and ok[k + 1] and ok[k + 2]:
                s_cut = float(steps[k]) + 0.8
                break
        if s_cut is None:
            s_cut = min(6.0, 0.8 * r_est + 0.8)
        q = o + a * (t_max - s_cut)
        ends.append({'tip': tip, 'axis': a, 'point': q, 'radius': r_est, 'beyond': s_cut})
        log(f'vessel end {label}: r {r_est:.1f} mm, cut {s_cut:.1f} mm inside the end at {np.round(q, 1)} axis {np.round(a, 2)}')
    return ends


def build_tree(parts, wall, voxel=0.6, blend=2.0, lip=None, root_cuts=(), open_into=None,
               seed=None, extra=None, holes=(), joins=(), ends_min_len=12.0, label=''):
    """Mesh one vessel tree.

    parts:      {mid: (V, T)} source segments (closed or open meshes)
    wall:       wall thickness (mm)
    root_cuts:  [(center, axis, radius, h)] cylinders to remove at the heart end (valves): the
                vessel below ``center + axis * h`` within ``radius`` of the axis
    open_into:  (V, T) of a cavity the vessel opens into (atria): removed from the wall
    seed:       (V, T) the walk from the heart starts in (defaults to the cavity)
    extra:      {mid: fn(grid) -> [field]} solids blended into a segment (sinuses)
    holes:      [fn(grid) -> field] solids cut out of the wall (coronary ostia)
    joins:      [(mid, mid)] segments that continue into each other: an end of one
                lying against the other is an overhang at the join, not a free end
    Returns ({'V', 'T', 'G', 'grid', 'parts': {mid: field}}, ends): the whole tree's mesh,
    the wall field that shades it and each segment's own distance field, for split_tree.
    """
    lip = 0.45 * wall if lip is None else lip
    # small loose pieces (flat caps left at branch origins) would grow fins
    closed = {m: cap_holes(*remove_small_components(*pt, 12)) for m, pt in parts.items()}
    pad = 12.0
    allV = np.concatenate([V for V, _ in closed.values()])
    grid = Grid(allV.min(0) - pad, allV.max(0) + pad, voxel, band=pad)
    Dp = {}
    for m, (V, T) in closed.items():
        Dp[m] = grid.sdf(V, T)
        for f in (extra[m](grid) if extra and m in extra else []):
            Dp[m] = smooth_union(Dp[m], f, 2.5)
    mids = list(Dp)
    U = Dp[mids[0]]
    for m in mids[1:]:
        U = smooth_union(U, Dp[m], blend)
    if len(mids) > 1:
        # where source segments meet end to end (BodyParts3D cuts the aorta into pieces) the blended
        # field stays near zero on their shared end caps, which would leave a plug of wall across
        # the lumen: measure the distance from the outer surface of the union instead
        U = redistance(grid, U)
        # Ease the pulmonary bifurcation. Keep the tighter aortic arch
        # branches separate where their walls almost touch.
        if 'heart.pulmonary-trunk' in parts:
            U = blur(U, 2, passes=2)
    mask = U < 0
    # where the walk starts: inside the valve cylinders, or in the cavity the vessel opens into
    if root_cuts:
        S = np.full(grid.shape, 1e3, np.float32)
        for c, n, rad, h in root_cuts:
            S = np.minimum(S, grid.cylinder(c, n, rad, h - 30.0, h + 2.0))
    else:
        S = grid.sdf(*(seed if seed is not None else open_into))
    dist = geodesic(mask, S)
    ends = []
    partners = {m: set() for m in mids}
    for a, b in joins:
        partners[a].add(b)
        partners[b].add(a)
    for e in find_ends(grid, mask, dist, ends_min_len, label):
        if any(np.linalg.norm(e['point'] - f['point']) < 4.0 for f in ends):
            continue
        # a lobe where a segment overhangs the one it joins is not a free end
        owner = min(mids, key=lambda m: grid.sample(Dp[m], e['point'][None])[0])
        gap = min([grid.sample(Dp[o], e['tip'][None])[0] for o in partners[owner]], default=1e3)
        if gap < min(e['radius'] + 4.0, 9.0):
            log(f'vessel end {label}: {owner} overhangs a join at {np.round(e["tip"], 1)} ({gap:.1f} mm), not cut')
            continue
        log(f'vessel end {label}: {owner} cut at {np.round(e["point"], 1)}')
        ends.append(e)
    del dist, mask
    G = np.maximum(U, -(U + wall))
    for c, n, rad, h in root_cuts:
        G = np.maximum(G, -grid.cylinder(c, n, rad, h - 60.0, h))
    if open_into is not None:
        G = np.maximum(G, -grid.sdf(*open_into))
    for e in ends:
        length = float(np.linalg.norm(e['tip'] - e['point'])) + e['beyond'] + 4.0
        cutter = grid.cylinder(e['point'], e['axis'], e['radius'] * 1.5 + 3.0, 0.0, length)
        G = smax(G, -cutter, lip)
    for hole in holes:
        G = np.maximum(G, -hole(grid))
    V, T = grid.to_mesh(G, 0.0, smooth=1, min_faces=40)
    # volume meshing winds inwards (optimize.mjs turns such meshes and negates their normals); wind
    # outwards here, so the custom normals set from the field gradient are left as they are
    T = np.ascontiguousarray(T[:, ::-1])
    if 'heart.aorta.arch' in parts:
        # Smooth the shading across the arch join without narrowing the
        # adjacent branch lumina. Keep the cut lips and ostia unchanged.
        join = np.maximum(Dp['heart.aorta.ascending'], Dp['heart.aorta.arch'])
        weight = np.clip((6.0 - join) / 4.0, 0, 1)
        outer = blur(U, 2, passes=2)
        G = (1.0 - weight) * G + weight * np.maximum(outer, -(outer + wall))
    log(f'vessel tree {label}: {len(T)} faces')
    return {'V': V, 'T': T, 'G': G, 'grid': grid, 'parts': Dp}, ends


def _absorb_islands(L, T, min_verts):
    """Relabel small patches of one segment surrounded by another (a source segment
    overhanging its neighbour) with the label around them."""
    n = len(L)
    E = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    for _ in range(3):
        parent = np.arange(n)

        def find(x):
            root = x
            while parent[root] != root:
                root = parent[root]
            while parent[x] != root:
                parent[x], x = root, parent[x]
            return root

        for a, b in E[L[E[:, 0]] == L[E[:, 1]]]:
            ra, rb = find(a), find(b)
            if ra != rb:
                parent[ra] = rb
        roots = np.array([find(i) for i in range(n)])
        ids, counts = np.unique(roots, return_counts=True)
        small = set(ids[counts < min_verts].tolist())
        if not small:
            break
        cross = E[(L[E[:, 0]] != L[E[:, 1]])]
        changed = False
        for r in small:
            verts = np.where(roots == r)[0]
            vs = set(verts.tolist())
            nb = [L[b] for a, b in cross if a in vs and b not in vs]
            if nb:
                L[verts] = np.bincount(nb).argmax()
                changed = True
        if not changed:
            break
    return L


def _loft(A, B, V):
    """Triangle strip across the wall between two boundary loops of an annular hole
    (each in its mesh's half-edge order, so they turn opposite ways)."""
    A = A[::-1]
    j0 = int(np.argmin(np.linalg.norm(V[B] - V[A[0]], axis=1)))
    B = B[j0:] + B[:j0]
    nA, nB = len(A), len(B)
    i = j = 0
    tris = []
    while i < nA or j < nB:
        a0, a1 = A[i % nA], A[(i + 1) % nA]
        b0, b1 = B[j % nB], B[(j + 1) % nB]
        if j >= nB or (i < nA and np.linalg.norm(V[a1] - V[b0]) <= np.linalg.norm(V[b1] - V[a0])):
            tris.append((a0, a1, b0))
            i += 1
        else:
            tris.append((b1, b0, a0))
            j += 1
    return tris


def _area_vector(P):
    c = P.mean(axis=0)
    return np.cross(P - c, np.roll(P, -1, axis=0) - c).sum(axis=0) * 0.5


def split_tree(V, T, parts, grid, label='', min_island=60):
    """Cut the tree's mesh into its segments: {mid: (V, T, cap)}, ``cap`` marking the
    faces of the rings that close each cut across the wall."""
    mids = list(parts)
    if len(mids) == 1:
        return {mids[0]: (V, T, np.zeros(len(T), bool))}
    Dv = np.stack([grid.sample(parts[m], V) for m in mids], axis=1)
    L = _absorb_islands(np.argmin(Dv, axis=1), T, min_island)
    extra, cache = [], {}
    nv = len(V)

    def cut(i, j):
        key = (i, j) if i < j else (j, i)
        if key not in cache:
            a, b = L[i], L[j]
            si, sj = Dv[i, a] - Dv[i, b], Dv[j, a] - Dv[j, b]
            t = float(np.clip(si / (si - sj), 0.0, 1.0)) if si != sj else 0.5
            cache[key] = nv + len(extra)
            extra.append(V[i] + t * (V[j] - V[i]))
        return cache[key]

    LT = L[T]
    same = (LT[:, 0] == LT[:, 1]) & (LT[:, 1] == LT[:, 2])
    out = {k: [T[same & (LT[:, 0] == k)]] for k in range(len(mids))}
    for tri in T[~same]:
        lab = L[tri]
        if lab[0] != lab[1] and lab[1] != lab[2] and lab[0] != lab[2]:
            # three segments meet in this triangle: each corner keeps a quarter-like piece
            v0, v1, v2 = tri
            m01, m12, m20 = cut(v0, v1), cut(v1, v2), cut(v2, v0)
            c = nv + len(extra)
            extra.append(V[tri].mean(axis=0))
            out[lab[0]].append(np.array([[v0, m01, c], [v0, c, m20]]))
            out[lab[1]].append(np.array([[v1, m12, c], [v1, c, m01]]))
            out[lab[2]].append(np.array([[v2, m20, c], [v2, c, m12]]))
            continue
        # one corner differs: rotate it last, keeping the winding
        o = 0 if lab[1] == lab[2] else (1 if lab[0] == lab[2] else 2)
        x, y, z = (tri[1], tri[2], tri[0]) if o == 0 else ((tri[2], tri[0], tri[1]) if o == 1 else tuple(tri))
        q, p = cut(y, z), cut(z, x)
        out[L[x]].append(np.array([[x, y, q], [x, q, p]]))
        out[L[z]].append(np.array([[q, z, p]]))
    Vall = np.vstack([V] + ([np.array(extra)] if extra else []))
    result = {}
    for k, m in enumerate(mids):
        Tm = np.concatenate([t.reshape(-1, 3) for t in out[k]]).astype(np.int64)
        if len(Tm) == 0:
            log(f'vessel {m}: no faces after the split')
            continue
        loops = boundary_loops(Tm)
        info = [(lp, Vall[lp].mean(axis=0), float(np.linalg.norm(Vall[lp] - Vall[lp].mean(axis=0), axis=1).mean())) for lp in loops]
        pairs, used = [], set()
        cand = sorted((float(np.linalg.norm(info[a][1] - info[b][1])), a, b) for a in range(len(info)) for b in range(a + 1, len(info)))
        for d, a, b in cand:
            if a in used or b in used or d > 0.5 * max(info[a][2], info[b][2]) + 1.0:
                continue
            if np.dot(_area_vector(Vall[info[a][0][::-1]]), _area_vector(Vall[info[b][0]])) <= 0:
                continue
            pairs.append((a, b))
            used.update((a, b))
        caps = [_loft(info[a][0], info[b][0], Vall) for a, b in pairs]
        left = [info[a][0] for a in range(len(info)) if a not in used]
        if left:
            raise ValueError(f'vessel {m}: {len(left)} cut loops left unpaired ({[len(lp) for lp in left]} vertices)')
        Tc = np.array([t for c in caps for t in c], dtype=np.int64).reshape(-1, 3)
        Tm = np.concatenate([Tm, Tc])
        cap = np.r_[np.zeros(len(Tm) - len(Tc), bool), np.ones(len(Tc), bool)]
        Vm, Tm2 = compact(Vall, Tm)
        result[m] = (Vm, Tm2, cap)
        log(f'vessel {m}: {len(Tm2)} faces, {len(pairs)} cut rings')
    return result


def tree_normals(V, T, cap, G, grid):
    """Per-corner normals: the wall takes the gradient of the shared wall field (identical
    on both sides of a cut); the rings across the wall take their own face normal."""
    nG = grid.gradient(G, V)
    N = nG[T]
    if cap.any():
        fn = np.cross(V[T[cap, 1]] - V[T[cap, 0]], V[T[cap, 2]] - V[T[cap, 0]])
        fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
        N[cap] = fn[:, None, :]
    return N.reshape(-1, 3)
