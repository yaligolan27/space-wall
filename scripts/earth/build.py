#!/usr/bin/env python3
"""Builds the Earth pictures of the wall's window (app/assets/earth/) from public sources:
 - basemap-data (PyPI): bmng.jpg (NASA Blue Marble Next Generation), shadedrelief.jpg (Natural Earth shaded relief)
 - world-atlas (npm): land-10m.json (Natural Earth 1:10m coastline)
 - all-the-cities (npm): cities.pbf as JSON (GeoNames, CC BY 4.0), exported by export-cities.cjs
 - three-globe (npm): earth-night.jpg (NASA city lights)
 - earth-visualization (npm): earth_clouds_4096x2048.jpg
"""
import json, sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
Image.MAX_IMAGE_PIXELS = None
SRC, OUT = sys.argv[1], sys.argv[2]
BM = SRC + '/bm/w/mpl_toolkits/basemap_data/'
LON0, LON1, LAT0, LAT1 = 4.0, 68.0, 13.0, 51.4       # the region in view from the wall's camera: 64° x 38.4°
W, H = 4096, int(round(4096 * (LAT1 - LAT0) / (LON1 - LON0)))
rng = np.random.default_rng(7)
print('region', W, H, 'px/deg', W / (LON1 - LON0))

def crop(path, size, mode='RGB'):
    im = Image.open(path).convert(mode); w, h = im.size
    box = ((LON0 + 180) / 360 * w, (90 - LAT1) / 180 * h, (LON1 + 180) / 360 * w, (90 - LAT0) / 180 * h)
    return im.resize(size, Image.BICUBIC, box=box)
X = lambda lon: (np.asarray(lon) - LON0) / (LON1 - LON0) * W
Y = lambda lat: (LAT1 - np.asarray(lat)) / (LAT1 - LAT0) * H

# ---- land mask from the 1:10m coastline ------------------------------------------------------
def rings(path):
    t = json.load(open(path)); sc, tr = t['transform']['scale'], t['transform']['translate']; arcs = []
    for a in t['arcs']:
        p = np.cumsum(np.array(a, float), axis=0) * sc + tr; arcs.append(p)
    def line(ix): return np.concatenate([(arcs[i] if i >= 0 else arcs[~i][::-1])[(0 if k == 0 else 1):] for k, i in enumerate(ix)])
    out = []
    def walk(g):
        if g['type'] == 'GeometryCollection': [walk(x) for x in g['geometries']]
        elif g['type'] == 'Polygon': out.append([line(r) for r in g['arcs']])
        elif g['type'] == 'MultiPolygon': out.extend([line(r) for r in p] for p in g['arcs'])
    walk(t['objects']['land']); return out
SS = 2
m = Image.new('L', (W * SS, H * SS), 0); d = ImageDraw.Draw(m)
for poly in rings(SRC + '/world-atlas/package/land-10m.json'):
    for k, r in enumerate(poly):
        if r[:, 0].max() < LON0 - 1 or r[:, 0].min() > LON1 + 1 or r[:, 1].max() < LAT0 - 1 or r[:, 1].min() > LAT1 + 1: continue
        d.polygon([(float(X(a) * SS), float(Y(b) * SS)) for a, b in r], fill=255 if k == 0 else 0)
# the two lakes everyone in Israel looks for
def blob(pts, fill=0): d.polygon([(float(X(a) * SS), float(Y(b) * SS)) for a, b in pts], fill=fill)
blob([(35.59, 32.90), (35.64, 32.87), (35.65, 32.80), (35.60, 32.71), (35.57, 32.72), (35.53, 32.80), (35.53, 32.86)])
blob([(35.55, 31.77), (35.59, 31.70), (35.57, 31.50), (35.53, 31.33), (35.45, 31.31), (35.40, 31.45), (35.47, 31.70)])
land = np.asarray(m.resize((W, H), Image.LANCZOS), np.float32) / 255
print('land', land.mean())

# ---- colour: Blue Marble, land and sea separated so the coast is as sharp as the coastline -----------------------
rgb = np.asarray(crop(BM + 'bmng.jpg', (W, H)), np.float32) / 255
lin = rgb ** 2.2
soft = nd.gaussian_filter(land, 5)
inl = (nd.gaussian_filter((land > .5).astype(np.float32), 4) > .97).astype(np.float32); sea = (nd.gaussian_filter((land < .5).astype(np.float32), 4) > .97).astype(np.float32)
def fill(img, mask, s):
    out = img.copy(); acc = np.zeros_like(img); w = np.zeros(mask.shape, np.float32)
    for sg, k in ((s, 1.0), (s * 4, .01), (s * 12, .0001)):
        g = nd.gaussian_filter(mask, sg); w += g * k
        for c in range(3): acc[..., c] += nd.gaussian_filter(img[..., c] * mask, sg) * k
    f = acc / np.maximum(w, 1e-9)[..., None]
    a = mask[..., None]; return img * a + f * (1 - a)
