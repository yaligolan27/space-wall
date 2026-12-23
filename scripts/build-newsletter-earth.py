"""Draws the newsletter's living Earth: app/rakia-weekly/assets/earth/{day,lights,clouds}.jpg, three grey maps that
app/rakia-weekly/assets/earth.js colours in the Forum's blues and greens. Run only to change the maps themselves.

    npm pack three-globe && tar xzf three-globe-*.tgz        # MIT; its pictures are NASA's Blue and Black Marble
    pip install numpy pillow && python3 scripts/build-newsletter-earth.py package/example
"""
import os, sys, warnings
import numpy as np
from PIL import Image
warnings.filterwarnings('ignore'); Image.MAX_IMAGE_PIXELS = None
src = sys.argv[1]
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'rakia-weekly', 'assets', 'earth')
os.makedirs(out, exist_ok=True)
def save(a, name, size, q):
    im = Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255), 'L').resize(size, Image.LANCZOS)
    im.save(os.path.join(out, name), quality=q, progressive=True, optimize=True)
    print(name, size, os.path.getsize(os.path.join(out, name)) // 1024, 'KB')

# day: brightness only, the sea pushed down so that land reads without colour
d = np.asarray(Image.open(src + '/img/earth-blue-marble.jpg').convert('RGB'), np.float32) / 255
lum = d @ np.array([.42, .45, .13], np.float32)
sea = np.clip((d[..., 2] - d[..., 0]) * 5 - .1, 0, 1)
save(lum * (1 - .45 * sea), 'day.jpg', (2048, 1024), 74)

# lights: what is warmer than the ground in two night maps. The wall's own has the coasts and small towns, the other
# one the shape of the big cities.
def warm(path, blue, floor, gain):
    im = Image.open(path).convert('RGB').resize((3072, 1536), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255
    return np.clip((a[..., 0] - blue * a[..., 2] - floor) * gain, 0, 1) ** .8
here = os.path.dirname(os.path.abspath(__file__))
save(np.maximum(warm(os.path.join(here, '../app/assets/textures/earth_lights_2048.png'), .62, .02, 2.6) * .8,
                warm(src + '/img/earth-night.jpg', .55, .02, 4)), 'lights.jpg', (3072, 1536), 62)

c = np.asarray(Image.open(src + '/clouds/clouds.png').convert('RGBA'), np.float32)[..., 3] / 255
save(c, 'clouds.jpg', (1536, 768), 62)
