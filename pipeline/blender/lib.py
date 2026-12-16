"""Shared helpers for the Lamina Blender pipeline.

Run inside Blender (``blender -b -P script.py -- args``). Everything here works
on plain numpy arrays so geometry code stays testable and readable:

* ``Grid`` holds a dense signed-distance field (negative inside) on a regular
  voxel grid. Distances come from OpenVDB level sets; booleans, offsets and
  blurs are numpy operations; ``Grid.to_mesh`` meshes an iso-surface.
* Mesh helpers move vertices/triangles between numpy and Blender objects.
"""
from __future__ import annotations

import collections
import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector, kdtree
from mathutils.bvhtree import BVHTree

import openvdb as vdb


# --------------------------------------------------------------------------
# Arguments and logging
# --------------------------------------------------------------------------

def script_args() -> list[str]:
    return sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def log(*parts):
    print('[lamina]', *parts, flush=True)


def fail(message: str):
    print(f'[lamina] ERROR: {message}', flush=True)
    sys.exit(1)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# --------------------------------------------------------------------------
# Mesh <-> numpy
# --------------------------------------------------------------------------

def mesh_arrays(obj, world=True):
    """Return (V float64 Nx3, T int32 Mx3) for a mesh object."""
    me = obj.data
    me.calc_loop_triangles()
    V = np.empty(len(me.vertices) * 3, dtype=np.float64)
    me.vertices.foreach_get('co', V)
    V = V.reshape(-1, 3)
    T = np.empty(len(me.loop_triangles) * 3, dtype=np.int32)
    me.loop_triangles.foreach_get('vertices', T)
    T = T.reshape(-1, 3)
    if world and obj.matrix_world != obj.matrix_world.Identity(4):
        M = np.array(obj.matrix_world)
        V = V @ M[:3, :3].T + M[:3, 3]
    return V, T


def make_object(name, V, T, collection=None):
    """Create a mesh object from numpy vertices and triangles."""
    V = np.asarray(V, dtype=np.float32)
    T = np.asarray(T, dtype=np.int32)
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(V))
    me.vertices.foreach_set('co', V.ravel())
    nloops = len(T) * 3
    me.loops.add(nloops)
    me.loops.foreach_set('vertex_index', T.ravel())
    me.polygons.add(len(T))
    me.polygons.foreach_set('loop_start', np.arange(0, nloops, 3, dtype=np.int32))
    me.polygons.foreach_set('loop_total', np.full(len(T), 3, dtype=np.int32))
    me.update(calc_edges=True)
    me.validate(verbose=False)
    obj = bpy.data.objects.new(name, me)
    (collection or bpy.context.scene.collection).objects.link(obj)
    for p in me.polygons:
        p.use_smooth = True
    return obj


def join_arrays(parts):
    Vs, Ts, off = [], [], 0
    for V, T in parts:
        Vs.append(V)
        Ts.append(T + off)
        off += len(V)
    if not Vs:
        return np.zeros((0, 3)), np.zeros((0, 3), dtype=np.int32)
    return np.concatenate(Vs), np.concatenate(Ts)


def quads_to_tris(Q):
    Q = np.asarray(Q)
    if len(Q) == 0:
        return np.zeros((0, 3), dtype=np.int32)
    return np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]).astype(np.int32)


def import_obj(path, name):
    """Import a BodyParts3D OBJ keeping its native axes (Z up, mm)."""
    before = set(bpy.data.objects)
    bpy.ops.wm.obj_import(filepath=path, forward_axis='Y', up_axis='Z')
    new = [o for o in bpy.data.objects if o not in before]
    if not new:
        fail(f'could not import {path}')
    obj = new[0]
    obj.name = name
    obj.data.materials.clear()
    return obj


def arrays_from_objs(objs):
    return join_arrays([mesh_arrays(o) for o in objs])


def delete_object(obj):
    me = obj.data
    bpy.data.objects.remove(obj, do_unlink=True)
    if me and me.users == 0:
        bpy.data.meshes.remove(me)


def bvh_from_arrays(V, T):
    return BVHTree.FromPolygons([tuple(v) for v in V], [tuple(t) for t in T], all_triangles=True)


def kd_from_points(P):
    kd = kdtree.KDTree(len(P))
    for i, p in enumerate(P):
        kd.insert(p, i)
    kd.balance()
    return kd


