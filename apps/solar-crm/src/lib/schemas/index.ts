/**
 * Shared Zod setup (AD-6).
 *
 * Each entity gets one Zod schema in this folder, imported by React Hook Form
 * on the client and re-validated inside the Server Action before any write.
 * The building blocks below keep field validation consistent across entities.
 */
import { z } from 'zod';

export { z };

/** Trimmed, non-empty short text field. */
export const nonEmptyString = (max = 255) =>
  z.string().trim().min(1, 'Required').max(max);

/** Optional trimmed text; empty string is normalized to undefined. */
export const optionalString = (max = 255) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v === '' ? undefined : v));

export const emailSchema = z.string().trim().toLowerCase().email('Invalid email');

/** Loose phone: digits, spaces, and + ( ) - separators. */
export const phoneSchema = z
  .string()
  .trim()
  .regex(/^[+()\-\s\d]{6,32}$/, 'Invalid phone number');

/** CUID/CUID2-style identifier used across the schema. */
export const idSchema = z.string().min(1);

/**
 * Money as a non-negative amount with up to 2 decimals, kept as a string so it
 * maps cleanly onto Prisma Decimal without float rounding (AD-8).
 */
export const moneySchema = z
  .string()
  .trim()
  .transform((v) => v.replace(',', '.'))
  .pipe(
    z
      .string()
      .regex(/^\d+(\.\d{1,2})?$/, 'Enter a valid amount')
      .refine((v) => Number(v) >= 0, 'Amount must be >= 0'),
  );

/** Optional money: empty input normalizes to null. */
export const optionalMoneySchema = z
  .union([z.literal(''), moneySchema])
  .transform((v) => (v === '' ? null : v));

/** Positive integer quantity. */
export const positiveIntSchema = z.coerce
  .number()
  .int('Must be a whole number')
  .positive('Must be greater than 0');

/** Login credentials (FR-1). Shared by the login form and the sign-in action. */
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Required').max(200),
});

export type LoginInput = z.infer<typeof loginSchema>;

/** Minimum strength for a newly set password (FR-1). */
export const newPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(200);

/** Admin request to reset a user's password (FR-1). */
export const resetRequestSchema = z.object({
  email: emailSchema,
});

export type ResetRequestInput = z.infer<typeof resetRequestSchema>;

