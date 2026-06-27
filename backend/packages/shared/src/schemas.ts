import { z } from 'zod';

export const phoneSchema = z.string().regex(/^01\d{9}$/, 'Invalid Bangladesh phone');
export const emailSchema = z.string().email('Invalid email');
export const contactSchema = z.union([phoneSchema, emailSchema]);

export function isEmailContact(value: string) {
  return value.includes('@');
}

export const otpSendSchema = z.object({ contact: contactSchema });

export const otpVerifySchema = z.object({
  contact: contactSchema,
  code: z.string().length(6),
  userId: z.string().optional(),
  role: z.enum(['doctor', 'assistant', 'patient', 'admin', 'org_owner', 'backend_admin']).optional(),
  orgSlug: z.string().optional(),
});

export const loginSchema = z.object({
  contact: contactSchema,
  password: z.string().min(4),
  userId: z.string().optional(),
  role: z.enum(['doctor', 'assistant', 'patient', 'admin', 'org_owner', 'backend_admin']).optional(),
  orgSlug: z.string().optional(),
});

/** Firebase Phone Number Verification — signed JWT from the native SDK after carrier verify. */
export const pnvLoginSchema = z.object({
  token: z.string().min(20),
  role: z.enum(['doctor', 'assistant', 'patient', 'admin', 'org_owner', 'backend_admin']).optional(),
  orgSlug: z.string().optional(),
  userId: z.string().optional(),
});

export const forgotPasswordSchema = z.object({ contact: contactSchema });

export const resetPasswordSchema = z.object({
  token: z.string().min(16),
  password: z.string().min(6),
});

export const registerSendOtpSchema = z.object({ contact: contactSchema });

export const registerVerifyOtpSchema = z.object({
  contact: contactSchema,
  code: z.string().length(6),
});

export const registerDoctorSchema = z.object({
  signupToken: z.string(),
  name: z.string().min(2),
  email: emailSchema,
  phone: phoneSchema.optional(),
  password: z.string().min(6),
  clinicName: z.string().min(2),
  specialty: z.string().min(2),
  bmdc: z.string().optional(),
});

export const registerPatientSchema = z.object({
  signupToken: z.string(),
  name: z.string().min(2),
  nameBn: z.string().optional(),
  email: emailSchema.optional(),
  phone: phoneSchema.optional(),
  password: z.string().min(6),
  age: z.number().int().min(1).max(120),
  sex: z.enum(['M', 'F']),
  blood: z.string(),
});

export const registerAssistantSchema = z.object({
  inviteToken: z.string(),
  phone: phoneSchema,
  code: z.string().length(6),
  password: z.string().min(6),
  name: z.string().min(2),
});

export const paymentInitSchema = z.object({
  planId: z.string(),
  gateway: z.enum(['sslcommerz', 'bkash', 'nagad', 'rocket', 'portwallet', 'sslecommerce']).default('sslcommerz'),
});

export const vitalsReadingSchema = z.object({
  bp: z.string().optional(),
  pulse: z.coerce.number().int().positive().optional(),
  weight: z.coerce.number().positive().optional(),
  glucose: z.coerce.number().positive().optional(),
  temp: z.coerce.number().positive().optional(),
  notes: z.string().optional(),
});

export const contentQuerySchema = z.object({
  locale: z.string().default('en'),
  namespace: z.string().optional(),
  keys: z.string().optional(),
});

export const contentUpdateSchema = z.object({
  locale: z.string(),
  value: z.string(),
  type: z.enum(['text', 'html', 'json']).optional(),
});

export const settingsUpdateSchema = z.object({
  settings: z.record(z.unknown()),
});

export const themeUpdateSchema = z.object({
  tokens: z.record(z.unknown()),
});

export const checkInSchema = z.object({
  chamberId: z.string(),
  patientId: z.string(),
  vitals: z.record(z.unknown()).optional(),
  initialDiagnosis: z.string().min(1).optional(),
});

export const queueDiagnosisSchema = z.object({
  initialDiagnosis: z.string().min(1),
});

export const chamberActionSchema = z.object({
  chamberId: z.string(),
});

export const appointmentRequestSchema = z.object({
  doctorId: z.string(),
  chamberId: z.string().optional(),
  preferredSlot: z.string().datetime().optional(),
  reason: z.string().optional(),
  initialDiagnosis: z.string().min(1).optional(),
});

export const staffAppointmentRequestSchema = appointmentRequestSchema.extend({
  patientId: z.string(),
  source: z.string().optional(),
});

export const doctorSettingsSchema = z.object({
  worksWithoutAssistant: z.boolean(),
  notifications: z
    .object({
      queueSound: z.boolean(),
      newReports: z.boolean(),
      followUpReminders: z.boolean(),
    })
    .optional(),
});

export const doctorProfileSchema = z.object({
  name: z.string().min(2),
  spec: z.string().min(2),
  bmdc: z.string().optional(),
  consultationFeeBdt: z.number().int().min(0).max(100_000).optional(),
  consultationHours: z.record(z.string()).optional(),
});

export const deskInvoiceSchema = z.object({
  patientId: z.string(),
  amountBdt: z.number().int().positive(),
  paid: z.boolean().default(false),
});

export const assistantContextSchema = z.object({
  doctorId: z.string(),
  chamberId: z.string(),
});

export const inviteAssistantSchema = z.object({
  phone: phoneSchema,
  name: z.string(),
  chamberIds: z.array(z.string()),
  perms: z.array(z.string()),
});

export const adminCreateDoctorSchema = z.object({
  name: z.string().min(2),
  phone: phoneSchema,
  email: emailSchema.optional(),
  password: z.string().min(6),
  specialty: z.string().min(2),
  bmdc: z.string().optional(),
});

export const adminCreateStaffSchema = z.object({
  name: z.string().min(2),
  phone: phoneSchema,
  email: emailSchema.optional(),
  password: z.string().min(6),
  role: z.enum(['admin']),
});

export const adminInviteAssistantSchema = inviteAssistantSchema.extend({
  doctorId: z.string(),
});

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export const bloodGroupSchema = z.enum(BLOOD_GROUPS);

export const bloodDonorCreateSchema = z.object({
  name: z.string().min(2),
  username: z.string().optional(),
  mobile: phoneSchema,
  bloodGroup: bloodGroupSchema,
  address: z.string().optional(),
  area: z.string().optional(),
  district: z.string().optional(),
  division: z.string().optional(),
  gender: z.string().optional(),
  lastDonationAt: z.string().datetime().optional().nullable(),
  availability: z.enum(['available', 'unavailable']).default('available'),
  active: z.boolean().default(true),
});

export const bloodDonorUpdateSchema = bloodDonorCreateSchema.partial();

export const bloodKnockUsSchema = z.object({
  orgSlug: z.string().optional(),
  patientName: z.string().min(2),
  contactPerson: z.string().min(2),
  mobile: phoneSchema,
  bloodGroup: bloodGroupSchema,
  bagsNeeded: z.coerce.number().int().min(1).max(20),
  hospitalName: z.string().min(2),
  hospitalAddress: z.string().optional(),
  reason: z.string().min(3),
  urgency: z.enum(['low', 'normal', 'high', 'critical']).default('normal'),
  notes: z.string().optional(),
  requesterEmail: emailSchema.optional(),
});

export const bloodContactSchema = z.object({
  orgSlug: z.string().optional(),
  name: z.string().min(2),
  mobile: phoneSchema,
  email: emailSchema.optional(),
  subject: z.string().min(2),
  message: z.string().min(5),
});

export const bloodRequestStatusSchema = z.enum(['pending', 'approved', 'fulfilled', 'cancelled']);
