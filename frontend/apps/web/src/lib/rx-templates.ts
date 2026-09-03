export type RxTemplateLine = {
  name: string;
  generic?: string;
  dose: string;
  timing: string;
  duration: string;
};

export type RxTemplate = {
  id: string;
  title: string;
  dx: string;
  meds: RxTemplateLine[];
  advice: string[];
  clinicalNote?: string;
  createdAt: string;
};

const keyFor = (userId: string) => `cc_rx_templates_${userId || 'anon'}`;

export function listRxTemplates(userId: string): RxTemplate[] {
  try {
    const raw = localStorage.getItem(keyFor(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RxTemplate[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRxTemplate(userId: string, template: Omit<RxTemplate, 'id' | 'createdAt'>): RxTemplate {
  const next: RxTemplate = {
    ...template,
    id: `tpl_${Date.now().toString(36)}`,
    createdAt: new Date().toISOString(),
  };
  const all = [next, ...listRxTemplates(userId)].slice(0, 40);
  localStorage.setItem(keyFor(userId), JSON.stringify(all));
  return next;
}

export function deleteRxTemplate(userId: string, id: string) {
  const all = listRxTemplates(userId).filter((t) => t.id !== id);
  localStorage.setItem(keyFor(userId), JSON.stringify(all));
}

export const CLINICAL_NOTE_TEMPLATES = [
  {
    id: 'uri',
    label: 'Viral URI',
    text: 'Likely viral upper respiratory infection. Supportive care. Red flags explained. Follow up if fever >3 days or breathlessness.',
  },
  {
    id: 'htn',
    label: 'Hypertension review',
    text: 'Blood pressure reviewed. Lifestyle advice reinforced (salt, activity, adherence). Continue current antihypertensives. Recheck in 2–4 weeks.',
  },
  {
    id: 'dm',
    label: 'Diabetes follow-up',
    text: 'Glycemic control reviewed. Diet/exercise counseling given. Medication adherence checked. Next labs: FBS/HbA1c as indicated.',
  },
  {
    id: 'gerd',
    label: 'GERD',
    text: 'Symptoms consistent with GERD. PPI trial + lifestyle measures (meal timing, elevation). Review if alarm symptoms.',
  },
  {
    id: 'fu',
    label: 'Routine follow-up',
    text: 'Stable on current plan. Continue medications. Return earlier if symptoms worsen. Scheduled follow-up as discussed.',
  },
] as const;
