export type MedForInteraction = { name: string; generic: string; drugClass?: string };

const NSAID_RE = /nsaid|ibuprofen|diclofenac|aceclofenac|naproxen|ketorolac|piroxicam|indomethacin/i;
const ANTICOAG_RE = /warfarin|heparin|rivaroxaban|apixaban|clopidogrel|dabigatran/i;
const ACE_INHIB_RE = /ace inhibitor|enalapril|lisinopril|ramipril|captopril/i;
const POTASSIUM_RE = /potassium|spironolactone|amiloride|triamterene/i;

function classText(m: MedForInteraction) {
  return `${m.generic} ${m.drugClass ?? ''} ${m.name}`;
}

/** Rule-based interaction hints for the prescription editor (not a full DDI engine). */
export function getDrugInteractionWarnings(meds: MedForInteraction[]): string[] {
  if (meds.length < 2) return [];

  const warnings: string[] = [];
  const genericRoots = new Map<string, string>();

  for (const m of meds) {
    const g = m.generic.toLowerCase().trim();
    if (!g || g === '—' || g.includes('custom')) continue;
    const root = g.split(/\s+/)[0];
    if (genericRoots.has(root)) {
      warnings.push(`Duplicate generic "${root}" (${genericRoots.get(root)} and ${m.name})`);
    } else {
      genericRoots.set(root, m.name);
    }
  }

  const nsaids = meds.filter((m) => NSAID_RE.test(classText(m)));
  if (nsaids.length >= 2) {
    warnings.push('Multiple NSAID-class medicines — increased GI bleed risk');
  }

  const hasAnticoag = meds.some((m) => ANTICOAG_RE.test(classText(m)));
  if (hasAnticoag && nsaids.length > 0) {
    warnings.push('NSAID with anticoagulant — elevated bleeding risk');
  }

  const aceInhibitors = meds.filter((m) => ACE_INHIB_RE.test(classText(m)));
  const potassiumMeds = meds.filter((m) => POTASSIUM_RE.test(classText(m)));
  if (aceInhibitors.length > 0 && potassiumMeds.length > 0) {
    warnings.push('ACE inhibitor with potassium-affecting drug — monitor serum potassium');
  }

  const metformin = meds.filter((m) => /metformin/i.test(classText(m)));
  const contrastRisk = meds.some((m) => /iodinated|contrast/i.test(classText(m)));
  if (metformin.length > 0 && contrastRisk) {
    warnings.push('Metformin with contrast media — hold metformin peri-procedure');
  }

  const ssri = meds.filter((m) => /ssri|sertraline|fluoxetine|escitalopram|paroxetine|citalopram/i.test(classText(m)));
  const tramadol = meds.some((m) => /tramadol/i.test(classText(m)));
  if (ssri.length > 0 && tramadol) {
    warnings.push('SSRI with tramadol — serotonin syndrome risk');
  }

  const statin = meds.filter((m) => /statin|atorvastatin|rosuvastatin|simvastatin/i.test(classText(m)));
  const macrolide = meds.some((m) => /clarithromycin|erythromycin/i.test(classText(m)));
  if (statin.length > 0 && macrolide) {
    warnings.push('Statin with macrolide — myopathy / rhabdomyolysis risk');
  }

  return [...new Set(warnings)];
}
