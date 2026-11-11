/**
 * When an impersonation lapses (its session lasts an hour), better-auth's
 * own `/admin/stop-impersonating` can no longer run — it needs the
 * impersonated session to still be valid — so the admin was dropped at the
 * sign-in page. The admin's own session is still alive though: better-auth
 * parks its token in the signed, httpOnly `admin_session` cookie when the
 * impersonation starts. This plugin's endpoint swaps back to it.
 *
 * POST /api/auth/admin/restore-admin-session → 200 with
 *   { restored: true }                — signed back in as the admin
 *   { restored: false, reason: tag }  — nothing to restore: no parked
 *     session, it lapsed, the account is no longer an active admin, or a
 *     live session that is not an impersonation is signed in (left alone).
 * Either way the parked cookie is cleared. A plain 200 (no throw) so the
 * cookie changes always reach the browser.
 */
import type { BetterAuthPlugin } from 'better-auth';
import { createAuthEndpoint, getSessionFromCtx } from 'better-auth/api';
import { expireCookie, setSessionCookie } from 'better-auth/cookies';

type ParkedSession = {
  session: { expiresAt: Date | string; userId: string };
  user: { id: string; role?: string | null; banned?: boolean | null };
};

type CurrentSession = { session: { impersonatedBy?: string | null; token?: string } } | null;

export type AdminRestoreDecision =
  | { readonly _tag: 'Restore'; readonly token: string; readonly dontRememberMe: boolean }
  | { readonly _tag: 'NothingParked' }
  | { readonly _tag: 'ParkedSessionGone' }
  | { readonly _tag: 'NotAnAdmin' }
  | { readonly _tag: 'SignedInAsSomeoneElse' };

/** `token:dontRememberMe` — the value better-auth's impersonate-user signs. */
export const parseParkedAdminCookie = (value: string | null | undefined) => {
  if (!value) return null;
  const [token, dontRememberMe] = value.split(':');
  return token ? { token, dontRememberMe: Boolean(dontRememberMe) } : null;
};

/**
 * Whether the parked admin session may be restored. A live impersonation
 * may be ended early this way too (the bar calls it at 0:00, a second
 * before the session lapses); a live session of anyone else is never
 * replaced.
 */
export const decideAdminRestore = async (input: {
  readonly parkedCookie: string | null | undefined;
  readonly current: CurrentSession;
  readonly findSession: (token: string) => Promise<ParkedSession | null>;
  readonly now: Date;
}): Promise<AdminRestoreDecision> => {
  if (input.current && !input.current.session.impersonatedBy) {
    return { _tag: 'SignedInAsSomeoneElse' };
  }
  const parked = parseParkedAdminCookie(input.parkedCookie);
  if (!parked) return { _tag: 'NothingParked' };
  const found = await input.findSession(parked.token);
  if (!found || new Date(found.session.expiresAt).getTime() <= input.now.getTime()) {
    return { _tag: 'ParkedSessionGone' };
  }
  if (found.user.role !== 'admin' || found.user.banned) return { _tag: 'NotAnAdmin' };
  return { _tag: 'Restore', token: parked.token, dontRememberMe: parked.dontRememberMe };
};

export const impersonationRestore = () =>
  ({
    id: 'impersonation-restore',
    endpoints: {
      restoreAdminSession: createAuthEndpoint(
        '/admin/restore-admin-session',
        { method: 'POST', requireHeaders: true },
        async (ctx) => {
          const parkedCookie = ctx.context.createAuthCookie('admin_session');
          const current = await getSessionFromCtx(ctx).catch(() => null);
          const decision = await decideAdminRestore({
            parkedCookie:
              (await ctx.getSignedCookie(parkedCookie.name, ctx.context.secret)) || null,
            current: current as CurrentSession,
            findSession: (token) => ctx.context.internalAdapter.findSession(token),
            now: new Date()
          });
          expireCookie(ctx, parkedCookie);
          if (decision._tag !== 'Restore') {
            return ctx.json({ restored: false as const, reason: decision._tag });
          }
          const admin = await ctx.context.internalAdapter.findSession(decision.token);
          if (!admin) return ctx.json({ restored: false as const, reason: 'ParkedSessionGone' });
          // End the impersonation first when it is still live (the bar's 0:00
          // call), as stop-impersonating would.
          const live = current?.session as
            | { token?: string; impersonatedBy?: string | null }
            | undefined;
          if (live?.impersonatedBy && live.token) {
            await ctx.context.internalAdapter.deleteSession(live.token);
          }
          await setSessionCookie(ctx, admin, decision.dontRememberMe);
          return ctx.json({ restored: true as const });
        }
      )
    }
  }) satisfies BetterAuthPlugin;
