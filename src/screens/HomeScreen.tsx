import { FORMAT_LABELS } from '../data/course';
import { sortRoundsChronologically } from '../domain/handicap';
import { aggregateStats, formatToPar, roundStats } from '../domain/stats';
import { StatTile, TeeBadge } from '../components/common';
import { SignInCard } from '../components/CloudAccount';
import { InstallApp } from '../components/InstallApp';
import { fmt, formatDate, formatIndex } from '../utils/format';
import { hrefFor } from '../state/router';
import { useAppData } from '../state/store';
import { useHandicap } from '../state/useHandicap';

export function HomeScreen() {
  const { rounds } = useAppData();
  const handicap = useHandicap();
  const inProgress = rounds.filter((r) => r.status === 'in-progress');
  const recent = sortRoundsChronologically(rounds.filter((r) => r.status === 'completed')).reverse().slice(0, 5);
  const stats = aggregateStats(rounds);
  const pendingNine = Object.values(handicap.byRound).some((r) => r.pending);

  return (
    <div className="screen">
      <section className="hero-card">
        <div className="hero-label">Handicap Index</div>
        <div className="hero-value">{formatIndex(handicap.index)}</div>
        <div className="hero-sub">
          {handicap.index === null
            ? `Post ${handicap.scoresNeeded} more score${handicap.scoresNeeded === 1 ? '' : 's'} to get an index (18 holes, or two 9s)`
            : `Based on ${Math.min(handicap.records.length, 20)} score${handicap.records.length === 1 ? '' : 's'} · WHS / NGAP method`}
          {handicap.cap && <> · {handicap.cap} cap applied</>}
        </div>
        {handicap.lowIndex !== null && <div className="hero-sub">Low Index (365 days): {formatIndex(handicap.lowIndex)}</div>}
        {pendingNine && (
          <div className="hero-sub">One 9-hole score is waiting to be paired with another 9 (no index yet).</div>
        )}
      </section>


      {inProgress.map((r) => {
        const s = roundStats(r);
        return (
          <a key={r.id} className="card card--action" href={hrefFor({ name: 'play', roundId: r.id })}>
            <div>
              <div className="card-title">Continue round</div>
              <div className="muted">
                {formatDate(r.date)} · <TeeBadge teeId={r.teeId} /> · {FORMAT_LABELS[r.format]}
                {r.practice && <span className="pill pill--practice">Practice</span>}
              </div>
              <div className="muted">
                {s.holesPlayed}/{s.holesInRound} holes · {s.strokes || '–'} strokes
                {s.holesPlayed > 0 && ` (${formatToPar(s.toPar)})`}
              </div>
            </div>
            <span className="chevron">›</span>
          </a>
        );
      })}

      <a className="btn btn--primary btn--block" href={hrefFor({ name: 'new' })}>
        + Start new round
      </a>

      <SignInCard />
      <InstallApp variant="home" />

      {stats.rounds > 0 && (
        <section>
          <h2>Your stats</h2>
          <p className="muted small">
            {stats.rounds} round{stats.rounds === 1 ? '' : 's'} · {stats.holes} holes · per 18 holes
          </p>
          <div className="stat-grid">
            <StatTile label="Avg to par" value={stats.avgToParPer18 === null ? '—' : `${stats.avgToParPer18 >= 0 ? '+' : ''}${stats.avgToParPer18.toFixed(1)}`} />
            <StatTile label="Putts" value={fmt(stats.avgPuttsPer18)} sub={`${fmt(stats.puttsPerHole, 2)} / hole`} />
            <StatTile label="Chips & pitches" value={fmt(stats.chipsPer18)} />
            <StatTile label="Bunker shots" value={fmt(stats.bunkerPer18)} />
            <StatTile
              label="Fairways hit"
              value={fmt(stats.fairwayPct, 0, '%')}
              sub={stats.fairwayPct === null ? undefined : `Miss ${fmt(stats.missLeftPct, 0, '%')} L · ${fmt(stats.missRightPct, 0, '%')} R`}
            />
            <StatTile label="Greens in reg." value={fmt(stats.girPct, 0, '%')} />
            <StatTile label="Scrambling" value={fmt(stats.scramblePct, 0, '%')} />
            <StatTile label="Sand saves" value={fmt(stats.sandSavePct, 0, '%')} />
            <StatTile label="3-putts" value={fmt(stats.threePuttsPer18)} />
            <StatTile label="Penalty strokes" value={fmt(stats.penaltiesPer18)} />
          </div>
        </section>
      )}

      {recent.length > 0 && (
        <section>
          <div className="section-head">
            <h2>Recent rounds</h2>
            <a href={hrefFor({ name: 'history' })}>See all</a>
          </div>
          <ul className="list">
            {recent.map((r) => {
              const s = roundStats(r);
              const info = handicap.byRound[r.id];
              return (
                <li key={r.id}>
                  <a className="list-row" href={hrefFor({ name: 'round', roundId: r.id })}>
                    <div>
                      <div>
                        {formatDate(r.date)}
                        {r.practice && <span className="pill pill--practice">practice</span>}
                      </div>
                      <div className="muted small">
                        <TeeBadge teeId={r.teeId} /> · {FORMAT_LABELS[r.format]} · {s.putts} putts
                      </div>
                    </div>
                    <div className="list-right">
                      <div className="score">
                        {s.strokes} <span className="muted small">{formatToPar(s.toPar)}</span>
                      </div>
                      <div className="muted small">
                        {r.practice ? 'not counted' : info?.pending ? 'awaiting 9' : info?.differential != null ? `Diff ${info.differential.toFixed(1)}` : ''}
                      </div>
                    </div>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {rounds.length === 0 && (
        <p className="empty">
          No rounds yet. Start a round, pick your tee box, and record strokes, putts, chips/pitches, greenside
          bunker shots and penalties hole by hole.
        </p>
      )}
    </div>
  );
}
