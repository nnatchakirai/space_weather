/**
 * Refreshes the Starlink orbits: node scripts/pack-starlink.mjs [downloaded.csv]
 * Without a file it downloads once from CelesTrak, which asks for no more than one download every two hours.
 *
 * public/space/starlink.bin: six uint16 per satellite, at the shared epoch written to starlink.meta.json:
 * inclination / 180°, ascending node / 360°, position along the orbit / 360°, (revolutions per day - 11) / 6,
 * the number in its name, launch year.
 */
import { readFile, writeFile } from 'node:fs/promises';

const SOURCE = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=starlink&FORMAT=csv';
const root = new URL('..', import.meta.url);
const file = process.argv[2];
let csv;
if (file) csv = await readFile(file, 'utf8');
else {
  const res = await fetch(SOURCE);
  if (!res.ok) throw new Error(`CelesTrak answered ${res.status}`);
  csv = await res.text();
}

const [head, ...lines] = csv.trim().split(/\r?\n/);
const col = Object.fromEntries(head.split(',').map((name, i) => [name, i]));
const sats = lines
  .map((line) => line.split(','))
  .map((c) => ({
    epoch: Date.parse(`${c[col.EPOCH]}Z`),
    n: Number(c[col.MEAN_MOTION]),
    i: Number(c[col.INCLINATION]),
    node: Number(c[col.RA_OF_ASC_NODE]),
    number: Number(c[col.OBJECT_NAME].match(/\d+/)?.[0] ?? 0),
    year: Number(c[col.OBJECT_ID].slice(0, 4)),
    u: Number(c[col.ARG_OF_PERICENTER]) + Number(c[col.MEAN_ANOMALY]),
  }))
  .filter((s) => Number.isFinite(s.epoch + s.n + s.i + s.node + s.u + s.year) && s.n > 11 && s.n < 17);
if (sats.length < 1000) throw new Error(`only ${sats.length} satellites in the source; nothing written`);

const epoch = Math.max(...sats.map((s) => s.epoch));
const RECORD = 12;
const turn = (deg) => Math.round((((deg % 360) + 360) % 360) * (65535 / 360));
const out = Buffer.alloc(sats.length * RECORD);
sats.forEach((s, k) => {
  // bring every satellite to the same moment, with the drift the Earth's bulge (J2) gives its orbit
  const days = (epoch - s.epoch) / 86400000;
  const a = Math.cbrt(398600.4418 / ((s.n * 2 * Math.PI) / 86400) ** 2);
  const bulge = 1.08263e-3 * (6378.137 / a) ** 2 * s.n * 360;
  const cosI = Math.cos((s.i * Math.PI) / 180);
  out.writeUInt16LE(Math.round((s.i / 180) * 65535), k * RECORD);
  out.writeUInt16LE(turn(s.node - 1.5 * bulge * cosI * days), k * RECORD + 2);
  out.writeUInt16LE(turn(s.u + (s.n * 360 + 0.75 * bulge * (5 * cosI * cosI - 1)) * days), k * RECORD + 4);
  out.writeUInt16LE(Math.round(((s.n - 11) / 6) * 65535), k * RECORD + 6);
  out.writeUInt16LE(s.number, k * RECORD + 8);
  out.writeUInt16LE(s.year, k * RECORD + 10);
});
await writeFile(new URL('public/space/starlink.bin', root), out);
await writeFile(
  new URL('src/scene/starlink.meta.json', root),
  `${JSON.stringify({ count: sats.length, epoch: new Date(epoch).toISOString() }, null, 2)}\n`
);
console.log(`${sats.length} satellites, epoch ${new Date(epoch).toISOString()}`);
