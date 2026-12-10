// scripts/update-stats.mjs
// Builds every UbaidOS SVG in assets/ and renders README.md from README.template.md.
// Node 20+, zero dependencies.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

// ---------- edit these by hand ----------
const USER = 'UbaidUrRehmaanDar';

const PRIVATE_BUILDS = [
  { name: 'Rynadra', tag: 'IN DEV',  color: '#D2A8FF', desc: 'AI ad platform · Riphah FYP (Entrepreneur & Innovation)' },
  { name: 'Khetaan', tag: 'IN DEV',  color: '#3FB950', desc: 'Agricultural AI WhatsApp bot for Pakistani farmers' },
  { name: 'Meshlyy', tag: 'PRIVATE', color: '#58A6FF', desc: 'Multi-developer project · frontend lead' },
];

const FEATURED = [
  { repo: 'khakras',      label: 'khakras.app',  sub: 'Music UI',    color: '#F1E05A', desc: 'Music player with auth, playlists and custom UI' },
  { repo: 'portfolio',    label: 'portfolio.sh', sub: 'Web Host',    color: '#41B883', desc: 'Developer portfolio (portfolio-bs7.pages.dev)' },
  { repo: 'Versus-Void',  label: 'void.exe',     sub: 'C# Engine',   color: '#A371F7', desc: 'Game / interactive systems project' },
  { repo: 'Rawty-Shawty', label: 'rawty.vue',    sub: 'Vue Client',  color: '#58A6FF', desc: 'Frontend web application' },
  { repo: 'sccd',         label: 'sccd.js',      sub: 'Core Module', color: '#F1E05A', desc: 'Core JavaScript experiments & modules' },
  { repo: 'chakras',      label: 'chakras.js',   sub: 'JS Runtime',  color: '#3FB950', desc: 'JS runtime / utility modules' },
];

const AVAILABILITY = [
  ['STATUS',   'OPEN',                              'green'],
  ['OPEN TO',  'Freelance frontend & UI/UX builds', 'txt'],
  ['RESPONSE', '~24 hours',                         'txt'],
  ['STACK',    'Vue · React · Flutter · Figma',     'txt'],
  ['CONTACT',  'ubaidurrehmaan2004@gmail.com',      'blue'],
];

const LANG_COLORS = {
  JavaScript: '#F1E05A', TypeScript: '#3178C6', Vue: '#41B883', 'C#': '#A371F7',
  HTML: '#E34C26', CSS: '#563D7C', Python: '#3572A5', PHP: '#4F5D95', Dart: '#00B4AB',
};

// ---------- environment ----------
const TOKEN = process.env.GITHUB_TOKEN;
const LASTFM_KEY = process.env.LASTFM_API_KEY;
const LASTFM_USER = process.env.LASTFM_USER;
const NOW = new Date();
const HEADERS = {
  'User-Agent': 'ubaidos-updater',
  Accept: 'application/vnd.github+json',
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
};

// ---------- fetch helpers ----------
async function gh(path) {
  const r = await fetch(`https://api.github.com${path}`, { headers: HEADERS });
  if (!r.ok) throw new Error(`GitHub ${path} -> ${r.status}`);
  return r.json();
}

async function ghAll(path) {
  const out = [];
  for (let page = 1; ; page++) {
    const sep = path.includes('?') ? '&' : '?';
    const batch = await gh(`${path}${sep}per_page=100&page=${page}`);
    out.push(...batch);
    if (batch.length < 100) return out;
  }
}

