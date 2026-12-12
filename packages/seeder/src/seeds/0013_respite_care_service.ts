import { and, eq, isNull } from 'drizzle-orm';
import { serviceCatalogueItem } from '@repo/db/schema';
import type { Seed } from '../types';

export const RESPITE_SERVICE_NAME = 'Respite care';

/** Kay, 2026-12-11: the non-clinical respite service families can book. The
 * lowest hourly rate starts at Childcare's; admins can change it in the
 * service catalogue. Skipped when a live respite service already exists. */
export const respiteCareService: Seed = {
  name: '0013_respite_care_service',
  run: async (db) => {
    const existing = await db
      .select({ id: serviceCatalogueItem.id })
      .from(serviceCatalogueItem)
      .where(and(eq(serviceCatalogueItem.serviceType, 'respite'), isNull(serviceCatalogueItem.deletedAt)))
      .limit(1);
    if (existing.length > 0) {
      console.log('[seed] 0013_respite_care_service skipped: a respite service exists.');
      return;
    }
    await db.insert(serviceCatalogueItem).values({
      name: RESPITE_SERVICE_NAME,
      category: 'Respite',
      serviceType: 'respite',
      baseHourlyRateCents: 2000,
      isLive: true
    });
    console.log('[seed] 0013_respite_care_service added "Respite care" to the catalogue.');
  }
};
