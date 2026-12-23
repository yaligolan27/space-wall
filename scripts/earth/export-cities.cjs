// The towns of the night side: all-the-cities (npm; GeoNames, CC BY 4.0) as plain JSON for build.py.
// node scripts/earth/export-cities.cjs <all-the-cities/package> <out/cities.json>   →   [[lon, lat, people, country], …]
const { resolve } = require('node:path'), { writeFileSync } = require('node:fs');
const [, , pkg, out] = process.argv;
const list = require(resolve(pkg)).filter((c) => c.population >= 500).map((c) => [...c.loc.coordinates.map((x) => Number(x.toFixed(4))), c.population, c.country]);
writeFileSync(out, JSON.stringify(list)); console.log(list.length, 'towns');
