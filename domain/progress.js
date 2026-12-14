(function (root, name, factory) {
  const need = (n) => (typeof module === 'object' && module.exports) ? require(n.path) : root.A360[n.name];
  const mod = factory(need);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.A360 = root.A360 || {}; root.A360[name] = mod; }
})(typeof self !== 'undefined' ? self : this, 'progress', function (need) {
  const training = need({ name: 'training', path: './training.js' });
  const workouts = need({ name: 'workouts', path: './workouts.js' });
  const DAY_MS = 86400000;

  const TEXTS = {
    deficitStrong: 'Deine Kraft sinkt. Prüfe Schlaf und Eiweiß. Hält es an, kann die App vorschlagen, das Defizit zu verkleinern.',
    strongDown: 'Deine Kraft sinkt. Prüfe Schlaf, Stress und Erholung.',
    weightDownStrengthKept: 'Gewicht sinkt, Kraft bleibt. Das ist ein gutes Zeichen. Ob es Fett oder Muskeln sind, kann die App nicht messen.',
    recomp: 'Gewicht gleich, Taille kleiner, Kraft steigt: Möglicherweise weniger Fett und mehr Muskeln. Messen kann die App das nicht.',
    waistGrows: 'Die Taille wächst deutlich mit. Ein etwas kleinerer Überschuss reicht meist.'
  };

  function dayNumber(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
    if (!m) return NaN;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY_MS);
  }

  function num(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    if (typeof v !== 'string') return null;
    const t = v.trim().replace(',', '.');
    if (t === '') return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }

  const round = (x, step) => {
    const r = Math.sign(x) * Math.round(Math.abs(x) / step) * step;
    return Object.is(r, -0) || r === 0 ? 0 : Math.round(r * 1000) / 1000;
  };

  // Fenster als Tagesabstand zum Ende (<= 0): { end, startRel }
  function windowOf(dateIso, opts, defaultDays) {
    const end = dayNumber((opts && opts.to) || dateIso);
    const from = opts && opts.from ? dayNumber(opts.from) : end - (defaultDays - 1);
    return { end, startRel: from - end };
  }

  // V0: Wochen zählen rückwärts ab Ende; Woche 0 = Ende und die 6 Tage davor. Wochen ohne Wert fallen weg.
  function weeklyMeans(markers, dateIso, weeks) {
    const end = dayNumber(dateIso);
    const buckets = new Map();
    for (const m of markers || []) {
      const kg = m ? num(m.weight) : null;
      if (kg === null) continue;
      const rel = dayNumber(m.date) - end;
      if (!Number.isFinite(rel) || rel > 0) continue;
      const w = Math.floor(-rel / 7);
      if (w >= weeks) continue;
      const b = buckets.get(w) || { sum: 0, n: 0 };
      b.sum += kg; b.n += 1;
      buckets.set(w, b);
    }
    return [...buckets.keys()].sort((a, b) => a - b)
      .map((w) => ({ week: w, midDay: -(7 * w + 3), kg: buckets.get(w).sum / buckets.get(w).n, n: buckets.get(w).n }));
  }

  // V1
  function weightTrend28(markers, dateIso, opts) {
    const minSpan = (opts && opts.minSpanDays) || 14;
    const minWeeks = (opts && opts.minWeeks) || 2;
    const win = windowOf(dateIso, opts, 28);
    const endIso = (opts && opts.to) || dateIso;
    const weeks = Math.ceil((-win.startRel + 1) / 7);
    const inWin = [];
    for (const m of markers || []) {
      const kg = m ? num(m.weight) : null;
      if (kg === null) continue;
      const rel = dayNumber(m.date) - win.end;
      if (Number.isFinite(rel) && rel <= 0 && rel >= win.startRel) inWin.push(rel);
    }
    if (inWin.length < 4) return null;
    if (Math.max(...inWin) - Math.min(...inWin) < minSpan) return null;
    const wm = weeklyMeans((markers || []).filter((m) => {
      const rel = dayNumber(m && m.date) - win.end;
      return rel >= win.startRel;
    }), endIso, weeks);
    if (wm.length < Math.max(2, minWeeks)) return null;
    const n = wm.length;
    const mx = wm.reduce((s, p) => s + p.midDay, 0) / n;
    const my = wm.reduce((s, p) => s + p.kg, 0) / n;
    let sxx = 0, sxy = 0;
    for (const p of wm) { sxx += (p.midDay - mx) ** 2; sxy += (p.midDay - mx) * (p.kg - my); }
    if (sxx === 0 || my <= 0) return null;
    const slope = sxy / sxx;
    const newest = wm[0], oldest = wm[n - 1];
    return {
      pctPerWeek: round(slope * 7 / my * 100, 0.1),
      kgChange: round(slope * (newest.midDay - oldest.midDay), 0.1),
      latestKg: round(newest.kg, 0.1),
      n: inWin.length,
      weeks: n
    };
  }

  // V2
  function waistTrend28(markers, dateIso, opts) {
    const win = windowOf(dateIso, opts, 28);
    const list = [];
    for (const m of markers || []) {
      const cm = m ? num(m.waist) : null;
      if (cm === null) continue;
      const rel = dayNumber(m.date) - win.end;
      if (Number.isFinite(rel) && rel <= 0 && rel >= win.startRel) list.push({ rel, cm });
    }
    if (list.length < 2) return null;
    list.sort((a, b) => a.rel - b.rel);
    const first = list[0], last = list[list.length - 1];
    if (last.rel - first.rel < 14) return null;
    const cmChange = round(last.cm - first.cm, 0.5);
    return {
      cmChange,
      latestCm: last.cm,
      direction: Math.abs(cmChange) <= 2 ? 'same' : (cmChange < 0 ? 'down' : 'up')
    };
  }

  const normName = (x) => String(x || '').trim().toLowerCase();

  // V3: gültige Arbeitssätze einer Übung mit e1RM; Test-, Re-Test-, Reha-Übungen und Aufwärmsätze zählen nicht.
  function validE1rms(ex) {
    if (!ex || ex.intro || ex.retest || ex.rehab) return [];
    const out = [];
    for (const st of ex.sets || []) {
      if (!st || st.done !== true || st.warmup || st.testSet) continue;
      const kg = num(st.kg), reps = num(st.reps);
      if (kg === null || kg <= 0 || reps === null || !Number.isInteger(reps) || reps < 1 || reps > 10) continue;
      const v = training.e1rm(kg, reps, st.rir);
      if (v !== null) out.push(v);
    }
    return out;
  }

  function strengthTrend(sessions, dateIso, opts) {
    const end = dayNumber((opts && opts.to) || dateIso);
    const start = opts && opts.from ? dayNumber(opts.from) : end - 55;
    const aEnd = start + 13, bStart = end - 13;
    const list = [];
    for (const s of sessions || []) {
      if (!workouts.countsAsStrength(s)) continue;
      const d = dayNumber(s.date);
      if (Number.isFinite(d) && d <= end) list.push({ d, s });
    }
    list.sort((a, b) => a.d - b.d);

    const ex = new Map();
    for (const { d, s } of list) {
      for (const e of s.exercises || []) {
        if (!e || e.intro || e.retest || e.rehab) continue;
        const key = normName(e.name);
        if (!key) continue;
        const rec = ex.get(key) || { name: String(e.name).trim(), before: false, a: [], b: [], sets: 0 };
        if (d < start) { rec.before = true; ex.set(key, rec); continue; }
        const vals = validE1rms(e);
        if (vals.length) {
          const best = Math.max(...vals);
          if (d <= aEnd) rec.a.push(best);
          if (d >= bStart) rec.b.push(best);
          rec.sets += vals.length;
        }
        ex.set(key, rec);
      }
    }

    let exercises = [];
    for (const rec of ex.values()) {
      if (rec.a.length < 2 || rec.b.length < 2) continue;
      const pct = round((Math.max(...rec.b) / Math.max(...rec.a) - 1) * 100, 0.1);
      exercises.push({ name: rec.name, pct, direction: pct > 3 ? 'up' : (pct < -3 ? 'down' : 'same'), isNew: !rec.before, sets: rec.sets });
    }
    if (!exercises.length) return null;

    // Gesamtrichtung: mehr als die Hälfte der zählenden Übungen; neue Übungen zählen nicht für "schwächer"
    const total = exercises.length;
    const up = exercises.filter((x) => x.direction === 'up').length;
    const down = exercises.filter((x) => x.direction === 'down' && !x.isNew).length;
    let direction = up * 2 > total ? 'up' : (down * 2 > total ? 'down' : 'same');

    // Unterdrückung von "schwächer"
    let suppressed = null;
    if (opts && opts.inTaper) suppressed = 'taper';
    if (!suppressed) {
      const reasons = (opts && opts.pauseReasons) || [];
      if (reasons.some((r) => r && r.reason && r.reason !== 'frei' && dayNumber(r.since) >= start && dayNumber(r.since) <= end)) suppressed = 'pauseReason';
    }
    if (!suppressed) {
      const days = [...new Set(list.filter((x) => x.d >= start).map((x) => x.d))];
      for (let i = 1; i < days.length; i++) if (days[i] - days[i - 1] > 14) { suppressed = 'pause'; break; }
    }
    if (suppressed && direction === 'down') direction = 'same';

    exercises.sort((x, y) => y.sets - x.sets);
    exercises = exercises.slice(0, 5).map((x) => ({ name: x.name, pct: x.pct, direction: x.direction, isNew: x.isNew }));
    return { direction, suppressed, exercises };
  }

  // V4 (Praxisregel), V5: Schutzgruppen bekommen nie eine Einschätzung.
  function reading(trends, mode, protectedGroup) {
    if (protectedGroup) return null;
    const { weight, waist, strength } = trends || {};
    const usable = strength && !strength.suppressed ? strength : null;
    if (usable && usable.direction === 'down') {
      return mode === 'deficit' ? { id: 'strengthDownDeficit', text: TEXTS.deficitStrong } : { id: 'strengthDown', text: TEXTS.strongDown };
    }
    if (weight && weight.pctPerWeek <= -0.25 && usable) return { id: 'weightDownStrengthKept', text: TEXTS.weightDownStrengthKept };
    if (weight && Math.abs(weight.pctPerWeek) < 0.25 && waist && waist.direction === 'down' && usable && usable.direction === 'up') {
      return { id: 'recomp', text: TEXTS.recomp };
    }
    if (mode === 'surplus' && waist && waist.cmChange >= 3) return { id: 'waistGrows', text: TEXTS.waistGrows };
    return null;
  }

  return { weeklyMeans, weightTrend28, waistTrend28, strengthTrend, reading, TEXTS };
});
