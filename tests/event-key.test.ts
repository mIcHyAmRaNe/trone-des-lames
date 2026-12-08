import assert from 'node:assert/strict';
import { eventKey } from '../src/lib/event-key.ts';

// Même animation, saisies différentes : même empreinte.
assert.equal(
  eventKey({ title: 'Fête des Moissons', city: 'Toulouse', startsOn: '2026-06-01' }),
  eventKey({ title: 'fête  des moissons', city: 'TOULOUSE', startsOn: '2026-06-01' }),
);
// Accents et apostrophes typographiques normalisés.
assert.equal(
  eventKey({ title: 'Fête des Moissons', city: 'Toulouse', startsOn: '2026-06-01' }),
  eventKey({ title: 'Fête des Moissons', city: 'Toulouse', startsOn: '2026-06-01' }),
);
// Deux animations distinctes : empreintes différentes.
assert.notEqual(
  eventKey({ title: 'Fête des Moissons', city: 'Toulouse', startsOn: '2026-06-01' }),
  eventKey({ title: 'Fête des Moissons', city: 'Toulouse', startsOn: '2026-06-02' }),
);

console.log('event-key : empreintes stables.');
