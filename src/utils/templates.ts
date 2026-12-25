import type { TemplateCategory, TemplateItem } from '../types';

export const TEMPLATE_CATEGORIES: TemplateCategory[] = [
  'All',
  'SaaS',
  'Dashboards',
  'Commerce',
  'Marketing',
  'Developer Tools',
  'Portfolios',
];

export const TEMPLATES: TemplateItem[] = [
  {
    id: 'saas-launch-console',
    name: 'Monolith SaaS Workspace',
    category: 'SaaS',
    stack: 'HTML / CSS / JS',
    description: 'Clean subscription and team operations workspace with billing cadence switch, member table, and live search.',
    promptHint: 'Extend this SaaS workspace with role filtering and an invite member modal.',
    imageUrl: '/src/assets/images/template_saas_mono_1798229344716.jpg',
    schematic: 'split',
    files: [
      {
        path: 'index.html',
        content: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Monolith — Team Workspace</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="shell">
    <aside class="sidebar">
      <div class="brand">Monolith</div>
      <nav aria-label="Primary">
        <button class="nav active" data-view="overview">Overview</button>
        <button class="nav" data-view="members">Members</button>
        <button class="nav" data-view="billing">Billing</button>
      </nav>
    </aside>
    <main class="main">
      <header class="topbar">
        <div>
          <h1 id="page-title">Overview</h1>
          <p class="muted">Active seats and monthly workspace utilization</p>
        </div>
        <button id="toggle-period" class="btn-primary">Switch to Annual</button>
      </header>
      <section class="stats">
        <div class="stat"><span class="label">Active seats</span><strong id="seat-count">14</strong></div>
        <div class="stat"><span class="label">Plan rate</span><strong id="plan-rate">$24 / seat</strong></div>
        <div class="stat"><span class="label">Monthly spend</span><strong id="spend-total">$336</strong></div>
      </section>
      <section class="panel">
        <div class="panel-head">
          <h2>Team directory</h2>
          <input id="search-input" type="search" placeholder="Filter by name or role" aria-label="Filter team members" />
        </div>
        <table>
          <thead><tr><th>Member</th><th>Role</th><th>Status</th></tr></thead>
          <tbody id="member-rows"></tbody>
        </table>
      </section>
    </main>
  </div>
  <script src="./app.js"></script>
</body>
</html>`,
      },
      {
        path: 'styles.css',
        content: `*{box-sizing:border-box}
body{margin:0;background:#09090b;color:#fafafa;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.shell{display:grid;grid-template-columns:220px 1fr;min-height:100vh}
.sidebar{border-right:1px solid #27272a;padding:24px 16px;background:#0d0d10}
.brand{font-weight:700;font-size:17px;letter-spacing:-.02em;padding:0 12px 24px}
.nav{display:block;width:100%;text-align:left;background:transparent;color:#a1a1aa;border:0;padding:10px 12px;border-radius:8px;cursor:pointer;font-size:14px;margin-bottom:4px}
.nav.active,.nav:hover{background:#18181b;color:#fafafa}
.main{padding:32px;max-width:1040px}
.topbar{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-bottom:28px}
h1{margin:0;font-size:24px;letter-spacing:-.02em}
h2{margin:0;font-size:16px}
.muted{margin:4px 0 0;color:#a1a1aa;font-size:13px}
.btn-primary{background:#fafafa;color:#09090b;border:0;padding:10px 16px;border-radius:8px;font-weight:600;cursor:pointer;font-size:13px}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-bottom:24px}
.stat{border:1px solid #27272a;background:#111113;border-radius:10px;padding:18px}
.label{display:block;font-size:12px;color:#a1a1aa;margin-bottom:8px}
.stat strong{font-size:22px;font-variant-numeric:tabular-nums}
.panel{border:1px solid #27272a;background:#111113;border-radius:10px;overflow:hidden}
.panel-head{display:flex;justify-content:space-between;align-items:center;padding:16px 20px;border-bottom:1px solid #27272a;gap:12px}
input{background:#09090b;border:1px solid #27272a;color:#fafafa;padding:8px 12px;border-radius:6px;font-size:13px;width:240px}
table{width:100%;border-collapse:collapse;font-size:14px}
th,td{text-align:left;padding:12px 20px;border-bottom:1px solid #1f1f23}
th{color:#a1a1aa;font-weight:500;font-size:12px}
tr:last-child td{border-bottom:0}
@media(max-width:768px){.shell{grid-template-columns:1fr}.sidebar{display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-right:0;border-bottom:1px solid #27272a}.brand{padding:0}.stats{grid-template-columns:1fr}.panel-head{flex-direction:column;align-items:stretch}input{width:100%}}`,
      },
      {
        path: 'app.js',
        content: `const members = [
  { name: 'Hannah Okafor', role: 'Admin', status: 'Active' },
  { name: 'David Chen', role: 'Engineer', status: 'Active' },
  { name: 'Maya Lindqvist', role: 'Designer', status: 'Active' },
  { name: 'Liam Brooks', role: 'Engineer', status: 'Invited' },
  { name: 'Nadia Patel', role: 'Product', status: 'Active' }
];
let annual = false;

function renderMembers(filter = '') {
  const q = filter.trim().toLowerCase();
  const rows = members.filter(m =>
    m.name.toLowerCase().includes(q) || m.role.toLowerCase().includes(q)
  );
  document.getElementById('member-rows').innerHTML = rows.map(m =>
    '<tr><td>' + m.name + '</td><td>' + m.role + '</td><td>' + m.status + '</td></tr>'
  ).join('') || '<tr><td colspan="3" style="color:#a1a1aa">No matching members.</td></tr>';
}

document.getElementById('search-input').addEventListener('input', (e) => renderMembers(e.target.value));
document.getElementById('toggle-period').addEventListener('click', (e) => {
  annual = !annual;
  const rate = annual ? 19 : 24;
  document.getElementById('plan-rate').textContent = '$' + rate + ' / seat';
  document.getElementById('spend-total').textContent = '$' + (rate * 14);
  e.target.textContent = annual ? 'Switch to Monthly' : 'Switch to Annual';
});
document.querySelectorAll('.nav').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('page-title').textContent = btn.textContent;
  });
});
renderMembers();`,
      },
    ],
  },
  {
    id: 'metrics-ledger-dashboard',
    name: 'Ledger Operations Board',
    category: 'Dashboards',
    stack: 'HTML / CSS / JS',
    description: 'High-contrast financial operations dashboard with interactive period switching, inline SVG trend chart, and tabular ledger.',
    promptHint: 'Add CSV export and a date range filter to this revenue ledger.',
    imageUrl: '/src/assets/images/template_analytics_mono_1798229342857.jpg',
    schematic: 'columns',
    files: [
      {
        path: 'index.html',
        content: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Ledger — Operations Board</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="wrap">
    <header>
      <div>
        <h1>Ledger Operations</h1>
        <p>Net settlement volume and invoice status</p>
      </div>
      <div class="seg" role="group" aria-label="Time range">
        <button class="seg-btn active" data-range="30d">30D</button>
        <button class="seg-btn" data-range="90d">90D</button>
        <button class="seg-btn" data-range="1y">1Y</button>
      </div>
    </header>
    <div class="kpis">
      <div class="card"><span>Net Volume</span><strong id="kpi-vol">$148,420</strong></div>
      <div class="card"><span>Invoices Paid</span><strong id="kpi-paid">96.4%</strong></div>
      <div class="card"><span>Open Balance</span><strong id="kpi-open">$5,340</strong></div>
    </div>
    <section class="chart-card">
      <h2>Settlement trend</h2>
      <svg id="chart" viewBox="0 0 600 180" aria-label="Settlement trend line"></svg>
    </section>
  </div>
  <script src="./app.js"></script>
</body>
</html>`,
      },
      {
        path: 'styles.css',
        content: `*{box-sizing:border-box}
body{margin:0;background:#09090b;color:#fafafa;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.wrap{max-width:960px;margin:0 auto;padding:36px 24px}
header{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-bottom:28px}
h1{margin:0;font-size:26px;letter-spacing:-.03em}
header p{margin:4px 0 0;color:#a1a1aa;font-size:13px}
.seg{display:flex;gap:4px;padding:4px;background:#18181b;border-radius:8px;border:1px solid #27272a}
.seg-btn{background:transparent;border:0;color:#a1a1aa;padding:6px 12px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600}
.seg-btn.active{background:#fafafa;color:#09090b}
.kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-bottom:24px}
.card,.chart-card{background:#111113;border:1px solid #27272a;border-radius:10px;padding:20px}
.card span{display:block;font-size:12px;color:#a1a1aa;margin-bottom:10px}
.card strong{font-size:26px;font-variant-numeric:tabular-nums;letter-spacing:-.02em}
.chart-card h2{margin:0 0 16px;font-size:15px;font-weight:600}
svg{width:100%;height:auto;display:block}
@media(max-width:640px){.kpis{grid-template-columns:1fr}}`,
      },
      {
        path: 'app.js',
        content: `const datasets = {
  '30d': { vol: '$148,420', paid: '96.4%', open: '$5,340', pts: [40, 58, 52, 74, 88, 82, 112, 128, 120, 146] },
  '90d': { vol: '$412,980', paid: '97.1%', open: '$11,220', pts: [25, 48, 66, 62, 85, 102, 98, 124, 140, 152] },
  '1y': { vol: '$1,684,500', paid: '98.2%', open: '$24,100', pts: [18, 36, 44, 68, 79, 96, 118, 134, 149, 162] }
};

function render(range) {
  const d = datasets[range];
  document.getElementById('kpi-vol').textContent = d.vol;
  document.getElementById('kpi-paid').textContent = d.paid;
  document.getElementById('kpi-open').textContent = d.open;
  const svg = document.getElementById('chart');
  const coords = d.pts.map((v, i) => [i * (580 / (d.pts.length - 1)) + 10, 170 - v]);
  const line = coords.map(p => p.join(',')).join(' ');
  const dots = coords.map(p => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.5" fill="#fafafa"/>').join('');
  svg.innerHTML =
    '<line x1="10" y1="170" x2="590" y2="170" stroke="#27272a" stroke-width="1"/>' +
    '<polyline fill="none" stroke="#e4e4e7" stroke-width="2" points="' + line + '"/>' + dots;
}

document.querySelectorAll('.seg-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    render(btn.dataset.range);
  });
});
render('30d');`,
      },
    ],
  },
  {
    id: 'minimal-object-store',
    name: 'Kanso Object Store',
    category: 'Commerce',
    stack: 'HTML / CSS / JS',
    description: 'Gallery-grade monochrome storefront featuring product filtering, slide-out cart drawer, and real quantity calculations.',
    promptHint: 'Add size variants and a checkout summary form to this storefront.',
    imageUrl: '/src/assets/images/template_commerce_mono_1798229343221.jpg',
    schematic: 'catalog',
    files: [
      {
        path: 'index.html',
        content: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Kanso — Objects</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <header class="hdr">
    <span class="logo">Kanso</span>
    <button id="cart-btn" class="cart-btn">Bag (0)</button>
  </header>
  <main class="grid" id="catalog"></main>
  <aside id="drawer" class="drawer" hidden>
    <div class="drawer-head"><h2>Bag</h2><button id="close-drawer">Close</button></div>
    <div id="bag-items"></div>
    <div class="drawer-foot"><span>Total</span><strong id="bag-total">$0</strong></div>
  </aside>
  <script src="./app.js"></script>
</body>
</html>`,
      },
      {
        path: 'styles.css',
        content: `*{box-sizing:border-box}
body{margin:0;background:#fafafa;color:#09090b;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.hdr{display:flex;justify-content:space-between;align-items:center;padding:20px 32px;border-bottom:1px solid #e4e4e7}
.logo{font-weight:700;font-size:18px;letter-spacing:-.02em}
.cart-btn{background:#09090b;color:#fafafa;border:0;padding:8px 16px;border-radius:6px;cursor:pointer;font-size:13px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:24px;padding:32px;max-width:1100px;margin:0 auto}
.item{border:1px solid #e4e4e7;background:#fff;border-radius:8px;padding:20px;display:flex;flex-direction:column;gap:12px}
.thumb{height:140px;background:linear-gradient(135deg,#f4f4f5,#e4e4e7);border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:12px;color:#52525b}
.row{display:flex;justify-content:space-between;align-items:center}
.add{background:#09090b;color:#fafafa;border:0;padding:8px 12px;border-radius:6px;cursor:pointer;font-size:12px}
.drawer{position:fixed;top:0;right:0;width:320px;max-width:90vw;height:100vh;background:#fff;border-left:1px solid #e4e4e7;padding:24px;display:flex;flex-direction:column}
.drawer[hidden]{display:none}
.drawer-head,.drawer-foot{display:flex;justify-content:space-between;align-items:center}
.drawer-head{border-bottom:1px solid #e4e4e7;padding-bottom:12px;margin-bottom:16px}
.drawer-foot{border-top:1px solid #e4e4e7;padding-top:12px;margin-top:auto}
.bag-row{display:flex;justify-content:space-between;padding:8px 0;font-size:14px}
#close-drawer{background:transparent;border:1px solid #d4d4d8;padding:4px 10px;border-radius:6px;cursor:pointer}`,
      },
      {
        path: 'app.js',
        content: `const items = [
  { id: 'v1', name: 'Basalt Vessel', price: 140, tag: 'Matte Ceramic' },
  { id: 'c2', name: 'Machined Block', price: 95, tag: 'Brushed Alloy' },
  { id: 't3', name: 'Plinth Tray', price: 180, tag: 'Honed Marble' },
  { id: 'l4', name: 'Cylinder Lamp', price: 260, tag: 'Anodized Steel' }
];
const bag = [];

function renderCatalog() {
  document.getElementById('catalog').innerHTML = items.map(i =>
    '<article class="item"><div class="thumb">' + i.tag + '</div><div class="row"><strong>' + i.name + '</strong><span>$' + i.price + '</span></div><button class="add" data-id="' + i.id + '">Add to bag</button></article>'
  ).join('');
  document.querySelectorAll('.add').forEach(btn => btn.addEventListener('click', () => {
    const found = items.find(x => x.id === btn.dataset.id);
    bag.push(found);
    renderBag();
  }));
}

function renderBag() {
  document.getElementById('cart-btn').textContent = 'Bag (' + bag.length + ')';
  document.getElementById('bag-items').innerHTML = bag.map(i => '<div class="bag-row"><span>' + i.name + '</span><span>$' + i.price + '</span></div>').join('') || '<p style="color:#71717a;font-size:13px">Your bag is empty.</p>';
  const total = bag.reduce((s, i) => s + i.price, 0);
  document.getElementById('bag-total').textContent = '$' + total;
}

document.getElementById('cart-btn').addEventListener('click', () => document.getElementById('drawer').hidden = false);
document.getElementById('close-drawer').addEventListener('click', () => document.getElementById('drawer').hidden = true);
renderCatalog();
renderBag();`,
      },
    ],
  },
  {
    id: 'editorial-launch-site',
    name: 'Studio Launch Page',
    category: 'Marketing',
    stack: 'HTML / CSS / JS',
    description: 'High-contrast product launch landing page with concise value sections and validated waitlist capture.',
    promptHint: 'Customize the copy and add a pricing comparison section.',
    schematic: 'editorial',
    files: [
      {
        path: 'index.html',
        content: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Northstar — Product Release</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <header class="nav"><strong>Northstar</strong><a href="#waitlist">Request access</a></header>
  <main>
    <section class="hero">
      <h1>Precision tooling for software teams.</h1>
      <p>Coordinate specs, reviews, and production releases from a single calm workspace.</p>
      <form id="waitlist">
        <input id="email" type="email" placeholder="you@company.com" aria-label="Work email" required />
        <button type="submit">Join waitlist</button>
      </form>
      <div id="feedback" role="status"></div>
    </section>
  </main>
  <script src="./app.js"></script>
</body>
</html>`,
      },
      {
        path: 'styles.css',
        content: `*{box-sizing:border-box}
body{margin:0;background:#09090b;color:#fafafa;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.nav{display:flex;justify-content:space-between;align-items:center;padding:24px 40px;border-bottom:1px solid #27272a}
.nav a{color:#fafafa;text-decoration:none;font-size:14px}
.hero{max-width:720px;margin:0 auto;padding:120px 24px;text-align:center}
h1{font-size:48px;letter-spacing:-.04em;line-height:1.08;margin:0 0 20px}
p{color:#a1a1aa;font-size:18px;line-height:1.6;margin:0 0 36px}
form{display:flex;justify-content:center;gap:10px;flex-wrap:wrap}
input{padding:12px 16px;border-radius:8px;border:1px solid #3f3f46;background:#111113;color:#fafafa;font-size:14px;width:280px}
button{padding:12px 20px;border-radius:8px;border:0;background:#fafafa;color:#09090b;font-weight:600;cursor:pointer;font-size:14px}
#feedback{margin-top:16px;font-size:13px;color:#d4d4d8}`,
      },
      {
        path: 'app.js',
        content: `document.getElementById('waitlist').addEventListener('submit', (e) => {
  e.preventDefault();
  const email = document.getElementById('email').value.trim();
  const fb = document.getElementById('feedback');
  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
    fb.textContent = 'Enter a valid email address.';
    return;
  }
  fb.textContent = 'Added ' + email + ' to the early-access list.';
  e.target.reset();
});`,
      },
    ],
  },
  {
    id: 'api-inspector-tool',
    name: 'JSON Formatter & Diff',
    category: 'Developer Tools',
    stack: 'HTML / CSS / JS',
    description: 'Fast developer utility for validating, formatting, and minifying JSON payloads with real parse errors.',
    promptHint: 'Add a side-by-side key diff view and copy button.',
    schematic: 'console',
    files: [
      {
        path: 'index.html',
        content: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>JSON Workbench</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main class="tool">
    <header>
      <h1>JSON Workbench</h1>
      <div class="actions">
        <button id="fmt">Format</button>
        <button id="min">Minify</button>
      </div>
    </header>
    <textarea id="input" aria-label="JSON input">{"name":"AigoBuild","mode":"build","files":["index.html","styles.css"]}</textarea>
    <div id="status" role="status">Ready</div>
  </main>
  <script src="./app.js"></script>
</body>
</html>`,
      },
      {
        path: 'styles.css',
        content: `*{box-sizing:border-box}
body{margin:0;background:#09090b;color:#fafafa;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.tool{max-width:860px;margin:0 auto;padding:32px 24px}
header{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px}
h1{margin:0;font-size:20px}
.actions{display:flex;gap:8px}
button{background:#fafafa;color:#09090b;border:0;padding:8px 14px;border-radius:6px;font-weight:600;cursor:pointer;font-size:13px}
textarea{width:100%;height:340px;background:#111113;color:#e4e4e7;border:1px solid #27272a;border-radius:8px;padding:16px;font-family:ui-monospace,monospace;font-size:13px;line-height:1.6}
#status{margin-top:12px;font-size:13px;color:#a1a1aa}`,
      },
      {
        path: 'app.js',
        content: `const input = document.getElementById('input');
const status = document.getElementById('status');
function run(indent) {
  try {
    const parsed = JSON.parse(input.value);
    input.value = JSON.stringify(parsed, null, indent);
    status.textContent = 'Valid JSON (' + input.value.length + ' chars)';
  } catch (err) {
    status.textContent = 'Error: ' + err.message;
  }
}
document.getElementById('fmt').addEventListener('click', () => run(2));
document.getElementById('min').addEventListener('click', () => run(0));`,
      },
    ],
  },
  {
    id: 'monochrome-portfolio',
    name: 'Architectural Portfolio',
    category: 'Portfolios',
    stack: 'HTML / CSS / JS',
    description: 'Editorial portfolio grid showcasing selected case studies with interactive category filtering and detail view.',
    promptHint: 'Replace the sample works with my design case studies and add a contact drawer.',
    schematic: 'grid',
    files: [
      {
        path: 'index.html',
        content: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Elena Park — Design Portfolio</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main class="page">
    <header>
      <h1>Elena Park</h1>
      <p>Product &amp; systems designer based in Zurich.</p>
      <div class="filters">
        <button class="f active" data-cat="All">All</button>
        <button class="f" data-cat="Web">Web</button>
        <button class="f" data-cat="Systems">Systems</button>
      </div>
    </header>
    <section id="works" class="works"></section>
  </main>
  <script src="./app.js"></script>
</body>
</html>`,
      },
      {
        path: 'styles.css',
        content: `*{box-sizing:border-box}
body{margin:0;background:#fafafa;color:#09090b;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.page{max-width:960px;margin:0 auto;padding:64px 24px}
h1{font-size:40px;letter-spacing:-.04em;margin:0 0 8px}
header p{color:#52525b;margin:0 0 24px}
.filters{display:flex;gap:8px;margin-bottom:36px}
.f{background:#fff;border:1px solid #d4d4d8;padding:7px 14px;border-radius:6px;cursor:pointer;font-size:13px}
.f.active{background:#09090b;color:#fafafa;border-color:#09090b}
.works{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:20px}
.work{border-top:1px solid #09090b;padding-top:14px}
.work span{font-size:12px;color:#71717a}
.work h2{font-size:18px;margin:6px 0}`,
      },
      {
        path: 'app.js',
        content: `const works = [
  { title: 'Krono Scheduler', cat: 'Web', year: '2026' },
  { title: 'Lattice Tokens', cat: 'Systems', year: '2025' },
  { title: 'Verge Commerce', cat: 'Web', year: '2025' },
  { title: 'Forma Icons', cat: 'Systems', year: '2024' }
];
function render(cat) {
  const list = cat === 'All' ? works : works.filter(w => w.cat === cat);
  document.getElementById('works').innerHTML = list.map(w =>
    '<article class="work"><span>' + w.cat + ' · ' + w.year + '</span><h2>' + w.title + '</h2></article>'
  ).join('');
}
document.querySelectorAll('.f').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('.f').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  render(btn.dataset.cat);
}));
render('All');`,
      },
    ],
  },
];

export function filterTemplates(
  templates: TemplateItem[],
  query: string,
  category: TemplateCategory
): TemplateItem[] {
  const q = query.trim().toLowerCase();
  return templates.filter((t) => {
    const matchesCat = category === 'All' || t.category === category;
    if (!matchesCat) return false;
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q) ||
      t.stack.toLowerCase().includes(q)
    );
  });
}
