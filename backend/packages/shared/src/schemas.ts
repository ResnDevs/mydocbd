import { z } from 'zod';

export const phoneSchema = z.string().regex(/^01\d{9}$/, 'Invalid Bangladesh phone');
export const emailSchema = z.string().email('Invalid email');
export const contactSchema = z.union([phoneSchema, emailSchema]);

export function isEmailContact(value: string) {
  return value.includes('@');
}

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export const bloodGroupSchema = z.enum(BLOOD_GROUPS);

/**
 * Every UserRole that can sign in. This list was previously inlined into the
 * login, OTP and PNV schemas separately, so adding a role silently rejected it
 * at login while every other layer accepted it. One list, used by all three.
 * Keep it in step with the UserRole enum in schema.prisma.
 */
export const USER_ROLES = [
  'doctor',
  'assistant',
  'patient',
  'admin',
  'org_owner',
  'backend_admin',
  'lab_tech',
] as const;
export const userRoleSchema = z.enum(USER_ROLES);

export const otpSendSchema = z.object({ contact: contactSchema });

export const otpVerifySchema = z.object({
  contact: contactSchema,
  code: z.string().length(6),
  userId: z.string().optional(),
  role: userRoleSchema.optional(),
  orgSlug: z.string().optional(),
});

export const loginSchema = z.object({
  contact: contactSchema,
  password: z.string().min(4),
  userId: z.string().optional(),
  role: userRoleSchema.optional(),
  orgSlug: z.string().optional(),
});

/** Firebase Phone Number Verification — signed JWT from the native SDK after carrier verify. */
export const pnvLoginSchema = z.object({
  token: z.string().min(20),
  role: userRoleSchema.optional(),
  orgSlug: z.string().optional(),
  userId: z.string().optional(),
});

export const registerPnvVerifySchema = z.object({
  token: z.string().min(20),
});

export const forgotPasswordSchema = z.object({ contact: contactSchema });

export const resetPasswordSchema = z.object({
  token: z.string().min(16),
  password: z.string().min(6),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6),
});

export const updateContactSchema = z
  .object({
    phone: z.string().regex(/^01\d{9}$/).optional(),
    email: z.string().email().optional(),
    currentPassword: z.string().min(1),
  })
  .refine((d) => d.phone || d.email, { message: 'Provide phone or email to update' });

export const registerSendOtpSchema = z.object({ contact: contactSchema });

export const registerVerifyOtpSchema = z.object({
  contact: contactSchema,
  code: z.string().length(6),
});

export const registerDoctorSchema = z
  .object({
    signupToken: z.string(),
    name: z.string().min(2),
    email: emailSchema,
    phone: phoneSchema.optional(),
    password: z.string().min(6),
    clinicName: z.string().min(2),
    specialty: z.string().min(2),
    bmdc: z.string().min(1, 'BMDC is required'),
    blood: bloodGroupSchema.optional(),
    district: z.string().optional(),
    area: z.string().optional(),
    isBloodDonor: z.boolean().default(false),
  })
  .refine((d) => !d.isBloodDonor || (d.blood && d.district?.trim() && d.area?.trim()), {
    message: 'Blood group, district, and area are required when registering as a blood donor',
  });

export const registerPatientSchema = z
  .object({
    signupToken: z.string(),
    name: z.string().min(2),
    nameBn: z.string().optional(),
    email: emailSchema.optional(),
    phone: phoneSchema.optional(),
    password: z.string().min(6),
    age: z.number().int().min(1).max(120),
    sex: z.enum(['M', 'F']),
    blood: z.string(),
    district: z.string().optional(),
    area: z.string().optional(),
    isBloodDonor: z.boolean().default(false),
  })
  .refine((d) => !d.isBloodDonor || (d.district?.trim() && d.area?.trim()), {
    message: 'District and area are required when registering as a blood donor',
  });

