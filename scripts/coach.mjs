#!/usr/bin/env node
// English Coach — JSON store + FSRS scheduler + analytics + goal/ETA.
// Zero dependencies (Node 18+). All practice state lives under ../progress/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.resolve(__dirname, '..', 'progress');
const F = {
  profile: path.join(DATA, 'profile.json'),
  deck: path.join(DATA, 'review-deck.json'),
  log: path.join(DATA, 'log.jsonl'),
  evals: path.join(DATA, 'evaluations.json'),
};

// ---------- helpers ----------
const BANDS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const bandNum = (b) => { const m = String(b || '').match(/([ABC][12])/i); return m ? BANDS.indexOf(m[1].toUpperCase()) + 1 : null; };
const todayISO = () => new Date().toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000);
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + Math.round(n)); return d.toISOString().slice(0, 10); };
const round = (n, d = 2) => { const f = 10 ** d; return Math.round(n * f) / f; };
const norm = (s) => String(s).trim().toLowerCase();
const readJSON = (f, def) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : def;
const writeJSON = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 2));
const appendLine = (f, o) => fs.appendFileSync(f, JSON.stringify(o) + '\n');
const readJSONL = (f) => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean) : [];
const genId = (deck) => 'c' + (Math.max(0, ...deck.map(c => parseInt(String(c.id).replace(/\D/g, '')) || 0)) + 1);
function deepMerge(a, b) { const o = { ...a }; for (const k in b) { o[k] = (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) ? deepMerge(a[k] || {}, b[k]) : b[k]; } return o; }

// ---------- FSRS (v5 default weights) ----------
const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const DECAY = -0.5;
const FACTOR = Math.pow(0.9, 1 / DECAY) - 1;
const clampD = (d) => Math.min(10, Math.max(1, d));
const initD = (g) => clampD(W[4] - Math.exp(W[5] * (g - 1)) + 1);
const initS = (g) => Math.max(0.1, W[g - 1]);
const retr = (t, s) => Math.pow(1 + FACTOR * t / s, DECAY);
const interval = (s, r = 0.9) => Math.max(1, Math.round((s / FACTOR) * (Math.pow(r, 1 / DECAY) - 1)));
function nextState(card, g, elapsed) {
  let s = card.stability, d = card.difficulty;
  if (!card.reps || s == null) { return { stability: initS(g), difficulty: initD(g) }; }
  const r = retr(Math.max(0, elapsed), s);
  d = clampD(W[7] * initD(4) + (1 - W[7]) * (d - W[6] * (g - 3)));
  if (g === 1) {
    s = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r));
  } else {
    const hard = g === 2 ? W[15] : 1, easy = g === 4 ? W[16] : 1;
    s = s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * hard * easy);
  }
  return { stability: Math.max(0.1, s), difficulty: d };
}

// ---------- store ----------
function defaultProfile() {
  return {
    calibrated: false, lastSession: null, streak: 0, longestStreak: 0, totalSessions: 0,
    level: { overall: 'unknown', grammar: 'unknown', reading: 'unknown', writing: 'unknown', conversation: 'unknown', vocabulary: 'unknown' },
    ielts_equiv: 'unknown', reliable: 'unknown', ceiling: 'unknown',
    mode: 'blocked', focus: ['Grammar', 'Writing', 'Conversation+Reading'], knob: 3,
    target_band: 'B1', target_date: null,
    settings: { instruction: 'graded-immersion', thai_bridge: 'last-resort', session_min: 13 },
  };
}
function ensure() {
  fs.mkdirSync(DATA, { recursive: true });
  fs.mkdirSync(path.join(DATA, 'writing'), { recursive: true });
  fs.mkdirSync(path.join(DATA, 'reports'), { recursive: true });
  if (!fs.existsSync(F.profile)) writeJSON(F.profile, defaultProfile());
  if (!fs.existsSync(F.deck)) writeJSON(F.deck, []);
  if (!fs.existsSync(F.evals)) writeJSON(F.evals, []);
  if (!fs.existsSync(F.log)) fs.writeFileSync(F.log, '');
}