landc = fill(lin, inl, 6); seac = fill(lin, sea, 9)
# the sea: smooth, deep, a little turquoise on the shelves (from the soft coast)
seac = np.stack([nd.gaussian_filter(seac[..., c], 3) for c in range(3)], -1)
shelf = np.clip(soft * 2.0, 0, 1)[..., None]
seac = seac * np.array([.55, .8, .95]) + shelf ** 2 * np.array([.004, .035, .045])
# relief: the fine part of the shaded relief, on land
rel = np.asarray(crop(BM + 'shadedrelief.jpg', (W, H), 'L'), np.float32) / 255
hp = rel - nd.gaussian_filter(rel, 14); hp2 = rel - nd.gaussian_filter(rel, 3)
gain = np.clip(1 + hp * 3.4 + hp2 * 2.6, .35, 1.9)
n = nd.gaussian_filter(rng.normal(size=(H, W)).astype(np.float32), 1.1); n /= n.std()
gain *= 1 + .035 * n
lum = landc.mean(-1, keepdims=True); landc = lum + (landc - lum) * 1.12
landc = landc * gain[..., None] * np.array([1.02, 1.0, .95])
out = landc * land[..., None] + seac * (1 - land[..., None])
Image.fromarray((np.clip(out, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8)).save(OUT + '/region-day.jpg', quality=88, subsampling=0, optimize=False)

# ---- night: every town of GeoNames as a cluster of lamps, its brightness from NASA's night picture ------------------
nt = np.asarray(crop(SRC + '/three-globe/package/example/img/earth-night.jpg', (W, H)), np.float32) / 255
warm = np.clip(nt[..., 0] - .55 * nt[..., 2] - .03, 0, 1)
warm_s = nd.gaussian_filter(warm, 6)
print('warm', np.percentile(warm, [50, 90, 99, 99.9]), 'smooth', np.percentile(warm_s, [90, 99, 99.9]))
cities = [c for c in json.load(open(SRC + '/cities.json')) if LON0 < c[0] < LON1 and LAT0 < c[1] < LAT1]
L = np.zeros((H, W), np.float32)                                      # lamps
S = np.zeros((H, W), np.float32)                                      # the thin light of roads and suburbs
px_km = W / (LON1 - LON0) / 111.0
P = np.array([[float(X(c[0])), float(Y(c[1]))] for c in cities]); pop = np.array([max(c[2], 300) for c in cities], float)
lat = np.array([c[1] for c in cities]); il = np.array([c[3] == 'IL' for c in cities])
loc = warm_s[np.clip(P[:, 1].astype(int), 0, H - 1), np.clip(P[:, 0].astype(int), 0, W - 1)]
B = np.where(il, np.maximum(.18 + 5 * loc, .95), .18 + 5 * loc)     # how lit this place really is
def splat(img, xs, ys, vs):
    ok = (xs > 1) & (xs < W - 2) & (ys > 1) & (ys < H - 2); xs, ys, vs = xs[ok], ys[ok], vs[ok]
    x0, y0 = np.floor(xs).astype(int), np.floor(ys).astype(int); fx, fy = xs - x0, ys - y0
    for dx, dy, w in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)): np.add.at(img, (y0 + dy, x0 + dx), vs * w)
# roads: each town to its nearest neighbours (and to the nearest bigger ones), a little bent
from scipy.spatial import cKDTree
big = np.argsort(-pop); links = {}
def join(ids, k, far):
    t = cKDTree(P[ids]); dist, nb = t.query(P[ids], k=min(k + 1, len(ids)))
    for i in range(len(ids)):
        for dd, j in zip(dist[i][1:], nb[i][1:]):
            if dd < far * px_km: links.setdefault(tuple(sorted((int(ids[i]), int(ids[j])))), dd)
join(np.arange(len(P)), 2, 32); join(np.where(pop > 20000)[0], 2, 90); join(np.where(pop > 150000)[0], 2, 210)
arms = [[] for _ in cities]
for (i, j), dd in links.items():
    n = max(2, int(dd * 1.3)); u = np.linspace(0, 1, n) + rng.normal(size=n) * .3 / n
    nx, ny = -(P[j] - P[i])[1] / max(dd, 1e-3), (P[j] - P[i])[0] / max(dd, 1e-3)
    bend = np.sin(np.pi * u) * rng.normal() * dd * .06 + np.sin(2 * np.pi * u) * rng.normal() * dd * .035
    x, y = P[i][0] + (P[j] - P[i])[0] * u + nx * bend, P[i][1] + (P[j] - P[i])[1] * u + ny * bend
    lit = (B[i] * (1 - u) + B[j] * u) * min(1., (min(pop[i], pop[j]) / 60000) ** .35) * np.exp(-np.minimum(u, 1 - u) * dd / (22 * px_km))
    splat(S, x, y, lit * (.25 + .75 * rng.random(n) ** 3) * .55)
    arms[i].append((P[j] - P[i]) / max(dd, 1e-3)); arms[j].append((P[i] - P[j]) / max(dd, 1e-3))
