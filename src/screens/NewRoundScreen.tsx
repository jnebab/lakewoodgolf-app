import { useState } from 'react';
import { FORMAT_LABELS, holesForFormat, TEES, totalPar, totalYards } from '../data/course';
import { playingCourseHandicap } from '../domain/handicap';
import type { RoundFormat, TeeId } from '../domain/types';
import { PracticeToggle } from '../components/common';
import { formatCourseHandicap, todayIso } from '../utils/format';
import { navigate } from '../state/router';
import { actions, useAppData } from '../state/store';
import { useHandicap } from '../state/useHandicap';

const FORMATS: RoundFormat[] = ['full18', 'front9', 'back9'];

export function NewRoundScreen() {
  const { settings } = useAppData();
  const { index } = useHandicap();
  const [date, setDate] = useState(todayIso());
  const [teeId, setTeeId] = useState<TeeId>('white');
  const [format, setFormat] = useState<RoundFormat>('full18');
  const [practice, setPractice] = useState(false);
  const holes = holesForFormat(format);
  const rating = settings.ratings[teeId];
  const nineRating = format === 'front9' ? rating.front : format === 'back9' ? rating.back : rating;
  const ch = playingCourseHandicap(index, settings.ratings, { teeId, format });

  const start = () => {
    const id = actions.createRound({ date, teeId, format, practice });
    navigate({ name: 'play', roundId: id, hole: holes[0].number }, { replace: true });
  };

  return (
    <div className="screen">
      <h1>New round</h1>

      <label className="field">
        <span>Date played</span>
        <input type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value || todayIso())} />
      </label>

      <fieldset className="field">
        <legend>Holes</legend>
        <div className="segmented" role="radiogroup">
          {FORMATS.map((f) => (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={format === f}
              className={format === f ? 'active' : ''}
              onClick={() => setFormat(f)}
            >
              {FORMAT_LABELS[f]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="field">
        <legend>Tee box</legend>
        <div className="tee-list" role="radiogroup">
          {TEES.map((tee) => (
            <button
              key={tee.id}
              type="button"
              role="radio"
              aria-checked={teeId === tee.id}
              className={`tee-option${teeId === tee.id ? ' active' : ''}`}
              onClick={() => setTeeId(tee.id)}
            >
              <span className="tee-swatch" style={{ background: tee.color }} aria-hidden />
              <span className="tee-name">{tee.name}</span>
              <span className="tee-yards">{totalYards(holes, tee.id).toLocaleString()} yds</span>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="card summary-card">
        <div>
          <span className="muted small">Par</span>
          <strong>{totalPar(holes)}</strong>
        </div>
        <div>
          <span className="muted small">Yards</span>
          <strong>{totalYards(holes, teeId).toLocaleString()}</strong>
        </div>
        <div>
          <span className="muted small">Rating / Slope</span>
          <strong>
            {nineRating.courseRating.toFixed(1)} / {nineRating.slope}
          </strong>
        </div>
        <div>
          <span className="muted small">Course Hcp</span>
          <strong>{formatCourseHandicap(ch)}</strong>
        </div>
      </div>

      <PracticeToggle checked={practice} onChange={setPractice} />

      <button type="button" className="btn btn--primary btn--block" onClick={start}>
        Tee off on hole {holes[0].number}
      </button>
    </div>
  );
}
