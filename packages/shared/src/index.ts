/**
 * Shared contracts: enums, state machine, completion calculators, and zod schemas
 * used by the web UI, API route handlers, and mobile app.
 * Strictly TWO user roles: STUDENT and COMPANY (HR). No university administrator role.
 */
import { z } from 'zod';

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Enums & constants â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

export const ROLES = ['STUDENT', 'COMPANY'] as const;
export type Role = (typeof ROLES)[number];

export const PUBLICATION_STATUSES = [
  'DRAFT',
  'INCOMPLETE',
  'READY_FOR_REVIEW',
  'PUBLISHED',
  'UNPUBLISHED',
] as const;
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

export const VACANCY_STATUSES = ['DRAFT', 'OPEN', 'CLOSED', 'ARCHIVED'] as const;
export type VacancyStatus = (typeof VACANCY_STATUSES)[number];

export const APPLICATION_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'REVIEWING',
  'SHORTLISTED',
  'ACCEPTED',
  'REJECTED',
  'WITHDRAWN',
  'COMPLETED',
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** Who may move an application from state X to which states. Enforced server-side. */
export const STATUS_TRANSITIONS: Record<
  ApplicationStatus,
  { COMPANY: ApplicationStatus[]; STUDENT: ApplicationStatus[] }
> = {
  DRAFT: { COMPANY: [], STUDENT: ['SUBMITTED', 'WITHDRAWN'] },
  SUBMITTED: { COMPANY: ['REVIEWING', 'SHORTLISTED', 'ACCEPTED', 'REJECTED'], STUDENT: ['WITHDRAWN'] },
  REVIEWING: { COMPANY: ['SHORTLISTED', 'ACCEPTED', 'REJECTED'], STUDENT: ['WITHDRAWN'] },
  SHORTLISTED: { COMPANY: ['ACCEPTED', 'REJECTED'], STUDENT: ['WITHDRAWN'] },
  ACCEPTED: { COMPANY: ['COMPLETED'], STUDENT: ['WITHDRAWN'] },
  REJECTED: { COMPANY: [], STUDENT: [] },
  WITHDRAWN: { COMPANY: [], STUDENT: [] },
  COMPLETED: { COMPANY: [], STUDENT: [] },
};