xs, ys, vs = [], [], []
for q in range(len(P)):
    k = min(1400, max(1, int((pop[q] / 1000) ** .66 * 1.5))); r = .40 * (pop[q] / 1000) ** .42 * px_km + .15
    rad = r * np.minimum(rng.exponential(1.0, k), 5) ** 1.15; th = rng.random(k) * 2 * np.pi          # a dense heart, thinning out
    a = np.stack([np.cos(th) * rad, np.sin(th) * rad], -1)
    if arms[q]:                                                      # and arms along its roads
        A = np.array(arms[q])[rng.integers(0, len(arms[q]), k)]; on = rng.random(k) < .42; reach = rad * 2.1
        a = np.where(on[:, None], A * reach[:, None] + rng.normal(size=(k, 2)) * (.22 * reach[:, None] + .2), a)
    a[0] = 0; a[:, 0] /= math.cos(math.radians(lat[q]))
    v = B[q] * (.18 + .82 * rng.random(k) ** 2.6) * (1.25 if pop[q] > 300000 else 1.0 if pop[q] > 20000 else .8)
    xs.append(P[q][0] + a[:, 0]); ys.append(P[q][1] + a[:, 1]); vs.append(v)
splat(L, np.concatenate(xs), np.concatenate(ys), np.concatenate(vs))
print('towns', len(P), 'roads', len(links), 'lamps', sum(map(len, xs)))
L *= .10 + .90 * land; S *= land
grain = np.clip(1 + 2.2 * nd.gaussian_filter(rng.normal(size=(H, W)).astype(np.float32), .7), 0, 3.2) ** 1.4
near = nd.gaussian_filter(L, 9); base = np.clip(warm - .06, 0, 1) ** 1.35 * grain * np.clip(.25 + near * 6, 0, 1)
night = L * .74 + S * .62 + base * .30 + nd.gaussian_filter(L, 1.3) * .42 + nd.gaussian_filter(L, 9) * .34
night = 1 - np.exp(-night * 1.15)
Image.fromarray((np.clip(night, 0, 1) ** (1 / 1.6) * 255 + .5).astype(np.uint8)).save(OUT + '/region-night.jpg', quality=88)
Image.fromarray((land * 255 + .5).astype(np.uint8)).save(OUT + '/region-land.png')

# ---- the whole Earth, for the camera's wider looks -----------------------------------------------
Image.open(BM + 'bmng.jpg').convert('RGB').resize((4096, 2048), Image.LANCZOS).save(OUT + '/world-day.jpg', quality=84)
# its night: the same towns as lamps, coarser
GW, GH = 4096, 2048
g = np.asarray(Image.open(SRC + '/three-globe/package/example/img/earth-night.jpg').convert('RGB').resize((GW, GH), Image.LANCZOS), np.float32) / 255
g = np.clip(g[..., 0] - .55 * g[..., 2] - .04, 0, 1); gs = nd.gaussian_filter(g, 1.6); G = np.zeros((GH, GW), np.float32)
C = json.load(open(SRC + '/cities.json')); cx = np.array([(c[0] + 180) / 360 * GW for c in C]); cy = np.array([(90 - c[1]) / 180 * GH for c in C]); cp = np.array([max(c[2], 500) for c in C], float)
lit = .05 + 3.4 * gs[np.clip(cy.astype(int), 0, GH - 1), np.clip(cx.astype(int), 0, GW - 1)]
k = np.minimum(60, np.maximum(1, (cp / 9000) ** .6)).astype(int); q = np.repeat(np.arange(len(C)), k); r = .22 * (cp[q] / 1e5) ** .42 * np.minimum(rng.exponential(1., len(q)), 4); th = rng.random(len(q)) * 2 * np.pi
px, py = cx[q] + np.cos(th) * r / np.maximum(.3, np.cos(np.radians([C[i][1] for i in q]))), cy[q] + np.sin(th) * r; v = lit[q] * (.25 + .75 * rng.random(len(q)) ** 2) * np.minimum(1., (cp[q] / 20000) ** .5)
ok = (px > 0) & (px < GW - 2) & (py > 0) & (py < GH - 2); px, py, v = px[ok], py[ok], v[ok]; x0, y0 = px.astype(int), py.astype(int); fx, fy = px - x0, py - y0
for dx, dy, w in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)): np.add.at(G, (y0 + dy, x0 + dx), v * w)
near = np.clip(.12 + nd.gaussian_filter(G, 5) * 5, 0, 1); G = 1 - np.exp(-(G * .85 + nd.gaussian_filter(G, 1.1) * .35 + np.clip(g - .05, 0, 1) ** 1.3 * near * .55))
Image.fromarray((np.clip(G, 0, 1) ** (1 / 1.6) * 255 + .5).astype(np.uint8)).save(OUT + '/world-night.jpg', quality=86)
Image.open(SRC + '/earth-visualization/package/dist/textures/earth_clouds_4096x2048.jpg').convert('L').save(OUT + '/clouds.jpg', quality=80)
lm = Image.new('L', (4096, 2048), 0); d = ImageDraw.Draw(lm)
for poly in rings(SRC + '/world-atlas/package/land-50m.json'):
    for k, r in enumerate(poly): d.polygon([((a + 180) / 360 * 4096, (90 - b) / 180 * 2048) for a, b in r], fill=255 if k == 0 else 0)
lm.resize((2048, 1024), Image.LANCZOS).save(OUT + '/world-land.png')
