// Downloads the IBGE municipality list of every state into
// src/features/address/municipalities/{UF}.json, one array of names per state.
//
// The forms read these files instead of calling IBGE at runtime, so a slow or
// unavailable IBGE never blocks someone creating an action. Run it again
// (npm run ibge:sync) when IBGE installs a new municipality, and commit the
// result.

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const IBGE = "https://servicodados.ibge.gov.br/api/v1/localidades";
const OUTPUT_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  "../src/features/address/municipalities",
);

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}`);
  }
  return response.json();
}

const states = await fetchJson(`${IBGE}/estados`);
if (states.length !== 27) {
  throw new Error(`IBGE listed ${states.length} states, expected 27`);
}

// Everything is downloaded and checked before any file is written, so a
// failure halfway never leaves some states updated and others stale.
const lists = [];
for (const { sigla } of states) {
  const municipalities = await fetchJson(
    `${IBGE}/estados/${sigla}/municipios?orderBy=nome`,
  );
  if (municipalities.length === 0) {
    throw new Error(`IBGE listed no municipality for ${sigla}`);
  }
  lists.push([sigla, municipalities.map(({ nome }) => nome)]);
}

await mkdir(OUTPUT_DIR, { recursive: true });
for (const [sigla, names] of lists) {
  await writeFile(
    join(OUTPUT_DIR, `${sigla}.json`),
    `${JSON.stringify(names, null, 2)}\n`,
  );
}

const total = lists.reduce((sum, [, names]) => sum + names.length, 0);
console.log(`Saved ${total} municipalities of ${lists.length} states.`);
