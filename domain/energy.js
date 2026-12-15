(function (root, name, factory) {
  const need = (n) => (typeof module === 'object' && module.exports) ? require(n.path) : root.A360[n.name];
  const mod = factory(need);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.A360 = root.A360 || {}; root.A360[name] = mod; }
})(typeof self !== 'undefined' ? self : this, 'energy', function (need) {
  const PAL_LEVELS = [1.4, 1.6, 1.8, 2.1];
  const DAY_MS = 86400000;

  function dayNumber(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
    if (!m) return NaN;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY_MS);
  }

  function ageOn(birthYear, dateIso) {
    return Number(String(dateIso).slice(0, 4)) - birthYear;
  }

  function bmr({ kg, heightCm, age, sex, ffmKg }) {
    const male = sex === 'm';
    if (Number.isFinite(ffmKg) && age >= 18) {
      return { kcal: 500 + 22 * ffmKg, method: 'cunningham', source: 'cunningham1980' };
    }
    if (age >= 18 && age <= 35) {
      const kcal = 11.936 * kg + 587.728 * (heightCm / 100) - 8.129 * age + 191.027 * (male ? 1 : 0) + 29.279;
      return { kcal, method: 'tenHaaf', source: 'tenHaaf2014' };
    }
    const kcal = male
      ? 66.47 + 13.75 * kg + 5 * heightCm - 6.76 * age
      : 655.1 + 9.6 * kg + 1.85 * heightCm - 4.68 * age;
    return { kcal, method: 'harrisBenedict', source: 'istG' };
  }

  // Zählregel kommt aus domain/workouts.js und domain/load.js; energy.js lädt früher, daher Auflösung zur Laufzeit.
  function defaultCounts() {
    const isNode = typeof module === 'object' && module.exports;
    const w = isNode ? require('./workouts.js') : root.A360 && root.A360.workouts;
    const l = isNode ? require('./load.js') : root.A360 && root.A360.load;
    return { countsAsSession: w.countsAsSession, minutes: w.minutes, isWalkWithoutEffort: l && l.isWalkWithoutEffort };
  }

  function windowCount(sessions, dateIso, keep) {
    const end = dayNumber(dateIso);
    let n = 0;
    for (const s of sessions || []) {
      if (!s) continue;
      const d = dayNumber(s.date);
      if (!(d >= end - 27 && d <= end)) continue;
      if (keep(s)) n++;
    }
    // Praxisregel (Stufe 1): gleitender Übergang statt Sprung. Bis 8 Einheiten 0, ab 16 Einheiten 0,3, dazwischen linear.
    return Math.round(0.3 * Math.min(1, Math.max(0, (n - 8) / 8)) * 100) / 100;
  }

  // Zählt: gezählte Einheit (Z1), mindestens 30 Minuten, nicht Gehen/Wandern ohne Anstrengungsangabe.
  function palBonus(sessions, dateIso, counts) {
    let c;
    try { c = counts || defaultCounts(); } catch (e) { return 0; }
    if (!c || typeof c.countsAsSession !== 'function' || typeof c.minutes !== 'function') return 0;
    const walk = c.isWalkWithoutEffort || (() => false);
    // P6 Karte 3: Der Sportblock zählt nicht für den Bewegungszuschlag.
    return windowCount(sessions, dateIso, (s) => c.countsAsSession(s) && c.minutes(s) >= 30 && !walk(s) && !(s && s.block === 'sport'));
  }

  // legacyBonus: alte Regel (jede Einheit mit numerischer Dauer ab 30 Minuten).
  function palBonusDetail(sessions, dateIso, counts) {
    return {
      bonus: palBonus(sessions, dateIso, counts),
      legacyBonus: windowCount(sessions, dateIso, (s) => Number.isFinite(s.duration) && s.duration >= 30)
    };
  }

  // Bedarf = Grundumsatz x Faktor + Zuschlag; der Zuschlag in kcal wird auf 50 gerundet (wie engine/context.js).
  function tdee(bmrKcal, pal, bonus) {
    return bmrKcal * pal + Math.round(bmrKcal * bonus / 50) * 50;
  }

  return { ageOn, bmr, palBonus, palBonusDetail, tdee, PAL_LEVELS };
});
