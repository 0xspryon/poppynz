/** Labels shared by the gift certificate and the admin list. */
import type { Gift, GiftNeed } from '$lib/api/gift-pledges';
import { intlLocale } from '$lib/locale';
import { m } from '$lib/paraglide/messages';

const NEED: Record<GiftNeed, () => string> = {
	childcare: m.gift_need_childcare,
	respite: m.gift_need_respite,
	housekeeping: m.gift_need_housekeeping,
	meals: m.gift_need_meals,
	elder_care: m.gift_need_elder_care,
	errands: m.gift_need_errands,
	other: m.gift_need_other
};
export const giftNeedLabel = (need: string) => NEED[need as GiftNeed]?.() ?? need;

const OCCASION: Record<Gift['occasion'], () => string> = {
	just_because: m.gift_occasion_just_because,
	new_baby: m.gift_occasion_new_baby,
	baby_shower: m.gift_occasion_baby_shower,
	birthday: m.gift_occasion_birthday,
	holidays: m.gift_occasion_holidays,
	mothers_day: m.gift_occasion_mothers_day,
	thank_you: m.gift_occasion_thank_you
};
export const giftOccasionLabel = (occasion: Gift['occasion']) => OCCASION[occasion]();

/** Whole dollars, as pledges are. */
export const giftAmount = (cents: number) =>
	new Intl.NumberFormat(intlLocale(), {
		style: 'currency',
		currency: 'CAD',
		maximumFractionDigits: 0
	}).format(cents / 100);
