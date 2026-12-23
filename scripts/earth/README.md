# The pictures of the wall's window

`app/src/v8/scene.js` draws the Earth, the sun, the moon and the stars as they are this minute. It draws them from the
files in `app/assets/earth/`, which were made once by the scripts here. Nothing here runs on the wall or in the site's
build.

| File | What | Made from |
| --- | --- | --- |
| `region-day.jpg`, `region-land.png` | 4°–68° E, 13°–51.4° N by day (4096 px wide), and its coastline and relief | `basemap-data` 2.0.0 (PyPI): NASA Blue Marble Next Generation, Natural Earth shaded relief; `world-atlas` 2.0.2 (npm): Natural Earth 1:10m |
| `region-night.jpg`, `world-night.jpg` | the towns' lights | `all-the-cities` 3.1.0 (npm): GeoNames, CC BY 4.0; `three-globe` 2.45.7 (npm): NASA night lights |
| `world-day.jpg`, `world-land.png` | the rest of the world, for launch sites | as the region |
| `clouds.jpg` | the clouds | `earth-visualization` 1.1.0 (npm): NASA |
| `stars.bin` | 17,217 stars down to magnitude 7.1 | `d3-celestial` 0.7.35 (npm), BSD-3-Clause |
| `still.jpg` | a picture of the window, for a computer without WebGL2 | a screenshot of the window |

The type is Open Sans (`@fontsource-variable/open-sans`, SIL Open Font License), in `app/assets/fonts/v8/`.

The towns' lights are drawn from where towns are and how many people live in them, brightened by the NASA picture. They
look like a photograph of the night side but are not one. There are no borders in any of the files, on purpose.

## Making them again

Unpack the packages into one folder: the wheel into `bm/w/`, each npm package into `<name>/package/`. Then:

```sh
node scripts/earth/export-cities.cjs <src>/all-the-cities/package <src>/cities.json
python3 scripts/earth/build.py <src> app/assets/earth        # numpy, scipy, Pillow; about a minute
node scripts/earth/stars.mjs <src>/f/d3-celestial/package/data/stars.8.json app/assets/earth/stars.bin
```
