#!/usr/bin/env node
// Construit data/RK_zIndexCalques.json depuis les 19 fichiers sources.
// Priorité (premier gagne) : zindex_femme, zindex_homme, zindexCalques_2, zindexCalques_3,
// zindexCalques_4, himera1..5, neiges1, sybille_, sybille_2, Louison.__, sorel., petit_pied,
// francis_guerin, noel26, zindex_ryence (dernier, priorité minime).
// Déduplication par (idItem, declinaison, parametre, nom).
// Normalise declinaisons et zIndexCalques en nombres.

import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCES_DIR = process.env.SOURCES_DIR ?? resolve(ROOT, '..');
const OUT = process.env.OUT_PATH ?? join(ROOT, 'data/RK_zIndexCalques.json');

const FILES = [
  'zindex_femme.txt',
  'zindex_homme.txt',
  'zindexCalques_2.txt',
  'zindexCalques_3.txt',
  'zindexCalques_4.txt',
  'himera1.txt',
  'himera2.txt',
  'himera3.txt',
  'himera4.txt',
  'himera5.txt',
  'neiges1.txt',
  'sybille_.txt',
  'sybille_2.txt',
  'sybille_3.txt',
  'Louison.__.txt',
  'sorel..txt',
  'petit_pied.txt',
  'francis_guerin.txt',
  'noel26.txt',
  'zindex_ryence.txt',
];

const START = /{\s*"idItem"/g;

function extract(text) {
  const out = [];
  START.lastIndex = 0;
  let m;
  while ((m = START.exec(text))) {
    const i = m.index;
    let depth = 0, inStr = false, esc = false, j = i;
    for (; j < text.length; j++) {
      const ch = text[j];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') inStr = true;
      else if (ch === '{') depth++;
      else if (ch === '}') { depth--; if (depth === 0) break; }
    }
    try { out.push(JSON.parse(text.slice(i, j + 1))); } catch { /* garbage */ }
    START.lastIndex = j + 1;
  }
  return out;
}

const key = (r) => `${r.idItem}|${r.declinaison}|${r.parametre}|${r.nom}`;
const nums = (a) => Array.isArray(a) ? a.map(Number).filter((n) => Number.isFinite(n)) : [];

async function main() {
  const groups = new Map();
  for (const f of FILES) {
    const text = await readFile(join(SOURCES_DIR, f), 'utf8');
    const recs = extract(text);
    console.log(`${f}: ${recs.length} occurrences`);
    for (const r of recs) {
      const k = key(r);
      if (!groups.has(k)) groups.set(k, { rec: r, src: f });
    }
  }

  const out = [];
  for (const [, v] of groups) {
    const r = v.rec;
    out.push({
      idItem: String(r.idItem),
      declinaison: String(r.declinaison),
      parametre: String(r.parametre),
      nom: r.nom,
      slot: r.slot,
      slotGardeRobe: r.slotGardeRobe,
      miniature: r.miniature,
      declinaisons: nums(r.declinaisons),
      slotsMasques: r.slotsMasques ?? [],
      dependCouleurPeau: r.dependCouleurPeau ?? false,
      dependPostureMainG: r.dependPostureMainG ?? false,
      dependPostureMainD: r.dependPostureMainD ?? false,
      postureMainG: r.postureMainG ?? null,
      postureMainD: r.postureMainD ?? null,
      zIndexCalques: nums(r.zIndexCalques),
    });
  }

  out.sort((a, b) => String(a.idItem).localeCompare(String(b.idItem), undefined, { numeric: true })
    || String(a.declinaison).localeCompare(String(b.declinaison), undefined, { numeric: true })
    || String(a.parametre).localeCompare(String(b.parametre), undefined, { numeric: true })
    || a.nom.localeCompare(b.nom));

  await writeFile(OUT, JSON.stringify(out, null, 2));
  console.log(`\nÉcrit ${out.length} entrées dans ${OUT}`);
  const noms = new Set(out.map((r) => r.nom));
  console.log(`Noms distincts: ${noms.size}`);
}

main().catch((e) => { console.error(e); process.exit(1); });