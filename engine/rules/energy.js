(function (root, name, factory) {
  const need = (n) => (typeof module === 'object' && module.exports) ? require(n.path) : root.A360[n.name];
  const mod = factory(need);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.A360 = root.A360 || {}; root.A360[name] = mod; }
})(typeof self !== 'undefined' ? self : this, 'energyRules', function (need) {
  const safety = need({ name: 'safety', path: '../safety.js' });
  const progress = need({ name: 'progress', path: '../../domain/progress.js' });
  const DAY_MS = 86400000;
  const STEP = 150;

  function dayNumber(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
    if (!m) return NaN;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY_MS);
  }

  const rec = (id, category, priority, o) => Object.assign({ id, category, priority, action: null }, o);

  // Schutzgruppen V5: Schwangerschaft, Stillzeit, kürzlich entbunden, unter 18 und Warnzeichen (S1, S1b, S2, S4).
  function protectedGroup(sf) {
    if (!sf) return false;
    if (sf.pregnant) return true;
    const all = (sf.reasons || []).concat(sf.notes || []);
    return all.some((x) => x && typeof x.id === 'string' && (x.id.startsWith('S1') || x.id === 'S2' || x.id === 'S4'));
  }

  // E6g nie in den Schutzgruppen, im Taper (S7) oder bei gesperrtem Überschuss.
  function gainAllowed(ctx) {
    const sf = ctx.safety || {};
    if (sf.noSurplus || protectedGroup(sf)) return false;
    return !(sf.reasons || []).concat(sf.notes || []).some((x) => x && x.id === 'S7');
  }

  function evaluate(ctx, input, dateIso) {
    if (!ctx || !ctx.energy) return [];
    const recs = [];
    const wl = input && input.nutrition && input.nutrition.weightLoss;
    const goal = input && input.setupProfile && input.setupProfile.goal;
    const tr = ctx.trend;
    const trendOk = !!tr && tr.n >= 3;

    if (wl) {
      const slow = goal === 'hypertrophy' || goal === 'sport';
      recs.push(rec('E4', 'body', 10, {
        text: 'Startwert für ' + (slow ? '0,5' : '0,7') + ' % pro Woche. Nach zwei Wochen prüft die App den Verlauf.',
        reason: 'Ein langsames Tempo schützt die Muskeln, und die Rechnung ist nur eine Schätzung, die der Verlauf bestätigen muss.',
        sources: ['garthe2011', 'helms2014', 'murphyKoehler2022', 'hall2011'],
        evidence: 'A', kind: 'Startwert (Schätzung)', needsDeficit: true,
      }));
    }

    if (ctx.energy.mode === 'surplus') {
      recs.push(rec('E5', 'body', 10, {
        text: 'Startwert für Muskelaufbau: 10 % über Bedarf (Bereich 10–20 %).',
        reason: 'Ein kleiner Überschuss reicht für den Muskelaufbau, ein größerer setzt vor allem Fett an.',
        sources: ['iraki2019'], evidence: 'B', kind: 'Startwert (Schätzung)', needsDeficit: false,
      }));
    }

    if (ctx.energy.mode === 'deficit' && wl && trendOk) {
      const ref = dayNumber(wl.adjustedAt || wl.since);
      if (Number.isFinite(ref) && dayNumber(dateIso) - ref >= 14 && -tr.pctPerWeek < 0.5) {
        const canCut = ctx.energy.deficit + STEP <= safety.MAX_DEFICIT;
        recs.push(rec('E6', 'body', 50, Object.assign(canCut ? {
          text: 'Seit zwei Wochen geht es langsamer als 0,5 % pro Woche. Vorschlag: 150 kcal weniger pro Tag.',
          reason: 'Der Verlauf liegt seit mindestens zwei Wochen unter dem Zielbereich, deshalb darf das Defizit etwas größer werden.',
          action: { type: 'adjustKcal', delta: -STEP },
        } : {
          text: 'Das Defizit ist schon am oberen Limit von 500 kcal. Mehr Geduld statt weniger Essen.',
          reason: 'Mehr als 500 kcal Defizit am Tag gehen auf Kosten von Muskeln und Gesundheit, deshalb gibt es hier keinen weiteren Vorschlag.',
          action: null,
        }, { sources: canCut ? ['hall2011', 'helms2014'] : ['hall2011', 'helms2014', 'murphyKoehler2022'], evidence: 'C', kind: 'Erfahrungswert', needsDeficit: true })));
      }
    }

    const gain = input && input.nutrition && input.nutrition.gain;
    if (ctx.energy.mode === 'surplus' && gain && !wl && gainAllowed(ctx)) {
      const ref = dayNumber(gain.adjustedAt || gain.since);
      const t = progress.weightTrend28(input.markers, dateIso, { minSpanDays: 21, minWeeks: 3 });
      if (Number.isFinite(ref) && dayNumber(dateIso) - ref >= 28 && t && Number.isFinite(t.pctPerWeek)) {
        const ly = input.nutrition.liftingYears;
        const beginner = input.setupProfile && input.setupProfile.experience === 'beginner';
        const known = ly === 'lt1' || ly === '1to3' || ly === 'gt3';
        // Die ausdrückliche Antwort gewinnt; 'beginner' zählt nur, wenn liftingYears fehlt.
        const advanced = known ? ly === 'gt3' : !beginner;
        const adj = Number.isFinite(gain.adjustKcal) ? gain.adjustKcal : 0;
        const surplusKcal = ctx.energy.tdee * 0.10 + adj;
        if (t.pctPerWeek < 0) {
          recs.push(rec('E6g', 'body', 50, {
            text: 'Dein Gewicht sinkt, obwohl ein Überschuss eingeplant ist. Prüfe, ob du das Energieziel erreichst.',
            reason: 'Beim Muskelaufbau soll das Gewicht langsam steigen. Sinkt es seit mindestens vier Wochen, wird das Energieziel vermutlich nicht erreicht.',
            sources: ['iraki2019'], evidence: 'C', kind: 'Erfahrungswert', needsDeficit: false, action: null,
          }));
        } else if (t.pctPerWeek > 0.5) {
          if (adj - STEP >= 0) {
            recs.push(rec('E6g', 'body', 50, {
              text: 'Du nimmst schneller zu als 0,5 % pro Woche. Vorschlag: 150 kcal weniger pro Tag.',
              reason: 'Seit mindestens vier Wochen liegt die Zunahme über dem Zielbereich von 0,25 bis 0,5 % pro Woche. Ein kleinerer Überschuss setzt weniger Fett an.',
              sources: ['iraki2019', 'hall2011'], evidence: 'C', kind: 'Erfahrungswert', needsDeficit: false,
              action: { type: 'adjustKcal', delta: -STEP },
            }));
          }
        } else if (t.pctPerWeek < 0.25) {
          if (advanced) {
            if (!known) {
              recs.push(rec('E6g-exp', 'body', 40, {
                text: 'Trag unter „Angaben ändern“ ein, wie lange du schon trainierst. Dann kann die App auch bei zu langsamer Zunahme nachsteuern.',
                reason: 'Für Einsteiger und Mittelstufe liegt das Ziel bei 0,25 bis 0,5 % pro Woche. Ohne Angabe geht die App vorsichtig vor und schlägt bei langsamer Zunahme nichts vor.',
                sources: ['iraki2019'], evidence: 'C', kind: 'Erfahrungswert', needsDeficit: false,
              }));
            }
          } else if (surplusKcal + STEP <= ctx.energy.tdee * 0.20 + 1e-9) {
            recs.push(rec('E6g', 'body', 50, {
              text: 'Du nimmst langsamer zu als 0,25 % pro Woche. Vorschlag: 150 kcal mehr pro Tag.',
              reason: 'Seit mindestens vier Wochen liegt die Zunahme unter dem Zielbereich von 0,25 bis 0,5 % pro Woche. Der Überschuss bleibt danach höchstens 20 % über dem Bedarf.',
              sources: ['iraki2019', 'hall2011'], evidence: 'C', kind: 'Erfahrungswert', needsDeficit: false,
              action: { type: 'adjustKcal', delta: STEP },
            }));
          } else {
            recs.push(rec('E6g', 'body', 50, {
              text: 'Der Überschuss ist schon bei 20 %. Mehr bringt vor allem Fett.',
              reason: 'Über 20 % Überschuss setzt der Körper vor allem Fett an, deshalb gibt es hier keinen weiteren Vorschlag.',
              sources: ['iraki2019'], evidence: 'C', kind: 'Erfahrungswert', needsDeficit: false, action: null,
            }));
          }
        }
      }
    }

    if (wl && trendOk && -tr.pctPerWeek >= 1.0) {
      if (ctx.energy.mode !== 'deficit') {
        recs.push(rec('S5', 'health', 80, {
          text: 'Du nimmst schnell ab, obwohl gerade kein Defizit eingeplant ist. Iss mehr als den Startwert und lass es ärztlich abklären.',
          reason: 'Mehr als 1 % pro Woche gilt als zu schnell. Ohne eingeplantes Defizit sollte das ärztlich abgeklärt werden.',
          sources: ['helms2014'], evidence: 'A', kind: 'Erfahrungswert', needsDeficit: false,
        }));
      } else {
        const adj = dayNumber(wl.adjustedAt);
        const cooling = Number.isFinite(adj) && dayNumber(dateIso) - adj < 14;
        if (!cooling) {
          recs.push(rec('S5', 'health', 80, {
            text: 'Du nimmst schneller ab als 1 % pro Woche. Vorschlag: 150 kcal mehr pro Tag.',
            reason: 'Mehr als 1 % pro Woche gilt als zu schnell, weil dabei eher Muskeln verloren gehen.',
            sources: ['helms2014'], evidence: 'A', kind: 'Erfahrungswert',
            action: { type: 'adjustKcal', delta: STEP }, needsDeficit: false,
          }));
        }
      }
    }
    return recs;
  }

  return { evaluate, protectedGroup };
});