async function gql(query, variables) {
  const r = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { ...HEADERS, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json();
  if (j.errors) throw new Error(JSON.stringify(j.errors));
  return j.data;
}

async function nowPlaying() {
  if (!LASTFM_KEY || !LASTFM_USER) return null;
  try {
    const url = `https://ws.audioscrobbler.com/2.0/?method=user.getrecenttracks` +
      `&user=${encodeURIComponent(LASTFM_USER)}&api_key=${LASTFM_KEY}&format=json&limit=1`;
    const r = await fetch(url);
    const t = (await r.json()).recenttracks?.track?.[0];
    if (!t) return null;
    return { live: t['@attr']?.nowplaying === 'true', text: `${t.name} — ${t.artist['#text']}` };
  } catch {
    return null;
  }
}

// ---------- utils ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const trunc = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const daysAgo = iso => (NOW - new Date(iso)) / 864e5;
const statusOf = iso => {
  const d = daysAgo(iso);
  return d <= 7 ? 'RUNNING' : d <= 30 ? 'ACTIVE' : 'IDLE';
};
const timeAgo = iso => {
  const s = (NOW - new Date(iso)) / 1000;
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

function streaks(days) {
  let longest = 0, run = 0;
  for (const d of days) {
    run = d.contributionCount > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  // Today can still be 0 without breaking the streak, so skip it if empty.
  let current = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    if (days[i].contributionCount > 0) current++;
    else if (i === days.length - 1) continue;
    else break;
  }
  return { current, longest };
}

// The avatar is inlined as a data URI rather than linked: GitHub's camo proxy
// strips nested external refs inside an SVG served through <img>, leaving the
// box empty. Base64 bytes travel with the file, so they always render.
const AVATAR = (() => {
  try {
    return readFileSync(new URL('../assets/avatar.png', import.meta.url)).toString('base64');
  } catch {
    return null;
  }
})();

// ---------- SVG building blocks ----------
const STYLE = `<style>
  text{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace}
  .txt{fill:#E6EDF3}.dim{fill:#8B949E}.blue{fill:#58A6FF}.cyan{fill:#79C0FF}
  .green{fill:#3FB950}.purp{fill:#D2A8FF}.yel{fill:#F1E05A}
  .ln{opacity:0;animation:in .5s ease forwards}
  .cur{animation:blink 1s steps(1) infinite}
  .bar{transform-box:fill-box;transform-origin:left center;animation:grow 1.1s ease-out both}
  .cell{animation:in .4s ease both}
  .dot{animation:pulse 2s ease-in-out infinite}
  @keyframes in{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}
  @keyframes blink{50%{opacity:0}}
  @keyframes grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}
  @keyframes pulse{50%{opacity:.3}}
  @media (prefers-reduced-motion:reduce){*{animation:none!important}.ln{opacity:1}}
</style>`;

// Text helper. anim:0 turns off the fade-in. fill overrides the color.
const T = (x, y, text, o = {}) => {
  const { c = 'txt', s = 13, d = 0, b = 0, a, anim = 1, fill } = o;
  const cls = fill ? (anim ? 'ln' : '') : (anim ? `${c} ln` : c);
  const style = `${anim ? `animation-delay:${(+d).toFixed(2)}s;` : ''}${fill ? `fill:${fill}` : ''}`;
  return `<text x="${x}" y="${y}" font-size="${s}"${cls ? ` class="${cls}"` : ''}` +
    `${style ? ` style="${style}"` : ''}${b ? ' font-weight="bold"' : ''}` +
    `${a ? ` text-anchor="${a}"` : ''}>${esc(text)}</text>`;
};

// A window: dark body, titlebar, traffic-light dots. Body coords are relative to (x, y).
function win(x, y, w, h, title, body) {
  return `<g transform="translate(${x} ${y})">
<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="12" fill="#0D1117" stroke="#30363D" stroke-width="1.5"/>
<path d="M1 13C1 6.4 6.4 1 13 1H${w - 13}C${w - 6.4} 1 ${w - 1} 6.4 ${w - 1} 13V38H1Z" fill="#161B22"/>
<line x1="1" y1="38" x2="${w - 1}" y2="38" stroke="#30363D"/>
<circle cx="20" cy="20" r="5.5" fill="#FF5F56"/><circle cx="38" cy="20" r="5.5" fill="#FFBD2E"/><circle cx="56" cy="20" r="5.5" fill="#27C93F"/>
${T(74, 24, title, { c: 'dim', s: 12, anim: 0 })}
${body}
</g>`;
}

const svgDoc = (w, h, label, inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">${STYLE}${inner}</svg>`;

// ---------- widgets ----------
function heroSvg(c) {
  const prompt = 'ubaid@github:~$ neofetch --profile';
  const rows = [
    ['USER:',    'Ubaid Ur Rehmaan Dar', 'txt'],
    ['STATUS:',  '"An Idiot In Motion."', 'purp'],
    ['STACK:',   'JavaScript · TypeScript · Vue · React · PHP · C# · Python', 'txt'],
    ['HOST:',    'portfolio-bs7.pages.dev', 'green'],
    ['NETWORK:', `${c.user.followers} followers · ${c.user.following} following · Lahore, PK`, 'dim'],
    ['UPTIME:',  `${c.uptime} on GitHub`, 'green'],
  ];
  const body = `
${T(28, 68, prompt, { c: 'blue' })}
<rect class="cur" x="${(28 + prompt.length * 7.8 + 4).toFixed(1)}" y="55" width="8" height="15" fill="#3FB950"/>
<rect x="28" y="84" width="132" height="130" rx="8" fill="#161B22" stroke="#30363D"/>
<defs><clipPath id="pid"><rect x="28" y="84" width="132" height="130" rx="8"/></clipPath></defs>
${AVATAR ? `<image x="28" y="84" width="132" height="130" preserveAspectRatio="xMidYMid slice" clip-path="url(#pid)" href="data:image/png;base64,${AVATAR}"/>` : ''}
<g clip-path="url(#pid)">
<rect x="28" y="84" width="132" height="21" fill="#161B22" opacity="0.86"/>
<rect x="28" y="180" width="132" height="34" fill="#161B22" opacity="0.86"/>
</g>
<rect x="28" y="84" width="132" height="130" rx="8" fill="none" stroke="#30363D"/>
${T(94, 99, '[ PROFILE ]', { c: 'purp', s: 11, b: 1, a: 'middle', d: 0.2 })}
${T(94, 194, `REPOS ${c.user.public_repos} · STARS ${c.stars}`, { s: 9, a: 'middle', d: 0.4 })}
${T(94, 207, `CONTRIBS ${c.contribs}`, { c: 'green', s: 10, a: 'middle', d: 0.5 })}
${rows.map(([k, v, col], i) =>
  T(184, 102 + i * 22, k, { c: 'cyan', b: 1, d: 0.3 + i * 0.15 }) +
  T(275, 102 + i * 22, v, { c: col, d: 0.3 + i * 0.15 })).join('')}
<circle class="dot" cx="715" cy="20" r="4" fill="#3FB950"/>
${T(726, 24, 'super/saiyan', { c: 'green', s: 11, anim: 0 })}`;
  const title = `ubaid-os // @UbaidUrRehmaanDar // kernel-${NOW.getFullYear()}.${String(NOW.getMonth() + 1).padStart(2, '0')}`;
  return svgDoc(840, 250, 'UbaidOS kernel', win(0, 0, 840, 250, title, body));
}

function activitySvg(c) {
  const cols = { user: 22, state: 92, process: 200, commit: 400, age: 800 };
  const header = ['USER', 'STATE', 'PROCESS', 'LAST COMMIT', 'AGE']
    .map((h, i) => T(Object.values(cols)[i], 62, h, { c: 'dim', s: 11, anim: 0, a: i === 4 ? 'end' : null }))
    .join('');
  const rows = c.recent.map((r, i) => {
    const y = 88 + i * 22;
    const st = statusOf(r.pushed_at);
    const col = st === 'RUNNING' ? 'green' : st === 'ACTIVE' ? 'yel' : 'dim';
    const d = 0.2 + i * 0.2;
    return T(cols.user, y, 'ubaid', { c: 'dim', s: 12, d }) +
      T(cols.state, y, st, { c: col, s: 12, b: 1, d }) +
      T(cols.process, y, r.name, { c: 'blue', s: 12, d }) +
      T(cols.commit, y, trunc(r.msg || '-', 44), { s: 12, d }) +
      T(cols.age, y, timeAgo(r.pushed_at), { c: 'dim', s: 12, d, a: 'end' });
  }).join('');
  const body = `${header}
<line x1="22" y1="72" x2="818" y2="72" stroke="#21262D"/>
${rows}
<line x1="22" y1="143" x2="818" y2="143" stroke="#21262D"/>
${T(22, 160, `STREAK  ${c.current}d current · ${c.longest}d longest · ${c.contribs} contributions last year`, { c: 'green', s: 12, d: 0.9 })}`;
  return svgDoc(840, 170, 'Recent activity', win(0, 0, 840, 170, 'ps aux --recent', body));
}

function gridSvg(c) {
  const max = Math.max(1, ...c.days.map(d => d.contributionCount));
  const COLS = ['#161B22', '#2B2F5C', '#4B4FA3', '#A371F7', '#D2A8FF'];
  const level = n => (n === 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4)));
  const cells = c.weeks.map((w, i) => w.contributionDays.map((d, j) =>
    `<rect class="cell" x="${28 + i * 14}" y="${60 + j * 14}" width="11" height="11" rx="2" ` +
    `fill="${COLS[level(d.contributionCount)]}" style="animation-delay:${(i * 0.02).toFixed(2)}s"/>`
  ).join('')).join('');
  const body = `${cells}${T(28, 186, `streak ${c.current}d current · ${c.longest}d longest · ${c.contribs} contributions`, { c: 'dim', s: 12, anim: 0 })}`;
  return svgDoc(840, 200, 'Contribution grid', win(0, 0, 840, 200, 'htop -- contribution grid (last 12 months)', body));
}

function monitorSvg(c) {
  const maxPct = Math.max(1, ...c.langs.map(l => l.pct));
  const bars = c.langs.map((l, i) => {
    const y = 60 + i * 30;
    const w = Math.max(4, (l.pct / maxPct) * 196);
    const col = LANG_COLORS[l.name] || '#8B949E';
    return T(22, y + 10, l.name.toUpperCase(), { s: 12, d: 0.2 + i * 0.1 }) +
      `<rect x="150" y="${y}" width="200" height="12" rx="3" fill="#161B22" stroke="#30363D"/>` +
      `<rect class="bar" x="152" y="${y + 2}" width="${w.toFixed(1)}" height="8" rx="2" fill="${col}" style="animation-delay:${(0.3 + i * 0.1).toFixed(1)}s"/>` +
      T(370, y + 10, `${l.pct}%`, { c: 'dim', s: 11, a: 'end', d: 0.3 + i * 0.1 });
  }).join('');
  const left = `${bars}
<line x1="22" y1="200" x2="388" y2="200" stroke="#21262D"/>
${T(22, 224, 'ANNUAL CONTRIBUTIONS:', { c: 'dim', s: 11 })}${T(230, 224, `${c.contribs}`, { c: 'green', s: 12, b: 1, d: 0.6 })}
${T(22, 246, 'PUBLIC REPOS:', { c: 'dim', s: 11 })}${T(230, 246, `${c.user.public_repos}`, { c: 'blue', s: 12, b: 1, d: 0.7 })}`;
  const mods = FEATURED.map((f, i) => {
    const x = 18 + (i % 3) * 130, y = 56 + Math.floor(i / 3) * 96, d = 0.3 + i * 0.1;
    return `<rect x="${x}" y="${y}" width="120" height="84" rx="8" fill="#161B22" stroke="#30363D"/>` +
      T(x + 60, y + 38, f.label, { s: 12, b: 1, fill: f.color, a: 'middle', d }) +
      T(x + 60, y + 58, f.sub, { c: 'dim', s: 10, a: 'middle', d });
  }).join('');
  return svgDoc(840, 260,
    'System monitor',
    win(0, 0, 410, 260, 'System_Monitor.exe', left) +
    win(430, 0, 410, 260, 'Installed_Modules.sys', mods));
}

function classifiedSvg() {
  const rows = PRIVATE_BUILDS.map((p, i) => {
    const y = 76 + i * 50, d = 0.2 + i * 0.2;
    return T(22, y, p.tag, { s: 11, b: 1, fill: p.color, d }) +
      T(130, y, p.name, { s: 14, b: 1, d }) +
      T(130, y + 18, p.desc, { c: 'dim', s: 12, d });
  }).join('');
  return svgDoc(840, 240, 'Private builds',
    win(0, 0, 840, 240, '/proc/classified — private builds', rows));
}

function availabilitySvg() {
  const rows = AVAILABILITY.map(([k, v, c], i) =>
    T(28, 70 + i * 22, k, { c: 'cyan', b: 1, d: 0.2 + i * 0.1 }) +
    T(190, 70 + i * 22, v, { c, d: 0.2 + i * 0.1 })).join('');
  return svgDoc(840, 180, 'Availability', win(0, 0, 840, 180, 'man ubaid  // availability', rows));
}

function dmesgSvg(c) {
  const lines = [
    ['0.000000', 'Initializing super/saiyan runtime environment...', 'txt'],
    ['0.142088', 'Mounting /dev/frontend (Vue, React, JavaScript, TypeScript)...', 'txt'],
    ['0.308114', 'Mounting /dev/systems (C#, PHP, Python)...', 'txt'],
    ['0.512770', 'Starting daemon khakras.service (music player, auth, playlists)...', 'txt'],
    ['0.703319', 'Deploying portfolio-bs7.pages.dev on Cloudflare Pages...', 'txt'],
    ['0.881205', `[ok] ${c.stars} stars across ${c.user.public_repos} repos`, 'green'],
    ['1.002447', `Warning: idiot_in_motion running at ${c.contribs} contributions/yr`, 'yel'],
  ];
  const body = lines.map(([ts, msg, col], i) =>
    T(22, 66 + i * 24, `[ ${ts} ]`, { c: 'dim', s: 12, d: i * 0.35 }) +
    T(120, 66 + i * 24, msg, { c: col, s: 12, d: i * 0.35 })).join('');
  return svgDoc(840, 240, 'Boot log', win(0, 0, 840, 240, 'dmesg --follow // build-history.log', body));
}

function taskbarSvg(c) {
  const music = c.np ? `${c.np.live ? '♪' : '↺'} ${trunc(c.np.text, 30)}` : 'no signal';
  const v = `${NOW.getFullYear()}.${String(NOW.getMonth() + 1).padStart(2, '0')}`;
  const text = `[ ⊞ UbaidOS v${v} ] | ● super/saiyan | ${c.contribs} contrib | Lahore, PK | ${music}`;
  return svgDoc(840, 48, 'Taskbar',
    `<rect x="1" y="1" width="838" height="46" rx="10" fill="#161B22" stroke="#30363D"/>` +
    T(20, 30, text, { c: 'dim', s: 12, anim: 0 }));
}

// ---------- README table ----------
function featuredTable(repos) {
  const rows = FEATURED.flatMap(f => {
    const r = repos.find(x => x.name === f.repo);
    if (!r) return [];
    return [`| [\`${r.name}\`](${r.html_url}) | \`${r.language ?? '-'}\` | ${f.desc} | \`${statusOf(r.pushed_at)}\` |`];
  });
  return ['| Process | Stack | Description | Status |', '| :--- | :--- | :--- | :--- |', ...rows].join('\n');
}

// ---------- main ----------
async function main() {
  const user = await gh(`/users/${USER}`);
  const repos = (await ghAll(`/users/${USER}/repos?type=owner&sort=pushed`)).filter(r => !r.fork);
  const stars = repos.reduce((sum, r) => sum + r.stargazers_count, 0);

  // Real language shares, from bytes across your repos.
  const bytes = {};
  for (const r of repos.slice(0, 40)) {
    try {
      const l = await gh(`/repos/${r.full_name}/languages`);
      for (const [name, b] of Object.entries(l)) bytes[name] = (bytes[name] || 0) + b;
    } catch { /* unreadable repo: skip */ }
  }
  const totalBytes = Object.values(bytes).reduce((a, b) => a + b, 0) || 1;
  const langs = Object.entries(bytes)
    .sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([name, b]) => ({ name, pct: Math.round((b / totalBytes) * 100) }));

  // Contribution calendar and totals.
  const data = await gql(
    `query($login:String!){user(login:$login){contributionsCollection{
       totalCommitContributions
       contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } }
     }}}`,
    { login: USER },
  );
  const cc = data.user.contributionsCollection;
  const weeks = cc.contributionCalendar.weeks;
  const days = weeks.flatMap(w => w.contributionDays);
  const { current, longest } = streaks(days);

  // Last commit message for the 3 most recently pushed repos.
  const recent = await Promise.all(repos.slice(0, 3).map(async r => {
    try {
      const [commit] = await gh(`/repos/${r.full_name}/commits?per_page=1`);
      return { ...r, msg: commit?.commit?.message?.split('\n')[0] ?? '' };
    } catch {
      return { ...r, msg: '' };
    }
  }));

  const age = Math.floor((NOW - new Date(user.created_at)) / 864e5);
  const c = {
    user, repos, stars, langs, weeks, days, current, longest, recent,
    contribs: cc.contributionCalendar.totalContributions,
    uptime: `${Math.floor(age / 365)}y ${age % 365}d`,
    np: await nowPlaying(),
  };

  mkdirSync('assets', { recursive: true });
  const put = (file, svg) => writeFileSync(`assets/${file}`, svg);
  put('01-kernel-boot.svg', heroSvg(c));
  put('02-activity.svg', activitySvg(c));
  put('03-contrib-grid.svg', gridSvg(c));
  put('04-system-monitor.svg', monitorSvg(c));
  put('05-classified.svg', classifiedSvg());
  put('06-availability.svg', availabilitySvg());
  put('07-dmesg.svg', dmesgSvg(c));
  put('08-taskbar.svg', taskbarSvg(c));

  const tokens = {
    REPOS: user.public_repos,
    STARS: stars,
    CONTRIBS: c.contribs,
    FOLLOWERS: user.followers,
    FOLLOWING: user.following,
    UPTIME: c.uptime,
    FEATURED_TABLE: featuredTable(repos),
    UPDATED: NOW.toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
  };
  let readme = readFileSync('README.template.md', 'utf8');
  for (const [k, v] of Object.entries(tokens)) readme = readme.replaceAll(`{{${k}}}`, String(v));
  writeFileSync('README.md', readme);
  console.log('UbaidOS assets and README rebuilt.');
}

main().catch(e => { console.error(e); process.exit(1); });
