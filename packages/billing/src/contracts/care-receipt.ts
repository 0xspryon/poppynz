import {
  ContractBillingRepo,
  ContractRepo,
  PaymentRepo,
  SessionMoneyRepo,
  SessionResolutionRepo,
  UserProfileRepo,
  UserRepo,
  type Payment,
  type SessionCharge,
  type SessionRecord,
  type SessionRefund
} from '@repo/db';
import { dateIn } from '@repo/calendar';
import { Effect } from 'effect';
import { renderTextPdf } from './evidence-pdf';
import { cardDisputeLost, cardDisputeOpen, currentResolution, moneyPolicyFor } from './money';
import { resolveSessionMoney, type SessionMoney } from './session-money';

/**
 * The paid respite receipt (Kay, 2026-12-11). One payment has one receipt: its
 * number comes from the payment, so a retry or a second download can never
 * make another. It is issued once the money is captured and every visit it
 * paid for is over and settled; before that there is only a pending charge.
 *
 * The lines are what the family finally paid for: the hours worked, or a
 * cancellation charge, which is never shown as hours of care. Refunds are
 * listed with their credit notes, so charged − refunded = the lines' total.
 * The helper's statement keeps the other side: price − commission = net.
 */
export type CareReceiptLine = {
  sessionId: string;
  kind: 'visit' | 'cancellation';
  serviceName: string;
  respite: boolean;
  date: string;
  startMinutes: number;
  endMinutes: number;
  /** Minutes of care given; null on a cancellation charge. */
  minutes: number | null;
  rateCents: number | null;
  careCents: number;
  feeCents: number;
  taxCents: number;
  totalCents: number;
};

export type CareReceiptTax = {
  label: string;
  taxCents: number;
  registrationNumber: string | null;
};

export type CareReceipt = {
  number: string;
  paymentId: string;
  /** The reference support and a funder can quote. */
  bookingReference: string;
  paidAt: string;
  /** The payment's calendar day in the contract's billing time zone: the one
   * date the page and the PDF both print, wherever they are read. */
  paidOn: string;
  payerName: string;
  helperName: string;
  currency: string;
  lines: Array<CareReceiptLine>;
  careCents: number;
  feeCents: number;
  taxLines: Array<CareReceiptTax>;
  taxCents: number;
  /** Cents carried over from an earlier period, under the card minimum. */
  carriedInCents: number;
  totalCents: number;
  chargedCents: number;
  refunds: Array<{ number: string; status: SessionRefund['status']; totalCents: number; date: string }>;
};

export type CareReceiptState =
  | { state: 'ready'; receipt: CareReceipt }
  /** Not paid yet, care still to come, or a visit under review. */
  | { state: 'pending'; reason: 'not_paid' | 'not_delivered' | 'under_review' }
  | { state: 'none' };

const tail = (id: string) => id.replace(/-/g, '').slice(-10).toUpperCase();
export const careReceiptNumber = (paymentId: string) => `RC-${tail(paymentId)}`;
export const creditNoteNumber = (refundId: string) => `CN-${tail(refundId)}`;

const sumTax = (lines: ReadonlyArray<{ taxCents: number }>) =>
  lines.reduce((total, line) => total + line.taxCents, 0);

const ISSUER = {
  name: 'Full St3am Ahead Inc. (Poppynz)',
  address: '200 Bay Street, Suite 1200, Office 1338, Toronto, ON M5J 2J2',
  contact: 'support@poppynz.com'
} as const;
export const careReceiptIssuer = ISSUER;

