# Canadian bank debit (PAD): assessment, 2026-12-11

**Decision: not built now.** Respite care ships on the existing card flow. PAD doesn't fit that flow without new money rules. Checked against [Stripe's PAD page](https://docs.stripe.com/payments/acss-debit) on 2026-12-11.

## How families pay today

- Poppynz is the merchant of record. The family is charged on the platform account; the helper is paid afterwards by a separate transfer tied to that charge (`source_transaction`). Families never get a connected account.
- For each 3-day cycle, the amount is **held** on the saved card about 24 hours before the cycle (`CONTRACT_HOLD_LEAD_HOURS`), then captured (`capture_method: manual`, `packages/payments/src/stripe.ts`). Late bookings are charged at once, and care goes ahead only when the charge lands.

## Why PAD doesn't drop in

| Today | PAD |
|---|---|
| Hold, then capture | No manual capture, so no hold |
| Answer in seconds | Final confirmation can take up to 5 business days, and can still fail later |
| Card disputes can be contested | A personal account can dispute for 90 days, no questions asked; Poppynz can't submit evidence or win |
| Card saved once | A mandate (PAD agreement) with schedule and terms, confirmed within 5 days, and a notice for each debit |

The main risk is paying the helper, then losing the debit. Poppynz would carry that loss.

## What a follow-up needs

1. **A founder decision on risk:** who may use PAD (for example, after several paid card cycles), a limit per family, and a card kept on file as backup.
2. **Earlier debits:** start about 6 business days before the cycle, only for recurring bookings. New and late bookings stay on card.
3. **A processing state:** `payment_intent.processing` is already received; cycles need a "bank payment on its way" state, with deadlines and messages for families and helpers, and a rule for what happens to visits if it fails.
4. **Helper pay** only after the debit succeeds. Decide on a reserve for later disputes.
5. **Mandate:** a `SetupIntent` for `acss_debit` with interval terms, stored separately from the card; Stripe's mandate and debit emails left on; cancelling the mandate returns the family to card.
6. **Code that assumes cards:** `allowed_payment_method_types: ['card']` (4 places), saved card details, retries after a decline, pre-cycle cancellation (releases a hold today; would need a refund, which takes about 3 business days), card dispute handling.
7. **Off by default** behind a flag such as `PAYMENTS_PAD_ENABLED`, proven in test mode first: success, late failure, dispute after payout, refund while pending.
8. **Stripe Dashboard, when approved:** enable Canadian pre-authorized debits on the platform account. No change to helpers' accounts is expected, since charges stay on the platform; confirm with Stripe.

No discount for paying by PAD.