// ---------- analytics & goal ----------
function patternCounts() {
  const deck = readJSON(F.deck, []), logs = readJSONL(F.log), counts = {};
  for (const c of deck) if ((c.type === 'error' || c.type === 'grammar') && c.category) counts[c.category] = (counts[c.category] || 0) + 1;
  for (const l of logs) for (const cor of (l.corrections || [])) if (cor.category) counts[cor.category] = (counts[cor.category] || 0) + 1;
  return Object.entries(counts).sort((a, b) => b[1] - a[1]);
}
function goalInfo(p) {
  const evals = readJSON(F.evals, []);
  const target = bandNum(p.target_band);
  if (!target) return { message: 'no target set' };
  const pts = evals.filter(e => e.overall && bandNum(e.overall)).map(e => ({ d: e.date, n: bandNum(e.overall) }));
  const cur = pts.length ? pts[pts.length - 1].n : bandNum(p.level && p.level.overall);
  if (cur && cur >= target) return { message: `reached (${p.target_band})`, reached: true };
  if (pts.length < 2) return { message: `need ≥2 evaluations to project an ETA (target ${p.target_band})` };
  const first = pts[0], last = pts[pts.length - 1];
  const days = Math.max(1, daysBetween(first.d, last.d));
  const slope = (last.n - first.n) / days;
  if (slope <= 0) return { message: `progress is flat — keep practicing (target ${p.target_band})` };
  const etaDays = Math.round((target - last.n) / slope);
  const date = addDays(todayISO(), etaDays);
  return { message: `~${etaDays} day(s) → about ${date} at current pace`, etaDays, date };
}

// ---------- commands ----------
function cmdStatus(flags) {
  ensure();
  const p = readJSON(F.profile, defaultProfile()), deck = readJSON(F.deck, []), t = todayISO();
  const due = deck.filter(c => c.due && c.due <= t);
  const practicedToday = p.lastSession === t;
  const g = goalInfo(p);
  if (flags.json) { console.log(JSON.stringify({ ...p, dueCount: due.length, practicedToday, goal: g })); return; }
  console.log(`English Coach — ${t}`);
  console.log(`Calibrated: ${p.calibrated ? 'yes (' + p.calibrated + ')' : 'NO → run /english-test first'}`);
  console.log(`Overall: ${p.level.overall} | IELTS~ ${p.ielts_equiv} | mode: ${p.mode} | difficulty: ${p.knob}/10`);
  console.log(`Streak: ${p.streak} day(s) (longest ${p.longestStreak}) | sessions: ${p.totalSessions}`);
  console.log(`Cards due today: ${due.length} / ${deck.length}`);
  console.log(`Goal ${p.target_band}: ${g.message}`);
  if (flags.remind) console.log(practicedToday
    ? `✓ Practiced today — streak ${p.streak}. Nice.`
    : `⏰ Not practiced today. Run /english (or /english-quick) to keep your ${p.streak}-day streak.`);
}
function cmdDue(flags) {
  ensure();
  const deck = readJSON(F.deck, []), t = todayISO();
  const due = deck.filter(c => c.due && c.due <= t).sort((a, b) => (a.due < b.due ? -1 : 1));
  if (flags.json) { console.log(JSON.stringify(due)); return; }
  if (!due.length) { console.log('No cards due today.'); return; }
  console.log(`${due.length} card(s) due:`);
  for (const c of due) console.log(`- [${c.id}] (${c.type}/${c.category || '-'}) ${c.front}  =>  ${c.back}`);
}
function cmdGrade(id, grade) {
  ensure();
  const g = parseInt(grade, 10);
  if (!(g >= 1 && g <= 4)) { console.error('grade must be 1-4 (1=again 2=hard 3=good 4=easy)'); process.exit(1); }
  const deck = readJSON(F.deck, []), t = todayISO();
  const c = deck.find(x => String(x.id) === String(id));
  if (!c) { console.error('card not found: ' + id); process.exit(1); }
  const elapsed = c.last ? daysBetween(c.last, t) : 0;
  const ns = nextState(c, g, elapsed);
  c.stability = round(ns.stability, 4); c.difficulty = round(ns.difficulty, 4);
  c.reps = (c.reps || 0) + 1; if (g === 1) c.lapses = (c.lapses || 0) + 1;
  c.last = t; c.due = addDays(t, interval(ns.stability));
  writeJSON(F.deck, deck);
  console.log(`graded [${c.id}] g=${g} → next due ${c.due} (in ${daysBetween(t, c.due)} day(s), stability ${c.stability})`);
}
function cmdAddCard(flags) {
  ensure();
  const deck = readJSON(F.deck, []);
  const front = flags.front || '', type = flags.type || 'vocab';
  if (!front) { console.error('--front required'); process.exit(1); }
  const dup = deck.find(x => x.type === type && norm(x.front) === norm(front));
  if (dup) { console.log(`exists [${dup.id}] (skipped duplicate)`); return; }
  const id = flags.id || genId(deck), t = todayISO();
  deck.push({ id, type, category: flags.category || '', front, back: flags.back || '', stability: null, difficulty: null, due: t, last: null, reps: 0, lapses: 0 });
  writeJSON(F.deck, deck);
  console.log(`added [${id}] (${type}/${flags.category || '-'})`);
}
function cmdLog(obj) {
  ensure();
  const p = readJSON(F.profile, defaultProfile());
  const t = obj.date || todayISO();
  if (p.lastSession === t) { /* same day, keep streak */ }
  else if (p.lastSession && daysBetween(p.lastSession, t) === 1) p.streak = (p.streak || 0) + 1;
  else p.streak = 1;
  p.longestStreak = Math.max(p.longestStreak || 0, p.streak);
  p.totalSessions = (p.totalSessions || 0) + 1;
  p.lastSession = t;
  const acc = Number(obj.accuracy);
  if (!isNaN(acc)) { if (acc >= 85) p.knob = Math.min(10, (p.knob || 3) + 1); else if (acc < 60) p.knob = Math.max(1, (p.knob || 3) - 1); }
  writeJSON(F.profile, p);
  const rec = { date: t, mode: obj.mode || p.mode, focus: obj.focus || '', covered: obj.covered || '', accuracy: isNaN(acc) ? null : acc, streak: p.streak, corrections: obj.corrections || [] };
  appendLine(F.log, rec);
  const deck = readJSON(F.deck, []); let added = 0;
  for (const cor of rec.corrections) {
    if (!cor || !cor.wrong) continue;
    const front = cor.wrong, back = (cor.right || '') + (cor.rule ? ' — ' + cor.rule : '');
    if (deck.find(x => x.type === 'error' && norm(x.front) === norm(front))) continue;
    deck.push({ id: genId(deck), type: 'error', category: cor.category || '', front, back, stability: null, difficulty: null, due: t, last: null, reps: 0, lapses: 0 }); added++;
  }
  if (added) writeJSON(F.deck, deck);
  console.log(`logged session ${t} | streak ${p.streak} | difficulty ${p.knob} | +${added} error card(s)`);
}
function cmdSetProfile(obj) {
  ensure();
  const p = readJSON(F.profile, defaultProfile());
  const merged = deepMerge(p, obj);
  if (obj.calibrated === true) merged.calibrated = todayISO();
  writeJSON(F.profile, merged);
  console.log('profile updated');
}
function cmdEvalAdd(obj) {
  ensure();
  const evals = readJSON(F.evals, []);
  const snap = { date: obj.date || todayISO(), ...obj };
  evals.push(snap);
  writeJSON(F.evals, evals);
  const p = readJSON(F.profile, defaultProfile());
  if (obj.level) p.level = { ...p.level, ...obj.level };
  if (obj.overall) p.level.overall = obj.overall;
  if (obj.ielts_equiv) p.ielts_equiv = obj.ielts_equiv;
  if (obj.reliable) p.reliable = obj.reliable;
  if (obj.ceiling) p.ceiling = obj.ceiling;
  if (!p.calibrated) p.calibrated = snap.date;
  writeJSON(F.profile, p);
  console.log(`evaluation snapshot saved (${snap.date})`);
}
function cmdAnalytics(flags) {
  ensure();
  const sorted = patternCounts();
  if (flags.json) { console.log(JSON.stringify(sorted)); return; }
  if (!sorted.length) { console.log('No error patterns yet.'); return; }
  console.log('Weak patterns (most frequent first):');
  for (const [k, v] of sorted) console.log(`- ${k}: ${v}`);
}
function cmdGoal(flags) {
  ensure();
  const p = readJSON(F.profile, defaultProfile()), g = goalInfo(p);
  if (flags.json) { console.log(JSON.stringify(g)); return; }
  console.log(`Target band: ${p.target_band}${p.target_date ? ' by ' + p.target_date : ''}`);
  console.log(g.message);
}

