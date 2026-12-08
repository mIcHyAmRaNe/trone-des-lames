/** Empreinte d'unicité d'une animation : nom + ville + date de début, normalisés. */
export type EventKeyInput = { title: string; city: string; startsOn: string };

export function eventKey(e: EventKeyInput): string {
  const norm = (v: string) =>
    v
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[\s'’]+/g, ' ')
      .trim();
  return `${norm(e.title)}|${norm(e.city)}|${e.startsOn}`;
}