export const registerAssistantSchema = z
  .object({
    inviteToken: z.string(),
    phone: phoneSchema,
    code: z.string().length(6),
    password: z.string().min(6),
    name: z.string().min(2),
    blood: bloodGroupSchema.optional(),
    district: z.string().optional(),
    area: z.string().optional(),
    isBloodDonor: z.boolean().default(false),
  })
  .refine((d) => !d.isBloodDonor || (d.blood && d.district?.trim() && d.area?.trim()), {
    message: 'Blood group, district, and area are required when registering as a blood donor',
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

/** Pausing takes the chamber plus the state to set. */
export const queuePauseSchema = z.object({
  chamberId: z.string().trim().min(1),
  paused: z.boolean(),
});

export const appointmentRequestSchema = z.object({
  doctorId: z.string(),
  chamberId: z.string().optional(),
  preferredSlot: z.string().datetime().optional(),
  reason: z.string().optional(),
  initialDiagnosis: z.string().min(1).optional(),
  source: z.string().max(40).optional(),
  forFamilyName: z.string().trim().max(80).optional(),
  forFamilyRelation: z.string().trim().max(40).optional(),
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

export const doctorProfileSchema = z
  .object({
    name: z.string().min(2),
    spec: z.string().min(2),
    bmdc: z.string().min(1, 'BMDC is required'),
    consultationFeeBdt: z.number().int().min(0).max(100_000).optional(),
    consultationHours: z.record(z.string()).optional(),
    blood: bloodGroupSchema.optional().nullable(),
    district: z.string().optional().nullable(),
    area: z.string().optional().nullable(),
    isBloodDonor: z.boolean().optional(),
    lastDonationAt: z.string().datetime().optional().nullable(),
  })
  .refine((d) => !d.isBloodDonor || (d.blood && d.district?.trim() && d.area?.trim()), {
    message: 'Blood group, district, and area are required for blood donors',
  });

export const assistantBloodDonorSchema = z
  .object({
    blood: bloodGroupSchema.optional().nullable(),
    district: z.string().optional().nullable(),
    area: z.string().optional().nullable(),
    isBloodDonor: z.boolean().optional(),
    lastDonationAt: z.string().datetime().optional().nullable(),
  })
  .refine((d) => !d.isBloodDonor || (d.blood && d.district?.trim() && d.area?.trim()), {
    message: 'Blood group, district, and area are required for blood donors',
  });

export const patientBloodDonorSchema = z
  .object({
    district: z.string().optional().nullable(),
    area: z.string().optional().nullable(),
    isBloodDonor: z.boolean().optional(),
    lastDonationAt: z.string().datetime().optional().nullable(),
  })
  .refine((d) => !d.isBloodDonor || (d.district?.trim() && d.area?.trim()), {
    message: 'District and area are required for blood donors',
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

export const inviteAssistantBaseSchema = z.object({
  phone: phoneSchema.optional(),
  email: emailSchema.optional(),
  name: z.string(),
  chamberIds: z.array(z.string()),
  perms: z.array(z.string()),
});

export const inviteAssistantSchema = inviteAssistantBaseSchema.refine(
  (d) => Boolean(d.phone || d.email),
  { message: 'Phone or email is required' },
);

export const adminCreateDoctorSchema = z.object({
  name: z.string().min(2),
  phone: phoneSchema,
  email: emailSchema.optional(),
  password: z.string().min(6),
  specialty: z.string().min(2),
  bmdc: z.string().min(1, 'BMDC is required'),
});

export const adminCreateStaffSchema = z.object({
  name: z.string().min(2),
  phone: phoneSchema,
  email: emailSchema.optional(),
  password: z.string().min(6),
  role: z.enum(['admin', 'assistant', 'lab_tech']).default('admin'),
  presetSlug: z.string().trim().min(1).max(80).optional(),
});

export const adminInviteAssistantSchema = inviteAssistantBaseSchema.extend({
  doctorId: z.string(),
}).refine((d) => Boolean(d.phone || d.email), { message: 'Phone or email is required' });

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

export const bloodDonorPublicRegisterSchema = z.object({
  name: z.string().min(2),
  mobile: phoneSchema,
  bloodGroup: bloodGroupSchema,
  district: z.string().min(2),
  area: z.string().min(2),
  lastDonationAt: z.string().datetime().optional().nullable(),
  orgSlug: z.string().optional(),
});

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

/* ──────────────────────────────────────────────────────────────────────────────
 * Schemas for handlers that previously read request.body through an unchecked
 * TypeScript cast. A cast is erased at runtime, so a missing field arrived as
 * undefined and took one of two paths, both verified against Postgres:
 *
 *   - into a create() for a NOT NULL column -> PrismaClientValidationError,
 *     surfacing as a 500 where a 400 belongs;
 *   - into a findFirst() where-clause -> Prisma DROPS an undefined condition,
 *     so `where: { id: undefined, organizationId }` matched an ARBITRARY row.
 *     That is how a prescription could attach to the wrong patient.
 *
 * These enforce exactly what each cast already declared as required — nothing
 * more — and coerce numbers, so a client sending "30" for an age still works
 * where it previously reached Prisma as a string. Unknown keys are stripped by
 * zod rather than rejected, so no existing caller starts failing.
 * ────────────────────────────────────────────────────────────────────────────*/

export const chamberCreateSchema = z.object({
  name: z.string().trim().min(1),
  city: z.string().trim().min(1),
  address: z.string().trim().min(1),
  schedule: z.string().trim().min(1),
  doctorId: z.string().trim().min(1).optional(),
});

/** PATCH: every field optional, and doctorId may be null to unassign. */
export const chamberPatchSchema = chamberCreateSchema.partial().extend({
  doctorId: z.string().trim().min(1).nullable().optional(),
});

export const drugCreateSchema = z.object({
  name: z.string().trim().min(1),
  generic: z.string().trim().min(1),
  strength: z.string().trim().min(1),
  form: z.string().trim().min(1),
  manufacturer: z.string().trim().min(1),
  priceBdt: z.coerce.number().min(0).optional(),
});

export const cmsRevertSchema = z.object({
  locale: z.string().trim().min(1).default('en'),
  version: z.coerce.number().int(),
});

export const featureFlagsSchema = z.object({
  // An undefined here was worse than a crash: Prisma reads undefined as "leave
  // this column alone", so the update silently did nothing and returned the
  // unchanged flags as though it had saved.
  flags: z.record(z.string(), z.unknown()),
});

export const patientCreateSchema = z.object({
  name: z.string().trim().min(1),
  nameBn: z.string().trim().optional(),
  age: z.coerce.number().int().min(0).max(130),
  sex: z.string().trim().min(1),
  blood: z.string().trim().min(1),
  phone: z.string().trim().min(1),
});

export const demoCompleteSchema = z.object({
  tranId: z.string().trim().min(1),
});

export const planCreateSchema = z.object({
  name: z.string().trim().min(1),
  priceBdt: z.coerce.number().min(0),
  features: z.array(z.string()).optional(),
  active: z.boolean().optional(),
});

/**
 * Findings on examination (O/E), as a Bangladeshi prescription records them.
 * Every reading is optional and checked against what a living patient can
 * show; temperature is in degrees Fahrenheit, as chambers here write it.
 */
export const prescriptionExaminationSchema = z
  .object({
    bp: z.string().trim().regex(/^\d{2,3}\/\d{2,3}$/, 'Blood pressure is written like 120/80').optional(),
    pulse: z.number().int().min(20).max(250).optional(),
    tempF: z.number().min(90).max(110).optional(),
    weightKg: z.number().min(0.5).max(350).optional(),
    heightCm: z.number().min(30).max(250).optional(),
    spo2: z.number().int().min(50).max(100).optional(),
    rr: z.number().int().min(5).max(80).optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict();

const prescriptionListItem = z.string().trim().min(1).max(200);

/**
 * The left column of the prescription, beside the diagnosis: chief complaints
 * (C/C), examination (O/E), history, investigations advised (Ix), and when to
 * come back. Shared by create, update, issue and amend.
 */
export const prescriptionSectionFields = {
  chiefComplaints: z.array(prescriptionListItem).max(30).optional(),
  examination: prescriptionExaminationSchema.optional(),
  history: z.string().trim().max(2000).optional(),
  investigations: z.array(prescriptionListItem).max(40).optional(),
  followUpDays: z.number().int().min(1).max(365).nullable().optional(),
  followUpNote: z.string().trim().max(200).optional(),
};

export const prescriptionCreateSchema = z.object({
  ...prescriptionSectionFields,
  patientId: z.string().trim().min(1),
  dx: z.string().optional(),
  advice: z.array(z.string()).optional(),
  clinicalNote: z.string().optional(),
  lines: z
    .array(
      z.object({
        name: z.string().trim().min(1),
        generic: z.string().optional(),
        dose: z.string(),
        timing: z.string(),
        duration: z.string(),
        drugId: z.string().optional(),
      }),
    )
    .optional(),
  chamberId: z.string().trim().min(1).optional(),
});
