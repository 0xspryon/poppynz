# Creating a payout-ready helper account on Stripe (test mode)

A helper can only be paid once Stripe says their payout account is ready. In the app, their **Payouts** page then reads "Ready to be paid". Until then, a contract with them waits for payout setup, and no card hold is placed on the family.

Stripe considers an account ready when all three of these hold:

- `details_submitted`: the helper finished Stripe's onboarding;
- `payouts_enabled`: Stripe can send money to their bank;
- `capabilities.transfers` is `active`: Poppynz can transfer their share to the account.

This guide covers **test mode only**. Every value below is one of Stripe's published test values, and none of them works in live mode. Live onboarding uses the helper's real identity and bank details, and nobody at Poppynz enters them (see [activating-stripe-connect.md](activating-stripe-connect.md)).

There are two ways to get a ready account.

| | A. Through the app | B. With the script |
|---|---|---|
| Use it to | test the helper's real onboarding flow | get a ready account in one command, e.g. for UAT accounts or fixtures |
| Account type | Express, the same as real helpers | Custom, prefilled by the script |
| Needs | a helper account in the app, plus the Connect webhook or a short wait | the platform's `sk_test_` key |
| "View payouts in Stripe" button | works | doesn't work: Custom accounts have no Express dashboard |

## A. Through the app (Stripe's hosted onboarding)

1. Make sure the app runs with `PAYMENTS_PROVIDER=stripe` and the test keys (with `mock`, nothing reaches Stripe). Sign in as the helper and open **Payouts**.
2. Click **Set up payouts**. The app creates the helper's Express account and sends them to Stripe's onboarding pages.
3. Fill Stripe's pages with these test values:

   | Stripe asks for | Enter |
   |---|---|
   | Email | any address, e.g. the helper's |
   | Phone number | `000 000 0000` |
   | SMS verification code | `000 000` |
   | Legal name | anything, e.g. Test Helper |
   | Date of birth | `01/01/1901` (this date passes verification) |
   | Home address | line 1 `address_full_match`, any Canadian city, province and postal code (e.g. Winnipeg, MB, R3C 0A1) |
   | Social Insurance Number | `000 000 000` |
   | Bank account | transit `11000`, institution `000`, account `000123456789` |
   | Industry / website | anything, e.g. Child care services and https://poppynz.com |

4. Submit. Stripe sends the helper back to the app's Payouts page. That's the origin set in `APP_WEB_ORIGIN`, so it must be the app's own address.
5. The page may first show **"Stripe is reviewing your details"**, because test-mode verification takes a few seconds. It switches to **"Ready to be paid"** in either of these cases:
   - immediately, if the Connect webhook is set up (`account.updated`); locally that's `stripe listen --forward-connect-to …`;
   - otherwise, when the app next re-reads the account from Stripe, at most `PAYOUTS_REFRESH_AFTER_MINUTES` later (60 by default).

If the page says **"Stripe needs a few more details"**, click **Continue setup**. A field was left out or a non-test value was entered; the usual culprit is an address line other than `address_full_match`.

## B. With the script (one command)

Run it from the root of a checkout whose `apps/api/.env` holds the platform's **test** key. The script refuses any key that doesn't start with `sk_test_`.

```bash
bun --env-file=apps/api/.env packages/payments/scripts/e2e-payout-account.ts create-ready
```

The script creates a Canadian Custom account prefilled with the same test values as in section A. It then waits up to a minute for Stripe to finish verifying, and prints the result:

```json
{"id":"acct_…","details_submitted":true,"payouts_enabled":true,"transfers":"active","currently_due":[],"disabled_reason":null}
```

The `id` is what you need. If verification hasn't settled within the minute, the script exits with code 2 and prints the current state. Run the check again a little later in the Stripe dashboard, under Connect → Accounts.

The script never prints the key, and the account it creates belongs to the platform's test account.

## Giving the account to a helper

Accounts created with the script aren't attached to anyone yet. Link one to Hana through the environment, and she gets it every time the fixtures run:

- **Locally**, with `docker compose up`: set `DEV_HELPER_PAYOUT_ACCOUNT=acct_…` in `apps/api/.env`.
- **On staging**: set `UAT_HELPER_PAYOUT_ACCOUNT=acct_…` in the Dokploy environment (see [staging-uat.md](staging-uat.md)).
- **By hand, locally**: run `bun apps/worker/src/dev/billing-fixture.ts --payout-account acct_…`. The command's header explains the environment it needs.

The account is stored as "onboarding" and re-read from Stripe the first time it's used, so Hana's Payouts page shows "Ready to be paid" shortly after.

One account can be shared by several environments. Local and staging both use `acct_1UVYVL25pUls3rNB` today. The trade-off is that the Stripe dashboard shows transfers from every environment mixed together on it.

## Checking an account

In the Stripe dashboard, with **Test mode** on, open **Connect → Accounts** and select the account:

- **Enabled** under Payouts and Transfers: it's ready.
- **Restricted** or **Pending**: open it to see what Stripe still needs (`currently_due`).

From a checkout, `touch` makes Stripe send an `account.updated` webhook, which is handy for checking the Connect webhook end to end:

```bash
bun --env-file=apps/api/.env packages/payments/scripts/e2e-payout-account.ts touch acct_…
```

## Troubleshooting

| What you see | Why | What to do |
|---|---|---|
| A "Payouts unavailable" toast on the Payouts page | The payout status couldn't be loaded from the app or Stripe | Check the API logs and `STRIPE_SECRET_KEY`; refresh the page |
| "Couldn't open Stripe" | Stripe refused to create the account or the onboarding link, usually because of a wrong or missing key, or Connect not enabled in test mode | Check `STRIPE_SECRET_KEY` and that Connect is enabled in the dashboard |
| Stripe sends the helper back to the wrong site | `APP_WEB_ORIGIN` points elsewhere | Set it to the app's own address, e.g. `https://app.staging.poppynz.com` |
| Stuck on "Stripe is reviewing your details" | No Connect webhook, so the app waits for its next re-read | Set up the Connect webhook, or wait up to `PAYOUTS_REFRESH_AFTER_MINUTES` |
| "Payouts are turned off" | Stripe disabled the account (`disabled_reason`) | Look at the account in the dashboard; in test mode, create a new one |
| A contract stays "waiting for payout setup" | The helper's account isn't ready yet | Fix the account; the contract continues by itself once it is |
