"""Parametric heart parts for heart.py: valve leaflets and cusps, chordae
tendineae, the Purkinje tree, and lobulation noise for epicardial fat.

All inputs and outputs are in the build frame (BodyParts3D millimetres).
"""
import math

import numpy as np

from lib import catmull_rom, frames_along, join_arrays, kd_from_points, normalize, project_to_surface, resample_polyline, tube


def plane_basis(n):
    u = normalize(np.cross(n, [0.0, 0.0, 1.0] if abs(n[2]) < 0.9 else [1.0, 0.0, 0.0]))
    return u, np.cross(n, u)


def perp(v, n):
    """Component of ``v`` (…, 3) perpendicular to the unit vector ``n``."""
    v = np.asarray(v, dtype=np.float64)
    return v - (v @ n)[..., None] * n


def unit(v, fallback=None):
    v = np.asarray(v, dtype=np.float64)
    ln = np.linalg.norm(v, axis=-1, keepdims=True)
    out = v / np.maximum(ln, 1e-9)
    if fallback is not None:
        out = np.where(ln > 1e-6, out, fallback)
    return out


class Ring:
    """A valve annulus as a periodic curve of angle around the valve axis."""

    def __init__(self, P, c, n):
        self.c = np.asarray(c, dtype=np.float64)
        self.n = np.asarray(n, dtype=np.float64)
        self.e1, self.e2 = plane_basis(self.n)
        rel = np.asarray(P, dtype=np.float64) - self.c
        ang = np.arctan2(rel @ self.e2, rel @ self.e1)
        o = np.argsort(ang)
        self.ang, self.P = ang[o], np.asarray(P, dtype=np.float64)[o]

    def angle_of(self, p):
        rel = np.asarray(p, dtype=np.float64) - self.c
        return float(math.atan2(rel @ self.e2, rel @ self.e1))

    def radial(self, th):
        th = np.asarray(th, dtype=np.float64)
        return np.cos(th)[..., None] * self.e1 + np.sin(th)[..., None] * self.e2

    def at(self, th):
        th = np.mod(np.asarray(th, dtype=np.float64) + np.pi, 2 * np.pi) - np.pi
        a = np.concatenate([self.ang[-1:] - 2 * np.pi, self.ang, self.ang[:1] + 2 * np.pi])
        P = np.vstack([self.P[-1:], self.P, self.P[:1]])
        return np.stack([np.interp(th, a, P[:, k]) for k in range(3)], axis=-1)


def circ_mean(angles):
    return float(math.atan2(np.mean(np.sin(angles)), np.mean(np.cos(angles))))


def wrap_after(th, ref):
    """``th`` shifted by whole turns into [ref, ref + 2π)."""
    return ref + np.mod(th - ref, 2 * np.pi)


# ---------------------------------------------------------------------------
# Sheets: parametric surfaces S(u, v) made into thin closed solids
# ---------------------------------------------------------------------------

def bezier(a, b, c, v):
    v = np.asarray(v, dtype=np.float64)[None, :, None]
    return (1 - v) ** 2 * a[:, None] + 2 * v * (1 - v) * b[:, None] + v ** 2 * c[:, None]


def sheet_normals(S, sign=1.0):
    du = np.gradient(S, axis=0)
    dv = np.gradient(S, axis=1)
    N = np.cross(du, dv) * sign
    ln = np.linalg.norm(N, axis=-1)
    N = N / np.maximum(ln, 1e-9)[..., None]
    # degenerate rows (a commissure collapsing to a point): borrow the neighbour's normal
    bad = ln < 1e-6
    if bad.any():
        good_rows = np.where(~bad.all(axis=1))[0]
        for i in np.where(bad.any(axis=1))[0]:
            j = good_rows[np.argmin(np.abs(good_rows - i))]
            N[i][bad[i]] = N[j][bad[i]] if not bad[j][bad[i]].any() else N[j].mean(axis=0) / max(np.linalg.norm(N[j].mean(axis=0)), 1e-9)
    return N