export const DOCUMENT_KINDS = [
  'INTRO_LETTER',
  'CV',
  'STUDENT_ID',
  'EVAL_FORM', // blank/student-initiated form for HR to open
  'EVAL_RESPONSE', // HR's filled/signed copy
  'COMPANY_PHOTO',
  'ACCEPTANCE_LETTER',
  'COMPANY_LOGO',
  'COMPANY_SIGNATURE',
  'COMPANY_STAMP',
  'COMPANY_REG_DOC',
  'WEEKLY_REPORT_ATTACHMENT',
  'PROFILE_PHOTO',
  'ISSUED_INTRO_LETTER',
  'UNI_EVAL_SUBMISSION',
  'CERTIFICATE_PDF',
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

/** Which role may upload which kind of document. */
export const UPLOAD_PERMISSIONS: Record<Role, DocumentKind[]> = {
  STUDENT: [
    'INTRO_LETTER',
    'CV',
    'STUDENT_ID',
    'EVAL_FORM',
    'ACCEPTANCE_LETTER',
    'WEEKLY_REPORT_ATTACHMENT',
    'PROFILE_PHOTO',
    'UNI_EVAL_SUBMISSION',
  ],
  COMPANY: [
    'COMPANY_PHOTO',
    'EVAL_RESPONSE',
    'COMPANY_LOGO',
    'COMPANY_SIGNATURE',
    'COMPANY_STAMP',
    'COMPANY_REG_DOC',
    'CERTIFICATE_PDF',
  ],
};

export const WEEKLY_REPORT_STATUSES = ['PENDING', 'APPROVED', 'CORRECTIONS_REQUESTED'] as const;
export type WeeklyReportStatus = (typeof WEEKLY_REPORT_STATUSES)[number];

export const ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const INTRO_LETTER_STATUSES = ['DRAFT', 'REQUESTED', 'ISSUED'] as const;
export type IntroLetterStatus = (typeof INTRO_LETTER_STATUSES)[number];

export const EVALUATION_CRITERIA = [
  { key: 'punctuality', label: 'Punctuality & attendance' },
  { key: 'technical', label: 'Technical / domain skills' },
  { key: 'communication', label: 'Communication skills' },
  { key: 'teamwork', label: 'Teamwork & professionalism' },
  { key: 'initiative', label: 'Student performance & initiative' },
] as const;
export type CriterionKey = (typeof EVALUATION_CRITERIA)[number]['key'];

export const GHANA_REGIONS = [
  'Greater Accra',
  'Ashanti',
  'Western',
  'Central',
  'Eastern',
  'Northern',
  'Volta',
  'Bono',
  'Bono East',
  'Ahafo',
  'Western North',
  'Oti',
  'Upper East',
  'Upper West',
  'North East',
  'Savannah',
] as const;

export const DEFAULT_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const DEFAULT_TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Field helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Trim, strip control chars, enforce length. (Output encoding is handled by React.) */
export const safeText = (max: number, min = 0) =>
  z
    .string()
    .transform((s) => s.replace(CONTROL_CHARS, '').trim())
    .pipe(z.string().min(min).max(max));

export const httpsUrl = z
  .string()
  .trim()
  .max(300)
  .url()
  .refine((u) => u.startsWith('https://') || u.startsWith('http://'), 'Must be a valid http(s):// URL');

/** Optional URL: empty string becomes undefined. */
export const optionalUrl = z.preprocess((v) => (v === '' || v === null ? undefined : v), httpsUrl.optional());

export const emailField = z.string().trim().toLowerCase().email().max(254);

/**
 * Normalise a phone number to E.164. Ghana local numbers (`0XXXXXXXXX`) are
 * expanded to `+233...`; international numbers must include a country code.
 */
export function normalizePhone(raw: string): string {
  let s = String(raw ?? '').replace(/[^\d+]/g, '');
  if (s.startsWith('00')) s = `+${s.slice(2)}`;
  if (/^0\d{9}$/.test(s)) s = `+233${s.slice(1)}`;
  else if (/^233\d{9}$/.test(s)) s = `+${s}`;
  else if (!s.startsWith('+') && /^\d{8,15}$/.test(s)) s = `+${s}`;
  return s;
}

export const phoneField = z
  .string()
  .trim()
  .min(7, 'Enter a valid phone number')
  .max(25)
  .transform(normalizePhone)
  .refine((p) => /^\+[1-9]\d{7,14}$/.test(p), 'Use a valid number with country code, e.g. +233 24 000 0000');

/** Optional phone input: empty string/null becomes `undefined` so it can be cleared. */
export const optionalPhone = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? undefined : v),
  phoneField.optional(),
);

export const passwordField = z
  .string()
  .min(10, 'At least 10 characters')
  .max(128)
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'Use letters and numbers');

export const latField = z.number().min(-90).max(90);
export const lngField = z.number().min(-180).max(180);

/** Ghana Post GPS style (e.g. GA-543-1234). */
export const DIGITAL_ADDRESS_REGEX = /^[A-Z]{2}-\d{3,4}-\d{4}$/;
export const digitalAddressField = z
  .string()
  .trim()
  .toUpperCase()
  .regex(DIGITAL_ADDRESS_REGEX, 'Format like GA-543-1234');

export const optionalDigitalAddress = z.preprocess(
  (v) => (v === '' || v === null ? '' : String(v).trim().toUpperCase()),
  z.string().max(20).refine((s) => s === '' || DIGITAL_ADDRESS_REGEX.test(s), 'Format like GA-543-1234'),
);

export const skillList = z
  .array(z.string().trim().toLowerCase().min(1).max(40))
  .max(20)
  .transform((a) => Array.from(new Set(a)));

const cuid = z.string().min(20).max(40);

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Auth â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

const studentRegister = z.object({
  role: z.literal('STUDENT'),
  email: emailField,
  password: passwordField,
  fullName: safeText(100, 2),
  studentIdNo: safeText(40).optional().default(''),
  institution: safeText(120, 2),
  program: safeText(120, 2),
  department: safeText(120).optional().default(''),
  level: z.number().int().min(100).max(800),
  phone: optionalPhone,
});

const companyRegister = z.object({
  role: z.literal('COMPANY'),
  email: emailField,
  password: passwordField,
  fullName: safeText(100, 2),
  jobTitle: safeText(80, 2),
  companyName: safeText(120, 2),
  industry: safeText(80, 2),
  phone: optionalPhone,
});

export const registerSchema = z.discriminatedUnion('role', [studentRegister, companyRegister]);
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1).max(128),
  remember: z.boolean().optional().default(true),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: passwordField,
  })
  .strict();

export const forgotPasswordRequestSchema = z
  .object({
    email: emailField,
  })
  .strict();

