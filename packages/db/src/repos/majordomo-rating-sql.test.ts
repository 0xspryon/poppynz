import { describe, expect, it } from 'bun:test';
import { majordomoCandidatesSql, majordomoCareSql, majordomoFactsSql } from './majordomo-repo';
import { sessionEarningsSql } from './points-repo';
import {
  listPendingRatingsSql,
  listThumbsDownSql,
  resolutionOverturnsSql,
  sessionOverturnedSql
} from './rating-repo';

// The queries run against Postgres only; these pin the rules their text
// must carry, so a later edit can't drop one without a test noticing.
const flat = (sql: string) => sql.replace(/\s+/g, ' ');

describe('a session cancelled or held by a resolution', () => {
  it('reads a resolution the way billing does', () => {
    const rule = flat(resolutionOverturnsSql);
    // An open report or a dispute holds the visit; an unconfirmed day off doesn't.
    expect(rule).toContain("sr.status = 'contested'");
    expect(rule).toContain("sr.status = 'proposed' and sr.kind <> 'day_off_agreed'");
    // Reduced hours with time worked, and "as scheduled", leave it standing.
    expect(rule).toContain(
      "sr.kind <> 'family_reduced_hours' or coalesce(sr.minutes_worked, 0) = 0"
    );
    expect(rule).toContain("sr.decision not in ('family_reduced_hours', 'as_scheduled')");
    // Lapsed and reversed resolutions are history: no branch names them.
    expect(rule).not.toContain('lapsed');
    expect(rule).not.toContain('reversed');
  });

  it('is left out of the visits a family is asked to rate', () => {
    expect(flat(listPendingRatingsSql)).toContain(`and not ${flat(sessionOverturnedSql('s.id'))}`);
    expect(flat(listPendingRatingsSql)).toContain("s.status = 'completed'");
  });

  it('is flagged, not hidden, in the thumbs down an admin reviews', () => {
    expect(flat(listThumbsDownSql)).toContain(
      `(s.status = 'completed' and not ${flat(sessionOverturnedSql('s.id'))}) as counted`
    );
    expect(flat(listThumbsDownSql)).toContain("r.thumbs = 'down'");
  });
});

describe('Majordomo paid care', () => {
  const care = flat(majordomoCareSql);

  it('is the points program\'s paid-session rule, minutes and all', () => {
    expect(care).toContain(flat(sessionEarningsSql));
    expect(care).toContain('e.earned_minutes > 0');
    expect(care).toContain('e.earned_minutes as minutes');
  });

  it('feeds both the facts and the candidate list', () => {
    expect(flat(majordomoFactsSql)).toContain(care);
    expect(flat(majordomoCandidatesSql)).toContain(care);
    expect(flat(majordomoCandidatesSql)).toContain('having sum(k.minutes) >= $1');
  });
});
