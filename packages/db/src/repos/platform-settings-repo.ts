import * as PgDrizzle from '@effect/sql-drizzle/Pg';
import * as SqlClient from '@effect/sql/SqlClient';
import type { SqlError } from '@effect/sql/SqlError';
import { eq, type InferSelectModel } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { DrizzleLive } from '../effect-db';
import { billingAuditEvent, platformSetting } from '../schema';

/**
 * Settings admins change on the fly (`platform_settings`). A key with no row
 * falls back to the caller's configured default, so reads return null rather
 * than fail. `set` upserts the row and appends a `billing_audit_events` row
 * (entity `platform_setting`, before/after values) in one transaction.
 */
export type PlatformSetting = InferSelectModel<typeof platformSetting>;

/** The audit entity of platform setting changes. */
export const PLATFORM_SETTING_AUDIT_ENTITY = 'platform_setting';

/** The known keys — one place, so a typo is a type error. */
export const platformSettingKeys = {
  /** The Credibled administration fee, pre-tax cents (a non-negative integer). */
  credibledAdminFeeCents: 'credibled_admin_fee_cents',
  /** The page helpers book their onboarding video call on (an https URL). */
  onboardingCallBookingUrl: 'onboarding_call_booking_url'
} as const;
export type PlatformSettingKey = (typeof platformSettingKeys)[keyof typeof platformSettingKeys];

export class PlatformSettingsRepo extends Context.Tag('@repo/db/PlatformSettingsRepo')<
  PlatformSettingsRepo,
  {
    /** The stored row, or null when the key was never set. */
    get: (key: PlatformSettingKey) => Effect.Effect<PlatformSetting | null, SqlError>;
    /** Upserts the value and audits the change, atomically. */
    set: (input: {
      key: PlatformSettingKey;
      value: unknown;
      actorUserId: string;
    }) => Effect.Effect<PlatformSetting, SqlError>;
  }
>() {}

export const PlatformSettingsRepoLive = Layer.effect(
  PlatformSettingsRepo,
  Effect.gen(function* () {
    const db = yield* PgDrizzle.PgDrizzle;
    const sqlClient = yield* SqlClient.SqlClient;

    const get = (key: PlatformSettingKey) =>
      db
        .select()
        .from(platformSetting)
        .where(eq(platformSetting.key, key))
        .pipe(Effect.map((rows) => rows[0] ?? null));

    return {
      get,
      set: ({ key, value, actorUserId }) =>
        sqlClient.withTransaction(
          Effect.gen(function* () {
            const before = yield* db
              .select()
              .from(platformSetting)
              .where(eq(platformSetting.key, key))
              .for('update')
              .pipe(Effect.map((rows) => rows[0] ?? null));
            const rows = yield* db
              .insert(platformSetting)
              .values({ key, value, updatedByUserId: actorUserId })
              .onConflictDoUpdate({
                target: platformSetting.key,
                set: { value, updatedByUserId: actorUserId, updatedAt: new Date() }
              })
              .returning();
            const row = rows[0]!;
            yield* db.insert(billingAuditEvent).values({
              entity: PLATFORM_SETTING_AUDIT_ENTITY,
              entityId: key,
              action: 'updated',
              actorUserId,
              before: before === null ? null : { value: before.value },
              after: { value: row.value }
            });
            return row;
          })
        )
    };
  })
);

export const PlatformSettingsRepoDefault = PlatformSettingsRepoLive.pipe(
  Layer.provide(DrizzleLive)
);

/** In-memory stand-in: rows by key, and the audit it would have written. */
export const makeInMemoryPlatformSettingsRepo = (
  initial: Partial<Record<PlatformSettingKey, unknown>> = {},
  clock: () => Date = () => new Date()
) => {
  const rows = new Map<string, PlatformSetting>();
  for (const [key, value] of Object.entries(initial)) {
    rows.set(key, {
      key,
      value,
      updatedByUserId: null,
      createdAt: clock(),
      updatedAt: clock()
    });
  }
  const audit: Array<{ key: string; before: unknown; after: unknown; actorUserId: string }> = [];
  const layer = Layer.succeed(PlatformSettingsRepo, {
    get: (key) => Effect.sync(() => rows.get(key) ?? null),
    set: ({ key, value, actorUserId }) =>
      Effect.sync(() => {
        const before = rows.get(key) ?? null;
        const row: PlatformSetting = {
          key,
          value,
          updatedByUserId: actorUserId,
          createdAt: before?.createdAt ?? clock(),
          updatedAt: clock()
        };
        rows.set(key, row);
        audit.push({ key, before: before?.value ?? null, after: value, actorUserId });
        return row;
      })
  });
  return { layer, rows, audit };
};