export const forgotPasswordPhoneRequestSchema = z
  .object({
    phone: phoneField,
  })
  .strict();

const identifierCheck = (d: { email?: string; phone?: string }) =>
  Number(Boolean(d.email)) + Number(Boolean(d.phone)) === 1;
const identifierOptions = {
  message: 'Enter either an email address or a phone number',
  path: ['email'],
};

export const verifyResetCodeSchema = z
  .object({
    email: emailField.optional(),
    phone: phoneField.optional(),
    code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code'),
  })
  .strict()
  .refine(identifierCheck, identifierOptions);

export const resetPasswordSchema = z
  .object({
    email: emailField.optional(),
    phone: phoneField.optional(),
    resetToken: z.string().min(20).max(200),
    newPassword: passwordField,
    confirmPassword: z.string().min(1).max(128),
  })
  .strict()
  .refine(identifierCheck, identifierOptions)
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Company, departments, vacancies â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

/** Allows HR to save a draft / incomplete profile without blocking on optional/unfilled fields. */
export const companyDraftSchema = z
  .object({
    name: safeText(120, 2),
    logoUrl: z.preprocess((v) => (v === '' ? null : v), z.string().max(500).nullable().optional()),
    signatureUrl: z.preprocess((v) => (v === '' ? null : v), z.string().max(500).nullable().optional()),
    stampUrl: z.preprocess((v) => (v === '' ? null : v), z.string().max(500).nullable().optional()),
    overview: safeText(3000).default(''),
    industry: safeText(80, 2),
    culture: safeText(1500).default(''),
    address: safeText(200).default(''),
    region: safeText(80).default(''),
    city: safeText(80).default(''),
    digitalAddress: optionalDigitalAddress.default(''),
    officialEmail: z.preprocess(
      (v) => (v === '' || v === null ? '' : String(v).trim().toLowerCase()),
      z.string().max(254),
    ).default(''),
    phone: z.preprocess((v) => (v === '' || v === null ? '' : String(v).trim()), z.string().max(25)).default(''),
    hrContactName: safeText(100).default(''),
    hrDesignation: safeText(80).default(''),
    companySize: safeText(40).default(''),
    internshipAreas: skillList.default([]),
    regDocId: z.preprocess((v) => (v === '' ? null : v), cuid.nullable().optional()),
    lat: z.number().min(-90).max(90).nullable().optional(),
    lng: z.number().min(-180).max(180).nullable().optional(),
    verificationStatus: z.string().optional(),
    intent: z.enum(['DRAFT', 'READY_FOR_REVIEW']).optional(),
    linkedin: optionalUrl,
    twitter: optionalUrl,
    instagram: optionalUrl,
    facebook: optionalUrl,
    website: optionalUrl,
    photoDocIds: z.array(cuid).max(8).default([]),
  })
  .strict();

/** Backward-compatible alias */
export const companyProfileSchema = companyDraftSchema;

export interface CompanyCompletenessResult {
  percentage: number;
  completedCount: number;
  totalCount: number;
  missingFields: { key: string; label: string }[];
  isComplete: boolean;
}

/**
 * Computes profile completion percentage & missing mandatory fields for Organization Publishing.
 * Shared identically by frontend UI and backend publish validation.
 */