def vertex_normals(V, T):
    N = np.zeros_like(V)
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    for k in range(3):
        np.add.at(N, T[:, k], fn)
    n = np.linalg.norm(N, axis=1, keepdims=True)
    n[n == 0] = 1
    return N / n


def mesh_volume(V, T):
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    return float(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6.0)


def remove_small_components(V, T, min_faces=40):
    """Drop disconnected islands with fewer than ``min_faces`` triangles."""
    if len(T) == 0:
        return V, T
    n = len(V)
    parent = np.arange(n)

    def find(x):
        root = x
        while parent[root] != root:
            root = parent[root]
        while parent[x] != root:
            parent[x], x = root, parent[x]
        return root

    for a, b in np.concatenate([T[:, [0, 1]], T[:, [1, 2]]]):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb
    roots = np.array([find(i) for i in range(n)])
    face_root = roots[T[:, 0]]
    ids, counts = np.unique(face_root, return_counts=True)
    keep_roots = set(ids[counts >= min_faces].tolist())
    keep = np.array([r in keep_roots for r in face_root])
    return compact(V, T[keep])


def compact(V, T):
    used = np.unique(T)
    remap = -np.ones(len(V), dtype=np.int64)
    remap[used] = np.arange(len(used))
    return V[used], remap[T].astype(np.int32)


def boundary_loops(T):
    edges = collections.Counter()
    for a, b, c in T:
        for u, v in ((a, b), (b, c), (c, a)):
            edges[(u, v)] += 1
    nxt = {}
    for (u, v), n in edges.items():
        if (v, u) not in edges:
            nxt[u] = v
    loops, seen = [], set()
    for start in list(nxt):
        if start in seen:
            continue
        loop, cur = [], start
        while cur in nxt and cur not in seen:
            seen.add(cur)
            loop.append(cur)
            cur = nxt[cur]
        if len(loop) >= 3:
            loops.append(loop)
    return loops


def cap_holes(V, T, max_loop=4000):
    V = V.copy()
    newT = [T]
    for loop in boundary_loops(T):
        if len(loop) > max_loop:
            continue
        c = V[loop].mean(axis=0)
        ci = len(V)
        V = np.vstack([V, c])
        tri = [[loop[(i + 1) % len(loop)], loop[i], ci] for i in range(len(loop))]
        newT.append(np.array(tri, dtype=np.int32))
    return V, np.concatenate(newT)


def decimate(obj, target_faces):
    faces = len(obj.data.polygons)
    if faces <= target_faces or faces == 0:
        return obj
    mod = obj.modifiers.new('decimate', 'DECIMATE')
    mod.ratio = max(0.01, target_faces / faces)
    mod.use_collapse_triangulate = True
    with bpy.context.temp_override(object=obj, active_object=obj, selected_objects=[obj]):
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


def laplacian_smooth(V, T, iterations=2, factor=0.5, fixed=None):
    n = len(V)
    nbr_sum = np.zeros_like(V)
    deg = np.zeros(n)
    edges = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    for _ in range(iterations):
        nbr_sum[:] = 0
        deg[:] = 0
        np.add.at(nbr_sum, edges[:, 0], V[edges[:, 1]])
        np.add.at(nbr_sum, edges[:, 1], V[edges[:, 0]])
        np.add.at(deg, edges[:, 0], 1)
        np.add.at(deg, edges[:, 1], 1)
        avg = nbr_sum / np.maximum(deg, 1)[:, None]
        delta = (avg - V) * factor
        if fixed is not None:
            delta[fixed] = 0
        V = V + delta
    return V


# --------------------------------------------------------------------------
# Signed distance grid
# --------------------------------------------------------------------------

