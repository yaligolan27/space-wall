"""Draws app/assets/guests/earth-<code>.jpg: the Earth at night from orbit, Israel and the guests' country both in view,
under the full-screen greeting of a delegation (app/src/guests.js Moment). Land is a field of lights with no borders on
purpose: a map's borders are a matter for diplomats, not for a greeting.

    pip install numpy pillow && python3 scripts/build-guest-earth.py in 78.5 22

Prints where the two countries fall on the 1920x1080 stage, for guests.js (COUNTRIES.<code>.sky).
"""
import json, sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
code, glon, glat = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
ILON, ILAT = 35.0, 31.6
S = 1.5                                     # picture pixels per stage pixel (2880x1620)
W, H = int(1920 * S), int(1080 * S)
R, CX, CY = 1130.0, 960.0, 1760.0           # the globe on the stage
LAT_AT = 53.0                               # degrees from the picture's centre at which the two countries' parallel sits

# land, as a mask over longitude and latitude (from the countries' shapes, without their borders)
topo = json.load(open(os.path.join(ROOT, 'app/assets/world-atlas/countries-50m.json')))
sx, sy = topo['transform']['scale']; tx, ty = topo['transform']['translate']
arcs = []
for a in topo['arcs']:
    p = np.cumsum(np.array(a, float), axis=0); arcs.append(np.c_[p[:, 0] * sx + tx, p[:, 1] * sy + ty])
def ring(ids):
    out = []
    for i in ids:
        a = arcs[i] if i >= 0 else arcs[~i][::-1]
        out.append(a if not out else a[1:])
    return np.concatenate(out)
K = 20; mask = Image.new('L', (360 * K, 180 * K)); d = ImageDraw.Draw(mask)
for g in topo['objects']['countries']['geometries']:
    polys = [g['arcs']] if g['type'] == 'Polygon' else g['arcs'] if g['type'] == 'MultiPolygon' else []
    for poly in polys:
        for n, r in enumerate(poly):
            if n: continue                  # a hole is another country (or a lake too small to matter)
            q = ring(r); d.polygon([((x + 180) * K, (90 - y) * K) for x, y in q], fill=255)
land = np.asarray(mask.filter(ImageFilter.GaussianBlur(1.2)), np.float32) / 255
lights = np.asarray(Image.open(os.path.join(ROOT, 'app/assets/textures/earth_lights_2048.png')).convert('L'), np.float32) / 255

# camera: straight above a point south of both, so that they stand near the limb, level with each other
def unit(lon, lat):
    a, b = np.radians(lon), np.radians(lat); return np.array([np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b)])