// ---------- arg parsing & dispatch ----------
function parseArgs(argv) {
  const flags = {}, pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) flags[key] = argv[++i];
      else flags[key] = true;
    } else pos.push(a);
  }
  return { flags, pos };
}
function readObj(pos) {
  let raw = pos[0];
  if (!raw || raw === '-') raw = fs.readFileSync(0, 'utf8');
  return JSON.parse(raw);
}

const [, , cmd, ...rest] = process.argv;
const { flags, pos } = parseArgs(rest);
try {
  switch (cmd) {
    case 'init': ensure(); console.log('initialized ' + DATA); break;
    case 'status': cmdStatus(flags); break;
    case 'due': cmdDue(flags); break;
    case 'grade': cmdGrade(pos[0], pos[1]); break;
    case 'add-card': cmdAddCard(flags); break;
    case 'log': cmdLog(readObj(pos)); break;
    case 'set-profile': cmdSetProfile(readObj(pos)); break;
    case 'eval-add': cmdEvalAdd(readObj(pos)); break;
    case 'analytics': cmdAnalytics(flags); break;
    case 'goal': cmdGoal(flags); break;
    default:
      console.log('usage: coach.mjs <init|status|due|grade <id> <1-4>|add-card|log|set-profile|eval-add|analytics|goal> [--json]');
  }
} catch (e) {
  console.error('error: ' + e.message);
  process.exit(1);
}
