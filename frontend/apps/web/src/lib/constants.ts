export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'] as const;

/** Common specialties for doctor registration (Bangladesh clinics). */
export const MEDICAL_SPECIALTIES = [
  'General Practice',
  'Internal Medicine',
  'Cardiology',
  'Neurology',
  'Orthopedics',
  'Pediatrics',
  'Gynecology & Obstetrics',
  'Dermatology',
  'ENT',
  'Ophthalmology',
  'Psychiatry',
  'General Surgery',
  'Urology',
  'Nephrology',
  'Gastroenterology',
  'Pulmonology',
  'Oncology',
  'Radiology',
  'Pathology',
  'Anesthesiology',
  'Endocrinology',
  'Rheumatology',
  'Physical Medicine',
  'Other',
] as const;

export function passwordStrength(password: string): { score: number; label: string } {
  let score = 0;
  if (password.length >= 6) score++;
  if (password.length >= 10) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  const labels = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong', 'Very strong'];
  return { score, label: labels[Math.min(score, labels.length - 1)] };
}
