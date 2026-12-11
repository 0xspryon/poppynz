/** Labels for rating compliments (Kay, 2026-12-11). */
import { m } from '$lib/paraglide/messages';

const COMPLIMENTS: Record<string, () => string> = {
	on_time: m.rating_compliment_on_time,
	great_with_kids: m.rating_compliment_great_with_kids,
	caring: m.rating_compliment_caring,
	tidy: m.rating_compliment_tidy,
	clear_communication: m.rating_compliment_clear_communication,
	above_and_beyond: m.rating_compliment_above_and_beyond
};

export const complimentLabel = (key: string) => COMPLIMENTS[key]?.() ?? key;
