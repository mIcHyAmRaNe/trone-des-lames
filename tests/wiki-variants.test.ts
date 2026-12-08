import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Régression : les couleurs listées dans le tableau d'images d'une page wiki
// sont les déclinaisons d'UNE seule fiche, pas des fiches séparées (le lien
// wiki des variantes pointe vers des pages qui n'existent pas).
const publicCatalog = JSON.parse(readFileSync(new URL('../public/rk/catalog.json', import.meta.url), 'utf8'));
const expected: Array<[string, number[]]> = [
  ['Panoplie Cueillette campagnarde', [0, 1, 2, 3, 4, 5]],
  ['Panoplie Bucheron', [0, 1]],
];
for (const [name, decls] of expected) {
  for (const sex of ['M', 'F']) {
    const hits = publicCatalog.sexes[sex].filter((i: { nameFr: string }) => i.nameFr === name);
    assert.equal(hits.length, 1, `${sex} : ${name} devrait avoir une seule fiche`);
    assert.deepEqual(hits[0]?.declinaisons, decls, `${sex} : ${name}`);
    assert.ok(hits[0]?.cdn?.length, `${sex} : ${name} sans CDN`);
  }
}

console.log('wiki-variants : une fiche par page, toutes les couleurs en déclinaisons.');