/** User completing a reset with a one-time token (FR-1). */
export const resetCompleteSchema = z
  .object({
    token: z.string().min(1, 'Missing reset token'),
    password: newPasswordSchema,
    confirmPassword: z.string().min(1, 'Required'),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type ResetCompleteInput = z.infer<typeof resetCompleteSchema>;

/**
 * Optional email: empty string normalizes to undefined; if present, must be
 * valid. `.optional()` also accepts `undefined` so re-validation stays stable
 * after the transform writes `undefined` back into RHF form state.
 */
export const optionalEmailSchema = z
  .union([z.literal(''), emailSchema])
  .optional()
  .transform((v) => (v === '' ? undefined : v));

/**
 * Optional phone: empty string normalizes to undefined; if present, must be
 * valid. `.optional()` also accepts `undefined` so re-validation stays stable
 * after the transform writes `undefined` back into RHF form state.
 */
export const optionalPhoneSchema = z
  .union([z.literal(''), phoneSchema])
  .optional()
  .transform((v) => (v === '' ? undefined : v));

/** A single installation address (FR-5). `id` is present when editing an existing row. */
export const installationAddressSchema = z.object({
  id: z.string().optional(),
  label: optionalString(120),
  line1: nonEmptyString(200),
  line2: optionalString(200),
  city: nonEmptyString(120),
  region: optionalString(120),
  postalCode: optionalString(20),
  country: optionalString(120),
});

export type InstallationAddressInput = z.infer<typeof installationAddressSchema>;

/**
 * Create/edit Client payload (FR-5, AD-6). Validated identically on the client
 * (React Hook Form) and re-validated in the Server Action before any write.
 * Requires a name, at least one contact method, and at least one installation
 * address — the `addresses.min(1)` rule blocks removing the last address on
 * both create and edit.
 */
export const clientFormSchema = z
  .object({
    name: nonEmptyString(200),
    email: optionalEmailSchema,
    phone: optionalPhoneSchema,
    addresses: z
      .array(installationAddressSchema)
      .min(1, 'At least one installation address is required'),
  })
  .refine((v) => Boolean(v.email) || Boolean(v.phone), {
    message: 'Provide at least one contact method (email or phone)',
    path: ['email'],
  });

export type ClientFormInput = z.infer<typeof clientFormSchema>;

/**
 * Positive capacity in kW, kept as a string so it maps onto Prisma Decimal(10,2)
 * without float rounding. Up to 2 decimals; must be strictly greater than 0.
 * A comma decimal separator ("13,6") is accepted and normalized to a dot.
 */
export const capacityKwSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(',', '.'))
  .pipe(
    z
      .string()
      .regex(/^\d+(\.\d{1,2})?$/, 'Enter a valid capacity in kW')
      .refine((v) => Number(v) > 0, 'Capacity must be greater than 0'),
  );

/**
 * Create Project payload (FR-10, AD-6). A project is permanently bound to one
 * client and one of that client's installation addresses; the binding is
 * immutable (no re-parenting), so this schema is create-only. The server
 * re-validates that the address still belongs to the client and is active.
 */
export const projectCreateSchema = z.object({
  clientId: idSchema,
  installationAddressId: idSchema,
  capacityKw: capacityKwSchema,
});

export type ProjectCreateInput = z.infer<typeof projectCreateSchema>;

/* ── Equipment (FR-11, FR-12) ─────────────────────────────────────────────
 * The category tuple and per-category spec metadata live here (prisma-free) so
 * both the client form and the server can import them. `equipment.service`
 * re-exports the primitives. Spec fields are declared once as metadata that
 * drives BOTH the form UI and the per-category Zod schema, so the two can never
 * drift (AD-6).
 */
export const EQUIPMENT_CATEGORIES = [
  'SolarPanel',
  'Inverter',
  'Battery',
  'MountingSystem',
  'Optimizer',
  'Cable',
  'Electrical',
] as const;

export type EquipmentCategoryValue = (typeof EQUIPMENT_CATEGORIES)[number];

const EQUIPMENT_CATEGORY_SET = new Set<string>(EQUIPMENT_CATEGORIES);

/** True when `value` is one of the known categories (guards untrusted input). */
export function isEquipmentCategory(value: unknown): value is EquipmentCategoryValue {
  return typeof value === 'string' && EQUIPMENT_CATEGORY_SET.has(value);
}

/** Human-readable camelCase → spaced label (SolarPanel → Solar Panel). */
export function categoryLabel(value: string): string {
  return value.replace(/([a-z])([A-Z])/g, '$1 $2');
}

export type SpecFieldKind = 'int' | 'number' | 'percent' | 'string' | 'enum';

export interface SpecFieldMeta {
  key: string;
  label: string;
  kind: SpecFieldKind;
  options?: readonly string[];
}

/** The required spec fields per category. Single source for form + validation. */
export const CATEGORY_SPEC_FIELDS: Record<EquipmentCategoryValue, readonly SpecFieldMeta[]> = {
  SolarPanel: [{ key: 'wattage', label: 'Wattage (W)', kind: 'int' }],
  Inverter: [
    { key: 'ratedKw', label: 'Rated power (kW)', kind: 'number' },
    { key: 'phases', label: 'Phases', kind: 'enum', options: ['1', '3'] },
  ],
  Battery: [
    { key: 'capacityKwh', label: 'Capacity (kWh)', kind: 'number' },
    { key: 'voltage', label: 'Voltage (V)', kind: 'number' },
  ],
  MountingSystem: [
    { key: 'material', label: 'Material', kind: 'string' },
    { key: 'maxPanels', label: 'Max panels', kind: 'int' },
  ],
  Optimizer: [{ key: 'maxInputWatts', label: 'Max input (W)', kind: 'int' }],
  Cable: [
    { key: 'crossSectionMm2', label: 'Cross-section (mm²)', kind: 'number' },
    { key: 'lengthM', label: 'Length (m)', kind: 'number' },
  ],
  Electrical: [{ key: 'type', label: 'Type / rating', kind: 'string' }],
};

function specFieldSchema(f: SpecFieldMeta): z.ZodTypeAny {
  switch (f.kind) {
    case 'int':
      return z.coerce.number({ invalid_type_error: 'Enter a number' }).int('Whole number').positive('Must be > 0');
    case 'number':
      return z.coerce.number({ invalid_type_error: 'Enter a number' }).positive('Must be > 0');
    case 'percent':
      return z.coerce
        .number({ invalid_type_error: 'Enter a number' })
        .positive('Must be > 0')
        .max(100, 'Max 100');
    case 'string':
      return nonEmptyString(120);
    case 'enum':
      return z.enum([...(f.options as [string, ...string[]])]);
  }
}

/** The strict per-category specs schema — unknown keys are rejected (FR-12). */
export function specsSchemaFor(category: EquipmentCategoryValue) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const f of CATEGORY_SPEC_FIELDS[category]) shape[f.key] = specFieldSchema(f);
  return z.object(shape).strict();
}