A, B = unit(ILON, ILAT), unit(glon, glat); M = (A + B) / np.linalg.norm(A + B)
right = B - A; right /= np.linalg.norm(right); up0 = np.cross(M, right)          # up0: away from the equator side
t = np.radians(LAT_AT); fwd = M * np.cos(t) - up0 * np.sin(t); up = up0 * np.cos(t) + M * np.sin(t)
def to_stage(v): return CX + R * float(v @ right), CY - R * float(v @ up)
print('israel %.1f %.1f' % to_stage(A), '| guest %.1f %.1f' % to_stage(B))

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); X = (xx / S - CX) / R; Y = (CY - yy / S) / R; rr = np.sqrt(X * X + Y * Y)
Z = np.sqrt(np.clip(1 - rr * rr, 0, 1)); on = rr < 1
P = X[..., None] * right + Y[..., None] * up + Z[..., None] * fwd
lon = np.degrees(np.arctan2(P[..., 1], P[..., 0])); lat = np.degrees(np.arcsin(np.clip(P[..., 2], -1, 1)))
def samp(img, lon, lat):
    h, w = img.shape; u = (lon + 180) / 360 * w - .5; v = (90 - lat) / 180 * h - .5
    x0 = np.floor(u).astype(int); y0 = np.floor(v).astype(int); fx, fy = u - x0, v - y0
    g = lambda a, b: img[np.clip(b, 0, h - 1), a % w]
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy
L = samp(land, lon, lat); limb = np.clip(1 - Z, 0, 1)
img = np.zeros((H, W, 3), np.float32)
# the sky: midnight blue, lighter toward the limb
sky = np.exp(-np.clip(rr - 1, 0, 9) * 5.5)[..., None]
img += np.array([3, 7, 20]) + sky * np.array([12, 27, 66])
rng = np.random.default_rng(5)
# the globe: deep ocean, land a shade lighter
sea = np.array([5, 14, 38]) + (limb ** 2.2)[..., None] * np.array([16, 48, 112])
ground = np.array([15, 30, 62]) + (limb ** 2.2)[..., None] * np.array([20, 52, 104])
globe = sea * (1 - L[..., None]) + ground * L[..., None]
img = np.where(on[..., None], globe, img)
# the coast, a thin line of light
gy, gx = np.gradient(L); coast = np.clip(np.hypot(gx, gy) * 2.4, 0, 1) * on * (Z > .06)
img += coast[..., None] * np.array([34, 68, 120])
# the field of lights on land: an even lattice on the sphere, brighter where cities are
layer = Image.new('RGB', (W, H)); dr = ImageDraw.Draw(layer); glow = Image.new('RGB', (W, H)); dg = ImageDraw.Draw(glow)
N = 150000; i = np.arange(N) + .5; la = np.degrees(np.arcsin(1 - 2 * i / N)); lo = (i * 137.50776405) % 360 - 180
a, b = np.radians(lo), np.radians(la); V = np.c_[np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b)]
z = V @ fwd; keep = (z > .05) & (samp(land, lo, la) > .6); V, z, lo, la = V[keep], z[keep], lo[keep], la[keep]
city = np.clip(samp(lights, lo, la) * 1.5 - .12, 0, 1); px = (CX + R * (V @ right)) * S; py = (CY - R * (V @ up)) * S
for x, y, zz, c in zip(px, py, z, city):
    if not (-9 < x < W + 9 and -9 < y < H + 9): continue
    r = (1.05 + 1.5 * c) * S * .8; q = .35 + .65 * min(1, zz * 1.6)
    col = tuple(int(v * q) for v in (52 + 203 * c, 92 + 112 * c, 156 - 36 * c))
    dr.ellipse([x - r, y - r * (.45 + .55 * zz), x + r, y + r * (.45 + .55 * zz)], fill=col)
    if c > .25: dg.ellipse([x - 4 * S, y - 3 * S, x + 4 * S, y + 3 * S], fill=tuple(int(v * c * .8) for v in (255, 170, 84)))
# towns and cities: a finer lattice, only where there is light at night
N2 = 1500000; i = np.arange(N2) + .5; la = np.degrees(np.arcsin(1 - 2 * i / N2)); lo = (i * 137.50776405) % 360 - 180
c = samp(lights, lo, la) * 1.7 - .14; a, b = np.radians(lo), np.radians(la); V = np.c_[np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b)]
z = V @ fwd; k = (z > .05) & (c > rng.random(N2) * .8) & (samp(land, lo, la) > .5); V, z, c = V[k], z[k], np.clip(c[k], 0, 1)
for v, zz, cc in zip(V, z, c):
    x, y = (CX + R * float(v @ right)) * S, (CY - R * float(v @ up)) * S
    if not (0 < x < W and 0 < y < H): continue
    r = (.5 + .55 * cc) * S; q = .4 + .6 * min(1, zz * 1.6)
    dr.ellipse([x - r, y - r, x + r, y + r], fill=tuple(int(m * q * (.6 + .4 * cc)) for m in (255, 206, 128)))
    dg.ellipse([x - 3 * S, y - 2.4 * S, x + 3 * S, y + 2.4 * S], fill=tuple(int(m * cc * .7) for m in (255, 160, 76)))
img += np.asarray(layer, np.float32) * .95
img += np.asarray(glow.resize((W // 4, H // 4)).filter(ImageFilter.GaussianBlur(2.6)).resize((W, H), Image.BICUBIC), np.float32) * .5
# the atmosphere: a bright thread on the limb, a halo above it
e = (rr - 1) * R
img += (np.exp(-np.clip(e, 0, None) / 26) * (e >= 0) + np.exp(np.clip(e, None, 0) / 15) * (e < 0))[..., None] * np.array([52, 118, 226]) * .8
img += np.exp(-(e / 1.7) ** 2)[..., None] * np.array([120, 160, 190])
img *= (1 - .55 * np.clip((yy / S - 900) / 180, 0, 1) ** 1.5)[..., None]                   # darker at the floor
img += rng.normal(0, 1.1, (H, W, 1))                                                        # no bands in the gradients
out = os.path.join(ROOT, 'app/assets/guests'); os.makedirs(out, exist_ok=True)
Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(os.path.join(out, f'earth-{code}.jpg'), quality=88, subsampling=0)