export function computeCompanyCompletion(c: {
  name?: string | null;
  overview?: string | null;
  industry?: string | null;
  address?: string | null;
  region?: string | null;
  city?: string | null;
  officialEmail?: string | null;
  phone?: string | null;
  hrContactName?: string | null;
  hrDesignation?: string | null;
  internshipAreas?: string[] | null;
  lat?: number | null;
  lng?: number | null;
  logoUrl?: string | null;
  website?: string | null;
}): CompanyCompletenessResult {
  const checks: { key: string; label: string; ok: boolean; required: boolean }[] = [
    { key: 'name', label: 'Organization name', ok: Boolean(c.name && c.name.trim().length >= 2), required: true },
    { key: 'industry', label: 'Industry category', ok: Boolean(c.industry && c.industry.trim().length >= 2), required: true },
    { key: 'overview', label: 'Organization description (min 15 chars)', ok: Boolean(c.overview && c.overview.trim().length >= 15), required: true },
    { key: 'address', label: 'Physical address', ok: Boolean(c.address && c.address.trim().length >= 4), required: true },
    { key: 'region', label: 'Region', ok: Boolean(c.region && c.region.trim().length >= 2), required: true },
    { key: 'city', label: 'Town or city', ok: Boolean(c.city && c.city.trim().length >= 2), required: true },
    { key: 'officialEmail', label: 'Official email address', ok: Boolean(c.officialEmail && c.officialEmail.includes('@')), required: true },
    { key: 'phone', label: 'Official phone number', ok: Boolean(c.phone && c.phone.trim().length >= 7), required: true },
    { key: 'hrContactName', label: 'HR contact person name', ok: Boolean(c.hrContactName && c.hrContactName.trim().length >= 2), required: true },
    { key: 'hrDesignation', label: 'HR designation / job title', ok: Boolean(c.hrDesignation && c.hrDesignation.trim().length >= 2), required: true },
    { key: 'internshipAreas', label: 'Internship areas offered (at least 1)', ok: Boolean(c.internshipAreas && c.internshipAreas.length > 0), required: true },
    { key: 'location', label: 'Map location pin (latitude & longitude)', ok: c.lat !== null && c.lat !== undefined && c.lng !== null && c.lng !== undefined, required: true },
    { key: 'logoUrl', label: 'Organization logo (recommended)', ok: Boolean(c.logoUrl), required: false },
    { key: 'website', label: 'Company website (recommended)', ok: Boolean(c.website), required: false },
  ];

  const completedCount = checks.filter((x) => x.ok).length;
  const totalCount = checks.length;
  const percentage = Math.round((completedCount / totalCount) * 100);
  const missingFields = checks.filter((x) => x.required && !x.ok).map((x) => ({ key: x.key, label: x.label }));

  return {
    percentage,
    completedCount,
    totalCount,
    missingFields,
    isComplete: missingFields.length === 0,
  };
}

export const companyPublishActionSchema = z
  .object({
    action: z.enum(['PUBLISH', 'UNPUBLISH', 'SUBMIT_FOR_REVIEW']),
    termsAccepted: z.boolean().optional(),
    confirmedAccurate: z.boolean().optional(),
  })
  .strict();

export const departmentSchema = z
  .object({
    name: safeText(80, 2),
    description: safeText(500).default(''),
    totalSlots: z.number().int().min(1).max(500),
    requiredSkills: skillList.default([]),
  })
  .strict();

/** What the company requires from applicants â€” CV is NEVER compulsory by default. */
export const applicantRequirementsSchema = z
  .object({
    program: z.boolean().default(true),
    level: z.boolean().default(true),
    institution: z.boolean().default(true),
    portfolio: z.boolean().default(false),
    availability: z.boolean().default(true),
    cv: z.boolean().default(false),
    studentId: z.boolean().default(false),
    coverNote: z.boolean().default(true),
  })
  .strict();
export type ApplicantRequirements = z.infer<typeof applicantRequirementsSchema>;

export const vacancySchema = z
  .object({
    departmentId: cuid,
    title: safeText(120, 3),
    description: safeText(3000, 10),
    slots: z.number().int().min(1).max(200),
    requiredSkills: skillList.default([]),
    eligiblePrograms: skillList.default([]),
    duration: safeText(80).default('8â€“12 Weeks'),
    requirements: safeText(1500).default(''),
    deadline: z.preprocess((v) => (v === '' || v === null ? undefined : v), z.coerce.date().optional()),
    locationText: safeText(150).default(''),
    status: z.enum(['DRAFT', 'OPEN', 'CLOSED', 'ARCHIVED']).default('OPEN'),
    applicantRequirements: applicantRequirementsSchema.default({}),
    availableFrom: z.coerce.date(),
    availableTo: z.coerce.date(),
  })
  .strict()
  .refine((v) => v.availableTo > v.availableFrom, {
    path: ['availableTo'],
    message: 'End date must be after start date',
  });

export const vacancyPatchSchema = z
  .object({
    title: safeText(120, 3).optional(),
    description: safeText(3000, 10).optional(),
    slots: z.number().int().min(1).max(200).optional(),
    requiredSkills: skillList.optional(),
    eligiblePrograms: skillList.optional(),
    duration: safeText(80).optional(),
    requirements: safeText(1500).optional(),
    deadline: z.preprocess((v) => (v === '' || v === null ? null : v), z.coerce.date().nullable().optional()),
    locationText: safeText(150).optional(),
    status: z.enum(['DRAFT', 'OPEN', 'CLOSED', 'ARCHIVED']).optional(),
    availableFrom: z.coerce.date().optional(),
    availableTo: z.coerce.date().optional(),
  })
  .strict();

