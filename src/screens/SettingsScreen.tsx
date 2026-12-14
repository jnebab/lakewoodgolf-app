import { useRef, useState } from 'react';
import { DEFAULT_RATINGS, RATING_SOURCE, TEES } from '../data/course';
import type { CourseRatings, Rating, TeeId } from '../domain/types';
import { TeeBadge } from '../components/common';
import { AccountSection } from '../components/CloudAccount';
import { useCloud } from '../sync/cloud';
import { InstallApp } from '../components/InstallApp';
import { actions, getAppData, parseAppData, useAppData } from '../state/store';

type Part = 'full' | 'front' | 'back';

function readRating(r: CourseRatings[TeeId], part: Part): Rating {
  return part === 'full' ? { courseRating: r.courseRating, slope: r.slope } : r[part];
}

export function SettingsScreen() {
  const { settings } = useAppData();
  const cloud = useCloud();
  const [draft, setDraft] = useState<CourseRatings>(settings.ratings);
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const setValue = (tee: TeeId, part: Part, key: keyof Rating, raw: string) => {
    const value = Number(raw);
    setSaved(false);
    setDraft((d) => {
      const t = d[tee];
      const next =
        part === 'full' ? { ...t, [key]: value } : { ...t, [part]: { ...t[part], [key]: value } };
      return { ...d, [tee]: next };
    });
  };

  const valid = TEES.every((t) =>
    (['full', 'front', 'back'] as Part[]).every((p) => {
      const r = readRating(draft[t.id], p);
      return r.courseRating > 0 && r.slope >= 55 && r.slope <= 155;
    }),
  );

  const save = () => {
    actions.updateSettings({ ratings: draft, ratingsConfirmed: true });
    setSaved(true);
  };

  const exportData = async () => {
    const data = getAppData();
    const name = `lakewood-golf-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([JSON.stringify(data, null, 2)], name, { type: 'application/json' });
    // Phones: open the share sheet so the file can go to Files, iCloud Drive,
    // Google Drive or a chat. Downloads are unreliable in Home Screen apps.
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Lakewood golf backup' });
        setMessage(`Backup of ${data.rounds.length} rounds shared.`);
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setMessage(`Backup failed: ${(e as Error).message}`);
      }
      return;
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
    setMessage(`Backup of ${data.rounds.length} rounds saved.`);
  };

  const importData = async (file: File) => {
    try {
      const data = parseAppData(JSON.parse(await file.text()));
      if (!window.confirm(`Replace all current rounds with the ${data.rounds.length} rounds in this backup? If you are signed in, this also replaces them in your account.`)) return;
      actions.replaceAll(data);
      setDraft(data.settings.ratings);
      setMessage(`Imported ${data.rounds.length} rounds.`);
    } catch (e) {
      setMessage(`Import failed: ${(e as Error).message}`);
    }
  };

  return (
    <div className="screen">
      <h1>Settings</h1>

      <section>
        <h2>Account &amp; cloud backup</h2>
        <AccountSection />
      </section>

      <section>
        <h2>Course & Slope Ratings</h2>
        <p className="muted small">
          The handicap formula uses each tee's <strong>Course Rating</strong> and <strong>Slope Rating</strong>. The
          defaults come from NGAP (matched by yardage). Silver isn't rated by NGAP, so it is estimated between Blue
          and White. 9-hole rounds use half the 18-hole Course Rating and the same Slope. Edit them here if the club
          publishes new values.
          {settings.ratingsConfirmed && (
            <>
              {' '}
              <strong>You are using your own saved values.</strong>
            </>
          )}
        </p>

        {TEES.map((tee) => (
          <div className="card rating-card" key={tee.id}>
            <div className="rating-head">
              <TeeBadge teeId={tee.id} />
              <span className="muted small rating-source">{RATING_SOURCE[tee.id]}</span>
            </div>
            <div className="rating-grid">
              <span />
              <span className="muted small">Rating</span>
              <span className="muted small">Slope</span>
              {(['full', 'front', 'back'] as Part[]).map((part) => {
                const r = readRating(draft[tee.id], part);
                const label = part === 'full' ? '18 holes' : part === 'front' ? 'Front 9' : 'Back 9';
                return (
                  <div className="rating-row" key={part}>
                    <span>{label}</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      aria-label={`${tee.name} ${label} course rating`}
                      value={Number.isFinite(r.courseRating) ? r.courseRating : ''}
                      onChange={(e) => setValue(tee.id, part, 'courseRating', e.target.value)}
                    />
                    <input
                      type="number"
                      inputMode="numeric"
                      step="1"
                      aria-label={`${tee.name} ${label} slope rating`}
                      value={Number.isFinite(r.slope) ? r.slope : ''}
                      onChange={(e) => setValue(tee.id, part, 'slope', e.target.value)}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        {!valid && <p className="warning">Slope must be between 55 and 155 and Course Rating must be positive.</p>}
        <div className="button-row">
          <button type="button" className="btn btn--primary" disabled={!valid} onClick={save}>
            Save ratings
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setDraft(structuredClone(DEFAULT_RATINGS));
              setSaved(false);
            }}
          >
            Reset to defaults
          </button>
        </div>
        {saved && <p className="success">Saved. Your handicap has been recalculated.</p>}
      </section>

      <section>
        <h2>Install app</h2>
        <InstallApp variant="settings" />
      </section>

      <section>
        <h2>Backup</h2>
        <p className="muted small">
          {cloud.user
            ? 'You are signed in, so your rounds are backed up to your cloud account. A backup file is an extra copy you keep yourself.'
            : 'Without signing in, rounds are stored only on this device, in this browser. Save a backup now and then, or to move to another phone.'}
        </p>
        {!cloud.user && (
          <p className="notice small">
            <strong>iPhone / iPad:</strong> the Home Screen app keeps its own rounds, separate from Safari. Removing the
            Home Screen icon deletes them. Sign in above, or save a backup before you remove or re-add the icon.
          </p>
        )}
        <div className="button-row">
          <button type="button" className="btn" onClick={() => void exportData()}>
            Save backup
          </button>
          <button type="button" className="btn" onClick={() => fileInput.current?.click()}>
            Import backup
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void importData(file);
              e.target.value = '';
            }}
          />
        </div>
        {message && <p className="muted">{message}</p>}
      </section>

      <section>
        <h2>About the handicap</h2>
        <p className="muted small">
          NGAP uses the World Handicap System. This app follows the same rules: Net Double Bogey hole caps, Score
          Differential = 113 ÷ Slope × (Adjusted Gross Score − Course Rating), average of the best 8 of your last 20
          differentials (fewer while you have under 20 scores), Exceptional Score Reduction, and soft/hard caps. A
          9-hole score is combined with an expected 9-hole score from your current index (an approximation, because
          the official table is not published). Until you have an index, two 9-hole scores are paired. The
          Playing Conditions Calculation is assumed to be 0. Your official NGAP index may differ slightly.
        </p>
      </section>

      <section>
        <h2>Danger zone</h2>
        <button
          type="button"
          className="btn btn--danger"
          onClick={() => {
            if (window.confirm('Delete ALL rounds and settings? If you are signed in, they are also deleted from your account and your other devices.')) {
              actions.resetAll();
              setDraft(structuredClone(DEFAULT_RATINGS));
            }
          }}
        >
          Delete all data
        </button>
      </section>
    </div>
  );
}