/** One charged visit after everything that happened to it. */
export const careReceiptLine = (
  charge: SessionCharge,
  session: SessionRecord,
  money: SessionMoney
): CareReceiptLine | null => {
  if (money.familyNetCents <= 0) return null;
  const compensationOnly = charge.basis === 'compensation';
  const compensation = money.helperOwed.compensationCents;
  const workedCare = compensationOnly
    ? 0
    : charge.careCents - money.familyRefund.careCents - compensation;
  const cancelled = workedCare <= 0;
  const careCents = cancelled ? charge.careCents - money.familyRefund.careCents : workedCare + compensation;
  const feeCents = charge.familyFeeCents - money.familyRefund.feeCents;
  const taxCents =
    charge.careTaxCents +
    charge.familyFeeTaxCents -
    sumTax(money.familyRefund.careTaxLines) -
    sumTax(money.familyRefund.feeTaxLines);
  return {
    sessionId: session.id,
    kind: cancelled ? 'cancellation' : 'visit',
    serviceName: session.serviceName,
    respite: session.serviceType === 'respite',
    date: session.date,
    startMinutes: session.startMinutes,
    endMinutes: session.endMinutes,
    minutes: cancelled
      ? null
      : workedCare >= charge.careCents
        ? session.elapsedMinutes
        : Math.round((workedCare * 60) / session.rateCents),
    rateCents: cancelled ? null : session.rateCents,
    careCents,
    feeCents,
    taxCents,
    totalCents: money.familyNetCents
  };
};

const taxSummary = (
  charges: ReadonlyArray<SessionCharge>,
  moneys: ReadonlyMap<string, SessionMoney>
): Array<CareReceiptTax> => {
  const byKey = new Map<string, CareReceiptTax>();
  const add = (line: { label: string; taxCents: number; registrationNumber: string | null }, sign: 1 | -1) => {
    const key = `${line.label}|${line.registrationNumber ?? ''}`;
    const row = byKey.get(key) ?? {
      label: line.label,
      taxCents: 0,
      registrationNumber: line.registrationNumber
    };
    row.taxCents += sign * line.taxCents;
    byKey.set(key, row);
  };
  for (const charge of charges) {
    for (const line of [...charge.careTaxLines, ...charge.familyFeeTaxLines]) add(line, 1);
    const refund = moneys.get(charge.sessionId)?.familyRefund;
    for (const line of [...(refund?.careTaxLines ?? []), ...(refund?.feeTaxLines ?? [])]) add(line, -1);
  }
  return [...byKey.values()].filter((row) => row.taxCents > 0);
};

/** A partly worked visit also cancelled late pays for both: two lines, so the
 * hours never include the cancelled part. */
const splitLines = (line: CareReceiptLine | null, money: SessionMoney): Array<CareReceiptLine> => {
  if (line === null) return [];
  const compensation = money.helperOwed.compensationCents;
  if (line.kind === 'cancellation' || compensation === 0) return [line];
  return [
    {
      ...line,
      careCents: line.careCents - compensation,
      totalCents: line.totalCents - compensation
    },
    {
      ...line,
      kind: 'cancellation',
      minutes: null,
      rateCents: null,
      careCents: compensation,
      feeCents: 0,
      taxCents: 0,
      totalCents: compensation
    }
  ];
};

/** A receipt needs the actual payer and provider, so full names (both sides
 * already see them on their signed agreement). */
const fullName = (userId: string) =>
  Effect.gen(function* () {
    const user = yield* (yield* UserRepo).findById(userId).pipe(Effect.orElseSucceed(() => null));
    const profile = yield* (yield* UserProfileRepo)
      .findByUserId(userId)
      .pipe(Effect.orElseSucceed(() => null));
    return (
      [profile?.firstName, profile?.lastName].filter(Boolean).join(' ') ||
      user?.name ||
      'Poppynz member'
    );
  });

/** The receipt of one of this family's payments; `none` for anyone else's,
 * or a payment without respite care. */
