# Eight Arms Club (Poppynz points)

The members see the program as the **Eight Arms Club** (French: *Club des huit bras*) and its
points as **hugs** (*câlins*), Kay's pick on 10 Dec 2026: the octopus logo, many hands. The
code, database and admin tools still call them points; only the wording people see changed.

Families and helpers earn points for paid care and for bringing people to Poppynz, and spend
them on rewards. Points have no cash value. The rules are in one file,
`packages/points/src/index.ts`, so they can change without touching anything else.

## Earning (applied by the worker every night at 03:15)

| What | Points | When |
|---|---|---|
| Paid care | 10 per hour, to the family **and** the helper | 7 days after the session ends |
| Referral | 200, to the person who sent the invite | When the person they invited reaches 10 paid hours |
| Waitlist welcome | 100, once | When someone who joined the daycare waitlist makes a family or helper account with the same email (verified), after joining the list |
| Invited sign-up | 75, to the first person who sent the invite; at most 10 people each | When the person they invited makes a verified family or helper account. 4 sign-ups = a helper's $10 check credit before their first check |
| Profile approved | 50 | When their profile is approved (not on submit, so an empty profile sent in for points earns nothing) |
| Fast profile bonus | 50 more | If that profile was first submitted within 3 days of signing up |

- "Paid" means the session was completed and its money was collected: its billing cycle was
  captured, or (an extra session charged on its own) its charge went through. Disputed,
  cancelled and suspended sessions earn nothing.
- The 7-day wait gives disputes and refunds time to happen first.
- Sessions that ended before 1 December 2026 earn nothing (`POINTS_PROGRAM_START`).
- Referral bonuses are one level only, and only the **first** person who invited someone earns
  it. Vouching never earns points.
- Every award is keyed by what earned it, so a re-run or retry can never award twice.

## Spending

| Reward | Who | Cost |
|---|---|---|
| 1 hour of care (off the next booking; the helper is still paid in full) | Families | 500 |
| $10 off a background check order or renewal | Helpers | 300 |

A member taps **Redeem** on their Points page. The points are taken at once (never below 0)
and the request appears for admins under **Admin → Points rewards**. An admin applies the
reward by hand, then marks it **fulfilled**, or **cancels** it, which gives the points back.
Admins can also add or remove points with a reason (never below 0).

At 10 points an hour, a family earns a free hour after 50 paid hours (about 2% back). A helper
earns $10 off a check after 30 paid hours.

## Approved

Kay approved the points terms line and the reward amounts on 10 December 2026. Points do not expire yet.

## Deploy: Springfield

- Migration `0057_poppynz_points` (two new tables). It must run **after** `0056_daycare_waitlist`
  (PR 16), so merge PR 16 first.
- New permission `points` (`read`, `redeem` for families and helpers; `manage` for admins).
- New worker queue `points` with a daily scheduler `points-award-daily` and its cron monitor.
- New workspace package `@repo/points`, added to every production Dockerfile.
