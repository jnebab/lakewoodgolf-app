import { FORMAT_LABELS, holesForFormat } from '../data/course';
import { playingCourseHandicap, strokesReceived } from '../domain/handicap';
import { formatToPar, holeWarnings, isHoleScored, roundStats } from '../domain/stats';
import { PracticeToggle, Stepper, TeeBadge } from '../components/common';
import { formatCourseHandicap } from '../utils/format';
import { hrefFor, navigate } from '../state/router';
import { actions, emptyHole, useAppData } from '../state/store';
import { useHandicap } from '../state/useHandicap';

const SCORE_NAMES: Record<number, string> = { [-2]: 'Eagle', [-1]: 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double', 3: 'Triple' };

export function PlayScreen({ roundId, hole }: { roundId: string; hole?: number }) {
  const { rounds, settings } = useAppData();
  const handicap = useHandicap();
  const round = rounds.find((r) => r.id === roundId);

  if (!round) {
    return (
      <div className="screen">
        <p className="empty">Round not found.</p>
        <a className="btn btn--block" href={hrefFor({ name: 'home' })}>
          Back home
        </a>
      </div>
    );
  }

  const holes = holesForFormat(round.format);
  const current = holes.find((h) => h.number === hole) ?? holes.find((h) => !isHoleScored(round.holes[h.number])) ?? holes[0];
  const pos = holes.indexOf(current);
  const stats = round.holes[current.number] ?? emptyHole();
  const totals = roundStats(round);
  const ch = playingCourseHandicap(handicap.index, settings.ratings, round);
  const shots = ch === null ? null : strokesReceived(ch, holes).get(current.number) ?? 0;
  const missing = holes.filter((h) => !isHoleScored(round.holes[h.number]));
  const warnings = holeWarnings(current.number, stats);
  const readOnly = round.status === 'completed';

  const update = (patch: Parameters<typeof actions.updateHole>[2]) => actions.updateHole(round.id, current.number, patch);
  const goTo = (n: number) => navigate({ name: 'play', roundId: round.id, hole: n }, { replace: true });

  const remove = () => {
    if (window.confirm('Delete this round? This cannot be undone.')) {
      actions.deleteRound(round.id);
      navigate({ name: 'home' }, { replace: true });
    }
  };

  const finish = () => {
    if (missing.length > 0) {
      goTo(missing[0].number);
      return;
    }
    actions.completeRound(round.id);
    navigate({ name: 'round', roundId: round.id }, { replace: true });
  };

  const quickScores = [-1, 0, 1, 2, 3].map((d) => current.par + d);

  return (
    <div className="screen play">
      <div className="play-meta muted small">
        <TeeBadge teeId={round.teeId} /> · {FORMAT_LABELS[round.format]} ·{' '}
        {round.practice ? <span className="pill pill--practice">Practice</span> : <>Course Hcp {formatCourseHandicap(ch)}</>}
      </div>

      <nav className="hole-strip" aria-label="Holes">
        {holes.map((h) => {
          const s = round.holes[h.number];
          const diff = isHoleScored(s) ? s.strokes - h.par : null;
          return (
            <button
              key={h.number}
              type="button"
              className={`hole-chip${h.number === current.number ? ' current' : ''}${diff === null ? '' : diff < 0 ? ' under' : diff === 0 ? ' even' : ' over'}`}
              onClick={() => goTo(h.number)}
              aria-current={h.number === current.number ? 'step' : undefined}
              aria-label={`Hole ${h.number}${diff === null ? '' : `, ${s!.strokes} strokes`}`}
            >
              <span className="hole-chip-num">{h.number}</span>
              <span className="hole-chip-score">{isHoleScored(s) ? s.strokes : '·'}</span>
            </button>
          );
        })}
      </nav>

      <section className="hole-header">
        <div className="hole-number">
          <small>Hole</small>
          {current.number}
        </div>
        <div className="hole-facts">
          <div>
            <small>Par</small>
            <strong>{current.par}</strong>
          </div>
          <div>
            <small>Yards</small>
            <strong>{current.yards[round.teeId]}</strong>
          </div>
          <div>
            <small>Hcp</small>
            <strong>{current.strokeIndex}</strong>
          </div>
        </div>
        {shots !== null && shots !== 0 && (
          <div className="shots-received" title="Handicap strokes on this hole">
            {shots > 0 ? `${'●'.repeat(shots)} stroke${shots > 1 ? 's' : ''}` : `gives ${-shots}`}
          </div>
        )}
      </section>

      {readOnly && (
        <p className="notice">
          This round is completed. <a href={hrefFor({ name: 'round', roundId: round.id })}>View summary</a> or reopen it
          there to edit.
        </p>
      )}

      <fieldset className="hole-entry" disabled={readOnly}>
        <div className="score-block">
          <Stepper
            label="Strokes"
            hint="total on the hole"
            value={stats.strokes}
            min={1}
            startAt={current.par}
            onChange={(v) => update({ strokes: v })}
            large
          />
          <div className="quick-scores">
            {quickScores.map((s) => (
              <button
                key={s}
                type="button"
                className={stats.strokes === s ? 'active' : ''}
                onClick={() => update({ strokes: s })}
              >
                <strong>{s}</strong>
                <small>{SCORE_NAMES[s - current.par]}</small>
              </button>
            ))}
          </div>
        </div>

        <Stepper label="Putts" value={stats.putts} max={10} onChange={(v) => update({ putts: v })} />
        <Stepper
          label="Chips / pitches"
          hint="short-game shots around the green"
          value={stats.chips}
          max={10}
          onChange={(v) => update({ chips: v })}
        />
        <Stepper
          label="Greenside bunker"
          hint="shots from a greenside bunker"
          value={stats.bunker}
          max={10}
          onChange={(v) => update({ bunker: v })}
        />
        <Stepper
          label="Penalty strokes"
          hint="OB, water, unplayable (count them in strokes too)"
          value={stats.penalties}
          max={10}
          onChange={(v) => update({ penalties: v })}
        />

        {warnings.map((w) => (
          <p key={w} className="warning">
            {w}
          </p>
        ))}
      </fieldset>

      <div className="running-total">
        <span>
          Thru {totals.holesPlayed}: <strong>{totals.strokes || '–'}</strong>
          {totals.holesPlayed > 0 && <> ({formatToPar(totals.toPar)})</>}
        </span>
        <span>
          Putts <strong>{totals.putts}</strong>
        </span>
      </div>

      <div className="play-nav">
        <button type="button" className="btn" disabled={pos === 0} onClick={() => goTo(holes[pos - 1].number)}>
          {pos > 0 ? `‹ Hole ${holes[pos - 1].number}` : '‹ Back'}
        </button>
        {pos < holes.length - 1 ? (
          <button type="button" className="btn btn--primary" onClick={() => goTo(holes[pos + 1].number)}>
            Hole {holes[pos + 1].number} ›
          </button>
        ) : readOnly ? (
          <a className="btn btn--primary" href={hrefFor({ name: 'round', roundId: round.id })}>
            Summary
          </a>
        ) : (
          <button type="button" className="btn btn--primary" onClick={finish}>
            {missing.length ? `Finish (${missing.length} left)` : 'Finish round ✓'}
          </button>
        )}
      </div>

      {!readOnly && missing.length === 0 && pos < holes.length - 1 && (
        <button type="button" className="btn btn--primary btn--block" onClick={finish}>
          All holes entered: finish round ✓
        </button>
      )}

      {!readOnly && missing.length > 0 && pos === holes.length - 1 && (
        <p className="muted small center">
          Missing scores on hole{missing.length > 1 ? 's' : ''} {missing.map((h) => h.number).join(', ')}
        </p>
      )}
      {!readOnly && (
        <>
          <PracticeToggle checked={round.practice} onChange={(practice) => actions.updateRound(round.id, { practice })} />
          <button type="button" className="danger-link" onClick={remove}>
            Delete this round
          </button>
        </>
      )}
    </div>
  );
}
