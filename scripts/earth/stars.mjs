// The stars of the wall's window: d3-celestial's catalogue (HYG based, BSD) down to magnitude 7.1, packed for the shader.
// node scripts/earth/stars.mjs <d3-celestial/data/stars.8.json> <out/stars.bin>
// Eight bytes a star: right ascension (uint16, a full turn), declination (int16, 1/300°), magnitude and colour B-V (int16, 1/100).
import { readFileSync, writeFileSync } from 'node:fs';
const [, , src, out] = process.argv;
const list = JSON.parse(readFileSync(src, 'utf8')).features
  .map((f) => ({ ra: ((f.geometry.coordinates[0] % 360) + 360) % 360, de: f.geometry.coordinates[1], mag: Number(f.properties.mag), bv: Number(f.properties.bv) || 0 }))
  .filter((s) => Number.isFinite(s.mag) && s.mag <= 7.1).sort((a, b) => a.mag - b.mag);
const buf = Buffer.alloc(list.length * 8);
list.forEach((s, i) => { buf.writeUInt16LE(Math.round(s.ra / 360 * 65535), i * 8); buf.writeInt16LE(Math.round(s.de * 300), i * 8 + 2); buf.writeInt16LE(Math.round(s.mag * 100), i * 8 + 4); buf.writeInt16LE(Math.round(s.bv * 100), i * 8 + 6); });
writeFileSync(out, buf); console.log(list.length, 'stars,', buf.length, 'bytes');
