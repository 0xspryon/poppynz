import { describe, expect, it } from 'bun:test';
import { Effect } from 'effect';
import {
  awardPaidHoursSql,
  awardReferralBonusesSql,
  awardReferralSignupsSql,
  correctPaidHoursSql,
  PointsRepo
} from './points-repo';

// What the award SQL must read, checked on its text: these run everywhere.
// What it does with real rows is in the Postgres block below.
describe('points award SQL', () => {
  it('awards on the minutes worked and paid, read from the session resolution', () => {
    for (const sql of [awardPaidHoursSql, awardReferralBonusesSql, correctPaidHoursSql]) {
      expect(sql).toContain('app_db.session_resolutions');
      expect(sql).toContain("r.status not in ('reversed', 'lapsed')");
      expect(sql).toContain('r.decision_minutes_worked, r.minutes_worked');
    }
    expect(awardPaidHoursSql).toContain('floor(earned_minutes * $3::numeric / 60)::int');
    expect(awardPaidHoursSql).not.toContain('floor(elapsed_minutes');
    expect(awardReferralBonusesSql).toContain('sum(earned_minutes)');
  });

  it('keeps the awarded minutes and stays idempotent by source key', () => {
    expect(awardPaidHoursSql).toContain('(user_id, points, minutes, kind, source_key)');
    expect(awardPaidHoursSql).toContain("'hours:' || session_id || ':' || user_id");
    expect(awardPaidHoursSql).toContain('on conflict (source_key) do nothing');
  });

  it('pays a carried cycle once the cycle that took its amount is captured', () => {
    expect(awardPaidHoursSql).toContain("cc.status = 'carried'");
    expect(awardPaidHoursSql).toContain("payer.status = 'captured'");
    expect(awardPaidHoursSql).toContain("le.kind = 'carry_absorbed'");
  });

  it('never awards a refunded, charged-back or still-disputed session', () => {
    expect(awardPaidHoursSql).toContain("p.status = 'refunded'");
    expect(awardPaidHoursSql).toContain("d.status = 'lost'");
    expect(awardPaidHoursSql).toContain('d.closed_at is null');
    expect(awardPaidHoursSql).toContain('e.earned_minutes > 0');
  });

  it('corrects at the rate of the award, numbered so a re-run adds nothing', () => {
    expect(correctPaidHoursSql).not.toMatch(/\$\d/);
    expect(correctPaidHoursSql).toContain(
      'floor(g.awarded_points::numeric * e.earned_minutes / g.awarded_minutes)::int'
    );
    expect(correctPaidHoursSql).toContain('e.earned_minutes is not null');
    expect(correctPaidHoursSql).toContain("'paid_hours_reversal'");
    expect(correctPaidHoursSql).toContain("'paid_hours_restored'");
    expect(correctPaidHoursSql).toContain('|| (fixes + 1)');
    expect(correctPaidHoursSql).toContain('on conflict (source_key) do nothing');
  });

  it('caps invited sign-ups on the awards already given', () => {
    expect(awardReferralSignupsSql).toContain("pl.kind = 'referral_signup'");
    expect(awardReferralSignupsSql).toContain('coalesce(g.n, 0) + r.n <= $3');
    expect(awardReferralSignupsSql).toContain("pl.source_key = 'referral-signup:' || u.id");
  });
});

