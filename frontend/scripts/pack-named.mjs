/**
 * Refreshes the orbits of the named satellites: node scripts/pack-named.mjs [folder of downloaded <number>.csv files]
 * CelesTrak asks for no more than one download every two hours.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const NAMED = { iss: 25544, hubble: 20580 };
const folder = process.argv[2];
const out = {};
for (const [id, number] of Object.entries(NAMED)) {
  let csv;
  if (folder) csv = await readFile(join(folder, `${number}.csv`), 'utf8');
  else {
    const res = await fetch(`https://celestrak.org/NORAD/elements/gp.php?CATNR=${number}&FORMAT=csv`);
    if (!res.ok) throw new Error(`CelesTrak answered ${res.status}`);
    csv = await res.text();
  }
  const [head, line] = csv.trim().split(/\r?\n/).map((l) => l.split(','));
  const get = (name) => Number(line[head.indexOf(name)]);
  out[id] = {
    epoch: `${line[head.indexOf('EPOCH')]}Z`,
    turnsPerDay: get('MEAN_MOTION'),
    inclination: get('INCLINATION'),
    node: get('RA_OF_ASC_NODE'),
    place: (get('ARG_OF_PERICENTER') + get('MEAN_ANOMALY')) % 360,
  };
  if (Object.values(out[id]).some((v) => Number.isNaN(v))) throw new Error(`unreadable orbit for ${id}`);
}
await writeFile(new URL('../src/scene/named-orbits.json', import.meta.url), `${JSON.stringify(out, null, 2)}\n`);
console.log(out);