/** Optional non-negative warranty in whole months; empty normalizes to null. */
const warrantyMonthsSchema = z
  .union([z.literal(''), z.coerce.number().int('Whole number').nonnegative('Must be >= 0')])
  .transform((v) => (v === '' ? null : (v as number)));

/**
 * Create/edit Equipment payload (FR-12, AD-6). The specs object is validated
 * against the selected category's schema in a superRefine, so field-level
 * errors surface under `specs.<field>`. Category immutability on edit is
 * enforced in the service (it depends on whether the model is referenced), not
 * here.
 */
export const equipmentFormSchema = z
  .object({
    manufacturer: nonEmptyString(120),
    model: nonEmptyString(120),
    category: z.enum(EQUIPMENT_CATEGORIES),
    warrantyMonths: warrantyMonthsSchema,
    price: moneySchema,
    supplierPrice: optionalMoneySchema,
    specs: z.record(z.string(), z.unknown()),
  })
  .superRefine((val, ctx) => {
    const parsed = specsSchemaFor(val.category).safeParse(val.specs);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['specs', ...issue.path], message: issue.message });
      }
    }
  });

export type EquipmentFormInput = z.infer<typeof equipmentFormSchema>;

/** Normalized specs (coerced per the category schema) for persistence. */
export function normalizeSpecs(
  category: EquipmentCategoryValue,
  specs: Record<string, unknown>,
): Record<string, unknown> {
  return specsSchemaFor(category).parse(specs) as Record<string, unknown>;
}

/**
 * Manual stock correction (FR-13, Story 3.5). The Warehouse Manager enters the
 * physically-counted total; the service sets Total to it and recomputes
 * Available = Total − Reserved. `total` must be a whole number ≥ 0; the service
 * additionally rejects a value below the current Reserved (that would drive
 * Available negative).
 */
export const inventoryCorrectionSchema = z.object({
  total: z.coerce
    .number({ invalid_type_error: 'Enter a whole number' })
    .int('Whole number')
    .nonnegative('Must be >= 0'),
});

export type InventoryCorrectionInput = z.infer<typeof inventoryCorrectionSchema>;

/**
 * Add-equipment-to-project line (FR-8, AD-8). The quantity must be a whole
 * number > 0 (zero/negative rejected); the service snapshots the unit price at
 * add-time. A quantity above live Available is only *warned* in the UI, not
 * rejected here — the reservation at Contract Signed (Story 2.5) is what blocks.
 */
export const projectEquipmentLineSchema = z.object({
  equipmentId: idSchema,
  quantity: positiveIntSchema,
});

export type ProjectEquipmentLineInput = z.infer<typeof projectEquipmentLineSchema>;

/**
 * Add-labor-to-project line (project cost tracking). Labor is free-text: a
 * required work description, a whole-number quantity > 0, and a non-negative
 * unit price kept as a string so it maps onto Prisma Decimal without float
 * rounding. Re-validated in the Server Action before any write (AD-6).
 */
export const projectLaborLineSchema = z.object({
  description: nonEmptyString(200),
  quantity: positiveIntSchema,
  unitPrice: moneySchema,
});

export type ProjectLaborLineInput = z.infer<typeof projectLaborLineSchema>;