export const vacancySearchSchema = z.object({
  lat: z.coerce.number().pipe(latField).optional(),
  lng: z.coerce.number().pipe(lngField).optional(),
  radiusKm: z.coerce.number().min(1).max(1000).default(100),
  q: safeText(80).optional(),
  department: safeText(80).optional(),
  industry: safeText(80).optional(),
  program: safeText(120).optional(),
  region: safeText(80).optional(),
  city: safeText(80).optional(),
  skills: z
    .string()
    .max(300)
    .optional()
    .transform((s) =>
      (s ?? '')
        .split(',')
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 10),
    ),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Student profile & applications â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

export const studentProfileSchema = z
  .object({
    fullName: safeText(100, 2).optional(),
    studentIdNo: safeText(40).optional().default(''),
    institution: safeText(120, 2),
    program: safeText(120, 2),
    department: safeText(120).optional().default(''),
    level: z.number().int().min(100).max(800),
    bio: safeText(1000).default(''),
    skills: skillList.default([]),
    preferredIndustry: safeText(80).optional().default(''),
    preferredLocation: safeText(120).optional().default(''),
    portfolioUrl: optionalUrl,
    phone: optionalPhone,
    photoUrl: z.preprocess((v) => (v === '' || v === null ? undefined : v), z.string().max(500).optional()),
    locationLabel: safeText(120).optional(),
    homeLat: latField.optional(),
    homeLng: lngField.optional(),
    vacationLat: latField.optional(),
    vacationLng: lngField.optional(),
  })
  .strict();

export const applicationCreateSchema = z
  .object({
    vacancyId: cuid,
    coverNote: safeText(1500).optional(),
    portfolioUrl: optionalUrl,
    availableFrom: z.coerce.date().optional(),
    availableTo: z.coerce.date().optional(),
    introLetterDocId: cuid,
    cvDocId: cuid.optional(),
    studentIdDocId: cuid.optional(),
    status: z.enum(['DRAFT', 'SUBMITTED']).default('SUBMITTED'),
  })
  .strict();

export const applicationStatusSchema = z
  .object({
    status: z.enum(APPLICATION_STATUSES).optional(),
    hrComment: safeText(1000).optional(),
    acceptanceDocId: cuid.optional(),
  })
  .strict();

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Messaging â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

export const messageSchema = z.object({ body: safeText(2000, 1) }).strict();

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Pentecost University Workflows â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

export const introLetterRequestSchema = z
  .object({
    targetCompany: safeText(150, 2),
    targetDepartment: safeText(120).default(''),
    targetAddress: safeText(250).default(''),
    purpose: safeText(200).default('Industrial Attachment / Internship'),
    duration: safeText(80).default('8â€“12 Weeks'),
    status: z.enum(['DRAFT', 'REQUESTED', 'ISSUED']).default('REQUESTED'),
    issuedDocId: cuid.optional(),
  })
  .strict();

export const weeklyReportCreateSchema = z
  .object({
    applicationId: cuid,
    weekNumber: z.number().int().min(1).max(52),
    periodStart: z.coerce.date(),
    periodEnd: z.coerce.date(),
    activities: safeText(4000, 10),
    skillsAcquired: safeText(1500).default(''),
    challenges: safeText(1500).default(''),
    lessonsLearned: safeText(1500).default(''),
    comments: safeText(1500).default(''),
    attachmentDocId: cuid.optional(),
  })
  .strict()
  .refine((r) => r.periodEnd >= r.periodStart, {
    path: ['periodEnd'],
    message: 'Reporting end date must be on or after start date',
  });

export const weeklyReportReviewSchema = z
  .object({
    status: z.enum(['APPROVED', 'CORRECTIONS_REQUESTED']),
    hrRemarks: safeText(2000, 2),
  })
  .strict();

export const attendanceCreateSchema = z
  .object({
    applicationId: cuid,
    date: z.coerce.date(),
    checkIn: safeText(20).default(''),
    checkOut: safeText(20).default(''),
    status: z.enum(ATTENDANCE_STATUSES),
    remarks: safeText(500).default(''),
  })
  .strict();

export const reviewCreateSchema = z
  .object({
    applicationId: cuid,
    learningRating: z.number().int().min(1).max(5),
    environmentRating: z.number().int().min(1).max(5),
    supervisionRating: z.number().int().min(1).max(5),
    developmentRating: z.number().int().min(1).max(5),
    overallRating: z.number().int().min(1).max(5),
    comment: safeText(2000, 5),
  })
  .strict();

export const reviewHrFeedbackSchema = z
  .object({
    hrFeedback: safeText(2000, 2),
  })
  .strict();

export const certificateCreateSchema = z
  .object({
    applicationId: cuid,
    duration: safeText(80, 2),
    completionDate: z.coerce.date(),
    remarks: safeText(1000).default(''),
  })
  .strict();

export const evaluationSubmissionSchema = z
  .object({
    submissionDocId: cuid,
    notes: safeText(1000).default(''),
  })
  .strict();

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Evaluation (locked workflow) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

const score = z.number().int().min(1).max(5);

/** Student may ONLY do this, and only while status = REQUESTED. `.strict()` rejects any other key. */
export const studentEvaluationRequestSchema = z.object({ formDocId: cuid }).strict();

/** HR/supervisor submission. After success the row is immutable (app + DB trigger). */
export const evaluationSubmitSchema = z
  .object({
    scores: z
      .object({
        punctuality: score,
        technical: score,
        communication: score,
        teamwork: score,
        initiative: score,
      })
      .strict(),
    remarks: safeText(3000, 10),
    recommend: z.boolean(),
    responseDocId: cuid.optional(),
    confirm: z.literal(true), // explicit "I understand this is final"
  })
  .strict();
export type EvaluationSubmitInput = z.infer<typeof evaluationSubmitSchema>;

/** Deterministic canonical payload used for the tamper-evidence hash. */
export function canonicalEvaluationPayload(p: {
  applicationId: string;
  submittedById: string;
  submittedAtIso: string;
  scores: Record<string, number>;
  remarks: string;
  recommend: boolean;
  responseDocId?: string | null;
}): string {
  return JSON.stringify([
    p.applicationId,
    p.submittedById,
    p.submittedAtIso,
    EVALUATION_CRITERIA.map((c) => p.scores[c.key]),
    p.remarks,
    p.recommend,
    p.responseDocId ?? null,
  ]);
}

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Rule-based Recommendation Engine â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

export function scoreVacancyRecommendation(
  student: {
    program?: string | null;
    level?: number | null;
    skills?: string[] | null;
    preferredIndustry?: string | null;
    preferredLocation?: string | null;
    department?: string | null;
  },
  vacancy: {
    title: string;
    requiredSkills: string[];
    eligiblePrograms?: string[];
    locationText?: string;
    companyIndustry?: string;
    companyCity?: string;
    companyRegion?: string;
    departmentName?: string;
  },
): { score: number; reasons: string[] } {
  let total = 0;
  const reasons: string[] = [];

  const prog = (student.program || '').toLowerCase();
  const dept = (student.department || '').toLowerCase();
  const prefInd = (student.preferredIndustry || '').toLowerCase();
  const prefLoc = (student.preferredLocation || '').toLowerCase();
  const sSkills = new Set((student.skills || []).map((s) => s.toLowerCase()));

  // 1. Industry match
  if (prefInd && vacancy.companyIndustry && vacancy.companyIndustry.toLowerCase().includes(prefInd)) {
    total += 35;
    reasons.push(`Matches preferred industry (${vacancy.companyIndustry})`);
  }

  // 2. Programme / Department match
  const vProgs = (vacancy.eligiblePrograms || []).map((p) => p.toLowerCase());
  const titleAndDept = `${vacancy.title} ${vacancy.departmentName || ''}`.toLowerCase();
  if (
    (prog && vProgs.some((p) => prog.includes(p) || p.includes(prog))) ||
    (prog && titleAndDept.includes(prog.split(' ').pop() || '')) ||
    (dept && titleAndDept.includes(dept))
  ) {
    total += 30;
    reasons.push('Relevant to your programme of study');
  }

  // 3. Location preference match
  const locHaystack = `${vacancy.locationText || ''} ${vacancy.companyCity || ''} ${vacancy.companyRegion || ''}`.toLowerCase();
  if (prefLoc && locHaystack.includes(prefLoc)) {
    total += 20;
    reasons.push(`Located in ${vacancy.companyCity || vacancy.companyRegion}`);
  }

  // 4. Skills overlap
  const matchingSkills = vacancy.requiredSkills.filter((sk) => sSkills.has(sk.toLowerCase()));
  if (matchingSkills.length > 0) {
    total += Math.min(matchingSkills.length * 10, 30);
    reasons.push(`Skills match: ${matchingSkills.slice(0, 3).join(', ')}`);
  }

  // 5. Level readiness bonus
  if ((student.level ?? 0) >= 300) {
    total += 5;
  }

  return { score: total, reasons };
}

