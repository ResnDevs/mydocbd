import type { Drug } from '@connected-care/types';

interface DrugSeed {
  brand: string;
  generic: string;
  manufacturer: string;
  price: string;
  favorite?: boolean;
}

const DRUG_SEEDS: DrugSeed[] = [
  { brand: 'Amdocal', generic: 'Amlodipine 10mg', manufacturer: 'Square', price: '৳ 8.0', favorite: true },
  { brand: 'Comet XR', generic: 'Metformin 1000mg', manufacturer: 'Eskayef', price: '৳ 9.5', favorite: true },
  { brand: 'Atova', generic: 'Atorvastatin 20mg', manufacturer: 'Beximco', price: '৳ 12.0', favorite: true },
  { brand: 'Napa', generic: 'Paracetamol 500mg', manufacturer: 'Beximco', price: '৳ 1.2' },
  { brand: 'Losectil', generic: 'Omeprazole 20mg', manufacturer: 'Eskayef', price: '৳ 6.0' },
  { brand: 'Indever', generic: 'Propranolol 10mg', manufacturer: 'ACI', price: '৳ 2.5' },
  { brand: 'Cardipro', generic: 'Bisoprolol 5mg', manufacturer: 'Incepta', price: '৳ 7.0' },
  { brand: 'Seclo', generic: 'Omeprazole 20mg', manufacturer: 'Square', price: '৳ 5.5' },
  { brand: 'Maxpro', generic: 'Esomeprazole 20mg', manufacturer: 'Renata', price: '৳ 7.0' },
  { brand: 'Glimer', generic: 'Glimepiride 2mg', manufacturer: 'ACME', price: '৳ 4.0' },
  { brand: 'Comet', generic: 'Metformin 500mg', manufacturer: 'Eskayef', price: '৳ 3.5' },
  { brand: 'Neuro-B', generic: 'Vitamin B complex', manufacturer: 'JMI', price: '৳ 2.8' },
  { brand: 'Losartan', generic: 'Losartan 50mg', manufacturer: 'Incepta', price: '৳ 5.0' },
  { brand: 'Clopid', generic: 'Clopidogrel 75mg', manufacturer: 'Square', price: '৳ 14.0' },
  { brand: 'Ramicor', generic: 'Ramipril 5mg', manufacturer: 'Beximco', price: '৳ 6.5' },
];

function parseGeneric(generic: string): { name: string; strength: string; form: string } {
  const match = generic.match(/^(.+?)\s+(\d+(?:\.\d+)?\s*(?:mg|mcg|g|IU|ml|%)?(?:\s*XR)?)$/i);
  if (match) {
    return { name: match[1], strength: match[2], form: 'Tablet' };
  }
  return { name: generic, strength: '', form: 'Tablet' };
}

export const drugs: Drug[] = DRUG_SEEDS.map((seed, index) => {
  const parsed = parseGeneric(seed.generic);
  return {
    id: `drug-${index + 1}`,
    name: seed.brand,
    generic: parsed.name,
    strength: parsed.strength,
    form: parsed.form,
    manufacturer: seed.manufacturer,
    favorite: seed.favorite,
  };
});

export const drugPrices: Record<string, string> = Object.fromEntries(
  DRUG_SEEDS.map((s) => [s.brand, s.price]),
);

export function searchDrugs(query: string): Drug[] {
  const q = query.trim().toLowerCase();
  if (!q) return drugs;
  return drugs.filter(
    (d) =>
      d.name.toLowerCase().includes(q) ||
      d.generic.toLowerCase().includes(q) ||
      d.manufacturer.toLowerCase().includes(q),
  );
}

export function getDrugByBrand(brand: string): Drug | undefined {
  return drugs.find((d) => d.name === brand);
}
