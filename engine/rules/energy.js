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

  // Schutzgruppen V5: Schwangerschaft, Stillzeit, kürzlich entbunden, unter 18, empfohlene Abklärung und Warnzeichen (S1, S1b, S2, S3, S4).
  function protectedGroup(sf) {
    if (!sf) return false;
    if (sf.pregnant) return true;
    const all = (sf.reasons || []).concat(sf.notes || []);
    return all.some((x) => x && typeof x.id === 'string' && (x.id.startsWith('S1') || x.id === 'S2' || x.id === 'S3' || x.id === 'S4'));
  }

  // Alter bekannt: Geburtsjahr oder Altersangabe aus der Einwilligung (wie index.html ageKnown früher).
  function ageKnown(input) {
    const by = input && input.nutrition && input.nutrition.body && input.nutrition.body.birthYear;
    const c = input && input.consent;
    return (typeof by === 'number' && Number.isFinite(by)) || !!(c && (c.ageGroup === 'adult' || c.ageGroup === 'minor'));
  }

  // Schutzgruppe einschließlich unbekanntem Alter. Eine Funktion für Verlauf, Rückblick, Taille/Größe und den Wiege-Tipp (Regel 8).
  function protectedView(ctx) {
    return protectedGroup(ctx && ctx.safety) || !(ctx && ctx.ageKnown === true);
  }

  // S1, S1b, S1t: Schwangerschaft, Stillzeit, kürzlich entbunden (auch Check-up-Angabe).
  function pregnancyGroup(sf) {
    if (!sf) return false;
    if (sf.pregnant) return true;
    return (sf.reasons || []).concat(sf.notes || []).some((x) => x && typeof x.id === 'string' && x.id.startsWith('S1'));
  }

  // E6g nie in den Schutzgruppen, im Taper (S7) oder bei gesperrtem Überschuss.
  function gainAllowed(ctx) {
    const sf = ctx.safety || {};
    if (sf.noSurplus || protectedGroup(sf)) return false;
    return !(sf.reasons || []).concat(sf.notes || []).some((x) => x && x.id === 'S7');
  }

  // Tage, seit denen das Defizit ununterbrochen aktiv ist. Beginn ist das Spätere von: Anlage oder letzte Anpassung,
  // Wiedereintritt (weightLoss.resumedAt, gesetzt von nutritionUI.syncWeightLoss), Tag der ärztlichen Abklärung
  // (Ende von S3) und dem Tag nach dem letzten gesperrten Tag aus datumsabhängigen Sperren (Taper, nach der Geburt,
  // unter 18) in den letzten 14 Tagen.
  function deficitDays(wl, input, dateIso) {
    const today = dayNumber(dateIso);
    const refs = [wl.adjustedAt || wl.since, wl.resumedAt].map(dayNumber).filter(Number.isFinite);
    const h = input && input.setupProfile && input.setupProfile.health;
    if (h && Array.isArray(h.answers) && (h.answers[3] === true || h.answers[4] === true) && h.clearedAt) {
      const c = dayNumber(h.clearedAt);
      if (Number.isFinite(c)) refs.push(c);
    }
    if (!refs.length || !Number.isFinite(today)) return 0;
    let start = Math.max(...refs);
    for (let d = Math.max(start, today - 14); d < today; d++) {
      const iso = new Date(d * DAY_MS).toISOString().slice(0, 10);
      if (safety.evaluate(input, iso).noDeficit) start = d + 1;
    }
    return today - start;
  }

  function evaluate(ctx, input, dateIso) {
    if (!ctx || !ctx.energy) return [];
    const recs = [];
    const wl = input && input.nutrition && input.nutrition.weightLoss;
    const goal = input && input.setupProfile && input.setupProfile.goal;
    // Trend über 2 Wochen (progress.weightTrend 14). Schwellen auf dem auf 0,1 gerundeten Wert, der auch angezeigt wird.
    const tr = ctx.trend;
    const trendOk = !!tr && Number.isFinite(tr.pctPerWeek);
    const rate = trendOk ? Math.round(tr.pctPerWeek * 10) / 10 : null;

    if (wl) {
      const slow = goal === 'hypertrophy' || goal === 'sport';
      recs.push(rec('E4', 'body', 10, {
        text: 'Startwert für ' + (slow ? '0,5' : '0,7') + ' % pro Woche. Nach zwei Wochen prüft die App den Verlauf.',
        reason: 'Ein langsames Tempo kann helfen, Muskeln zu erhalten, und die Rechnung ist nur eine Schätzung, die der Verlauf bestätigen muss.',
        sources: ['garthe2011', 'helms2014', 'murphyKoehler2022', 'hall2011'],
        evidence: 'A', kind: 'Startwert (Schätzung)', needsDeficit: true,
      }));
    }

    if (ctx.energy.mode === 'surplus') {
      recs.push(rec('E5', 'body', 10, {
        text: 'Startwert für Muskelaufbau: 10 % über Bedarf (Bereich 10 bis 20 %).',
        reason: 'Ein kleiner Überschuss kann für den Muskelaufbau reichen, ein größerer kann eher zu mehr Fett führen.',
        sources: ['iraki2019'], evidence: 'B', kind: 'Startwert (Schätzung)', needsDeficit: false,
      }));
    }

    if (ctx.energy.mode === 'deficit' && wl && trendOk) {
      // "Seit zwei Wochen" gilt nur, wenn das Defizit seit mindestens 14 Tagen ununterbrochen aktiv ist (Regel 8, wie E6g).
      if (deficitDays(wl, input, dateIso) >= 14 && -rate < 0.5) {
        const canCut = ctx.energy.deficit + STEP <= safety.MAX_DEFICIT;
        recs.push(rec('E6', 'body', 50, Object.assign(canCut ? {
          text: 'Seit zwei Wochen geht es langsamer als 0,5 % pro Woche. Vorschlag: 150 kcal weniger pro Tag.',
          reason: 'Der Gewichtstrend aus den Wochenmitteln der letzten 2 Wochen liegt unter dem Zielbereich, deshalb darf das Defizit etwas größer werden.',
          action: { type: 'adjustKcal', delta: -STEP },
        } : {
          text: 'Das Defizit ist schon am oberen Limit von 500 kcal. Mehr Geduld statt weniger Essen.',
          reason: 'Bei Krafttrainierenden kann ein Defizit von mehr als 500 kcal am Tag den Aufbau von Muskelmasse bremsen, deshalb gibt es hier keinen weiteren Vorschlag.',
          action: null,
        }, { sources: canCut ? ['hall2011', 'helms2014'] : ['hall2011', 'helms2014', 'murphyKoehler2022'], evidence: 'C', kind: 'Erfahrungswert', needsDeficit: true })));
      }
    }

    const gain = input && input.nutrition && input.nutrition.gain;
    if (ctx.energy.mode === 'surplus' && gain && !gain.inactiveSince && !wl && gainAllowed(ctx)) {
      // Wartezeit ab Anlage, letzter Anpassung oder Wiedereintritt in den Überschuss (resumedAt), je nachdem, was später ist.
      const refs = [gain.adjustedAt || gain.since, gain.resumedAt].map(dayNumber).filter(Number.isFinite);
      const ref = refs.length ? Math.max(...refs) : NaN;
      const t = progress.weightTrend(input.markers, dateIso, 28, { minSpanDays: 21, minWeeks: 3 });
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
            reason: 'Beim Muskelaufbau soll das Gewicht langsam steigen. Sinkt es im Gewichtstrend der letzten 28 Tage, wird das Energieziel vermutlich nicht erreicht.',
            sources: ['iraki2019'], evidence: 'C', kind: 'Erfahrungswert', needsDeficit: false, action: null,
          }));
        } else if (t.pctPerWeek > 0.5) {
          if (adj - STEP >= 0) {
            recs.push(rec('E6g', 'body', 50, {
              text: 'Du nimmst schneller zu als 0,5 % pro Woche. Vorschlag: 150 kcal weniger pro Tag.',
              reason: 'Im Gewichtstrend der letzten 28 Tage liegt die Zunahme über dem Zielbereich von 0,25 bis 0,5 % pro Woche. Ein kleinerer Überschuss kann weniger Fett bringen.',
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
              reason: 'Im Gewichtstrend der letzten 28 Tage liegt die Zunahme unter dem Zielbereich von 0,25 bis 0,5 % pro Woche. Der Überschuss bleibt danach höchstens 20 % über dem Bedarf.',
              sources: ['iraki2019', 'hall2011'], evidence: 'C', kind: 'Erfahrungswert', needsDeficit: false,
              action: { type: 'adjustKcal', delta: STEP },
            }));
          } else {
            recs.push(rec('E6g', 'body', 50, {
              text: 'Der Überschuss ist schon bei 20 %. Mehr kann eher zu mehr Fett führen.',
              reason: 'Über 20 % Überschuss kann eher zu mehr Fett führen, deshalb gibt es hier keinen weiteren Vorschlag.',
              sources: ['iraki2019'], evidence: 'C', kind: 'Erfahrungswert', needsDeficit: false, action: null,
            }));
          }
        }
      }
    }

    // S5 nur bei Abnahme. In Schwangerschaft, Stillzeit und nach der Geburt kein Hinweis (Paket G).
    if (wl && trendOk && -rate >= 1.0 && !pregnancyGroup(ctx.safety)) {
      if (protectedGroup(ctx.safety)) {
        // Schutzgruppen (unter 18, Warnzeichen, Abklärung): keine Rate und keine Essensmenge, nur der Hinweis auf Abklärung.
        recs.push(rec('S5', 'health', 80, {
          text: 'Du nimmst schnell ab, obwohl kein Defizit geplant ist. Lass das ärztlich abklären.',
          reason: 'In deiner Situation nennt die App keine Rate und keine Essensmenge. Eine schnelle Abnahme kann ärztlich abgeklärt werden.',
          sources: [], evidence: 'C', kind: 'Erfahrungswert', needsDeficit: false,
        }));
      } else if (ctx.energy.mode !== 'deficit') {
        // P6b/P6c: kein Befehl zum Essen. Erhöhung nur als Vorschlag mit Übernehmen (Regel 3), höchstens 300 kcal,
        // frühestens 14 Tage nach der letzten Übernahme. Gespeichert in nutrition.maintain.
        const mt = input && input.nutrition && input.nutrition.maintain;
        const mtOn = mt && wl && mt.since === wl.since;
        const mtKcal = mtOn && Number.isFinite(mt.adjustKcal) ? mt.adjustKcal : 0;
        const mtAdj = mtOn ? dayNumber(mt.adjustedAt) : NaN;
        const mtCool = Number.isFinite(mtAdj) && dayNumber(dateIso) - mtAdj < 14;
        const offer = mtKcal + STEP <= 300 && !mtCool;
        const base = ((ctx.safety && ctx.safety.reasons) || []).some((x) => x && x.id === 'S7' && /^In der Saison/.test(x.text))
          ? 'Du nimmst schnell ab, obwohl in der Saison kein Defizit geplant ist. Das kann auf zu wenig Energie hindeuten. Lass das ärztlich abklären.'
          : 'Du nimmst schnell ab, obwohl kein Defizit geplant ist. Das kann auf zu wenig Energie hindeuten. Lass das ärztlich abklären.';
        recs.push(rec('S5', 'health', 80, {
          text: offer ? base + ' Vorschlag: ' + STEP + ' kcal mehr pro Tag.' : base,
          action: offer ? { type: 'adjustKcal', delta: STEP, target: 'maintain' } : null,
          reason: 'Mehr als 1 % pro Woche im Gewichtstrend der letzten 2 Wochen liegt über dem üblichen Bereich. Ohne eingeplantes Defizit kann eine ärztliche Abklärung sinnvoll sein.',
          sources: ['helms2014'], evidence: 'A', kind: 'Erfahrungswert', needsDeficit: false,
        }));
      } else {
        const adj = dayNumber(wl.adjustedAt);
        const cooling = Number.isFinite(adj) && dayNumber(dateIso) - adj < 14;
        if (!cooling) {
          recs.push(rec('S5', 'health', 80, {
            text: 'Du nimmst schneller ab als 1 % pro Woche. Vorschlag: 150 kcal mehr pro Tag.',
            reason: 'Mehr als 1 % pro Woche im Gewichtstrend der letzten 2 Wochen liegt über dem üblichen Bereich. Dabei können eher Muskeln verloren gehen.',
            sources: ['helms2014'], evidence: 'A', kind: 'Erfahrungswert',
            action: { type: 'adjustKcal', delta: STEP }, needsDeficit: false,
          }));
        }
      }
    }
    return recs;
  }

  return { evaluate, protectedGroup, protectedView, pregnancyGroup, ageKnown };
});
