/** Labels for what Poppynz verified about a helper's respite experience. */
import { m } from '$lib/paraglide/messages';

export const RESPITE_CLAIMS = [
	'cyc_diploma',
	'dsw_diploma',
	'autism_adhd_training',
	'experience_reference'
] as const;
export type RespiteClaim = (typeof RESPITE_CLAIMS)[number];

const LABEL: Record<RespiteClaim, () => string> = {
	cyc_diploma: m.respite_claim_cyc_diploma,
	dsw_diploma: m.respite_claim_dsw_diploma,
	autism_adhd_training: m.respite_claim_autism_adhd_training,
	experience_reference: m.respite_claim_experience_reference
};
export const respiteClaimLabel = (claim: RespiteClaim) => LABEL[claim]();