export const loadCareReceipt = (payment: Payment, viewerUserId: string, now: Date) =>
  Effect.gen(function* () {
    const none = { state: 'none' } as CareReceiptState;
    if (payment.userId !== viewerUserId) return none;
    const billingRepo = yield* ContractBillingRepo;
    const charges = yield* billingRepo.listSessionChargesByPayments([payment.id]);
    const contractId = charges[0]?.contractId;
    if (contractId === undefined) return none;
    const sessions = new Map(
      (yield* billingRepo.listSessions(contractId)).map((row) => [row.id, row])
    );
    const charged = charges.flatMap((charge) => {
      const session = sessions.get(charge.sessionId);
      return session ? [{ charge, session }] : [];
    });
    if (!charged.some((row) => row.session.serviceType === 'respite')) return none;
    const pending = (reason: 'not_paid' | 'not_delivered' | 'under_review') =>
      ({ state: 'pending', reason }) as CareReceiptState;
    // Money that failed, went back whole, or was returned by the bank after a
    // lost dispute is never receipted: no receipt, rather than one forever pending.
    if (payment.status === 'failed' || payment.status === 'refunded') return none;
    if (cardDisputeLost(payment)) return none;
    if (payment.status !== 'captured' || payment.capturedAt === null) return pending('not_paid');
    if (cardDisputeOpen(payment)) return pending('under_review');

    const billing = yield* billingRepo.findBilling(contractId);
    const contract = yield* (yield* ContractRepo).findById(contractId);
    if (!billing || !contract) return none;
    const resolutions = yield* (yield* SessionResolutionRepo).listForContract(contractId);
    const moneys = new Map<string, SessionMoney>();
    const lines: Array<CareReceiptLine> = [];
    for (const { charge, session } of charged.sort(
      (a, b) => a.session.startsAt.getTime() - b.session.startsAt.getTime()
    )) {
      const resolution = currentResolution(resolutions, session.id);
      const money = resolveSessionMoney(
        charge,
        { resolution, session, zone: billing.timeZone },
        yield* moneyPolicyFor(resolution)
      );
      if (money.held) return pending('under_review');
      const line = careReceiptLine(charge, session, money);
      if (line?.kind === 'visit' && session.endsAt > now) return pending('not_delivered');
      moneys.set(session.id, money);
      lines.push(...splitLines(line, money));
    }
    if (lines.length === 0) return none;
    const chargedCents = payment.capturedCents ?? payment.totalCents;
    const carriedInCents = chargedCents - charges.reduce((t, row) => t + row.familyTotalCents, 0);
    const refunds = yield* (yield* SessionMoneyRepo).listRefunds({ paymentIds: [payment.id] });
    const taxLines = taxSummary(
      charged.map((row) => row.charge),
      moneys
    );
    return {
      state: 'ready',
      receipt: {
        number: careReceiptNumber(payment.id),
        paymentId: payment.id,
        bookingReference: contractId,
        paidAt: payment.capturedAt.toISOString(),
        paidOn: dateIn(payment.capturedAt, billing.timeZone),
        payerName: yield* fullName(contract.familyUserId),
        helperName: yield* fullName(contract.providerUserId),
        currency: payment.currency,
        lines,
        careCents: lines.reduce((t, line) => t + line.careCents, 0),
        feeCents: lines.reduce((t, line) => t + line.feeCents, 0),
        taxLines,
        taxCents: lines.reduce((t, line) => t + line.taxCents, 0),
        carriedInCents,
        totalCents: lines.reduce((t, line) => t + line.totalCents, 0) + carriedInCents,
        chargedCents,
        refunds: refunds.map((row) => ({
          number: creditNoteNumber(row.id),
          status: row.status,
          totalCents: row.totalCents,
          date: (row.refundedAt ?? row.createdAt).toISOString()
        }))
      }
    } as CareReceiptState;
  });

/** Loads by payment id; an unknown payment is `none`. */
export const findCareReceipt = (paymentId: string, viewerUserId: string, now: Date) =>
  PaymentRepo.pipe(
    Effect.flatMap((repo) => repo.findById(paymentId)),
    Effect.catchTag('DBNotFoundError', () => Effect.succeed(null)),
    Effect.flatMap((payment) =>
      payment === null
        ? Effect.succeed({ state: 'none' } as CareReceiptState)
        : loadCareReceipt(payment, viewerUserId, now)
    )
  );