def solid_topology(Nu, Nv):
    def idx(i, j, s):
        return s * Nu * Nv + i * Nv + j

    T = []
    for i in range(Nu - 1):
        for j in range(Nv - 1):
            a, b, c, d = idx(i, j, 0), idx(i + 1, j, 0), idx(i, j + 1, 0), idx(i + 1, j + 1, 0)
            T += [[a, b, d], [a, d, c]]
            a, b, c, d = idx(i, j, 1), idx(i + 1, j, 1), idx(i, j + 1, 1), idx(i + 1, j + 1, 1)
            T += [[a, d, b], [a, c, d]]
    rim = [(i, 0) for i in range(Nu)] + [(Nu - 1, j) for j in range(1, Nv)] + \
          [(i, Nv - 1) for i in range(Nu - 2, -1, -1)] + [(0, j) for j in range(Nv - 2, 0, -1)]
    for k in range(len(rim)):
        (i0, j0), (i1, j1) = rim[k], rim[(k + 1) % len(rim)]
        a, b = idx(i0, j0, 0), idx(i1, j1, 0)
        c, d = idx(i0, j0, 1), idx(i1, j1, 1)
        T += [[a, c, b], [b, c, d]]
    return np.array(T, dtype=np.int32)


def solidify(S, N, thick):
    top = S + N * (thick[..., None] / 2)
    bot = S - N * (thick[..., None] / 2)
    return np.vstack([top.reshape(-1, 3), bot.reshape(-1, 3)])


def sample_sheet(S, u, v):
    """Bilinear sample of a sheet grid at parameters (u, v) in [0, 1]."""
    Nu, Nv = S.shape[:2]
    x = np.clip(u, 0, 1) * (Nu - 1)
    y = np.clip(v, 0, 1) * (Nv - 1)
    i, j = min(int(x), Nu - 2), min(int(y), Nv - 2)
    fx, fy = x - i, y - j
    return (S[i, j] * (1 - fx) * (1 - fy) + S[i + 1, j] * fx * (1 - fy) + S[i, j + 1] * (1 - fx) * fy + S[i + 1, j + 1] * fx * fy)


def arc_lengths(S):
    return np.linalg.norm(np.diff(S, axis=1), axis=-1).sum(axis=1)


class Leaflet:
    """One leaflet or cusp: closed and open sheets with matching topology."""

    def __init__(self, closed, opened, thick, n_ref):
        sign = 1.0 if (sheet_normals(closed) * n_ref).sum() >= 0 else -1.0
        self.closed, self.opened, self.thick = closed, opened, thick
        self.Nc = sheet_normals(closed, sign)
        self.No = sheet_normals(opened, sign)
        self.T = solid_topology(*closed.shape[:2])

    def mesh(self):
        return solidify(self.closed, self.Nc, self.thick), self.T, solidify(self.opened, self.No, self.thick)

    def underside(self, u, v, state='closed', depth=0.0):
        """Point on the ventricular (lower) face; ``depth`` sinks it into the leaflet."""
        S, N = (self.closed, self.Nc) if state == 'closed' else (self.opened, self.No)
        t = sample_sheet(self.thick[..., None], u, v)[0]
        return sample_sheet(S, u, v) - unit(sample_sheet(N, u, v)) * (t / 2 - depth)

    def down(self, u, v, state='closed'):
        """Unit normal leaving the ventricular face."""
        N = self.Nc if state == 'closed' else self.No
        return -unit(sample_sheet(N, u, v))


# ---------------------------------------------------------------------------
# Atrioventricular valves
# ---------------------------------------------------------------------------

