/**
 * Organization settings service (FR-27, AD-2). The only database caller for the
 * single-row `Settings` record. Owns two rules:
 *
 *  1. Settings are a singleton — one row keyed on {@link SETTINGS_ID}. Reads
 *     lazily create it with defaults so callers never see "no settings".
 *  2. The default currency is *locked once monetary data exists* — any Equipment
 *     price, Purchase, or assigned ProjectEquipment counts as monetary data.
 *     After that point a currency change is refused, so historical amounts (all
 *     stored in one implicit currency) can never be silently re-denominated. The
 *     check is taken inside the mutating transaction against the live counts.
 */
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { recordActivity } from '@/modules/activity/activity.service';
import { settingsUpdateSchema, type SettingsUpdateInput } from '@/lib/schemas';

export class SettingsError extends Error {}

/** Fixed primary key for the singleton settings row. */
export const SETTINGS_ID = 'singleton';

/** Shown inline and used to disable the currency control once amounts exist. */
export const CURRENCY_LOCKED_MESSAGE =
  'The default currency is locked because monetary data already exists.';

export interface AppSettings {
  companyName: string | null;
  companyEmail: string | null;
  companyPhone: string | null;
  companyAddress: string | null;
  defaultCurrency: string;
  defaultLowStockThreshold: number;
  reportingRangeMonths: number;
  /** Default labor price per kW for the project labor calculator, 2 decimals. */
  laborPricePerKw: string;
}

const DEFAULTS = {
  companyName: null,
  companyEmail: null,
  companyPhone: null,
  companyAddress: null,
  defaultCurrency: 'USD',
  defaultLowStockThreshold: 5,
  reportingRangeMonths: 12,
  laborPricePerKw: new Prisma.Decimal(0),
};

function toSettings(row: {
  companyName: string | null;
  companyEmail: string | null;
  companyPhone: string | null;
  companyAddress: string | null;
  defaultCurrency: string;
  defaultLowStockThreshold: number;
  reportingRangeMonths: number;
  laborPricePerKw: Prisma.Decimal;
}): AppSettings {
  return {
    companyName: row.companyName,
    companyEmail: row.companyEmail,
    companyPhone: row.companyPhone,
    companyAddress: row.companyAddress,
    defaultCurrency: row.defaultCurrency,
    defaultLowStockThreshold: row.defaultLowStockThreshold,
    reportingRangeMonths: row.reportingRangeMonths,
    laborPricePerKw: row.laborPricePerKw.toFixed(2),
  };
}

const SELECT = {
  companyName: true,
  companyEmail: true,
  companyPhone: true,
  companyAddress: true,
  defaultCurrency: true,
  defaultLowStockThreshold: true,
  reportingRangeMonths: true,
  laborPricePerKw: true,
} as const;

/**
 * Read the settings singleton, creating it with defaults on first access. Uses
 * an idempotent upsert so concurrent first-reads can't both insert.
 */
export async function getSettings(): Promise<AppSettings> {
  const row = await prisma.settings.upsert({
    where: { id: SETTINGS_ID },
    create: { id: SETTINGS_ID, ...DEFAULTS },
    update: {},
    select: SELECT,
  });
  return toSettings(row);
}

/**
 * True once any monetary data exists — an Equipment (which always carries a
 * price), a Purchase, or an assigned ProjectEquipment line. Once true, the
 * default currency is locked.
 */
export async function monetaryDataExists(): Promise<boolean> {
  const [equipment, purchases, assigned] = await Promise.all([
    prisma.equipment.count(),
    prisma.purchase.count(),
    prisma.projectEquipment.count(),
  ]);
  return equipment > 0 || purchases > 0 || assigned > 0;
}

/**
 * Update the settings singleton (FR-27). Validates the payload, then — inside a
 * transaction — refuses a currency change when monetary data exists, so amounts
 * are never re-denominated. A no-op currency (unchanged) is always allowed.
 */
export async function updateSettings(
  input: SettingsUpdateInput,
  actorId?: string | null,
): Promise<AppSettings> {
  const parsed = settingsUpdateSchema.safeParse(input);
  if (!parsed.success) {
    throw new SettingsError(parsed.error.issues[0]?.message ?? 'Invalid settings.');
  }
  const data = parsed.data;

  return prisma.$transaction(async (tx) => {
    const current = await tx.settings.upsert({
      where: { id: SETTINGS_ID },
      create: { id: SETTINGS_ID, ...DEFAULTS },
      update: {},
      select: { defaultCurrency: true },
    });

    const currencyChanged = data.defaultCurrency !== current.defaultCurrency;
    if (currencyChanged) {
      const [equipment, purchases, assigned] = await Promise.all([
        tx.equipment.count(),
        tx.purchase.count(),
        tx.projectEquipment.count(),
      ]);
      if (equipment > 0 || purchases > 0 || assigned > 0) {
        throw new SettingsError(CURRENCY_LOCKED_MESSAGE);
      }
    }

    const updated = await tx.settings.update({
      where: { id: SETTINGS_ID },
      data: {
        companyName: data.companyName ?? null,
        companyEmail: data.companyEmail ?? null,
        companyPhone: data.companyPhone ?? null,
        companyAddress: data.companyAddress ?? null,
        defaultCurrency: data.defaultCurrency,
        defaultLowStockThreshold: data.defaultLowStockThreshold,
        reportingRangeMonths: data.reportingRangeMonths,
        laborPricePerKw: new Prisma.Decimal(data.laborPricePerKw),
      },
      select: SELECT,
    });

    await recordActivity(tx, {
      actorId,
      action: 'settings.update',
      entityType: 'Settings',
      entityId: SETTINGS_ID,
      detail: currencyChanged
        ? { currency: { from: current.defaultCurrency, to: data.defaultCurrency } }
        : undefined,
    });

    return toSettings(updated);
  });
}