/**
 * Which of these payments have a receipt to open: one that is ready, or still
 * to come (the page then says why not yet). Decided by `loadCareReceipt`, the
 * rule the receipt endpoint applies, so a link never leads to "not found".
 */
export const careReceiptPaymentIds = (
  payments: ReadonlyArray<Payment>,
  viewerUserId: string,
  now: Date
) =>
  Effect.forEach(
    payments,
    (payment) =>
      loadCareReceipt(payment, viewerUserId, now).pipe(
        Effect.map((result) => (result.state === 'none' ? [] : [payment.id]))
      ),
    { concurrency: 4 }
  ).pipe(Effect.map((ids) => new Set(ids.flat())));

const TEXT = {
  en: {
    title: 'Paid receipt',
    number: 'Receipt number',
    paid: 'Payment date',
    payer: 'Paid by',
    child: 'Supported child',
    helper: 'Care provided by',
    reference: 'Booking reference',
    visits: 'Visits',
    hours: 'h',
    at: 'at',
    perHour: 'an hour',
    respite: 'Non-clinical respite care for a child at home or in the community',
    cancellation: 'Cancellation charge (no care was provided for this amount)',
    summary: 'Summary',
    care: 'Services',
    fee: 'Family booking fee',
    carried: 'Small balance carried over from an earlier period',
    total: 'Amount paid',
    charged: 'Originally charged',
    refund: 'Refund, credit note',
    refundStatus: {
      pending: 'pending',
      succeeded: 'issued',
      failed: 'failed',
      cancelled: 'settled by our team'
    },
    taxes: { GST: 'GST', HST: 'HST', QST: 'QST', PST: 'PST', RST: 'RST' },
    percent: '%',
    page: (page: number, of: number) => `Page ${page} of ${of}`,
    issuer: 'Issued by',
    role: 'Poppynz is the booking platform. It arranged this booking and collected the payment; the care was provided by the person named above, an independent helper.',
    funding:
      'This receipt shows what was paid. A funding program decides which services, workers and fees it covers, and may ask for its own form.'
  },
  fr: {
    title: 'Reçu de paiement',
    number: 'Numéro du reçu',
    paid: 'Date du paiement',
    payer: 'Payé par',
    child: 'Enfant soutenu',
    helper: 'Soins fournis par',
    reference: 'Référence de la réservation',
    visits: 'Visites',
    hours: 'h',
    at: 'à',
    perHour: 'l’heure',
    respite: 'Soins de répit non cliniques pour un enfant, à domicile ou dans la communauté',
    cancellation: 'Frais d’annulation (aucun soin n’a été fourni pour ce montant)',
    summary: 'Sommaire',
    care: 'Services',
    fee: 'Frais de réservation de la famille',
    carried: 'Petit solde reporté d’une période précédente',
    total: 'Montant payé',
    charged: 'Montant facturé au départ',
    refund: 'Remboursement, note de crédit',
    refundStatus: {
      pending: 'en cours',
      succeeded: 'effectué',
      failed: 'échoué',
      cancelled: 'réglé par notre équipe'
    },
    taxes: { GST: 'TPS', HST: 'TVH', QST: 'TVQ', PST: 'TVP', RST: 'TVD' },
    percent: ' %',
    page: (page: number, of: number) => `Page ${page} de ${of}`,
    issuer: 'Émis par',
    role: 'Poppynz est la plateforme de réservation. Elle a organisé cette réservation et perçu le paiement; les soins ont été fournis par la personne nommée ci-dessus, une aide indépendante.',
    funding:
      'Ce reçu indique ce qui a été payé. Chaque programme de financement décide des services, des personnes et des frais qu’il couvre, et peut exiger son propre formulaire.'
  }
} as const;