class Grid:
    """Dense SDF workspace. Units follow the input geometry."""

    def __init__(self, lo, hi, voxel, band=None):
        self.voxel = float(voxel)
        self.i0 = tuple(int(math.floor(c / voxel)) for c in lo)
        i1 = tuple(int(math.ceil(c / voxel)) for c in hi)
        self.shape = tuple(b - a + 1 for a, b in zip(self.i0, i1))
        self.band = band if band is not None else 30 * voxel
        self.xform = vdb.createLinearTransform(voxelSize=self.voxel)
        log('grid', self.shape, f'{np.prod(self.shape) / 1e6:.1f}M voxels')

    def sdf(self, V, T):
        if len(T) == 0:
            return np.full(self.shape, self.band, dtype=np.float32)
        g = vdb.FloatGrid.createLevelSetFromPolygons(
            np.asarray(V, dtype=np.float64), triangles=np.asarray(T, dtype=np.uint32),
            transform=self.xform, halfWidth=self.band / self.voxel)
        arr = np.full(self.shape, g.background, dtype=np.float32)
        g.copyToArray(arr, ijk=self.i0)
        # Values outside the narrow band are +/- background; rescale to band.
        return np.clip(arr, -self.band, self.band)

    def sdf_objs(self, objs):
        return self.sdf(*arrays_from_objs(objs))

    def to_mesh(self, arr, iso=0.0, smooth=1, min_faces=60):
        g = vdb.FloatGrid()
        g.transform = self.xform
        g.background = float(self.band)
        g.copyFromArray(np.ascontiguousarray(arr, dtype=np.float32), ijk=self.i0, tolerance=0.0)
        pts, tris, quads = g.convertToPolygons(isovalue=float(iso), adaptivity=0.0)
        T = np.concatenate([np.asarray(tris, dtype=np.int32).reshape(-1, 3), quads_to_tris(quads)])
        V = np.asarray(pts, dtype=np.float64)
        if len(T) == 0:
            return V, T
        # OpenVDB emits outward-facing quads with reversed winding for our
        # convention; flip so normals point out of the solid.
        T = T[:, [0, 2, 1]]
        V, T = remove_small_components(V, T, min_faces)
        if smooth:
            V = laplacian_smooth(V, T, iterations=smooth, factor=0.5)
        return V, T

    def point_coords(self):
        """Return world coordinates of each axis (x, y, z arrays)."""
        return [(np.arange(n) + i) * self.voxel for n, i in zip(self.shape, self.i0)]

    def sample(self, arr, P):
        """Trilinear sample of a field at world points P (Nx3)."""
        idx = np.asarray(P) / self.voxel - np.array(self.i0)
        idx = np.clip(idx, 0, np.array(self.shape) - 1.001)
        i = np.floor(idx).astype(int)
        f = idx - i
        out = np.zeros(len(P))
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                    out += w * arr[i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz]
        return out

    def gradient(self, arr, P, h=None):
        h = h or self.voxel
        P = np.asarray(P, dtype=np.float64)
        g = np.zeros_like(P)
        for k in range(3):
            d = np.zeros(3)
            d[k] = h
            g[:, k] = (self.sample(arr, P + d) - self.sample(arr, P - d)) / (2 * h)
        n = np.linalg.norm(g, axis=1, keepdims=True)
        n[n == 0] = 1
        return g / n

    def mask_halfspace(self, point, normal):
        """Signed distance to a plane (positive on the normal side)."""
        x, y, z = self.point_coords()
        n = np.asarray(normal, dtype=np.float64)
        n = n / np.linalg.norm(n)
        p = np.asarray(point, dtype=np.float64)
        return ((x[:, None, None] - p[0]) * n[0] + (y[None, :, None] - p[1]) * n[1]
                + (z[None, None, :] - p[2]) * n[2]).astype(np.float32)

    def sphere(self, center, radius):
        x, y, z = self.point_coords()
        c = center
        return (np.sqrt((x[:, None, None] - c[0]) ** 2 + (y[None, :, None] - c[1]) ** 2
                        + (z[None, None, :] - c[2]) ** 2) - radius).astype(np.float32)

    def capsule(self, a, b, radius):
        """Distance to a capsule (segment a-b with radius)."""
        x, y, z = self.point_coords()
        a = np.asarray(a, dtype=np.float64)
        b = np.asarray(b, dtype=np.float64)
        ab = b - a
        L2 = float(ab @ ab) or 1.0
        px = x[:, None, None] - a[0]
        py = y[None, :, None] - a[1]
        pz = z[None, None, :] - a[2]
        t = np.clip((px * ab[0] + py * ab[1] + pz * ab[2]) / L2, 0, 1)
        dx = px - t * ab[0]
        dy = py - t * ab[1]
        dz = pz - t * ab[2]
        return (np.sqrt(dx * dx + dy * dy + dz * dz) - radius).astype(np.float32)

    def cylinder(self, center, axis, radius, h0, h1):
        """Capped cylinder along ``axis`` from h0 to h1 (signed heights)."""
        x, y, z = self.point_coords()
        ax = np.asarray(axis, dtype=np.float64)
        ax = ax / np.linalg.norm(ax)
        c = np.asarray(center, dtype=np.float64)
        px = x[:, None, None] - c[0]
        py = y[None, :, None] - c[1]
        pz = z[None, None, :] - c[2]
        h = px * ax[0] + py * ax[1] + pz * ax[2]
        rx = px - h * ax[0]
        ry = py - h * ax[1]
        rz = pz - h * ax[2]
        r = np.sqrt(rx * rx + ry * ry + rz * rz)
        d_rad = r - radius
        d_cap = np.maximum(h0 - h, h - h1)
        return np.maximum(d_rad, d_cap).astype(np.float32)