// Against a real Postgres with migrations applied (a THROWAWAY database):
// POINTS_REPO_TEST_DATABASE_URL=postgres://… bun test. Fixtures are written
// under `session_replication_role = replica` (no foreign keys). The sweeps
// run over the whole database, so every check reads this test's own people.
const liveUrl = process.env.POINTS_REPO_TEST_DATABASE_URL;
describe.skipIf(!liveUrl)('PointsRepoLive award sweeps (Postgres)', () => {
  const programStart = new Date('2020-01-01T00:00:00Z');
  const endedBy = new Date('2026-12-10T00:00:00Z');

  const connect = async () => {
    const { default: pg } = await import('pg');
    const client = new pg.Client({ connectionString: liveUrl });
    await client.connect();
    return client;
  };

  type Client = Awaited<ReturnType<typeof connect>>;

  const fixtures = async (client: Client, write: () => Promise<void>) => {
    await client.query('begin');
    await client.query('set local session_replication_role = replica');
    await write();
    await client.query('commit');
  };

  const addUser = (client: Client, id: string, role = 'family') =>
    client.query(
      `insert into app_db."user" (id, name, email, email_verified, role, created_at)
       values ($1, $1, $1 || '@example.test', true, $2, '2026-12-02T00:00:00Z')`,
      [id, role]
    );

  const addCycle = (
    client: Client,
    input: { id: string; contractId: string; index: number; status: string }
  ) =>
    client.query(
      `insert into app_db.contract_cycles (id, contract_id, "index", starts_on, ends_on, starts_at,
         ends_at, hold_at, capture_at, transfer_at, status)
       values ($1::uuid, $2::uuid, $3, '2026-12-01', '2026-12-03', '2026-12-01', '2026-12-04',
         '2026-11-30', '2026-12-04', '2026-12-06', $4::app_db.contract_cycle_status)`,
      [input.id, input.contractId, input.index, input.status]
    );

  /** A completed two-hour session that ended on 2 December. */
  const addSession = (
    client: Client,
    input: { id: string; contractId: string; cycleId: string; slot: string }
  ) =>
    client.query(
      `insert into app_db.contract_sessions (id, contract_id, cycle_id, date, slot, service_id,
         service_name, start_minutes, end_minutes, starts_at, ends_at, elapsed_minutes, rate_cents,
         value_cents, status)
       values ($1::uuid, $2::uuid, $3::uuid, '2026-12-02', $4, 's', 'Babysitting', 540, 660,
         '2026-12-02T09:00:00', '2026-12-02T11:00:00', 120, 2500, 5000, 'completed')`,
      [input.id, input.contractId, input.cycleId, input.slot]
    );

  const addReducedHours = (
    client: Client,
    input: { sessionId: string; contractId: string; cycleId: string; by: string; minutes: number }
  ) =>
    client.query(
      `insert into app_db.session_resolutions (contract_id, session_id, cycle_id, kind,
         reported_by_user_id, reported_by_side, recorded_at, status, minutes_worked)
       values ($1::uuid, $2::uuid, $3::uuid, 'family_reduced_hours', $4, 'family',
         '2026-12-02T12:00:00', 'confirmed', $5)`,
      [input.contractId, input.sessionId, input.cycleId, input.by, input.minutes]
    );

  const entriesOf = async (client: Client, userId: string) =>
    (
      await client.query<{ points: number; kind: string; minutes: number | null }>(
        `select points, kind, minutes from app_db.points_ledger where user_id = $1
          order by created_at, id`,
        [userId]
      )
    ).rows;

  const sweep = async () => {
    process.env.DATABASE_URL = liveUrl;
    const { PointsRepoDefault } = await import('./points-repo');
    return Effect.runPromise(
      Effect.gen(function* () {
        const repo = yield* PointsRepo;
        yield* repo.awardPaidHours({ endedBy, programStart, pointsPerHour: 10 });
        return yield* repo.correctPaidHours();
      }).pipe(Effect.provide(PointsRepoDefault))
    );
  };

  it('awards the paid minutes: full, reduced, carried-and-paid; not carried-and-absorbed', async () => {
    const client = await connect();
    const tag = crypto.randomUUID();
    const [family, helper] = [`fam-${tag}`, `hel-${tag}`];
    const [contractId, captured, carried, payer, absorbed, unpaidNext] = Array.from(
      { length: 6 },
      () => crypto.randomUUID()
    );
    const [full, reduced, carriedSession, absorbedSession] = Array.from({ length: 4 }, () =>
      crypto.randomUUID()
    );
    try {
      await fixtures(client, async () => {
        await addUser(client, family);
        await addUser(client, helper, 'service-provider');
        await client.query(
          `insert into app_db.contracts (id, conversation_id, family_user_id, provider_user_id, status)
           values ($1::uuid, $1::uuid, $2, $3, 'active')`,
          [contractId, family, helper]
        );
        await addCycle(client, { id: captured, contractId, index: 0, status: 'captured' });
        await addCycle(client, { id: carried, contractId, index: 1, status: 'carried' });
        await addCycle(client, { id: payer, contractId, index: 2, status: 'captured' });
        // Carried, but Poppynz absorbed it: nobody paid.
        await addCycle(client, { id: absorbed, contractId, index: 3, status: 'carried' });
        await addCycle(client, { id: unpaidNext, contractId, index: 4, status: 'captured' });
        await client.query(
          `insert into app_db.billing_ledger_entries (contract_id, cycle_id, entry_key, kind, party, amount_cents)
           values ($1::uuid, $2::uuid, $3, 'carry_absorbed', 'platform', 500)`,
          [contractId, absorbed, `cycle:${absorbed}:carry_absorbed`]
        );
        await addSession(client, { id: full, contractId, cycleId: captured, slot: 's@540' });
        await addSession(client, { id: reduced, contractId, cycleId: captured, slot: 's@541' });
        await addSession(client, {
          id: carriedSession,
          contractId,
          cycleId: carried,
          slot: 's@542'
        });
        await addSession(client, {
          id: absorbedSession,
          contractId,
          cycleId: absorbed,
          slot: 's@543'
        });
        await addReducedHours(client, {
          sessionId: reduced,
          contractId,
          cycleId: captured,
          by: family,
          minutes: 60
        });
      });
      await sweep();
      const byMinutes = (rows: Array<{ points: number; minutes: number | null }>) =>
        rows.map((row) => `${row.minutes}:${row.points}`).sort();
      // 120 min → 20, 60 worked of 120 → 10, the carried 120 → 20; nothing for the absorbed one.
      expect(byMinutes(await entriesOf(client, family))).toEqual(['120:20', '120:20', '60:10']);
      expect(byMinutes(await entriesOf(client, helper))).toEqual(['120:20', '120:20', '60:10']);
      // A second run awards and corrects nothing.
      await sweep();
      expect((await entriesOf(client, family)).length).toBe(3);
    } finally {
      await client.end();
    }
  });

  it('takes hugs back when an awarded session is cancelled or reduced, and gives them back if undone', async () => {
    const client = await connect();
    const tag = crypto.randomUUID();
    const [family, helper] = [`fam-${tag}`, `hel-${tag}`];
    const [contractId, cycleId, sessionId] = Array.from({ length: 3 }, () => crypto.randomUUID());
    const net = async (userId: string) =>
      (await entriesOf(client, userId)).reduce((total, row) => total + row.points, 0);
    try {
      await fixtures(client, async () => {
        await addUser(client, family);
        await addUser(client, helper, 'service-provider');
        await client.query(
          `insert into app_db.contracts (id, conversation_id, family_user_id, provider_user_id, status)
           values ($1::uuid, $1::uuid, $2, $3, 'active')`,
          [contractId, family, helper]
        );
        await addCycle(client, { id: cycleId, contractId, index: 0, status: 'captured' });
        await addSession(client, { id: sessionId, contractId, cycleId, slot: 's@540' });
      });
      await sweep();
      expect(await net(family)).toBe(20);

      // Reduced to one hour after the award: half is taken back, once.
      await fixtures(client, () =>
        addReducedHours(client, { sessionId, contractId, cycleId, by: family, minutes: 60 }).then(
          () => undefined
        )
      );
      await sweep();
      await sweep();
      expect((await entriesOf(client, family)).map((row) => [row.kind, row.points])).toEqual([
        ['paid_hours', 20],
        ['paid_hours_reversal', -10]
      ]);
      expect(await net(helper)).toBe(10);

      // A dispute holds everything as it is.
      await client.query(
        `update app_db.contract_sessions set status = 'disputed' where id = $1::uuid`,
        [sessionId]
      );
      await sweep();
      expect(await net(family)).toBe(10);

      // Cancelled: the rest goes.
      await client.query(
        `update app_db.contract_sessions set status = 'cancelled' where id = $1::uuid`,
        [sessionId]
      );
      await sweep();
      expect(await net(family)).toBe(0);
      expect(await net(helper)).toBe(0);

      // All undone (resolution reversed, session completed again): given back in full.
      await client.query(
        `update app_db.contract_sessions set status = 'completed' where id = $1::uuid`,
        [sessionId]
      );
      await client.query(
        `update app_db.session_resolutions set status = 'reversed' where session_id = $1::uuid`,
        [sessionId]
      );
      await sweep();
      await sweep();
      expect(await net(family)).toBe(20);
      expect((await entriesOf(client, family)).at(-1)).toMatchObject({
        kind: 'paid_hours_restored',
        points: 20
      });
    } finally {
      await client.end();
    }
  });

  it('never pays an inviter past the limit, even after an invited account is banned', async () => {
    const client = await connect();
    const tag = crypto.randomUUID();
    const inviter = `inv-${tag}`;
    const invited = [1, 2, 3].map((n) => `new-${n}-${tag}`);
    const award = async () => {
      process.env.DATABASE_URL = liveUrl;
      const { PointsRepoDefault } = await import('./points-repo');
      return Effect.runPromise(
        Effect.gen(function* () {
          const repo = yield* PointsRepo;
          return yield* repo.awardReferralSignups({ programStart, points: 75, limitPerInviter: 2 });
        }).pipe(Effect.provide(PointsRepoDefault))
      );
    };
    try {
      await fixtures(client, async () => {
        await addUser(client, inviter);
        for (const [n, id] of invited.entries()) {
          await addUser(client, id);
          await client.query(
            `update app_db."user" set created_at = created_at + make_interval(mins => $2) where id = $1`,
            [id, n]
          );
          await client.query(
            `insert into app_db.referral (referrer_user_id, email, role, referred_user_id, expires_at)
             values ($1, $2 || '@example.test', 'family', $2, now() + interval '30 days')`,
            [inviter, id]
          );
        }
      });
      await award();
      expect((await entriesOf(client, inviter)).length).toBe(2);
      // The first invited account is banned: its place must not go to the third.
      await client.query(`update app_db."user" set banned = true where id = $1`, [invited[0]]);
      await award();
      expect((await entriesOf(client, inviter)).length).toBe(2);
    } finally {
      await client.end();
    }
  });
});
