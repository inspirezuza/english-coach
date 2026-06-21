#!/usr/bin/env node
// Render progress/dashboard.html from the JSON store. Self-contained, inline SVG, no libraries.
// This produces a FILE the user opens themselves (never rendered inline in Claude).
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
  out: path.join(DATA, 'dashboard.html'),
};
const BANDS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const bandNum = (b) => { const m = String(b || '').match(/([ABC][12])/i); return m ? BANDS.indexOf(m[1].toUpperCase()) + 1 : null; };
const readJSON = (f, d) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d;
const readJSONL = (f) => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean) : [];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const todayISO = () => new Date().toISOString().slice(0, 10);

const profile = readJSON(F.profile, {});
const deck = readJSON(F.deck, []);
const logs = readJSONL(F.log);
const evals = readJSON(F.evals, []);
const t = todayISO();

// ---------- deck stats ----------
const due = deck.filter(c => c.due && c.due <= t).length;
const fresh = deck.filter(c => !c.reps).length;
const mature = deck.filter(c => (c.stability || 0) >= 21).length;
const learning = deck.length - fresh - mature;

// ---------- weak patterns ----------
const counts = {};
for (const c of deck) if ((c.type === 'error' || c.type === 'grammar') && c.category) counts[c.category] = (counts[c.category] || 0) + 1;
for (const l of logs) for (const cor of (l.corrections || [])) if (cor.category) counts[cor.category] = (counts[cor.category] || 0) + 1;
const patterns = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8);

