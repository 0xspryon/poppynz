import { describe, expect, it, vi } from 'vitest';
import { decideAdminRestore, parseParkedAdminCookie } from './impersonation-restore';

const now = new Date('2026-11-11T15:00:00Z');
const inAnHour = new Date('2026-11-11T16:00:00Z');

const adminSession = (overrides: { role?: string; banned?: boolean; expiresAt?: Date } = {}) => ({
  session: { userId: 'admin-1', expiresAt: overrides.expiresAt ?? inAnHour },
  user: { id: 'admin-1', role: overrides.role ?? 'admin', banned: overrides.banned ?? false }
});

const decide = (input: {
  parkedCookie?: string | null;
  current?: { session: { impersonatedBy?: string | null } } | null;
  parked?: ReturnType<typeof adminSession> | null;
}) => {
  const findSession = vi.fn().mockResolvedValue(input.parked ?? null);
  return {
    findSession,
    result: decideAdminRestore({
      parkedCookie: input.parkedCookie === undefined ? 'admin-token:' : input.parkedCookie,
      current: input.current ?? null,
      findSession,
      now
    })
  };
};

describe('parseParkedAdminCookie', () => {
  it('reads the token and the remember-me flag better-auth signs', () => {
    expect(parseParkedAdminCookie('tok:')).toEqual({ token: 'tok', dontRememberMe: false });
    expect(parseParkedAdminCookie('tok:1')).toEqual({ token: 'tok', dontRememberMe: true });
  });

  it('is null without a value or a token', () => {
    expect(parseParkedAdminCookie(null)).toBeNull();
    expect(parseParkedAdminCookie('')).toBeNull();
    expect(parseParkedAdminCookie(':1')).toBeNull();
  });
});

describe('decideAdminRestore', () => {
  it('restores the parked admin session once the impersonation has lapsed', async () => {
    const { findSession, result } = decide({ parked: adminSession() });
    expect(await result).toEqual({ _tag: 'Restore', token: 'admin-token', dontRememberMe: false });
    expect(findSession).toHaveBeenCalledWith('admin-token');
  });

  it('restores while the impersonation is still live (the bar at 0:00)', async () => {
    const { result } = decide({
      current: { session: { impersonatedBy: 'admin-1' } },
      parked: adminSession()
    });
    expect((await result)._tag).toBe('Restore');
  });

  it('never replaces a live session that is not an impersonation', async () => {
    const { findSession, result } = decide({
      current: { session: { impersonatedBy: null } },
      parked: adminSession()
    });
    expect(await result).toEqual({ _tag: 'SignedInAsSomeoneElse' });
    expect(findSession).not.toHaveBeenCalled();
  });

  it('has nothing to restore without the parked cookie', async () => {
    const { result } = decide({ parkedCookie: null, parked: adminSession() });
    expect(await result).toEqual({ _tag: 'NothingParked' });
  });

  it('refuses when the admin session is gone or has expired', async () => {
    expect(await decide({ parked: null }).result).toEqual({ _tag: 'ParkedSessionGone' });
    expect(await decide({ parked: adminSession({ expiresAt: now }) }).result).toEqual({
      _tag: 'ParkedSessionGone'
    });
  });

  it('refuses an account that is no longer an active admin', async () => {
    expect(await decide({ parked: adminSession({ role: 'family' }) }).result).toEqual({
      _tag: 'NotAnAdmin'
    });
    expect(await decide({ parked: adminSession({ banned: true }) }).result).toEqual({
      _tag: 'NotAnAdmin'
    });
  });
});
