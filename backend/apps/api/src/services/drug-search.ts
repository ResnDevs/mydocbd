/** Relevance ranking for medicine search — brand name beats generic substring matches. */

export type DrugSearchRow = {
  id: string;
  name: string;
  generic: string;
  strength: string;
  form: string;
  manufacturer: string;
  medicineType: string | null;
  drugClass: string | null;
  priceBdt: number | null;
};

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Higher score = better match. Brand prefix (Napa) ranks above generic (Napadisylate). */
export function drugRelevanceScore(
  drug: Pick<DrugSearchRow, 'name' | 'generic' | 'manufacturer'>,
  term: string,
): number {
  const t = term.toLowerCase().trim();
  if (!t) return 0;

  const name = drug.name.toLowerCase();
  const generic = drug.generic.toLowerCase();
  const manufacturer = drug.manufacturer.toLowerCase();

  if (name === t) return 10_000;
  if (name.startsWith(t)) return 9_000 - Math.min(name.length, 50);
  if (new RegExp(`(?:^|[\\s./-])${escapeRegex(t)}`, 'i').test(drug.name)) return 8_500;
  if (name.includes(t)) return 8_000;

  const genericWords = generic.split(/\s*\+\s*|[,/;]/);
  for (const word of genericWords) {
    const w = word.trim().toLowerCase();
    if (w.startsWith(t)) return 5_000;
    if (w === t) return 5_500;
  }
  if (generic.startsWith(t)) return 4_800;
  if (generic.includes(t)) return 3_000;

  if (manufacturer.startsWith(t)) return 1_500;
  if (manufacturer.includes(t)) return 1_000;

  return 0;
}

export function rankDrugs<T extends DrugSearchRow>(drugs: T[], term: string, limit: number): T[] {
  const t = term.trim();
  if (!t) return drugs.slice(0, limit);

  return drugs
    .map((d) => ({ d, score: drugRelevanceScore(d, t) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.d.name.localeCompare(b.d.name) || a.d.strength.localeCompare(b.d.strength);
    })
    .slice(0, limit)
    .map((x) => x.d);
}