def av_valve(ring, R, spans, coapt, Nu=46, Nv=14, depth=6.5, comm_depth=3.0, billow=1.4, scallops=()):
    """Leaflets of an AV valve.

    ``spans``: [(mid, th0, th1)] consecutive around the annulus (th1 > th0).
    ``coapt``: 'line' for a bileaflet valve (the coaptation line runs between
    the commissures, bowed towards ``spans[1]``), 'point' for a trileaflet valve
    (the leaflets meet at the centre).
    ``scallops``: mids whose free edge is notched into three scallops.
    """
    c, n = ring.c, ring.n
    u = np.linspace(0, 1, Nu)
    v = np.linspace(0, 1, Nv)
    out = {}
    if coapt == 'line':
        _, a0, a1 = spans[0]
        C1, C2 = ring.at(a0), ring.at(a1)
        C1 = C1 + perp(c - C1, n) * 0.1
        C2 = C2 + perp(c - C2, n) * 0.1
        mid_chord = (C1 + C2) / 2
        away = unit(perp(c - ring.at((a0 + a1) / 2), n))  # from the first leaflet towards the second
        bow = np.linalg.norm(perp(mid_chord - c, n)) + 0.33 * R

        def K(s):
            s = np.asarray(s)[:, None]
            return (1 - s) * C1 + s * C2 + away * bow * np.sin(np.pi * s) - n * (comm_depth + (depth - comm_depth) * np.sin(np.pi * s))
    Q = c - n * depth
    for k, (mid, th0, th1) in enumerate(spans):
        th = th0 + u * (th1 - th0)
        ann = ring.at(th)
        if coapt == 'line':
            tgt = K(u) if k == 0 else K(1 - u)
        else:
            C0 = ring.at(th0)
            C1_ = ring.at(th1)
            C0 = C0 + perp(c - C0, n) * 0.1
            C1_ = C1_ + perp(c - C1_, n) * 0.1
            s = 1 - np.abs(2 * u - 1)
            ends = np.where((u < 0.5)[:, None], C0, C1_)
            tgt = ends * (1 - s)[:, None] + Q * s[:, None] - n * (comm_depth * (1 - s))[:, None]
        if mid in scallops:
            cleft = 0.24 * (np.exp(-((u - 1 / 3) / 0.035) ** 2) + np.exp(-((u - 2 / 3) / 0.035) ** 2))
            tgt = tgt + (ann - tgt) * cleft[:, None]
        # leaflets meet edge to edge: shift each free edge back towards its own annulus, leaving
        # a hairline at the coaptation line
        back = unit(perp(ann - tgt, n), ring.radial(th))
        tgt = tgt + back * 0.7
        ctrl = (ann + tgt) / 2 + n * (billow * np.sin(np.pi * u) ** 0.5)[:, None]
        closed = bezier(ann, ctrl, tgt, v)
        # open (diastole): the leaflet hangs into the ventricle towards the wall
        L = arc_lengths(closed)
        inward = unit(perp(c - ann, n))
        d_open = unit(-n + inward * 0.3)
        f_open = ann + d_open * (L * 0.97)[:, None]
        c_open = (ann + f_open) / 2 - inward * 1.3
        opened = bezier(ann, c_open, f_open, v)
        thick = 0.46 + 0.16 * (1 - v)[None, :] + 0.22 * np.exp(-((1 - v[None, :]) / 0.12) ** 2)
        thick = np.broadcast_to(thick, (Nu, Nv)).copy()
        out[mid] = Leaflet(closed, opened, thick, n)
    return out


# ---------------------------------------------------------------------------
# Semilunar valves
# ---------------------------------------------------------------------------

