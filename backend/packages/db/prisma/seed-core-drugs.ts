/**
 * Built-in Bangladesh medicine catalog (core brands).
 * Full ~21k medex import: npm run db:import-medicines (requires medicine.csv).
 */
import type { PrismaClient } from '@prisma/client';

type CoreDrug = {
  id: string;
  name: string;
  generic: string;
  strength: string;
  form: string;
  manufacturer: string;
  drugClass: string;
  priceBdt: number;
  medicineType?: string;
};

/** Common BD brands — enough for Rx, drug search, and patient lookup when CSV not imported. */
const CORE_DRUGS: CoreDrug[] = [
  { id: 'bd-1001', name: 'Napa', generic: 'Paracetamol', strength: '500mg', form: 'Tablet', manufacturer: 'Beximco', drugClass: 'Analgesic', priceBdt: 1 },
  { id: 'bd-1002', name: 'Napa Extend', generic: 'Paracetamol', strength: '665mg', form: 'Tablet', manufacturer: 'Beximco', drugClass: 'Analgesic', priceBdt: 2 },
  { id: 'bd-1003', name: 'Ace', generic: 'Paracetamol', strength: '500mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Analgesic', priceBdt: 1 },
  { id: 'bd-1004', name: 'Amdocal', generic: 'Amlodipine', strength: '5mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Antihypertensive', priceBdt: 6 },
  { id: 'bd-1005', name: 'Amdocal', generic: 'Amlodipine', strength: '10mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Antihypertensive', priceBdt: 8 },
  { id: 'bd-1006', name: 'Amlovas', generic: 'Amlodipine', strength: '5mg', form: 'Tablet', manufacturer: 'Healthcare', drugClass: 'Antihypertensive', priceBdt: 5 },
  { id: 'bd-1007', name: 'Camlodin', generic: 'Amlodipine', strength: '5mg', form: 'Tablet', manufacturer: 'Incepta', drugClass: 'Antihypertensive', priceBdt: 5 },
  { id: 'bd-1008', name: 'Comet', generic: 'Metformin', strength: '500mg', form: 'Tablet', manufacturer: 'Eskayef', drugClass: 'Antidiabetic', priceBdt: 4 },
  { id: 'bd-1009', name: 'Comet XR', generic: 'Metformin', strength: '1000mg', form: 'Tablet (XR)', manufacturer: 'Eskayef', drugClass: 'Antidiabetic', priceBdt: 10 },
  { id: 'bd-1010', name: 'Diabet', generic: 'Metformin', strength: '500mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Antidiabetic', priceBdt: 4 },
  { id: 'bd-1011', name: 'Atova', generic: 'Atorvastatin', strength: '10mg', form: 'Tablet', manufacturer: 'Beximco', drugClass: 'Statin', priceBdt: 10 },
  { id: 'bd-1012', name: 'Atova', generic: 'Atorvastatin', strength: '20mg', form: 'Tablet', manufacturer: 'Beximco', drugClass: 'Statin', priceBdt: 12 },
  { id: 'bd-1013', name: 'Rosuva', generic: 'Rosuvastatin', strength: '10mg', form: 'Tablet', manufacturer: 'Healthcare', drugClass: 'Statin', priceBdt: 10 },
  { id: 'bd-1014', name: 'Seclo', generic: 'Omeprazole', strength: '20mg', form: 'Capsule', manufacturer: 'Square', drugClass: 'PPI', priceBdt: 6 },
  { id: 'bd-1015', name: 'Losectil', generic: 'Omeprazole', strength: '20mg', form: 'Capsule', manufacturer: 'Eskayef', drugClass: 'PPI', priceBdt: 6 },
  { id: 'bd-1016', name: 'Omep', generic: 'Omeprazole', strength: '20mg', form: 'Capsule', manufacturer: 'Beximco', drugClass: 'PPI', priceBdt: 5 },
  { id: 'bd-1017', name: 'Maxpro', generic: 'Esomeprazole', strength: '20mg', form: 'Capsule', manufacturer: 'Renata', drugClass: 'PPI', priceBdt: 7 },
  { id: 'bd-1018', name: 'Glimer', generic: 'Glimepiride', strength: '2mg', form: 'Tablet', manufacturer: 'ACME', drugClass: 'Antidiabetic', priceBdt: 4 },
  { id: 'bd-1019', name: 'Cardipro', generic: 'Bisoprolol', strength: '5mg', form: 'Tablet', manufacturer: 'Incepta', drugClass: 'Antihypertensive', priceBdt: 7 },
  { id: 'bd-1020', name: 'Indever', generic: 'Propranolol', strength: '10mg', form: 'Tablet', manufacturer: 'ACI', drugClass: 'Antihypertensive', priceBdt: 3 },
  { id: 'bd-1021', name: 'Losartan', generic: 'Losartan', strength: '50mg', form: 'Tablet', manufacturer: 'Incepta', drugClass: 'Antihypertensive', priceBdt: 5 },
  { id: 'bd-1022', name: 'Clopid', generic: 'Clopidogrel', strength: '75mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Antiplatelet', priceBdt: 14 },
  { id: 'bd-1023', name: 'Ramicor', generic: 'Ramipril', strength: '5mg', form: 'Tablet', manufacturer: 'Beximco', drugClass: 'Antihypertensive', priceBdt: 7 },
  { id: 'bd-1024', name: 'Neuro-B', generic: 'Vitamin B complex', strength: '—', form: 'Tablet', manufacturer: 'JMI', drugClass: 'Vitamin', priceBdt: 3 },
  { id: 'bd-1025', name: 'Montair', generic: 'Montelukast', strength: '10mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Antihistamine', priceBdt: 12 },
  { id: 'bd-1026', name: 'Histacin', generic: 'Cetirizine', strength: '10mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Antihistamine', priceBdt: 3 },
  { id: 'bd-1027', name: 'Fexo', generic: 'Fexofenadine', strength: '120mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Antihistamine', priceBdt: 8 },
  { id: 'bd-1028', name: 'Azith', generic: 'Azithromycin', strength: '500mg', form: 'Tablet', manufacturer: 'Beximco', drugClass: 'Antibiotic', priceBdt: 25 },
  { id: 'bd-1029', name: 'Ciprocin', generic: 'Ciprofloxacin', strength: '500mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Antibiotic', priceBdt: 12 },
  { id: 'bd-1030', name: 'Amoxil', generic: 'Amoxicillin', strength: '500mg', form: 'Capsule', manufacturer: 'SK+F', drugClass: 'Antibiotic', priceBdt: 8 },
  { id: 'bd-1031', name: 'Fexofer', generic: 'Ferrous sulfate', strength: '200mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Hematinic', priceBdt: 2 },
  { id: 'bd-1032', name: 'Calbo', generic: 'Calcium carbonate', strength: '500mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Mineral', priceBdt: 3 },
  { id: 'bd-1033', name: 'D-Rise', generic: 'Cholecalciferol', strength: '20000 IU', form: 'Capsule', manufacturer: 'Renata', drugClass: 'Vitamin', priceBdt: 15 },
  { id: 'bd-1034', name: 'Orcef', generic: 'Cefixime', strength: '200mg', form: 'Capsule', manufacturer: 'Square', drugClass: 'Antibiotic', priceBdt: 18 },
  { id: 'bd-1035', name: 'Napa', generic: 'Paracetamol', strength: '500mg', form: 'Suspension', manufacturer: 'Beximco', drugClass: 'Analgesic', priceBdt: 35, medicineType: 'pediatric' },
  { id: 'bd-1036', name: 'Sergel', generic: 'Esomeprazole', strength: '40mg', form: 'Capsule', manufacturer: 'Healthcare', drugClass: 'PPI', priceBdt: 10 },
  { id: 'bd-1037', name: 'Telfast', generic: 'Fexofenadine', strength: '180mg', form: 'Tablet', manufacturer: 'Sanofi', drugClass: 'Antihistamine', priceBdt: 15 },
  { id: 'bd-1038', name: 'Ventolin', generic: 'Salbutamol', strength: '100mcg', form: 'Inhaler', manufacturer: 'GSK', drugClass: 'Bronchodilator', priceBdt: 450 },
  { id: 'bd-1039', name: 'Budecort', generic: 'Budesonide', strength: '200mcg', form: 'Inhaler', manufacturer: 'Cipla', drugClass: 'Corticosteroid', priceBdt: 550 },
  { id: 'bd-1040', name: 'Insulin Actrapid', generic: 'Insulin soluble', strength: '100 IU/ml', form: 'Injection', manufacturer: 'Novo Nordisk', drugClass: 'Antidiabetic', priceBdt: 350 },
  { id: 'bd-1041', name: 'Human Mixtard', generic: 'Insulin biphasic', strength: '100 IU/ml', form: 'Injection', manufacturer: 'Novo Nordisk', drugClass: 'Antidiabetic', priceBdt: 380 },
  { id: 'bd-1042', name: 'Metrol', generic: 'Metronidazole', strength: '400mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Antibiotic', priceBdt: 3 },
  { id: 'bd-1043', name: 'Alatrol', generic: 'Albendazole', strength: '400mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Anthelmintic', priceBdt: 5 },
  { id: 'bd-1044', name: 'Zithrin', generic: 'Azithromycin', strength: '250mg', form: 'Capsule', manufacturer: 'Square', drugClass: 'Antibiotic', priceBdt: 18 },
  { id: 'bd-1045', name: 'Cefotil', generic: 'Cefuroxime', strength: '500mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Antibiotic', priceBdt: 22 },
  { id: 'bd-1046', name: 'Pantonix', generic: 'Pantoprazole', strength: '40mg', form: 'Tablet', manufacturer: 'Incepta', drugClass: 'PPI', priceBdt: 8 },
  { id: 'bd-1047', name: 'Tryptin', generic: 'Amitriptyline', strength: '25mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Antidepressant', priceBdt: 2 },
  { id: 'bd-1048', name: 'Lexotanil', generic: 'Bromazepam', strength: '3mg', form: 'Tablet', manufacturer: 'Roche', drugClass: 'Anxiolytic', priceBdt: 5 },
  { id: 'bd-1049', name: 'Serenace', generic: 'Haloperidol', strength: '5mg', form: 'Tablet', manufacturer: 'Janssen', drugClass: 'Antipsychotic', priceBdt: 4 },
  { id: 'bd-1050', name: 'Rivotril', generic: 'Clonazepam', strength: '0.5mg', form: 'Tablet', manufacturer: 'Roche', drugClass: 'Anticonvulsant', priceBdt: 6 },
  { id: 'bd-1051', name: 'Diamicron', generic: 'Gliclazide', strength: '80mg', form: 'Tablet', manufacturer: 'Servier', drugClass: 'Antidiabetic', priceBdt: 8 },
  { id: 'bd-1052', name: 'Januvia', generic: 'Sitagliptin', strength: '100mg', form: 'Tablet', manufacturer: 'MSD', drugClass: 'Antidiabetic', priceBdt: 35 },
  { id: 'bd-1053', name: 'Concor', generic: 'Bisoprolol', strength: '2.5mg', form: 'Tablet', manufacturer: 'Merck', drugClass: 'Antihypertensive', priceBdt: 8 },
  { id: 'bd-1054', name: 'Norvasc', generic: 'Amlodipine', strength: '5mg', form: 'Tablet', manufacturer: 'Pfizer', drugClass: 'Antihypertensive', priceBdt: 12 },
  { id: 'bd-1055', name: 'Lipitor', generic: 'Atorvastatin', strength: '10mg', form: 'Tablet', manufacturer: 'Pfizer', drugClass: 'Statin', priceBdt: 15 },
  { id: 'bd-1056', name: 'Crestor', generic: 'Rosuvastatin', strength: '10mg', form: 'Tablet', manufacturer: 'AstraZeneca', drugClass: 'Statin', priceBdt: 18 },
  { id: 'bd-1057', name: 'Plavix', generic: 'Clopidogrel', strength: '75mg', form: 'Tablet', manufacturer: 'Sanofi', drugClass: 'Antiplatelet', priceBdt: 25 },
  { id: 'bd-1058', name: 'Ecosprin', generic: 'Aspirin', strength: '75mg', form: 'Tablet', manufacturer: 'USV', drugClass: 'Antiplatelet', priceBdt: 2 },
  { id: 'bd-1059', name: 'Frusix', generic: 'Furosemide', strength: '40mg', form: 'Tablet', manufacturer: 'Sanofi', drugClass: 'Diuretic', priceBdt: 3 },
  { id: 'bd-1060', name: 'Spironol', generic: 'Spironolactone', strength: '25mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Diuretic', priceBdt: 4 },
  { id: 'bd-1061', name: 'Telmisat', generic: 'Telmisartan', strength: '40mg', form: 'Tablet', manufacturer: 'Incepta', drugClass: 'Antihypertensive', priceBdt: 8 },
  { id: 'bd-1062', name: 'Olmetor', generic: 'Olmesartan', strength: '20mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Antihypertensive', priceBdt: 10 },
  { id: 'bd-1063', name: 'Neurobest', generic: 'Methylcobalamin', strength: '500mcg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Vitamin', priceBdt: 5 },
  { id: 'bd-1064', name: 'Neurofen', generic: 'Ibuprofen', strength: '400mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'NSAID', priceBdt: 3 },
  { id: 'bd-1065', name: 'Fast', generic: 'Paracetamol', strength: '500mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Analgesic', priceBdt: 1 },
  { id: 'bd-1066', name: 'Reset', generic: 'Paracetamol', strength: '500mg', form: 'Tablet', manufacturer: 'Renata', drugClass: 'Analgesic', priceBdt: 1 },
  { id: 'bd-1067', name: 'Oradin', generic: 'Loratadine', strength: '10mg', form: 'Tablet', manufacturer: 'Square', drugClass: 'Antihistamine', priceBdt: 4 },
  { id: 'bd-1068', name: 'Alatrol', generic: 'Albendazole', strength: '400mg', form: 'Suspension', manufacturer: 'Square', drugClass: 'Anthelmintic', priceBdt: 25 },
  { id: 'bd-1069', name: 'Zimax', generic: 'Azithromycin', strength: '500mg', form: 'Suspension', manufacturer: 'Square', drugClass: 'Antibiotic', priceBdt: 120 },
  { id: 'bd-1070', name: 'Moxacil', generic: 'Amoxicillin', strength: '250mg', form: 'Suspension', manufacturer: 'Beximco', drugClass: 'Antibiotic', priceBdt: 85 },
];

export async function seedCoreDrugs(prisma: PrismaClient): Promise<{ imported: number; total: number }> {
  const chunkSize = 100;
  let imported = 0;
  for (let i = 0; i < CORE_DRUGS.length; i += chunkSize) {
    const chunk = CORE_DRUGS.slice(i, i + chunkSize).map((d) => ({
      id: d.id,
      medexBrandId: Number(d.id.replace('bd-', '')),
      organizationId: null as null,
      name: d.name,
      generic: d.generic,
      strength: d.strength,
      form: d.form,
      manufacturer: d.manufacturer,
      medicineType: d.medicineType ?? 'allopathic',
      drugClass: d.drugClass,
      priceBdt: d.priceBdt,
    }));
    const res = await prisma.drug.createMany({ data: chunk, skipDuplicates: true });
    imported += res.count;
  }
  const total = await prisma.drug.count({ where: { organizationId: null } });
  return { imported, total };
}
