import { FORMAT_LABELS, holesForFormat, totalYards } from '../data/course';
import { ratingFor } from '../domain/handicap';
import { formatToPar, holeGir, isHoleScored, roundStats } from '../domain/stats';
import { PracticeToggle, StatTile, TeeBadge } from '../components/common';
import { fmt, formatCourseHandicap, formatDate, formatIndex } from '../utils/format';
import { hrefFor, navigate } from '../state/router';
import { actions, useAppData } from '../state/store';
import { useHandicap } from '../state/useHandicap';

export function RoundDetailScreen({ roundId }: { roundId: string }) {
  const { rounds, settings } = useAppData();
  const handicap = useHandicap();
  const round = rounds.find((r) => r.id === roundId);

  if (!round) {
    return (
      <div className="screen">
        <p className="empty">Round not found.</p>
        <a className="btn btn--block" href={hrefFor({ name: 'history' })}>
          Back to history
        </a>
      </div>
    );
  }

  const holes = holesForFormat(round.format);
  const s = roundStats(round);
  const info = handicap.byRound[round.id];
  const record = info?.recordId ? handicap.records.find((r) => r.id === info.recordId) : undefined;
  const counting = info?.recordId ? handicap.countingRecordIds.has(info.recordId) : false;
  const rating = ratingFor(settings.ratings, round);

  const reopen = () => {
    actions.reopenRound(round.id);
    navigate({ name: 'play', roundId: round.id, hole: holes[0].number });
  };
  const remove = () => {
    if (window.confirm('Delete this round? This cannot be undone.')) {
      actions.deleteRound(round.id);
      navigate({ name: 'history' }, { replace: true });
    }
  };

  const nines = round.format === 'full18' ? [holes.slice(0, 9), holes.slice(9)] : [holes];

  return (
    <div className="screen">
      <h1>{formatDate(round.date)}</h1>
      <p className="muted">
        <TeeBadge teeId={round.teeId} /> · {FORMAT_LABELS[round.format]} · {totalYards(holes, round.teeId).toLocaleString()} yds
        · CR {rating.courseRating.toFixed(1)} / Slope {rating.slope}
        {round.status === 'in-progress' && <> · <strong>in progress</strong></>}
        {round.practice && <> <span className="pill pill--practice">Practice</span></>}
      </p>

      <div className="stat-grid">
        <StatTile label="Score" value={String(s.strokes)} sub={formatToPar(s.toPar)} />
        <StatTile label="Putts" value={String(s.putts)} sub={`${s.onePutts} one-putt · ${s.threePutts} three-putt`} />
        <StatTile label="Chips & pitches" value={String(s.chips)} />
        <StatTile label="Bunker shots" value={String(s.bunker)} sub={s.sandSaveChances ? `${s.sandSaves}/${s.sandSaveChances} sand saves` : undefined} />
        <StatTile label="Penalty strokes" value={String(s.penalties)} />
        <StatTile
          label="Fairways hit"
          value={s.fairwayChances ? `${s.fairwaysHit}/${s.fairwayChances}` : '—'}
          sub={s.fairwayChances ? `${s.fairwaysMissedLeft} left · ${s.fairwaysMissedRight} right` : 'Not recorded'}
        />
        <StatTile label="Greens in reg." value={`${s.greensInRegulation}/${s.holesPlayed}`} />
        <StatTile label="Scrambling" value={s.scrambleChances ? `${s.scrambles}/${s.scrambleChances}` : '—'} />
      </div>

      <PracticeToggle checked={round.practice} onChange={(practice) => actions.updateRound(round.id, { practice })} />

      {round.practice && (
        <p className="muted small">This is a practice round, so it doesn't count toward your Handicap Index.</p>
      )}

      {info && (
        <section className="card handicap-card">
          <h2>Handicap</h2>
          <dl>
            <dt>Index before round</dt>
            <dd>{formatIndex(info.indexBefore)}</dd>
            <dt>Course Handicap</dt>
            <dd>{formatCourseHandicap(info.courseHandicap)}</dd>
            <dt>Adjusted Gross Score</dt>
            <dd>
              {info.adjustedGrossScore}
              {info.adjustedGrossScore < s.strokes && <span className="muted small"> (capped {info.courseHandicap === null ? 'at par + 5' : 'at net double bogey'})</span>}
            </dd>
            {info.nineHoleDifferential !== undefined && (
              <>
                <dt>9-hole differential</dt>
                <dd>{fmt(info.nineHoleDifferential)}</dd>
              </>
            )}
            <dt>Score Differential</dt>
            <dd>
              {info.pending ? 'Waiting for another 9-hole score' : fmt(info.differential)}
              {record && record.source !== '18-hole' && <span className="muted small"> ({record.source})</span>}
              {record && record.esrAdjustment !== 0 && <span className="muted small"> · ESR {record.esrAdjustment}</span>}
            </dd>
            <dt>Counts toward index?</dt>
            <dd>{counting ? 'Yes, one of your best scores' : info.pending ? 'Not yet' : 'No'}</dd>
            <dt>Index after round</dt>
            <dd>{formatIndex(info.indexAfter)}</dd>
          </dl>
        </section>
      )}

      {nines.map((nine) => (
        <div className="table-wrap" key={nine[0].number}>
          <table className="scorecard">
            <thead>
              <tr>
                <th>Hole</th>
                <th>Par</th>
                <th>Yds</th>
                <th>Score</th>
                <th>Putts</th>
                <th>Chip</th>
                <th>Bunk</th>
                <th>Pen</th>
                <th>FW</th>
                <th>GIR</th>
              </tr>
            </thead>
            <tbody>
              {nine.map((h) => {
                const hs = round.holes[h.number];
                const scored = isHoleScored(hs);
                const diff = scored ? hs.strokes - h.par : 0;
                return (
                  <tr key={h.number}>
                    <td>{h.number}</td>
                    <td>{h.par}</td>
                    <td>{h.yards[round.teeId]}</td>
                    <td className={scored ? (diff < 0 ? 'under' : diff === 0 ? '' : 'over') : ''}>{scored ? hs.strokes : '–'}</td>
                    <td>{hs?.putts ?? '–'}</td>
                    <td>{hs?.chips ?? '–'}</td>
                    <td>{hs?.bunker ?? '–'}</td>
                    <td>{hs?.penalties ?? '–'}</td>
                    <td>{h.par < 4 ? '' : hs?.fairway === 'hit' ? '✓' : hs?.fairway === 'left' ? '←' : hs?.fairway === 'right' ? '→' : ''}</td>
                    <td>{scored ? (holeGir(h.par, hs) ? '✓' : '') : ''}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td>{nine[0].number === 1 ? 'Out' : 'In'}</td>
                <td>{nine.reduce((a, h) => a + h.par, 0)}</td>
                <td>{totalYards(nine, round.teeId)}</td>
                <td>{nine.reduce((a, h) => a + (round.holes[h.number]?.strokes ?? 0), 0)}</td>
                <td>{nine.reduce((a, h) => a + (round.holes[h.number]?.putts ?? 0), 0)}</td>
                <td>{nine.reduce((a, h) => a + (round.holes[h.number]?.chips ?? 0), 0)}</td>
                <td>{nine.reduce((a, h) => a + (round.holes[h.number]?.bunker ?? 0), 0)}</td>
                <td>{nine.reduce((a, h) => a + (round.holes[h.number]?.penalties ?? 0), 0)}</td>
                <td>{nine.filter((h) => h.par >= 4 && round.holes[h.number]?.fairway === 'hit').length}</td>
                <td>{nine.filter((h) => { const hs = round.holes[h.number]; return isHoleScored(hs) && holeGir(h.par, hs); }).length}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      ))}

      <div className="button-row">
        {round.status === 'completed' ? (
          <button type="button" className="btn" onClick={reopen}>
            Edit scores
          </button>
        ) : (
          <a className="btn btn--primary" href={hrefFor({ name: 'play', roundId: round.id })}>
            Continue round
          </a>
        )}
        <button type="button" className="btn btn--danger" onClick={remove}>
          Delete round
        </button>
      </div>
    </div>
  );
}