/** The receipt as a PDF. The child's name is printed when the family typed
 * one for this download; it is never stored. */
export const careReceiptPdf = (
  receipt: CareReceipt,
  options: { locale: 'en' | 'fr'; childName: string | null }
): Uint8Array => {
  const t = TEXT[options.locale];
  const tag = options.locale === 'fr' ? 'fr-CA' : 'en-CA';
  const money = (cents: number) =>
    new Intl.NumberFormat(tag, { style: 'currency', currency: receipt.currency })
      .format(cents / 100)
      .replace(/[\u202f\u00a0]/g, ' ');
  const day = (iso: string) =>
    new Intl.DateTimeFormat(tag, { dateStyle: 'long', timeZone: 'UTC' }).format(
      new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso)
    );
  // Tax lines are stored as "GST (ON) 5%"; French has its own abbreviations
  // and number format ("TPS (ON) 5 %"). Anything else prints as stored.
  const taxLabel = (label: string) => {
    const match = /^(GST|HST|QST|PST|RST)\s+\(([A-Z]{2})\)\s+(\d+(?:\.\d+)?)%$/.exec(label.trim());
    if (!match) return label;
    const rate = new Intl.NumberFormat(tag, { maximumFractionDigits: 3 }).format(Number(match[3]));
    return `${t.taxes[match[1] as keyof typeof t.taxes]} (${match[2]}) ${rate}${t.percent}`;
  };
  const clock = (minutes: number) =>
    `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  const hours = (minutes: number) =>
    new Intl.NumberFormat(tag, { maximumFractionDigits: 2 }).format(minutes / 60);
  return renderTextPdf(`Poppynz: ${t.title} ${receipt.number}`, [
    {
      heading: t.title,
      lines: [
        `${t.number}: ${receipt.number}`,
        `${t.paid}: ${day(receipt.paidOn)}`,
        `${t.payer}: ${receipt.payerName}`,
        ...(options.childName ? [`${t.child}: ${options.childName}`] : []),
        `${t.helper}: ${receipt.helperName}`,
        `${t.reference}: ${receipt.bookingReference}`
      ]
    },
    {
      heading: t.visits,
      lines: receipt.lines.flatMap((line) =>
        line.kind === 'visit'
          ? [
              `${day(line.date)}, ${line.serviceName}: ${hours(line.minutes ?? 0)} ${t.hours} ${t.at} ${money(line.rateCents ?? 0)} ${t.perHour} = ${money(line.careCents)}`,
              ...(line.respite ? [`   ${t.respite}`] : [])
            ]
          : [
              `${day(line.date)}, ${line.serviceName} (${clock(line.startMinutes)}): ${money(line.careCents)}`,
              `   ${t.cancellation}`
            ]
      )
    },
    {
      heading: t.summary,
      lines: [
        `${t.care}: ${money(receipt.careCents)}`,
        `${t.fee}: ${money(receipt.feeCents)}`,
        ...receipt.taxLines.map(
          (line) =>
            `${taxLabel(line.label)}: ${money(line.taxCents)}${line.registrationNumber ? ` (${line.registrationNumber})` : ''}`
        ),
        ...(receipt.carriedInCents > 0 ? [`${t.carried}: ${money(receipt.carriedInCents)}`] : []),
        `${t.total}: ${money(receipt.totalCents)}`,
        ...(receipt.refunds.length > 0 ? [`${t.charged}: ${money(receipt.chargedCents)}`] : []),
        ...receipt.refunds.map(
          (refund) => `${t.refund} ${refund.number}: -${money(refund.totalCents)} (${t.refundStatus[refund.status]})`
        )
      ]
    },
    {
      heading: t.issuer,
      lines: [ISSUER.name, ISSUER.address, ISSUER.contact, '', t.role, t.funding]
    }
  ], undefined, t.page);
};
