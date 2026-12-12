import { makeRespiteRepoTest, type CareNotes, type CareNotesInput } from '@repo/db';
import { Cause, Effect, Exit, Layer, Option } from 'effect';
import { describe, expect, it } from 'vitest';
import { makeWorld } from '../../../../../../packages/billing/src/contracts/test-world';
import { getCareNotesProgram, saveCareNotesProgram } from './care-notes';

const notes: CareNotesInput = {
  communication: 'Uses a picture board',
  transitions: 'Leaving the park',
  settling: 'Headphones',
  other: ''
};
const failure = (exit: Exit.Exit<unknown, { _tag: string }>) =>
  Exit.isFailure(exit) ? Option.getOrThrow(Cause.failureOption(exit.cause))._tag : 'success';

const setup = () => {
  let stored: CareNotes | null = null;
  const layer = Layer.merge(
    makeWorld().layer,
    makeRespiteRepoTest({
      findNotes: () => Effect.sync(() => stored),
      saveNotes: (contractId, input) =>
        Effect.sync(() => (stored = { contractId, ...input, updatedAt: new Date() }))
    })
  );
  return {
    read: (viewer: string) =>
      Effect.runPromiseExit(getCareNotesProgram(viewer, 'contract-1').pipe(Effect.provide(layer))),
    save: (viewer: string) =>
      Effect.runPromiseExit(
        saveCareNotesProgram(viewer, 'contract-1', notes).pipe(Effect.provide(layer))
      )
  };
};

describe('private visit notes', () => {
  it('are written by the family and read by the helper on the same contract', async () => {
    const world = setup();
    expect(failure(await world.save('family-1'))).toBe('success');
    const helper = await world.read('helper-1');
    expect(Exit.isSuccess(helper) && helper.value).toMatchObject({
      notes: { communication: 'Uses a picture board', settling: 'Headphones' },
      canEdit: false
    });
  });
  it('cannot be changed by the helper, or seen by anyone else', async () => {
    const world = setup();
    await world.save('family-1');
    expect(failure(await world.save('helper-1'))).toBe('CareNotesFamilyOnlyError');
    for (const stranger of ['family-2', 'helper-2', 'admin-1']) {
      expect(failure(await world.read(stranger))).toBe('ContractNotFoundError');
      expect(failure(await world.save(stranger))).toBe('ContractNotFoundError');
    }
  });
});
