// Makes the map of the world that site/forms.js draws (the form "world"): Natural Earth's countries, public domain, as rows
// of dots. To make it again, say with more dots (COLS):
//
//   mkdir /tmp/map && cd /tmp/map && npm init -y && npm i world-atlas@2 topojson-client@3 d3-geo@3
//   cp <here>/world-map.mjs . && node world-map.mjs > map.txt      the text to put in forms.js; the map itself is shown on the way
import { readFileSync } from 'node:fs';
import * as topo from 'topojson-client';
import { geoContains, geoCentroid, geoArea, geoBounds } from 'd3-geo';
const w = JSON.parse(readFileSync(new URL('./node_modules/world-atlas/countries-110m.json', import.meta.url))), land = topo.feature(w, w.objects.countries).features;
// ISO 3166 numeric -> alpha-3
const A3 = {};
`004 AFG 008 ALB 012 DZA 024 AGO 010 ATA 032 ARG 051 ARM 036 AUS 040 AUT 031 AZE 044 BHS 050 BGD 112 BLR 056 BEL 084 BLZ 204 BEN 064 BTN 068 BOL 070 BIH 072 BWA 076 BRA 096 BRN 100 BGR 854 BFA 108 BDI 116 KHM 120 CMR 124 CAN 140 CAF 148 TCD 152 CHL 156 CHN 170 COL 178 COG 180 COD 188 CRI 384 CIV 191 HRV 192 CUB 196 CYP 203 CZE 208 DNK 262 DJI 214 DOM 218 ECU 818 EGY 222 SLV 226 GNQ 232 ERI 233 EST 748 SWZ 231 ETH 238 FLK 242 FJI 246 FIN 250 FRA 260 ATF 266 GAB 270 GMB 268 GEO 276 DEU 288 GHA 300 GRC 304 GRL 320 GTM 324 GIN 624 GNB 328 GUY 332 HTI 340 HND 348 HUN 352 ISL 356 IND 360 IDN 364 IRN 368 IRQ 372 IRL 376 ISR 380 ITA 388 JAM 392 JPN 400 JOR 398 KAZ 404 KEN 408 PRK 410 KOR 414 KWT 417 KGZ 418 LAO 428 LVA 422 LBN 426 LSO 430 LBR 434 LBY 440 LTU 442 LUX 807 MKD 450 MDG 454 MWI 458 MYS 466 MLI 478 MRT 484 MEX 498 MDA 496 MNG 499 MNE 504 MAR 508 MOZ 104 MMR 516 NAM 524 NPL 528 NLD 540 NCL 554 NZL 558 NIC 562 NER 566 NGA 578 NOR 512 OMN 586 PAK 591 PAN 598 PNG 600 PRY 604 PER 608 PHL 616 POL 620 PRT 630 PRI 634 QAT 642 ROU 643 RUS 646 RWA 682 SAU 686 SEN 688 SRB 694 SLE 702 SGP 703 SVK 705 SVN 090 SLB 706 SOM 710 ZAF 728 SSD 724 ESP 144 LKA 729 SDN 740 SUR 752 SWE 756 CHE 760 SYR 158 TWN 762 TJK 834 TZA 764 THA 626 TLS 768 TGO 780 TTO 788 TUN 792 TUR 795 TKM 800 UGA 804 UKR 784 ARE 826 GBR 840 USA 858 URY 860 UZB 548 VUT 862 VEN 704 VNM 732 ESH 887 YEM 894 ZMB 716 ZWE 275 PSE`.trim().split(/\s+/).reduce((p, x, i, a) => { if (i % 2) A3[a[i - 1]] = x; return p; }, 0);
const F = land.map((f) => ({ f, id: A3[f.id] || (f.properties.name === 'Kosovo' ? 'XKX' : f.properties.name === 'N. Cyprus' ? 'CYP' : f.properties.name === 'Somaliland' ? 'SOM' : null), c: geoCentroid(f), area: geoArea(f), b: geoBounds(f) })).filter((x) => x.id && x.id !== 'ATA' && x.id !== 'ATF');
// a grid of dots: `COLS` across, equal steps in longitude, and in latitude equal steps of a Miller-like height
const COLS = 84, LON0 = -168, LON1 = 190, TOP = 76, BOT = -56, step = (LON1 - LON0) / COLS, my = (lat) => 1.25 * Math.log(Math.tan(Math.PI / 4 + .4 * lat * Math.PI / 180)) * 180 / Math.PI, inv = (y) => (Math.atan(Math.exp(.8 * y * Math.PI / 180)) - Math.PI / 4) / .4 * 180 / Math.PI;
const Y1 = my(TOP), Y0 = my(BOT), ROWS = Math.round((Y1 - Y0) / step), grid = [];
for (let j = 0; j < ROWS; j++) { const row = []; for (let i = 0; i < COLS; i++) { let lon = LON0 + (i + .5) * step; if (lon > 180) lon -= 360; const lat = inv(Y1 - (j + .5) * step); const hit = F.find((x) => geoContains(x.f, [lon, lat])); row.push(hit ? hit.id : null); } grid.push(row); }
// every country has at least one dot: the one nearest to its middle
const has = new Set(grid.flat()); const moved = [];
for (const x of [...F].sort((a, b) => b.area - a.area)) { if (has.has(x.id)) continue; let lon = x.c[0]; if (lon < LON0) lon += 360; const i = Math.max(0, Math.min(COLS - 1, Math.floor((lon - LON0) / step))), j = Math.max(0, Math.min(ROWS - 1, Math.floor((Y1 - my(x.c[1])) / step))); const count = {}; grid.flat().forEach((c) => { if (c) count[c] = (count[c] || 0) + 1; });
  let best = null; for (let r = 0; r <= 2 && !best; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { const o = grid[j + dj]?.[i + di]; if (o === undefined) continue; if (o === null || count[o] > 1) { const d = Math.hypot(di, dj); if (!best || d < best.d) best = { d, i: i + di, j: j + dj, o }; } }
  if (best) { grid[best.j][best.i] = x.id; has.add(x.id); moved.push(x.id); } else console.error('no room for', x.id); }
const ids = [...new Set(grid.flat().filter(Boolean))].sort(); console.error(COLS, ROWS, 'dots', grid.flat().filter(Boolean).length, 'countries', ids.length, 'moved', moved.join());
// written as runs: a number of sea dots, then a country with its run
let out = []; for (const row of grid) { let s = ''; for (let i = 0; i < row.length;) { let k = i; while (k < row.length && row[k] === row[i]) k++; const n = k - i; s += row[i] ? row[i] + (n > 1 ? n : '') : (k < row.length ? '.' + (n > 1 ? n : '') : ''); i = k; } out.push(s); }
console.error(grid.map((r) => r.map((c) => (c ? '#' : ' ')).join('')).join('\n'));
console.log(out.join('|')); console.error(out.join('|').length);