def semilunar_valve(c, n, R, cusp_angles, z0, hc, Nu=44, Nv=13):
    """Three cusps hanging from crescentic attachments, meeting at the centre.

    ``cusp_angles``: [(mid, centre angle)] for the three cusps in any order.
    The attachments run from the commissures (height z0 + hc) down to the
    nadir (z0) and back; the free edges meet at the centre in a Y.
    """
    e1, e2 = plane_basis(n)
    order = sorted(cusp_angles, key=lambda a: a[1])
    mids = [m for m, _ in order]
    ths = [a for _, a in order]
    comm = []
    for i in range(3):
        a, b = ths[i], wrap_after(ths[(i + 1) % 3], ths[i])
        comm.append((a + b) / 2)
    u = np.linspace(0, 1, Nu)
    v = np.linspace(0, 1, Nv)
    out = {}
    for i, mid in enumerate(mids):
        t0 = comm[i - 1]
        t1 = wrap_after(comm[i], t0)
        th = t0 + u * (t1 - t0)
        rad = np.cos(th)[:, None] * e1 + np.sin(th)[:, None] * e2
        tm = (t0 + t1) / 2
        rad_mid = math.cos(tm) * e1 + math.sin(tm) * e2
        s = np.abs(2 * u - 1)  # 1 at the commissures, 0 mid-cusp
        A = c + rad * (R * (1.0 + 0.05 * (1 - s)))[:, None] + n * (z0 + hc * s ** 2)[:, None]
        F = c + rad * (R * 0.98 * s)[:, None] + n * (z0 + hc * (0.66 + 0.32 * s))[:, None] + rad_mid * 0.4
        belly = c + rad * (R * 0.5 * (1 + s))[:, None] + n * (z0 + hc * (0.1 + 0.6 * s ** 2))[:, None]
        ctrl = 2 * belly - (A + F) / 2
        closed = bezier(A, ctrl, F, v)
        # open (systole): cusps stand up against the sinus walls
        L = arc_lengths(closed)
        Fo = A + unit(n * 1.0 + perp(-rad, n) * 0.18) * (L * 0.95)[:, None]
        Co = (A + Fo) / 2 + rad * 0.6
        opened = bezier(A, Co, Fo, v)
        nodule = 0.7 * np.exp(-((u - 0.5) / 0.05) ** 2)[:, None] * np.exp(-((1 - v) / 0.1) ** 2)[None, :]
        thick = 0.5 + 0.15 * (1 - v)[None, :] + 0.2 * np.exp(-((1 - v[None, :]) / 0.1) ** 2) + nodule
        out[mid] = Leaflet(closed, opened, np.broadcast_to(thick, (Nu, Nv)).copy(), -n)
    return out, comm


# ---------------------------------------------------------------------------
# Chordae tendineae
# ---------------------------------------------------------------------------

def _bowed(a, b, count, slack, side):
    t = np.linspace(0, 1, count)
    P = a[None] * (1 - t)[:, None] + b[None] * t[:, None]
    return P + side[None] * (slack * np.sin(np.pi * t))[:, None]


def chordae_set(tips, attachments, n, seed=3):
    """Branching chordae from papillary tips to leaflet attachments.

    ``tips``: [point] papillary muscle tips.
    ``attachments``: [(closed_point, open_point, kind, closed_down, open_down)],
    kind 'edge' (free edge, paired into a trunk that splits in two) or 'strut'
    (single cord); ``*_down`` leave the leaflet's ventricular face, and each
    cord's last millimetre or two runs in along it, so no cord crosses its
    leaflet before it inserts.
    Returns (V_closed, T, V_open) and the number of cords.
    """
    rng = np.random.default_rng(seed)
    groups = {i: [] for i in range(len(tips))}
    for a in attachments:
        groups[int(np.argmin([np.linalg.norm(a[0] - t) for t in tips]))].append(a)
    parts_c, parts_o = [], []
    cords = 0
    for ti, items in groups.items():
        tip = np.asarray(tips[ti], dtype=np.float64)
        e1, e2 = plane_basis(n)
        ang = lambda p: math.atan2(perp(p - tip, n) @ e2, perp(p - tip, n) @ e1)
        edges = sorted([a for a in items if a[2] == 'edge'], key=lambda a: ang(a[0]))
        struts = [a for a in items if a[2] == 'strut']
        trunks = [edges[i:i + 2] for i in range(0, len(edges), 2)] + [[s] for s in struts]
        for k, tr in enumerate(trunks):
            phi = 2 * np.pi * (k + 0.5) / max(len(trunks), 1) + rng.uniform(-0.3, 0.3)
            start = tip + (math.cos(phi) * e1 + math.sin(phi) * e2) * rng.uniform(0.6, 1.8) - n * 1.2
            strut = tr[0][2] == 'strut'
            for state, parts in (('closed', parts_c), ('open', parts_o)):
                pts = [np.asarray(a[0] if state == 'closed' else a[1], dtype=np.float64) for a in tr]
                downs = [np.asarray(a[3] if state == 'closed' else a[4], dtype=np.float64) for a in tr]
                pts_c = [np.asarray(a[0], dtype=np.float64) for a in tr]
                aim = np.mean(pts, axis=0)
                aim_c = np.mean(pts_c, axis=0)
                frac = 0.66 if len(tr) == 2 else 1.0
                B = start + (aim - start) * frac
                Bc = start + (aim_c - start) * frac
                Lc, Lo = np.linalg.norm(Bc - start), np.linalg.norm(B - start)
                side = unit(np.cross(B - start, n), e1)
                slack = 0.5 * math.sqrt(max(Lc * Lc - Lo * Lo, 0.0))
                if strut:
                    # a single cord: bowed, then straight up into the leaflet
                    trunk = resample_count(catmull_rom([start, (start + B) / 2 + side * slack, B + downs[0] * 1.8, B], 6), 14)
                else:
                    trunk = _bowed(start, B, 14, slack, side)
                r0 = 0.32 if strut else 0.25
                parts.append(tube(trunk, np.linspace(r0, r0 * 0.75, len(trunk)), sides=8))
                if len(tr) == 2:
                    d = unit(B - start)
                    for p, pc, dn in zip(pts, pts_c, downs):
                        lc = np.linalg.norm(pc - Bc)
                        lo = np.linalg.norm(p - B)
                        sl = 0.5 * math.sqrt(max(lc * lc - lo * lo, 0.0))
                        P = catmull_rom([B - d * 0.8, B + d * 0.6, (B + p) / 2 + side * sl, p + dn * 1.4, p], 4)
                        P = resample_count(P, 10)
                        parts.append(tube(P, np.linspace(0.17, 0.1, len(P)), sides=8))
            cords += 1 + (len(tr) if len(tr) == 2 else 0)
    Vc, T = join_arrays(parts_c)
    Vo, To = join_arrays(parts_o)
    assert len(Vc) == len(Vo) and len(T) == len(To)
    return Vc, T, Vo, cords