/**
 * Create/edit Supplier payload (FR-15, AD-6). A supplier needs a name; contact
 * fields are optional. Validated on the client and re-validated in the Server
 * Action before any write.
 */
export const supplierFormSchema = z.object({
  name: nonEmptyString(200),
  email: optionalEmailSchema,
  phone: optionalPhoneSchema,
  contactName: optionalString(120),
  notes: optionalString(2000),
});

export type SupplierFormInput = z.infer<typeof supplierFormSchema>;

/**
 * A single purchase line (FR-16, AD-8). References an equipment model, a whole
 * quantity > 0, and a unit price >= 0 that is snapshotted onto the item at
 * save-time. The service additionally re-checks the equipment is active.
 */
export const purchaseItemSchema = z.object({
  equipmentId: idSchema,
  quantity: positiveIntSchema,
  unitPrice: moneySchema,
});

export type PurchaseItemInput = z.infer<typeof purchaseItemSchema>;

/**
 * An ISO date (YYYY-MM-DD) that is not in the future (FR-16). Compared against
 * today in UTC; the service re-validates the same rule server-side.
 */
export const purchaseDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date')
  .refine((v) => {
    const today = new Date().toISOString().slice(0, 10);
    return v <= today;
  }, 'Purchase date cannot be in the future');

/**
 * Create Purchase payload (FR-16, AD-8). Requires a supplier, a non-future date,
 * and at least one item. Created unposted (draft); posting into inventory is
 * Story 4.4.
 */
export const purchaseCreateSchema = z.object({
  supplierId: idSchema,
  purchaseDate: purchaseDateSchema,
  items: z.array(purchaseItemSchema).min(1, 'Add at least one item'),
});

export type PurchaseCreateInput = z.infer<typeof purchaseCreateSchema>;

/** The five RBAC roles (PRD §10, FR-26). One role per user (AD-11). */
export const USER_ROLES = [
  'Admin',
  'SalesRep',
  'OperationsManager',
  'WarehouseManager',
  'Viewer',
] as const;

export type UserRoleValue = (typeof USER_ROLES)[number];

export const userRoleSchema = z.enum(USER_ROLES);

/** Human-readable label for a role value (SalesRep → Sales Rep). */
export function roleLabel(value: string): string {
  return value.replace(/([a-z])([A-Z])/g, '$1 $2');
}

/**
 * Create-user payload (FR-26). Email is unique (re-checked in the service),
 * name is optional, role is one of the five, and the initial password meets the
 * same strength floor as a reset (FR-1). Validated on the client and
 * re-validated in the Server Action before any write.
 */
export const userCreateSchema = z.object({
  email: emailSchema,
  name: optionalString(120),
  role: userRoleSchema,
  password: newPasswordSchema,
});

export type UserCreateInput = z.infer<typeof userCreateSchema>;

/**
 * Organization settings payload (FR-27). Company info is optional free text; the
 * currency is a 3-letter ISO 4217 code (the service refuses to change it once
 * monetary data exists); the low-stock threshold and reporting window are
 * non-negative / positive whole numbers within sane bounds. Validated on the
 * client and re-validated in the Server Action before any write.
 */
export const settingsUpdateSchema = z.object({
  companyName: optionalString(160),
  companyEmail: z
    .string()
    .trim()
    .toLowerCase()
    .max(160)
    .optional()
    .transform((v) => (v === '' ? undefined : v))
    .refine((v) => v === undefined || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), 'Invalid email'),
  companyPhone: optionalString(40),
  companyAddress: optionalString(400),
  defaultCurrency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, 'Use a 3-letter currency code (e.g. USD)'),
  defaultLowStockThreshold: z.coerce
    .number()
    .int('Must be a whole number')
    .min(0, 'Must be 0 or more')
    .max(1_000_000, 'Too large'),
  reportingRangeMonths: z.coerce
    .number()
    .int('Must be a whole number')
    .min(1, 'At least 1 month')
    .max(60, 'At most 60 months'),
  /** Default labor price per kW for the project labor calculator. */
  laborPricePerKw: moneySchema,
});

export type SettingsUpdateInput = z.infer<typeof settingsUpdateSchema>;
