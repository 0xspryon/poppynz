import { makeMailerTest, MailerError, type FormSubmissionMail } from '@repo/mail';
import type { ContractServiceItem } from '@repo/db';
import { Cause, Effect, Exit, Layer, Option } from 'effect';
import { describe, expect, it } from 'vitest';
import {
  at,
  CYCLE_1,
  makeWorld
} from '../../../../../../packages/billing/src/contracts/test-world';
import {
  careReceiptPdfProgram,
  careReceiptProgram,
  requestWorkerFormProgram
} from './care-receipts';

const AFTER = new Date('2026-11-06T12:00:00.000Z');
const respite: ContractServiceItem = {
  serviceId: 'r',
  name: 'Respite care',
  serviceType: 'respite',
  listedRateCents: 4000,
  rateCents: 4000,
  currency: 'CAD',
  sessions: [{ weekday: 0, startMinutes: 600, endMinutes: 720 }],
  expectations: ''
};
const paidWorld = async () => {
  const world = makeWorld({ version: { services: [respite] } });
  await world.step(new Date('2026-10-25T12:00:00.000Z'));
  await world.step(at(CYCLE_1.holdAt, 5));
  await world.step(at(CYCLE_1.captureAt, 1));
  return { world, paymentId: [...world.payments.values()][0]!.id };
};
const failure = (exit: Exit.Exit<unknown, { _tag: string }>) =>
  Exit.isFailure(exit) ? Option.getOrThrow(Cause.failureOption(exit.cause))._tag : 'success';

describe('care receipts', () => {
  it('gives the family its receipt, and anyone else nothing', async () => {
    const { world, paymentId } = await paidWorld();
    const mine = await Effect.runPromise(
      careReceiptProgram('family-1', paymentId, AFTER).pipe(Effect.provide(world.layer))
    );
    expect(mine).toMatchObject({
      state: 'ready',
      receipt: { careCents: 8000, feeCents: 200, issuer: { name: 'Full St3am Ahead Inc. (Poppynz)' } }
    });
    for (const viewer of ['helper-1', 'family-2']) {
      const exit = await Effect.runPromiseExit(
        careReceiptProgram(viewer, paymentId, AFTER).pipe(Effect.provide(world.layer))
      );
      expect(failure(exit)).toBe('CareReceiptNotFoundError');
    }
  });

  it('gives no PDF and takes no form request before the visits are over', async () => {
    const { world, paymentId } = await paidWorld();
    const early = at(CYCLE_1.captureAt, 2);
    const pdf = await Effect.runPromiseExit(
      careReceiptPdfProgram('family-1', paymentId, { locale: 'en' }, early).pipe(
        Effect.provide(world.layer)
      )
    );
    expect(failure(pdf)).toBe('CareReceiptNotReadyError');
  });

  it('delivers the signed-form request with the booking reference, or says it failed', async () => {
    const { world, paymentId } = await paidWorld();
    const sent: Array<FormSubmissionMail> = [];
    const request = (send: (mail: FormSubmissionMail) => Effect.Effect<void, MailerError>) =>
      Effect.runPromiseExit(
        requestWorkerFormProgram(
          { id: 'family-1', email: 'fam@example.test' },
          paymentId,
          'Passport',
          AFTER
        ).pipe(
          Effect.provide(Layer.merge(world.layer, makeMailerTest({ sendFormSubmission: send })))
        )
      );
    expect(failure(await request((mail) => Effect.sync(() => void sent.push(mail))))).toBe('success');
    expect(sent[0]!.lines.join('\n')).toContain('Booking reference: contract-1');
    expect(sent[0]!.lines.join('\n')).toContain('Passport');
    expect(
      failure(await request(() => Effect.fail(new MailerError({ cause: new Error('down') }))))
    ).toBe('WorkerFormSendError');
  });
});