def resample_count(P, count):
    P = np.asarray(P, dtype=np.float64)
    seg = np.linalg.norm(np.diff(P, axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    t = np.linspace(0, s[-1], count)
    return np.stack([np.interp(t, s, P[:, k]) for k in range(3)], axis=1)


# ---------------------------------------------------------------------------
# Purkinje network: space-colonisation tree over the endocardial surface
# ---------------------------------------------------------------------------

def purkinje_tree(bvh, attractors, roots, offset=0.7, step=1.8, influence=13.0, kill=3.2, max_iter=160):
    """Grow a branching tree from ``roots`` towards ``attractors``, keeping every
    node on the surface. Returns the node positions and parent indices."""
    nodes = [np.asarray(r, dtype=np.float64) for r in roots]
    parent = [-1] * len(nodes)
    A = np.asarray(attractors, dtype=np.float64)
    alive = np.ones(len(A), dtype=bool)
    for _ in range(max_iter):
        if not alive.any():
            break
        kd = kd_from_points(np.array(nodes))
        pull = {}
        for ai in np.where(alive)[0]:
            co, idx, d = kd.find(A[ai])
            if d <= influence:
                pull.setdefault(idx, []).append(A[ai] - nodes[idx])
        if not pull:
            break
        new = []
        for idx, dirs in pull.items():
            d = unit(np.sum([unit(x) for x in dirs], axis=0))
            p = nodes[idx] + d * step
            p = project_to_surface(bvh, [p], offset)[0]
            if kd.find(p)[2] < step * 0.45:
                continue
            new.append((p, idx))
        if not new:
            break
        for p, idx in new:
            nodes.append(p)
            parent.append(idx)
        P = np.array([p for p, _ in new])
        for ai in np.where(alive)[0]:
            if np.min(np.linalg.norm(P - A[ai], axis=1)) < kill:
                alive[ai] = False
    return np.array(nodes), np.array(parent)


def tree_tubes(nodes, parent, r_tip=0.12, r_root=0.38, sides=5):
    """Tapered tubes along the chains of a tree (radius grows with the leaves served)."""
    n = len(nodes)
    children = [[] for _ in range(n)]
    for i, p in enumerate(parent):
        if p >= 0:
            children[p].append(i)
    leaves = np.zeros(n)
    for i in range(n - 1, -1, -1):  # children always come after their parent
        leaves[i] = 1 if not children[i] else leaves[children[i]].sum()
    radius = np.clip(r_tip + 0.03 * np.sqrt(leaves), r_tip, r_root)
    parts = []
    # chains start at each root and at every child of a branching node
    starts = [i for i in range(n) if parent[i] < 0] + [c for i in range(n) if len(children[i]) > 1 for c in children[i]]
    for s in starts:
        chain = [parent[s]] if parent[s] >= 0 else []
        chain.append(s)
        k = s
        while len(children[k]) == 1:
            k = children[k][0]
            chain.append(k)
        if len(chain) < 2:
            continue
        P = nodes[chain]
        r = radius[chain]
        if len(P) >= 3:
            Ps = catmull_rom(P, 3)
            rs = np.interp(np.linspace(0, 1, len(Ps)), np.linspace(0, 1, len(r)), r)
        else:
            Ps, rs = P, r
        parts.append(tube(Ps, rs, sides=sides))
    return join_arrays(parts)


# ---------------------------------------------------------------------------
# Flat tubes (sinuatrial node) and noise
# ---------------------------------------------------------------------------

def flat_tube(P, normals, half_w, half_t, sides=16):
    """Tube with an elliptical section: wide along the surface, thin across it."""
    P = np.asarray(P, dtype=np.float64)
    tang, _, _ = frames_along(P)
    Nn = unit(normals - (np.sum(normals * tang, axis=1))[:, None] * tang)
    Bn = np.cross(tang, Nn)
    hw = np.broadcast_to(np.asarray(half_w, dtype=np.float64), (len(P),))
    ht = np.broadcast_to(np.asarray(half_t, dtype=np.float64), (len(P),))
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    ring = np.cos(a)[None, :, None] * Bn[:, None, :] * hw[:, None, None] + np.sin(a)[None, :, None] * Nn[:, None, :] * ht[:, None, None]
    V = (P[:, None, :] + ring).reshape(-1, 3)
    T = []
    for i in range(len(P) - 1):
        for j in range(sides):
            a0 = i * sides + j
            b0 = i * sides + (j + 1) % sides
            c0 = (i + 1) * sides + j
            d0 = (i + 1) * sides + (j + 1) % sides
            T += [[a0, c0, b0], [b0, c0, d0]]
    s = len(V)
    V = np.vstack([V, P[0], P[-1]])
    last = (len(P) - 1) * sides
    for j in range(sides):
        T.append([s, j, (j + 1) % sides])
        T.append([s + 1, last + (j + 1) % sides, last + j])
    return V, np.array(T, dtype=np.int32)


def _hash3(c, seed):
    c = c.astype(np.uint64)
    h = (c[:, 0] * np.uint64(73856093)) ^ (c[:, 1] * np.uint64(19349663)) ^ (c[:, 2] * np.uint64(83492791)) ^ np.uint64(seed * 2654435761 % (1 << 32))
    out = []
    for m in (2246822519, 3266489917, 668265263):
        x = (h * np.uint64(m)) & np.uint64(0xFFFFFFFF)
        x ^= x >> np.uint64(15)
        x = (x * np.uint64(2654435761)) & np.uint64(0xFFFFFFFF)
        x ^= x >> np.uint64(13)
        out.append((x & np.uint64(0xFFFFFF)).astype(np.float64) / float(0xFFFFFF))
    return np.stack(out, axis=1)


def worley3(P, cell, seed=0):
    """Distances (mm) to the nearest and second-nearest jittered lattice point."""
    g = np.asarray(P, dtype=np.float64) / cell
    i = np.floor(g).astype(np.int64)
    off = 1 << 20  # keep lattice coordinates positive for the hash
    f1 = np.full(len(g), np.inf)
    f2 = np.full(len(g), np.inf)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = i + np.array([dx, dy, dz])
                fp = c + 0.15 + 0.7 * _hash3(c + off, seed)
                d = np.linalg.norm(fp - g, axis=1)
                f2 = np.where(d < f1, f1, np.minimum(f2, d))
                f1 = np.minimum(f1, d)
    return f1 * cell, f2 * cell
