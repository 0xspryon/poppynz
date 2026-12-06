import { Effect, Exit, Option } from 'effect';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeMailer } from './mailer';

const from = 'Poppynz <no-reply@poppynz.com>';

const resendMailer = (adminNotificationEmails: ReadonlyArray<string> = []) =>
  makeMailer({
    resendApiKey: Option.some('re_test_key'),
    from,
    adminNotificationEmails,
    environment: 'production',
    adminAccounts: []
  });
const logMailer = () =>
  makeMailer({
    resendApiKey: Option.none(),
    from,
    adminNotificationEmails: [],
    environment: 'dev',
    adminAccounts: []
  });
const gatedMailer = (environment: 'dev' | 'staging', adminAccounts: ReadonlyArray<string> = []) =>
  makeMailer({
    resendApiKey: Option.some('re_test_key'),
    from,
    adminNotificationEmails: [],
    environment,
    adminAccounts
  });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('makeMailer (resend mode)', () => {
  it('posts the mail to the Resend API with the configured sender and key', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ id: 'mail-1' }), { status: 200 }));

    await Effect.runPromise(
      resendMailer().sendReferralInvite({
        email: 'invitee@example.com',
        inviterName: 'Maria Santos',
        role: 'family',
        link: 'https://app.poppynz.com/auth/sign-up?email=invitee%40example.com&role=family'
      })
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe('https://api.resend.com/emails');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toMatchObject({
      Authorization: 'Bearer re_test_key',
      'Content-Type': 'application/json'
    });
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject({
      from,
      to: ['invitee@example.com'],
      subject: 'Maria Santos invited you to join Poppynz'
    });
    expect(body.html).toContain(
      'https://app.poppynz.com/auth/sign-up?email=invitee%40example.com&amp;role=family'
    );
    expect(body.text).toContain('Maria Santos invited you to join Poppynz as a family.');
  });

  it('sends the admin notification to the configured recipient list', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ id: 'mail-1' }), { status: 200 }));

    await Effect.runPromise(
      resendMailer([
        'springfield@poppynz.com',
        'kay@poppynz.com'
      ]).sendAdminApprovalRequestSubmitted({
        applicantName: 'Provider User',
        role: 'service-provider',
        applicantEmail: 'provider@example.com'
      })
    );

    const body = JSON.parse(String(fetchSpy.mock.calls[0]![1]?.body));
    expect(body.to).toEqual(['springfield@poppynz.com', 'kay@poppynz.com']);
    expect(body.subject).toBe('New service provider approval request');
    expect(body.text).toContain('Provider User (provider@example.com)');
  });

  it('skips the admin notification when no recipients are configured', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    await Effect.runPromise(
      resendMailer([]).sendAdminApprovalRequestSubmitted({
        applicantName: 'Provider User',
        role: 'service-provider',
        applicantEmail: 'provider@example.com'
      })
    );

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('fails with MailerError when Resend responds with an error status', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ message: 'invalid from' }), { status: 422 })
    );

    const exit = await Effect.runPromiseExit(
      resendMailer().sendSignInCode({
        email: 'user@example.com',
        code: '123456',
        link: 'https://app.poppynz.com/auth/check-email#code=123456',
        expiresInMinutes: 15
      })
    );

    expect(Exit.isFailure(exit)).toBe(true);
    if (Exit.isFailure(exit)) {
      expect(String(exit.cause)).toContain('MailerError');
    }
  });

  it('fails with MailerError when the request itself fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network down'));

    const exit = await Effect.runPromiseExit(
      resendMailer().sendApprovalGranted({
        email: 'provider@example.com',
        name: 'Provider',
        role: 'service-provider',
        expiresAt: new Date('2027-01-01T00:00:00.000Z')
      })
    );

    expect(Exit.isFailure(exit)).toBe(true);
  });
});

