// Turns saved Hevy shared-routine data into a routine file for Lift Log.
// node tools/hevy-routine.js out.json routine1.json [routine2.json ...]   Keep the results out of this public repo.
const fs = require('fs'), [out, ...files] = process.argv.slice(2);
const MU = {upper_back: 'middle back', abdominals: 'abdominals', lower_back: 'lower back', cardio: 'other', full_body: 'other'};
const KIND = {weight_reps: 'wr', reps_only: 'r', bodyweight_reps: 'r', bodyweight_weighted: 'r', duration: 't', distance_duration: 'dt'};
const T = {warmup: 'W', dropset: 'D', failure: 'F'};
const lb = kg => { const v = kg * 2.2046226218, q = Math.round(v * 4) / 4; return Math.abs(v - q) < 0.02 ? q : Math.round(v * 100) / 100; };
const routines = files.map(f => { const r = JSON.parse(fs.readFileSync(f)).routine; return {name: r.title, mode: 'last', ex: r.exercises.map(e => {
  if (!KIND[e.exercise_type]) console.warn('CHECK: unknown exercise type', e.exercise_type, e.title);
  if (e.superset_id != null) console.warn('CHECK: superset not supported', e.title);
  return {n: e.title, m: MU[e.muscle_group] || e.muscle_group, e: e.equipment_category === 'none' ? 'body only' : e.equipment_category, k: KIND[e.exercise_type] || 'wr', rest: e.rest_seconds || 0, note: e.notes || '',
    sets: e.sets.map(s => { if (s.rep_range) console.warn('note: rep range', e.title, JSON.stringify(s.rep_range)); const o = {t: T[s.indicator] || 'N'}; if (s.weight_kg) o.w = lb(s.weight_kg); if (s.reps) o.r = s.reps; if (s.distance_meters) o.d = Math.round(s.distance_meters / 16.09344) / 100; if (s.duration_seconds) o.s = s.duration_seconds; if (s.rpe) o.p = s.rpe; return o; })}; })}; });
fs.writeFileSync(out, JSON.stringify({pack: 'routines', routines}, null, 1));
for (const r of routines) { console.log(r.name); for (const e of r.ex) console.log(`  ${e.n} [${e.m}, ${e.e}, ${e.k}] rest ${e.rest}: ` + e.sets.map(s => `${s.t} ${s.w ?? '-'}x${s.r ?? '-'}${s.d ? ` ${s.d}mi ${s.s}s` : ''}`).join(' | ')); }
