/**
 * When a safety verification stops counting, as epoch ms. A `date` column
 * compared in UTC: valid through the whole of its expiry day, mirroring
 * `presentedStatus` in the API (which keeps a record valid ON the date).
 * A verified row with no expiry is treated as already lapsed — an unbounded
 * verification is exactly the failure a safety gate must not have.
 */
export const verifiedUntilOf = (expiresOn: string | null): number =>
  expiresOn ? Date.parse(`${expiresOn}T23:59:59.999Z`) : 0;
