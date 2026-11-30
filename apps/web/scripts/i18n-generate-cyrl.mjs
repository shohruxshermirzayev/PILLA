// `messages/uz-Cyrl.json` ni `messages/uz.json` dan qayta yaratadi.
//   node scripts/i18n-generate-cyrl.mjs

import { readFile, writeFile } from 'node:fs/promises';
import { buildUzCyrl, serialize } from './uz-cyrl.mjs';

const dir = new URL('../messages/', import.meta.url);
const read = async (name) => JSON.parse(await readFile(new URL(name, dir), 'utf8'));

const uz = await read('uz.json');
const overrides = await read('uz-Cyrl.overrides.json');
await writeFile(new URL('uz-Cyrl.json', dir), serialize(buildUzCyrl(uz, overrides)));
console.log(`uz-Cyrl.json yaratildi (${Object.keys(overrides).length} ta qo'lda tuzatish bilan)`);
