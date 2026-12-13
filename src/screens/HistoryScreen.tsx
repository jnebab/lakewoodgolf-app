import { FORMAT_LABELS } from '../data/course';
import { sortRoundsChronologically } from '../domain/handicap';
import { formatToPar, roundStats } from '../domain/stats';
import { TeeBadge } from '../components/common';
import { formatDate, formatIndex } from '../utils/format';
import { hrefFor } from '../state/router';
import { useAppData } from '../state/store';
import { useHandicap } from '../state/useHandicap';

export function HistoryScreen() {
  const { rounds } = useAppData();
  const handicap = useHandicap();
  const sorted = sortRoundsChronologically(rounds).reverse();
  const latest20 = new Set(handicap.records.slice(-20).map((r) => r.id));

  return (
    <div className="screen">
      <h1>Rounds</h1>
      <p className="muted small">
        Your index uses the best differentials among your 20 most recent scores. Scores marked{' '}
        <span className="pill pill--counting">counts</span> are the ones in your current index.
      </p>
      {sorted.length === 0 && <p className="empty">No rounds recorded yet.</p>}
      <ul className="list">
        {sorted.map((r) => {
          const s = roundStats(r);
          const info = handicap.byRound[r.id];
          const recordId = info?.recordId;
          return (
            <li key={r.id}>
              <a className="list-row" href={hrefFor(r.status === 'completed' ? { name: 'round', roundId: r.id } : { name: 'play', roundId: r.id })}>
                <div>
                  <div>
                    {formatDate(r.date)}{' '}
                    {r.status === 'in-progress' && <span className="pill">in progress</span>}
                    {r.practice && <span className="pill pill--practice">practice</span>}
                    {recordId && handicap.countingRecordIds.has(recordId) && <span className="pill pill--counting">counts</span>}
                    {recordId && !latest20.has(recordId) && <span className="pill pill--old">older than last 20</span>}
                  </div>
                  <div className="muted small">
                    <TeeBadge teeId={r.teeId} /> · {FORMAT_LABELS[r.format]} · {s.putts} putts · {s.chips} chips · {s.bunker} bunker · {s.penalties} pen
                  </div>
                </div>
                <div className="list-right">
                  <div className="score">
                    {s.strokes || '–'} {s.holesPlayed > 0 && <span className="muted small">{formatToPar(s.toPar)}</span>}
                  </div>
                  <div className="muted small">
                    {info?.pending
                      ? 'awaiting 9'
                      : info?.differential != null
                        ? `Diff ${info.differential.toFixed(1)} → ${formatIndex(info.indexAfter)}`
                        : r.practice && r.status === 'completed'
                          ? 'not counted'
                          : r.status === 'in-progress'
                          ? `${s.holesPlayed}/${s.holesInRound} holes`
                          : ''}
                  </div>
                </div>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