describe('makeMailer (ENVIRONMENT gating)', () => {
  it('staging sends to @poppynz.com addresses', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ id: 'mail-1' }), { status: 200 }));

    await Effect.runPromise(
      gatedMailer('staging').sendApprovalGranted({
        email: 'helper@poppynz.com',
        name: 'Helper',
        role: 'service-provider',
        expiresAt: new Date('2027-01-01T00:00:00.000Z')
      })
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchSpy.mock.calls[0]![1]?.body)).to).toEqual(['helper@poppynz.com']);
  });

  it('staging sends to configured admin emails outside the domain', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ id: 'mail-1' }), { status: 200 }));

    await Effect.runPromise(
      gatedMailer('staging', ['Ops.Admin@Gmail.com']).sendApprovalGranted({
        email: 'ops.admin@gmail.com',
        name: 'Ops',
        role: 'service-provider',
        expiresAt: new Date('2027-01-01T00:00:00.000Z')
      })
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  // Staging mails real recipients since 96b814e ("send email in staging"):
  // UAT testers sign up with their own addresses and need the mails.
  it('staging sends to any recipient, like production', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ id: 'mail-1' }), { status: 200 }));

    await Effect.runPromise(
      gatedMailer('staging').sendApprovalGranted({
        email: 'user@example.com',
        name: 'User',
        role: 'service-provider',
        expiresAt: new Date('2027-01-01T00:00:00.000Z')
      })
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchSpy.mock.calls[0]![1]?.body)).to).toEqual(['user@example.com']);
    expect(logSpy).not.toHaveBeenCalled();
  });

  it('staging sends a mixed recipient list in full', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ id: 'mail-1' }), { status: 200 }));

    await Effect.runPromise(
      makeMailer({
        resendApiKey: Option.some('re_test_key'),
        from,
        adminNotificationEmails: ['kay@poppynz.com', 'watcher@example.com'],
        environment: 'staging',
        adminAccounts: []
      }).sendAdminApprovalRequestSubmitted({
        applicantName: 'P',
        applicantEmail: 'p@example.com',
        role: 'service-provider'
      })
    );

    expect(JSON.parse(String(fetchSpy.mock.calls[0]![1]?.body)).to).toEqual([
      'kay@poppynz.com',
      'watcher@example.com'
    ]);
  });

  it('dev suppresses everyone outside @poppynz.com and the admin accounts, and logs it', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    await Effect.runPromise(
      gatedMailer('dev').sendApprovalGranted({
        email: 'user@example.com',
        name: 'User',
        role: 'service-provider',
        expiresAt: new Date('2027-01-01T00:00:00.000Z')
      })
    );

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(logSpy.mock.calls.map((call) => String(call[0]))).toContainEqual(
      expect.stringContaining('suppressed (dev) to user@example.com')
    );
  });

  it('dev filters a mixed recipient list down to the allowed subset', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ id: 'mail-1' }), { status: 200 }));
    vi.spyOn(console, 'log').mockImplementation(() => {});

    await Effect.runPromise(
      makeMailer({
        resendApiKey: Option.some('re_test_key'),
        from,
        adminNotificationEmails: ['kay@poppynz.com', 'watcher@example.com'],
        environment: 'dev',
        adminAccounts: []
      }).sendAdminApprovalRequestSubmitted({
        applicantName: 'P',
        applicantEmail: 'p@example.com',
        role: 'service-provider'
      })
    );

    expect(JSON.parse(String(fetchSpy.mock.calls[0]![1]?.body)).to).toEqual(['kay@poppynz.com']);
  });

  it('dev logs the mail to the console in addition to sending to allowed recipients', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ id: 'mail-1' }), { status: 200 }));

    await Effect.runPromise(
      gatedMailer('dev').sendApprovalGranted({
        email: 'helper@poppynz.com',
        name: 'Helper',
        role: 'service-provider',
        expiresAt: new Date('2027-01-01T00:00:00.000Z')
      })
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(logSpy.mock.calls[0]![0])).toContain('[mail] to helper@poppynz.com');
  });

  it('dev logs the sign-in code even with a key set', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ id: 'mail-1' }), { status: 200 }));

    await Effect.runPromise(
      gatedMailer('dev').sendSignInCode({
        email: 'kay@poppynz.com',
        code: '123456',
        link: 'https://localhost:5173/auth/check-email#code=123456',
        expiresInMinutes: 15
      })
    );

    expect(logSpy).toHaveBeenCalledWith(
      'Sign-in code for kay@poppynz.com: 123456 (https://localhost:5173/auth/check-email#code=123456)'
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('production sends to any recipient', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ id: 'mail-1' }), { status: 200 }));

    await Effect.runPromise(
      resendMailer().sendApprovalGranted({
        email: 'user@example.com',
        name: 'User',
        role: 'service-provider',
        expiresAt: new Date('2027-01-01T00:00:00.000Z')
      })
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchSpy.mock.calls[0]![1]?.body)).to).toEqual(['user@example.com']);
  });
});

describe('makeMailer (log mode, no RESEND_API_KEY)', () => {
  it('logs the sign-in code instead of sending', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    await Effect.runPromise(
      logMailer().sendSignInCode({
        email: 'user@example.com',
        code: '123456',
        link: 'https://localhost:5173/auth/check-email#code=123456',
        expiresInMinutes: 15
      })
    );

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(logSpy).toHaveBeenCalledWith(
      'Sign-in code for user@example.com: 123456 (https://localhost:5173/auth/check-email#code=123456)'
    );
  });

  it('logs other mails instead of sending', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    await Effect.runPromise(
      logMailer().sendApprovalRequestRejected({
        email: 'provider@example.com',
        name: 'Provider',
        role: 'service-provider',
        reason: 'Missing documents'
      })
    );

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(logSpy).toHaveBeenCalledTimes(1);
    expect(String(logSpy.mock.calls[0]![0])).toContain('provider@example.com');
  });
});