def union(*fields):
    out = fields[0]
    for f in fields[1:]:
        out = np.minimum(out, f)
    return out


def intersect(*fields):
    out = fields[0]
    for f in fields[1:]:
        out = np.maximum(out, f)
    return out


def subtract(a, *bs):
    out = a
    for b in bs:
        out = np.maximum(out, -b)
    return out


def smooth_union(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return (b * (1 - h) + a * h - k * h * (1 - h)).astype(np.float32)


def blur(arr, radius_vox, passes=2):
    """Separable box blur (approximates a Gaussian after a few passes)."""
    r = int(radius_vox)
    if r < 1:
        return arr
    out = arr.astype(np.float32)
    for _ in range(passes):
        for axis in range(3):
            pad = [(0, 0)] * 3
            pad[axis] = (r + 1, r)
            p = np.pad(out, pad, mode='edge')
            c = np.cumsum(p, axis=axis, dtype=np.float64)
            hi = [slice(None)] * 3
            lo = [slice(None)] * 3
            hi[axis] = slice(2 * r + 1, None)
            lo[axis] = slice(0, -2 * r - 1)
            out = ((c[tuple(hi)] - c[tuple(lo)]) / (2 * r + 1)).astype(np.float32)
    return out


def redistance(grid, arr, iso=0.0):
    """Mesh the iso-surface and rebuild an exact SDF from it."""
    V, T = grid.to_mesh(arr, iso, smooth=0, min_faces=1)
    return grid.sdf(V, T)


def closing(grid, arr, r):
    """Morphological closing: fills grooves narrower than ~2r."""
    d = redistance(grid, arr - r)
    return d + r


def opening(grid, arr, r):
    d = redistance(grid, arr + r)
    return d - r


# --------------------------------------------------------------------------
# Tubes and simple primitives
# --------------------------------------------------------------------------

def frames_along(points):
    P = np.asarray(points, dtype=np.float64)
    tang = np.gradient(P, axis=0)
    tang /= np.maximum(np.linalg.norm(tang, axis=1, keepdims=True), 1e-9)
    ref = np.array([0.0, 0.0, 1.0]) if abs(tang[0, 2]) < 0.9 else np.array([1.0, 0.0, 0.0])
    normals = []
    n = np.cross(tang[0], ref)
    n /= np.linalg.norm(n)
    for t in tang:
        n = n - t * (n @ t)
        ln = np.linalg.norm(n)
        if ln < 1e-6:
            n = np.cross(t, ref)
            ln = np.linalg.norm(n)
        n = n / ln
        normals.append(n.copy())
    normals = np.array(normals)
    binormals = np.cross(tang, normals)
    return tang, normals, binormals


def tube(points, radii, sides=10, caps=True):
    """Closed tube mesh along a polyline. ``radii`` scalar or per point."""
    P = np.asarray(points, dtype=np.float64)
    R = np.broadcast_to(np.asarray(radii, dtype=np.float64), (len(P),))
    _, N, B = frames_along(P)
    ang = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    ring = np.cos(ang)[None, :, None] * N[:, None, :] + np.sin(ang)[None, :, None] * B[:, None, :]
    V = (P[:, None, :] + ring * R[:, None, None]).reshape(-1, 3)
    T = []
    for i in range(len(P) - 1):
        for j in range(sides):
            a = i * sides + j
            b = i * sides + (j + 1) % sides
            c = (i + 1) * sides + j
            d = (i + 1) * sides + (j + 1) % sides
            T += [[a, c, b], [b, c, d]]
    if caps:
        s = len(V)
        V = np.vstack([V, P[0], P[-1]])
        last = (len(P) - 1) * sides
        for j in range(sides):
            T.append([s, j, (j + 1) % sides])
            T.append([s + 1, last + (j + 1) % sides, last + j])
    return V, np.array(T, dtype=np.int32)


def ellipsoid(center, axes, radii, rings=12, segs=18):
    """Ellipsoid with orthonormal ``axes`` (3x3 rows) and ``radii``."""
    V = []
    for i in range(rings + 1):
        th = np.pi * i / rings
        for j in range(segs):
            ph = 2 * np.pi * j / segs
            local = np.array([np.sin(th) * np.cos(ph) * radii[0], np.sin(th) * np.sin(ph) * radii[1], np.cos(th) * radii[2]])
            V.append(center + local @ np.asarray(axes))
    T = []
    for i in range(rings):
        for j in range(segs):
            a = i * segs + j
            b = i * segs + (j + 1) % segs
            c = (i + 1) * segs + j
            d = (i + 1) * segs + (j + 1) % segs
            T += [[a, c, b], [b, c, d]]
    return compact_degenerate(np.array(V), np.array(T, dtype=np.int32))


def revolve(profile, center, axis, segs=48):
    """Surface of revolution. ``profile`` is a closed loop of (x, r) points: x
    along ``axis`` from ``center``, r the distance from the axis (r = 0 at a
    pole). Returns a closed mesh."""
    prof = np.asarray(profile, dtype=np.float64)
    a = normalize(np.asarray(axis, dtype=np.float64))
    u = normalize(np.cross(a, [0.0, 0.0, 1.0] if abs(a[2]) < 0.9 else [1.0, 0.0, 0.0]))
    w = np.cross(a, u)
    ang = np.linspace(0, 2 * np.pi, segs, endpoint=False)
    ring = np.cos(ang)[:, None] * u + np.sin(ang)[:, None] * w
    n = len(prof)
    V = (np.asarray(center)[None, None, :] + prof[:, 0][:, None, None] * a[None, None, :] + prof[:, 1][:, None, None] * ring[None, :, :]).reshape(-1, 3)
    T = []
    for i in range(n):
        i2 = (i + 1) % n
        for j in range(segs):
            j2 = (j + 1) % segs
            a0, b0, c0, d0 = i * segs + j, i * segs + j2, i2 * segs + j, i2 * segs + j2
            T += [[a0, c0, b0], [b0, c0, d0]]
    V, T = np.asarray(V), np.array(T, dtype=np.int32)
    # weld the collapsed rings at the poles so the surface is closed
    key = np.round(V / 1e-4).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    T = first[inv.ravel()][T]
    keep = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])
    return compact(V, T[keep])