// ---------- charts ----------
const SKILLS = [
  { key: 'grammar', name: 'Grammar', color: '#6d5ae0' },
  { key: 'reading', name: 'Reading', color: '#1d9e75' },
  { key: 'writing', name: 'Writing', color: '#d85a30' },
  { key: 'conversation', name: 'Conversation', color: '#2f7fd1' },
];
function lineChart() {
  const W = 680, H = 250, L = 42, R = 14, T = 14, B = 30;
  const pw = W - L - R, ph = H - T - B;
  const n = evals.length;
  const x = (i) => L + (n <= 1 ? pw / 2 : (pw * i) / (n - 1));
  const y = (v) => T + ph - ((v - 1) / 5) * ph;
  let grid = '';
  for (let band = 1; band <= 6; band++) {
    grid += `<line x1="${L}" y1="${y(band)}" x2="${W - R}" y2="${y(band)}" class="grid"/>`;
    grid += `<text x="${L - 8}" y="${y(band) + 4}" class="axis" text-anchor="end">${BANDS[band - 1]}</text>`;
  }
  let xlabels = '';
  evals.forEach((e, i) => { xlabels += `<text x="${x(i)}" y="${H - 8}" class="axis" text-anchor="middle">${esc(e.date.slice(5))}</text>`; });
  let series = '';
  for (const s of SKILLS) {
    const pts = [];
    evals.forEach((e, i) => { const v = bandNum(e.level ? e.level[s.key] : (s.key === 'overall' ? e.overall : null)) || bandNum(e[s.key]); if (v) pts.push([x(i), y(v)]); });
    if (!pts.length) continue;
    if (pts.length > 1) series += `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${s.color}" stroke-width="2"/>`;
    series += pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="${s.color}"/>`).join('');
  }
  if (!n) return '<p class="empty">No evaluations yet — run <code>/english-test</code> then <code>/english-eval</code>.</p>';
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Level by skill over time">${grid}${xlabels}${series}</svg>`;
}
function barChart() {
  const sessions = logs.filter(l => typeof l.accuracy === 'number').slice(-12);
  if (!sessions.length) return '<p class="empty">No sessions logged yet — run <code>/english</code>.</p>';
  const W = 680, H = 190, L = 36, R = 14, T = 12, B = 30;
  const pw = W - L - R, ph = H - T - B;
  const bw = pw / sessions.length * 0.62, gap = pw / sessions.length;
  let grid = '';
  for (let v = 0; v <= 100; v += 25) { const yy = T + ph - (v / 100) * ph; grid += `<line x1="${L}" y1="${yy}" x2="${W - R}" y2="${yy}" class="grid"/><text x="${L - 8}" y="${yy + 4}" class="axis" text-anchor="end">${v}%</text>`; }
  let bars = '';
  sessions.forEach((s, i) => {
    const cx = L + gap * i + gap / 2, h = (s.accuracy / 100) * ph, yy = T + ph - h;
    bars += `<rect x="${cx - bw / 2}" y="${yy}" width="${bw}" height="${h}" rx="2" fill="#2f7fd1"/>`;
    bars += `<text x="${cx}" y="${H - 8}" class="axis" text-anchor="middle">${esc(s.date.slice(5))}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Accuracy over recent sessions">${grid}${bars}</svg>`;
}

// ---------- feedback log ----------
const feedback = [];
for (const l of logs) for (const cor of (l.corrections || [])) if (cor && cor.wrong) feedback.push({ date: l.date, ...cor });
feedback.reverse();
const feedbackHtml = feedback.length
  ? feedback.slice(0, 60).map(c => `<div class="fb"><div class="fb-d">${esc(c.date)}${c.category ? ' · <span class="tag">' + esc(c.category) + '</span>' : ''}</div><div><span class="wrong">${esc(c.wrong)}</span> <span class="arr">→</span> <span class="right">${esc(c.right)}</span></div>${c.rule ? '<div class="rule">' + esc(c.rule) + '</div>' : ''}</div>`).join('')
  : '<p class="empty">No corrections yet — they appear here after your first writing/speaking practice.</p>';

const patternsHtml = patterns.length
  ? patterns.map(([k, v]) => { const max = patterns[0][1]; return `<div class="pat"><div class="pat-l">${esc(k)}</div><div class="pat-bar"><div class="pat-fill" style="width:${Math.round(v / max * 100)}%"></div></div><div class="pat-n">${v}</div></div>`; }).join('')
  : '<p class="empty">No weak patterns yet.</p>';

const lvl = profile.level || {};
const goalMsg = (() => {
  const target = bandNum(profile.target_band);
  const pts = evals.filter(e => bandNum(e.overall)).map(e => ({ d: e.date, n: bandNum(e.overall) }));
  if (!target) return 'no target set';
  const cur = pts.length ? pts[pts.length - 1].n : bandNum(lvl.overall);
  if (cur && cur >= target) return `reached ${profile.target_band}`;
  if (pts.length < 2) return 'need ≥2 evaluations to project an ETA';
  const days = Math.max(1, Math.round((new Date(pts[pts.length - 1].d) - new Date(pts[0].d)) / 86400000));
  const slope = (pts[pts.length - 1].n - pts[0].n) / days;
  if (slope <= 0) return 'progress flat — keep practicing';
  const etaDays = Math.round((target - pts[pts.length - 1].n) / slope);
  const d = new Date(); d.setDate(d.getDate() + etaDays);
  return `~${etaDays} days → about ${d.toISOString().slice(0, 10)}`;
})();

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>English Coach — Progress</title>
<style>
:root{--bg:#fbfbfa;--card:#fff;--bd:#e6e4dd;--tx:#1c1c1a;--mut:#6b6a64;--accent:#2f7fd1}
@media(prefers-color-scheme:dark){:root{--bg:#1a1a18;--card:#242420;--bd:#36352f;--tx:#ecebe4;--mut:#a4a39a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;line-height:1.55;padding:28px 18px}
.wrap{max-width:720px;margin:0 auto}
h1{font-size:22px;font-weight:600;margin:0 0 2px}h2{font-size:16px;font-weight:600;margin:28px 0 12px}
.sub{color:var(--mut);font-size:13px;margin:0 0 20px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:12px}
.card{background:var(--card);border:1px solid var(--bd);border-radius:12px;padding:14px 16px}
.card .l{font-size:12px;color:var(--mut)}.card .v{font-size:23px;font-weight:600;margin-top:2px}
.panel{background:var(--card);border:1px solid var(--bd);border-radius:12px;padding:16px 18px;margin-top:4px}
.legend{display:flex;flex-wrap:wrap;gap:14px;font-size:12px;color:var(--mut);margin-bottom:6px}
.legend span{display:flex;align-items:center;gap:5px}.dot{width:10px;height:10px;border-radius:2px;display:inline-block}
.grid{stroke:var(--bd);stroke-width:1}.axis{fill:var(--mut);font-size:11px;font-family:system-ui,sans-serif}
.empty{color:var(--mut);font-size:14px}code{background:var(--bg);padding:1px 5px;border-radius:4px;font-size:13px}
.pat{display:flex;align-items:center;gap:10px;margin:7px 0}.pat-l{width:130px;font-size:13px}.pat-bar{flex:1;background:var(--bg);border-radius:5px;height:10px;overflow:hidden}.pat-fill{height:100%;background:#d85a30}.pat-n{width:24px;text-align:right;font-size:13px;color:var(--mut)}
.fb{border-top:1px solid var(--bd);padding:9px 0}.fb:first-child{border-top:none}.fb-d{font-size:12px;color:var(--mut);margin-bottom:3px}
.tag{background:var(--bg);padding:1px 7px;border-radius:5px}
.wrong{color:#c0392b;text-decoration:line-through}.right{color:#1d9e75;font-weight:500}.arr{color:var(--mut)}.rule{font-size:13px;color:var(--mut);margin-top:2px}
</style></head><body><div class="wrap">
<h1>English Coach — Progress</h1>
<p class="sub">Generated ${t}${profile.calibrated ? ' · calibrated ' + esc(profile.calibrated) : ' · not calibrated yet'} · reliable ${esc(profile.reliable || '?')} / ceiling ${esc(profile.ceiling || '?')}</p>

<div class="cards">
  <div class="card"><div class="l">Streak</div><div class="v">${profile.streak || 0} d</div></div>
  <div class="card"><div class="l">Sessions</div><div class="v">${profile.totalSessions || 0}</div></div>
  <div class="card"><div class="l">Overall (no-bias)</div><div class="v">${esc(lvl.overall || '—')}</div></div>
  <div class="card"><div class="l">IELTS approx</div><div class="v">${esc(profile.ielts_equiv || '—')}</div></div>
  <div class="card"><div class="l">Cards due</div><div class="v">${due}</div></div>
</div>

<h2>Goal &amp; ETA</h2>
<div class="panel">Target band <b>${esc(profile.target_band || '—')}</b>${profile.target_date ? ' by ' + esc(profile.target_date) : ''} — ${esc(goalMsg)}</div>

<h2>Level by skill over time</h2>
<div class="legend">${SKILLS.map(s => `<span><span class="dot" style="background:${s.color}"></span>${s.name}</span>`).join('')}</div>
<div class="panel">${lineChart()}</div>

<h2>Accuracy · recent sessions</h2>
<div class="panel">${barChart()}</div>

<h2>Weak patterns</h2>
<div class="panel">${patternsHtml}</div>

<h2>Feedback &amp; corrections</h2>
<div class="panel">${feedbackHtml}</div>

<p class="sub" style="margin-top:24px">Deck: ${deck.length} cards · ${fresh} new · ${learning} learning · ${mature} mature · ${due} due today</p>
</div></body></html>`;

fs.mkdirSync(DATA, { recursive: true });
fs.writeFileSync(F.out, html);
console.log('wrote ' + F.out);