def compact_degenerate(V, T):
    keep = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])
    return V, T[keep]


def catmull_rom(points, samples_per_seg=8):
    P = np.asarray(points, dtype=np.float64)
    if len(P) < 2:
        return P
    ext = np.vstack([P[0] * 2 - P[1], P, P[-1] * 2 - P[-2]])
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        for s in range(samples_per_seg):
            t = s / samples_per_seg
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(P[-1])
    return np.array(out)


def resample_polyline(P, step):
    P = np.asarray(P, dtype=np.float64)
    seg = np.linalg.norm(np.diff(P, axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    if s[-1] == 0:
        return P[:1]
    n = max(2, int(math.ceil(s[-1] / step)) + 1)
    t = np.linspace(0, s[-1], n)
    return np.stack([np.interp(t, s, P[:, k]) for k in range(3)], axis=1)


def smooth_polyline(P, iterations=4):
    P = np.asarray(P, dtype=np.float64).copy()
    for _ in range(iterations):
        P[1:-1] = 0.25 * P[:-2] + 0.5 * P[1:-1] + 0.25 * P[2:]
    return P


def project_to_surface(bvh, P, offset=0.0):
    out = []
    for p in P:
        loc, nrm, _, _ = bvh.find_nearest(Vector(p))
        if loc is None:
            out.append(p)
        else:
            out.append(np.array(loc) + np.array(nrm) * offset)
    return np.array(out)


def principal_axes(P):
    P = np.asarray(P, dtype=np.float64)
    c = P.mean(axis=0)
    w, v = np.linalg.eigh(np.cov((P - c).T))
    order = np.argsort(w)[::-1]
    return c, v[:, order].T, w[order]


def normalize(v):
    v = np.asarray(v, dtype=np.float64)
    n = np.linalg.norm(v)
    return v / n if n else v


def rotate_about_axis(P, origin, axis, angles):
    """Rodrigues rotation of points P about a line; ``angles`` per point."""
    k = normalize(axis)
    v = np.asarray(P) - origin
    a = np.broadcast_to(np.asarray(angles, dtype=np.float64), (len(v),))[:, None]
    cos, sin = np.cos(a), np.sin(a)
    return origin + v * cos + np.cross(k, v) * sin + k[None, :] * (v @ k)[:, None] * (1 - cos)


# --------------------------------------------------------------------------
# Attributes, shape keys, export
# --------------------------------------------------------------------------

def set_point_attribute(obj, name, values):
    """Store a float or float-vector per-vertex attribute (exported as _NAME)."""
    values = np.asarray(values, dtype=np.float32)
    me = obj.data
    if name in me.attributes:
        me.attributes.remove(me.attributes[name])
    if values.ndim == 1:
        attr = me.attributes.new(name, 'FLOAT', 'POINT')
        attr.data.foreach_set('value', values)
    elif values.shape[1] == 2:
        attr = me.attributes.new(name, 'FLOAT2', 'POINT')
        attr.data.foreach_set('vector', values.ravel())
    elif values.shape[1] == 3:
        attr = me.attributes.new(name, 'FLOAT_VECTOR', 'POINT')
        attr.data.foreach_set('vector', values.ravel())
    elif values.shape[1] == 4:
        attr = me.attributes.new(name, 'FLOAT_COLOR', 'POINT')
        attr.data.foreach_set('color', values.ravel())
    else:
        fail(f'unsupported attribute shape {values.shape}')


def set_corner_normals(obj, normals_fn):
    """Custom shading normals per face corner. ``normals_fn(V, T)`` gets the
    triangulated mesh and returns one normal per corner of ``T`` (len(T) * 3)."""
    me = obj.data
    V = obj_vertices(obj)
    nl, npoly = len(me.loops), len(me.polygons)
    loop_v = np.empty(nl, np.int32)
    me.loops.foreach_get('vertex_index', loop_v)
    start = np.empty(npoly, np.int32)
    total = np.empty(npoly, np.int32)
    me.polygons.foreach_get('loop_start', start)
    me.polygons.foreach_get('loop_total', total)
    if not (total == 3).all():
        fail(f'{obj.name}: custom normals need a triangle mesh')
    loops = start[:, None] + np.arange(3)[None, :]
    T = loop_v[loops]
    N = np.asarray(normals_fn(V, T), dtype=np.float64).reshape(-1, 3)
    out = np.zeros((nl, 3))
    out[loops.ravel()] = N
    out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
    me.normals_split_custom_set(out.tolist())
    me.update()


def add_shape_key(obj, name, V_new):
    if obj.data.shape_keys is None:
        obj.shape_key_add(name='Basis', from_mix=False)
    key = obj.shape_key_add(name=name, from_mix=False)
    key.data.foreach_set('co', np.asarray(V_new, dtype=np.float32).ravel())
    return key


def obj_vertices(obj):
    V = np.empty(len(obj.data.vertices) * 3, dtype=np.float64)
    obj.data.vertices.foreach_get('co', V)
    return V.reshape(-1, 3)


def export_glb(path, objects):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_apply=False,
        export_yup=True,
        export_normals=True,
        export_texcoords=False,
        export_materials='NONE',
        export_morph=True,
        export_morph_normal=True,
        export_attributes=True,
        export_extras=True,
        export_animations=False,
        export_skins=False,
        export_cameras=False,
        export_lights=False,
    )


def write_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)

    def conv(o):
        if isinstance(o, np.ndarray):
            return [conv(x) for x in o.tolist()]
        if isinstance(o, (np.floating, float)):
            return round(float(o), 5)
        if isinstance(o, (np.integer,)):
            return int(o)
        if isinstance(o, dict):
            return {k: conv(v) for k, v in o.items()}
        if isinstance(o, (list, tuple)):
            return [conv(x) for x in o]
        return o

    with open(path, 'w') as f:
        json.dump(conv(data), f, separators=(',', ':'))


def read_json(path):
    with open(path) as f:
        return json.load(f)
