import {
  buildCsvExport,
  buildFollowUpIcs,
  buildGoogleCalendarUrl,
  buildMailLinks,
  buildSmsLink,
  escapeHtml,
  formatIndianPhone,
  renderLetter,
  selectEntities,
  todayIST,
} from './core.js';

const STORAGE_KEY = 'chupcaller_local_v3';
const THEME_KEY = 'chupcaller_theme';

const CHECK_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
const BIG_CHECK_SVG = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
const ICON_CAL = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';

const THEME_ICONS = {
  light: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  dark: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>',
  system: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8m-4-4v4"/></svg>',
};
const THEME_ORDER = ['system', 'light', 'dark'];
let currentTheme = 'system';

const STEP_MAP = {
  'pick-type': 1,
  sms: 2,
  companies: 3,
  you: 4,
  send: 5,
  'send-faster': 5,
  automate: 5,
};

const CAT_UI = {
  loans_credit: {
    title: 'Loans & credit cards',
    desc: 'Loan sites, banks, credit bureaus.',
  },
  study_abroad_edu: {
    title: 'Study abroad & coaching',
    desc: 'Education loans, college portals.',
  },
  b2b_leads: {
    title: 'Cold sales teams',
    desc: 'Lead lists behind sales calls.',
  },
  directories: {
    title: 'Caller-ID & directories',
    desc: 'Hide number from public search.',
  },
};

const state = {
  catalog: typeof BUNDLED_CATALOG !== 'undefined' ? BUNDLED_CATALOG : null,
  route: 'home',
  heroQuiet: true,
  categories: new Set(['loans_credit', 'study_abroad_edu']),
  protectJobs: true,
  search: '',
  pickedIds: new Set(),
  profile: { name: '', email: '', phone: '' },
  remember: false,
  phoneOptIn: new Set(),
  sentIds: new Set(),
  queueIndex: 0,
  showAllFast: false,
  errors: {},
};

const stage = document.getElementById('stage');
const progressTrack = document.getElementById('progress-track');
const progressFill = document.getElementById('progress-fill');
const toastEl = document.getElementById('toast');
const announcerEl = document.getElementById('aria-announcer');
const footline = document.getElementById('footline');

let toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
}
function hideToast() {
  clearTimeout(toastTimer);
  toastEl.hidden = true;
}
function announce(msg) {
  if (!announcerEl) return;
  announcerEl.textContent = '';
  setTimeout(() => { announcerEl.textContent = msg; }, 50);
}

function safeGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function safeSet(k, v) { try { localStorage.setItem(k, v); } catch { /* ignore */ } }
function safeDel(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } }

function loadSaved() {
  const raw = safeGet(STORAGE_KEY);
  if (!raw) return;
  try {
    const saved = JSON.parse(raw);
    if (!saved || !saved.remember) return;
    state.remember = true;
    state.profile = {
      name: String(saved.profile?.name || ''),
      email: String(saved.profile?.email || ''),
      phone: String(saved.profile?.phone || ''),
    };
    state.sentIds = new Set(Array.isArray(saved.sentIds) ? saved.sentIds : []);
    state.pickedIds = new Set(Array.isArray(saved.pickedIds) ? saved.pickedIds : []);
  } catch { /* ignore corrupt data */ }
}

function persist() {
  if (!state.remember) { safeDel(STORAGE_KEY); return; }
  safeSet(STORAGE_KEY, JSON.stringify({
    remember: true,
    profile: state.profile,
    sentIds: [...state.sentIds],
    pickedIds: [...state.pickedIds],
  }));
}

function applyTheme(theme) {
  currentTheme = THEME_ORDER.includes(theme) ? theme : 'system';
  if (currentTheme === 'system') {
    document.documentElement.removeAttribute('data-theme');
    safeDel(THEME_KEY);
  } else {
    document.documentElement.setAttribute('data-theme', currentTheme);
    safeSet(THEME_KEY, currentTheme);
  }
  document.querySelectorAll('[data-theme-set]').forEach((btn) => {
    btn.setAttribute('aria-checked', String(btn.getAttribute('data-theme-set') === currentTheme));
  });
  const cycleBtn = document.getElementById('theme-cycle');
  if (cycleBtn) {
    cycleBtn.innerHTML = THEME_ICONS[currentTheme];
    cycleBtn.setAttribute('aria-label', `Theme: ${currentTheme}. Tap to switch.`);
    cycleBtn.setAttribute('title', `Theme: ${currentTheme}`);
  }
}

async function copyText(text, msg) {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.className = 'copy-helper';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    toast(msg);
  }
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function routeFromHash() {
  const raw = location.hash.replace(/^#\/?/, '').trim();
  if (raw === 'automate') return 'send-faster';
  const valid = new Set(['', 'pick-type', 'sms', 'companies', 'you', 'send', 'send-faster', 'done', 'devs']);
  return valid.has(raw) ? (raw || 'home') : 'home';
}

function navigate(route) {
  hideToast();
  const target = route === 'home' ? '#/' : `#/${route}`;
  if (location.hash === target) {
    state.route = route;
    render();
  } else {
    location.hash = target;
  }
  window.scrollTo({ top: 0, behavior: 'auto' });
  stage.focus({ preventScroll: true });
}

function visibleEntities() {
  return selectEntities(state.catalog.entities, {
    categories: [...state.categories],
    protectJobs: state.protectJobs,
  });
}

function queueEntities() {
  const byId = new Map(state.catalog.entities.map((e) => [e.id, e]));
  return [...state.pickedIds]
    .map((id) => byId.get(id))
    .filter((e) => e && !(state.protectJobs && e.protect_group === 'jobs'));
}

function updateChrome() {
  const stepNum = STEP_MAP[state.route];
  if (stepNum) {
    progressTrack.hidden = false;
    progressFill.setAttribute('data-step', String(stepNum));
  } else {
    progressTrack.hidden = true;
    progressFill.removeAttribute('data-step');
  }

  document.querySelectorAll('.nav-link').forEach((a) => {
    const k = a.getAttribute('data-nav');
    const isSendFaster = state.route === 'send-faster';
    const active = (k === 'flow' && Boolean(stepNum) && !isSendFaster) || k === state.route;
    a.classList.toggle('is-active', active);
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

function renderFooter() {
  const cfg = typeof SITE_CONFIG !== 'undefined' ? SITE_CONFIG : {};
  const links = [];
  if (cfg.repoUrl) {
    links.push(`<a href="${escapeHtml(cfg.repoUrl)}" target="_blank" rel="noopener noreferrer"><img class="btn-icon icon-ink" src="assets/icons/github.svg" alt="">GitHub</a>`);
  }
  if (cfg.linkedinUrl) {
    links.push(`<a href="${escapeHtml(cfg.linkedinUrl)}" target="_blank" rel="noopener noreferrer">LinkedIn</a>`);
  }
  links.push('<a href="#/devs">Devs &amp; AI</a>');
  links.push('<a href="https://www.sancharsaathi.gov.in/sfc/" target="_blank" rel="noopener noreferrer">Chakshu</a>');
  links.push('<a href="https://cms.rbi.org.in" target="_blank" rel="noopener noreferrer">RBI CMS</a>');

  footline.innerHTML = `
    <span>Free, open source. Runs only on your device.</span>
    <span class="foot-links">${links.join('')}</span>
  `;
}

/* ---------- Views ---------- */

function renderHome() {
  const q = state.heroQuiet;
  stage.innerHTML = `
    <section class="view-enter">
      <div class="hero-grid">
        <div>
          <h1 class="hero-title">
            Stop spam calls in India.
            <span class="soft">Keep real calls ringing.</span>
          </h1>
          <p class="hero-copy">
            Quiet loan, study-abroad, and cold sales calls. Bank OTPs, family, and interview calls keep ringing.
          </p>
          <div class="hero-cta-row">
            <a class="btn btn-primary btn-lg" href="#/pick-type">Start free</a>
            <a class="btn btn-outline btn-lg" href="#/sms">Quick DND (20 sec)</a>
          </div>
          <div class="hero-facts">
            <span>Free</span>
            <span>No login</span>
            <span>Stays on your device</span>
          </div>
        </div>

        <div class="hero-art-wrap">
          <div class="hero-art-frame">
            <img class="hero-illustration" src="assets/hero-filter.webp" width="320" height="320" fetchpriority="high" decoding="async" alt="Phone letting an important call ring while blocking spam calls">
          </div>
        </div>
      </div>

      <div class="demo-strip ${q ? 'is-quiet' : ''}">
        <div class="demo-head">
          <h2>What changes in 2 minutes</h2>
          <button type="button" class="demo-toggle" id="hero-toggle" aria-pressed="${q}">
            <span>${q ? 'Loan spam quieted' : 'Showing all spam'}</span>
          </button>
        </div>
        <div class="demo-grid">
          <div class="call-pill is-job">
            <strong>Priya (HR)</strong>
            <span>Interview call &middot; rings normally</span>
          </div>
          <div class="call-pill is-spam">
            <strong>Personal Loan</strong>
            <span>140-892-XXXX</span>
            <em>${q ? 'Quieted' : 'Spam'}</em>
          </div>
          <div class="call-pill is-spam">
            <strong>Study Abroad Loan</strong>
            <span>Education promo</span>
            <em>${q ? 'Quieted' : 'Spam'}</em>
          </div>
          <div class="call-pill is-spam">
            <strong>Customer service team</strong>
            <span>Cold sales call</span>
            <em>${q ? 'Quieted' : 'Spam'}</em>
          </div>
        </div>
      </div>

      <div class="path-grid">
        <a class="path-card" href="#/pick-type">
          <strong>Guided setup</strong>
          <span>Pick spam types, block 1909 promos, and send emails one by one.</span>
          <span class="path-go">Start (2 mins) &rarr;</span>
        </a>
        <a class="path-card" href="#/send-faster">
          <strong>Send faster</strong>
          <span>Open Gmail drafts directly in one tap per company or download a spreadsheet.</span>
          <span class="path-go">Open send list &rarr;</span>
        </a>
        <a class="path-card" href="#/devs">
          <strong>For devs &amp; AI</strong>
          <span>Let an AI assistant run it, use Termux, or check every verified source link.</span>
          <span class="path-go">View guide &rarr;</span>
        </a>
      </div>
    </section>
  `;

  document.getElementById('hero-toggle').addEventListener('click', () => {
    state.heroQuiet = !state.heroQuiet;
    renderHome();
  });
}

function renderPickType() {
  const cards = Object.entries(CAT_UI).map(([key, meta]) => {
    const on = state.categories.has(key);
    return `
      <button type="button" class="choice-card ${on ? 'is-on' : ''}" data-pick-cat="${escapeHtml(key)}" aria-pressed="${on}">
        <span class="choice-top">
          <span>${escapeHtml(meta.title)}</span>
          <span class="choice-check">${CHECK_SVG}</span>
        </span>
        <span class="choice-desc">${escapeHtml(meta.desc)}</span>
      </button>
    `;
  }).join('');

  stage.innerHTML = `
    <section class="step-wrap view-enter">
      <div class="step-top-row">
        <p class="step-count">Step 1 of 5</p>
      </div>
      <h1 class="step-title">What's calling you?</h1>
      <p class="step-sub">Tap every type you want to quiet.</p>

      <div class="choice-grid">${cards}</div>

      <div class="safe-bar">
        <div>
          <strong>Keep job calls safe</strong>
          <span>${state.protectJobs ? 'Naukri and Lusha stay hidden.' : 'Job sites shown in Step 3.'}</span>
        </div>
        <label class="switch-row" aria-label="Keep job calls safe">
          <input type="checkbox" id="toggle-protect" ${state.protectJobs ? 'checked' : ''}>
          <span class="switch-ui" aria-hidden="true"></span>
        </label>
      </div>

      <div class="step-nav">
        <a class="btn btn-text" href="#/">&larr; Home</a>
        <a class="btn btn-primary" href="#/sms">Next &rarr;</a>
      </div>
    </section>
  `;

  stage.querySelectorAll('[data-pick-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.getAttribute('data-pick-cat');
      if (state.categories.has(k)) state.categories.delete(k);
      else state.categories.add(k);
      renderPickType();
    });
  });

  document.getElementById('toggle-protect').addEventListener('change', (ev) => {
    state.protectJobs = ev.target.checked;
    if (state.protectJobs) {
      state.categories.delete('jobs_protected');
      state.catalog.entities
        .filter((e) => e.protect_group === 'jobs')
        .forEach((e) => state.pickedIds.delete(e.id));
    } else {
      state.categories.add('jobs_protected');
    }
    persist();
    renderPickType();
  });
}

function renderSms() {
  const items = [];
  if (state.categories.has('loans_credit')) items.push({ code: '1', title: 'Loans, banks & cards', text: 'BLOCK 1' });
  if (state.categories.has('study_abroad_edu')) items.push({ code: '3', title: 'Education & study abroad', text: 'BLOCK 3' });
  if (items.length === 0) {
    items.push({ code: '1', title: 'Loans, banks & cards', text: 'BLOCK 1' });
    items.push({ code: '3', title: 'Education & study abroad', text: 'BLOCK 3' });
  }
  items.push({ code: 'PROMO', title: 'All promo categories', text: 'BLOCK PROMO' });

  stage.innerHTML = `
    <section class="step-wrap view-enter">
      <div class="step-top-row">
        <p class="step-count">Step 2 of 5</p>
      </div>
      <h1 class="step-title">Fastest fix: SMS 1909.</h1>
      <p class="step-sub">Free official TRAI DND message. Stops registered <code>140xx</code> promo calls.</p>

      <div class="reassure">Bank OTPs, family, and regular recruiter numbers still ring.</div>

      <div class="sms-list">
        ${items.map((item) => `
          <div class="sms-card">
            <div>
              <strong>${escapeHtml(item.title)}</strong>
              <span class="sms-code">1909 &rarr; ${escapeHtml(item.text)}</span>
            </div>
            <div class="sms-actions">
              <a class="btn btn-primary btn-sm" href="${escapeHtml(buildSmsLink(item.code))}">Open SMS</a>
              <button type="button" class="btn btn-outline btn-sm" data-copy-sms="${escapeHtml(item.text)}">Copy</button>
            </div>
          </div>
        `).join('')}
      </div>

      <p class="muted small">
        Random 10-digit callers still calling? Report within 30 days on
        <a href="https://www.sancharsaathi.gov.in/sfc/Home/ucc-complaint.jsp" target="_blank" rel="noopener noreferrer">Sanchar Saathi Chakshu</a>.
        Undo anytime with <code>UNBLOCK 91</code> or <code>UNBLOCK 93</code>.
      </p>

      <div class="step-nav">
        <a class="btn btn-text" href="#/pick-type">&larr; Back</a>
        <a class="btn btn-primary" href="#/companies">Next &rarr;</a>
      </div>
    </section>
  `;

  stage.querySelectorAll('[data-copy-sms]').forEach((btn) => {
    btn.addEventListener('click', () => copyText(btn.getAttribute('data-copy-sms'), `Copied "${btn.getAttribute('data-copy-sms')}"`));
  });
}

function renderCompanies() {
  const q = state.search.trim().toLowerCase();
  const baseList = q
    ? selectEntities(state.catalog.entities, { categories: [], protectJobs: state.protectJobs })
    : (state.categories.size > 0
        ? visibleEntities()
        : selectEntities(state.catalog.entities, { categories: [], protectJobs: state.protectJobs }));

  const filtered = baseList.filter(
    (e) => !q || e.name.toLowerCase().includes(q) || (e.email || '').toLowerCase().includes(q)
  );

  const grouped = new Map();
  for (const e of filtered) {
    if (!grouped.has(e.category)) grouped.set(e.category, []);
    grouped.get(e.category).push(e);
  }

  const cfg = typeof SITE_CONFIG !== 'undefined' ? SITE_CONFIG : {};
  const addUrl = cfg.repoUrl
    ? `${cfg.repoUrl}/issues/new?title=${encodeURIComponent(`Add company: ${state.search.trim()}`)}&body=${encodeURIComponent('Company name:\nOfficial privacy/grievance page (https://):\nCategory (loans / study abroad / cold sales / directory):\n')}`
    : '';
  const groupHtml = filtered.length === 0
    ? `<div class="empty-box">
        <p><strong>No match for "${escapeHtml(state.search)}".</strong></p>
        <div class="row-gap row-center">
          <button type="button" class="btn btn-outline btn-sm" id="clear-search">Clear search</button>
          ${addUrl ? `<a class="btn btn-primary btn-sm" id="suggest-company" href="${escapeHtml(addUrl)}" target="_blank" rel="noopener noreferrer">Suggest "${escapeHtml(state.search.trim())}" on GitHub</a>` : ''}
        </div>
      </div>`
    : [...grouped.entries()].map(([catKey, items]) => {
        const title = state.catalog.categories[catKey]?.label || catKey;
        const allPicked = items.every((e) => state.pickedIds.has(e.id));
        return `
          <div class="picker-group">
            <div class="group-head">
              <h3>${escapeHtml(title)}</h3>
              <button type="button" class="mini-link" data-group-toggle="${escapeHtml(catKey)}">
                ${allPicked ? 'Clear group' : 'Select group'}
              </button>
            </div>
            <div class="chip-grid">
              ${items.map((e) => {
                const picked = state.pickedIds.has(e.id);
                const formTag = e.channel === 'form' || !e.email ? '<span class="chip-sub">form</span>' : '';
                return `<button type="button" class="pick-chip ${picked ? 'is-picked' : ''}" data-pick-id="${escapeHtml(e.id)}" aria-pressed="${picked}">${picked ? CHECK_SVG : ''}${escapeHtml(e.name)} ${formTag}</button>`;
              }).join('')}
            </div>
          </div>
        `;
      }).join('');

  const pickedCount = queueEntities().length;

  stage.innerHTML = `
    <section class="step-wrap view-enter">
      <div class="step-top-row">
        <p class="step-count">Step 3 of 5</p>
      </div>
      <h1 class="step-title">Pick who calls you.</h1>
      <p class="step-sub">Only pick companies you used.</p>

      <input type="search" class="search-input" id="company-search" placeholder="Search (e.g. Avanse, Paisabazaar)..." value="${escapeHtml(state.search)}" aria-label="Search companies">

      <div class="picker-toolbar">
        <span>${filtered.length} shown${state.protectJobs ? ' &middot; Job sites safe' : ''}</span>
        <div class="picker-bulk">
          <button type="button" class="btn btn-outline btn-sm" id="select-all-visible">Select all</button>
          <button type="button" class="btn btn-outline btn-sm" id="clear-all-picks">Clear</button>
        </div>
      </div>

      ${groupHtml}

      <div class="sticky-bar">
        <a class="btn btn-text" href="#/sms">&larr; Back</a>
        <a class="btn btn-primary" href="${pickedCount > 0 ? '#/you' : '#/done'}" id="continue-picks">
          ${pickedCount > 0 ? `Continue (${pickedCount})` : 'Skip emails'} &rarr;
        </a>
      </div>
    </section>
  `;

  const searchInput = document.getElementById('company-search');
  searchInput.addEventListener('input', () => {
    const pos = searchInput.selectionStart;
    state.search = searchInput.value;
    renderCompanies();
    const next = document.getElementById('company-search');
    if (next) { next.focus(); if (pos !== null) next.setSelectionRange(pos, pos); }
  });

  const cs = document.getElementById('clear-search');
  if (cs) cs.addEventListener('click', () => { state.search = ''; renderCompanies(); });

  document.getElementById('select-all-visible').addEventListener('click', () => {
    filtered.forEach((e) => state.pickedIds.add(e.id));
    persist();
    renderCompanies();
    toast(`Selected ${filtered.length}`);
  });

  document.getElementById('clear-all-picks').addEventListener('click', () => {
    state.pickedIds.clear();
    persist();
    renderCompanies();
  });

  stage.querySelectorAll('[data-group-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.getAttribute('data-group-toggle');
      const items = grouped.get(cat) || [];
      const allPicked = items.every((e) => state.pickedIds.has(e.id));
      items.forEach((e) => {
        if (allPicked) state.pickedIds.delete(e.id);
        else state.pickedIds.add(e.id);
      });
      persist();
      renderCompanies();
    });
  });

  stage.querySelectorAll('[data-pick-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-pick-id');
      if (state.pickedIds.has(id)) state.pickedIds.delete(id);
      else state.pickedIds.add(id);
      persist();
      renderCompanies();
    });
  });
}

function renderYou() {
  const count = queueEntities().length;
  if (count === 0) { navigate('companies'); return; }

  stage.innerHTML = `
    <section class="step-wrap view-enter">
      <div class="step-top-row">
        <p class="step-count">Step 4 of 5</p>
      </div>
      <h1 class="step-title">Your details.</h1>
      <p class="step-sub">Fills ${count} ${count === 1 ? 'draft' : 'drafts'}. Never leaves this browser.</p>

      <div class="card">
        <form id="profile-form" novalidate>
          <div class="field">
            <label for="f-name">Name</label>
            <input id="f-name" type="text" autocomplete="name" placeholder="Asha Rao" value="${escapeHtml(state.profile.name)}" aria-invalid="${state.errors.name ? 'true' : 'false'}" ${state.errors.name ? 'class="is-invalid" aria-describedby="err-name"' : ''}>
            ${state.errors.name ? `<span id="err-name" class="field-err">${escapeHtml(state.errors.name)}</span>` : ''}
          </div>
          <div class="field">
            <label for="f-email">Email</label>
            <span id="hint-email" class="field-hint">Format: you@example.com</span>
            <input id="f-email" type="email" autocomplete="email" placeholder="you@example.com" value="${escapeHtml(state.profile.email)}" aria-invalid="${state.errors.email ? 'true' : 'false'}" aria-describedby="hint-email${state.errors.email ? ' err-email' : ''}" ${state.errors.email ? 'class="is-invalid"' : ''}>
            ${state.errors.email ? `<span id="err-email" class="field-err">${escapeHtml(state.errors.email)}</span>` : ''}
          </div>
          <div class="field">
            <label for="f-phone">Mobile <span class="opt">(optional)</span></label>
            <span id="hint-phone" class="field-hint">Off by default. Choose per company next.</span>
            <div class="phone-prefix-wrap">
              <span class="phone-prefix">+91</span>
              <input id="f-phone" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="98765 43210" value="${escapeHtml(state.profile.phone)}" aria-describedby="hint-phone">
            </div>
          </div>
          <label class="switch-row">
            <input type="checkbox" id="f-remember" ${state.remember ? 'checked' : ''}>
            <span class="switch-ui" aria-hidden="true"></span>
            <span>Save progress on this device only</span>
          </label>
        </form>
      </div>

      <div class="step-nav">
        <a class="btn btn-text" href="#/companies">&larr; Back</a>
        <button type="button" class="btn btn-primary" id="to-send">Build ${count === 1 ? 'draft' : `${count} drafts`} &rarr;</button>
      </div>
    </section>
  `;

  document.getElementById('f-name').addEventListener('input', (e) => {
    state.profile.name = e.target.value;
    if (state.errors.name && e.target.value.trim()) {
      delete state.errors.name;
      e.target.classList.remove('is-invalid');
      e.target.setAttribute('aria-invalid', 'false');
      e.target.removeAttribute('aria-describedby');
      const err = document.getElementById('err-name');
      if (err) err.remove();
    }
    persist();
  });
  document.getElementById('f-email').addEventListener('input', (e) => {
    state.profile.email = e.target.value;
    if (state.errors.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.target.value.trim())) {
      delete state.errors.email;
      e.target.classList.remove('is-invalid');
      e.target.setAttribute('aria-invalid', 'false');
      e.target.setAttribute('aria-describedby', 'hint-email');
      const err = document.getElementById('err-email');
      if (err) err.remove();
    }
    persist();
  });
  document.getElementById('f-phone').addEventListener('input', (e) => { state.profile.phone = e.target.value; persist(); });
  document.getElementById('f-remember').addEventListener('change', (e) => { state.remember = e.target.checked; persist(); });

  const proceed = () => {
    const errs = {};
    if (!state.profile.name.trim()) errs.name = 'Enter your name.';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(state.profile.email.trim())) errs.email = 'Enter an email like you@example.com.';
    state.errors = errs;
    if (Object.keys(errs).length > 0) {
      renderYou();
      const first = stage.querySelector(errs.name ? '#f-name' : '#f-email');
      if (first) first.focus();
      announce(errs.name || errs.email);
      return;
    }
    state.queueIndex = 0;
    navigate('send');
  };

  document.getElementById('profile-form').addEventListener('submit', (e) => { e.preventDefault(); proceed(); });
  document.getElementById('to-send').addEventListener('click', proceed);
}

function renderSend() {
  const queue = queueEntities();
  if (queue.length === 0) { navigate('companies'); return; }
  const idx = Math.max(0, Math.min(state.queueIndex, queue.length - 1));
  state.queueIndex = idx;
  const entity = queue[idx];
  const isFormOnly = entity.channel === 'form' || !entity.email;
  const includePhone = state.phoneOptIn.has(entity.id);
  const isDone = state.sentIds.has(entity.id);
  const today = todayIST();
  const draft = renderLetter(entity, state.profile, { todayIST: today, includePhone });
  const links = !isFormOnly ? buildMailLinks(entity.email, draft.subject, draft.body) : null;
  const gcalUrl = buildGoogleCalendarUrl(entity.name, today, 30);
  const doneCount = queue.filter((e) => state.sentIds.has(e.id)).length;
  const hasNext = idx < queue.length - 1;

  stage.innerHTML = `
    <section class="step-wrap view-enter">
      <div class="step-top-row">
        <p class="step-count">Step 5 of 5 &middot; ${idx + 1} of ${queue.length}${doneCount ? ` &middot; ${doneCount} done` : ''}</p>
        <a class="mini-link" href="#/send-faster">Send faster &rarr;</a>
      </div>

      <div class="queue-dots" aria-label="Jump to company">
        ${queue.map((item, i) => `
          <button type="button" class="q-dot ${i === idx ? 'is-current' : ''} ${state.sentIds.has(item.id) ? 'is-done' : ''}" data-q-idx="${i}" title="${escapeHtml(item.name)}" aria-label="${escapeHtml(item.name)}">
            ${state.sentIds.has(item.id) ? CHECK_SVG : i + 1}
          </button>
        `).join('')}
      </div>

      <article class="card">
        <div class="composer-head">
          <h2>${escapeHtml(entity.name)}</h2>
          <div class="badges">
            ${entity.rbi_regulated ? '<span class="tag tag-safe">RBI CMS (30d)</span>' : ''}
            ${isFormOnly ? '<span class="tag tag-warn">Web form</span>' : ''}
            ${isDone ? '<span class="tag tag-safe">Done</span>' : ''}
          </div>
        </div>

        <p class="to-line">
          ${isFormOnly ? 'Uses their official page' : `To: <code>${escapeHtml(entity.email)}</code>`}
          <span class="row-gap">
            <a href="${escapeHtml(entity.privacy_url)}" target="_blank" rel="noopener noreferrer">Official source</a>
          </span>
        </p>

        ${entity.account_steps ? `<div class="inline-note">${escapeHtml(entity.account_steps)}</div>` : ''}

        ${!isFormOnly ? `
          <div class="phone-box">
            <label class="switch-row">
              <input type="checkbox" id="q-phone-toggle" ${includePhone ? 'checked' : ''}>
              <span class="switch-ui" aria-hidden="true"></span>
              <span>Include phone ${state.profile.phone ? `(${escapeHtml(formatIndianPhone(state.profile.phone))})` : ''}</span>
            </label>
            <p class="phone-box-hint">Only turn on if they already have your number.</p>
            ${includePhone ? `
              <div class="phone-prefix-wrap phone-inline">
                <span class="phone-prefix">+91</span>
                <input id="q-phone-input" type="tel" inputmode="numeric" placeholder="98765 43210" value="${escapeHtml(state.profile.phone)}" aria-label="Phone number for this email">
              </div>
            ` : ''}
          </div>
        ` : ''}

        <details class="preview-box">
          <summary>Read email before sending</summary>
          <pre class="draft-pre">Subject: ${escapeHtml(draft.subject)}

${escapeHtml(draft.body)}</pre>
        </details>

        <div class="composer-primary">
          ${isFormOnly ? `
            <a class="btn btn-primary btn-lg" href="${escapeHtml(entity.action_url || entity.privacy_url)}" target="_blank" rel="noopener noreferrer">Open official page</a>
            <button type="button" class="btn btn-outline btn-lg" id="q-copy-body">Copy text</button>
          ` : `
            <a class="btn btn-primary btn-lg" href="${escapeHtml(links.gmail)}" target="_blank" rel="noopener noreferrer">
              <img class="btn-icon" src="assets/icons/gmail.svg" alt="">Open in Gmail
            </a>
            <a class="btn btn-outline btn-lg" href="${escapeHtml(links.mailto)}">${links.mailtoTooLong ? 'Mail app (paste)' : 'Mail app'}</a>
          `}
        </div>

        <div class="composer-secondary">
          ${!isFormOnly ? '<button type="button" class="btn btn-outline btn-sm" id="q-copy-body">Copy message</button>' : ''}
          ${!isFormOnly ? '<button type="button" class="btn btn-outline btn-sm" id="q-copy-to">Copy email</button>' : ''}
          <a class="btn btn-outline btn-sm" href="${escapeHtml(gcalUrl)}" target="_blank" rel="noopener noreferrer">${ICON_CAL}Google Calendar (30d)</a>
          <button type="button" class="btn btn-outline btn-sm" id="q-ics">Download .ics</button>
        </div>
        <p class="cal-hint">For Apple or Outlook Calendar, open the downloaded <code>.ics</code> file once.</p>
      </article>

      <div class="step-nav">
        <button type="button" class="btn btn-text" id="q-prev">${idx === 0 ? '&larr; Details' : '&larr; Previous'}</button>
        <button type="button" class="btn btn-primary" id="q-done-next">${hasNext ? 'Done, next &rarr;' : 'Finish &rarr;'}</button>
      </div>
    </section>
  `;

  stage.querySelectorAll('[data-q-idx]').forEach((btn) => {
    btn.addEventListener('click', () => { state.queueIndex = Number(btn.getAttribute('data-q-idx')); renderSend(); });
  });

  const phoneToggle = document.getElementById('q-phone-toggle');
  if (phoneToggle) {
    phoneToggle.addEventListener('change', (ev) => {
      if (ev.target.checked) state.phoneOptIn.add(entity.id);
      else state.phoneOptIn.delete(entity.id);
      renderSend();
      if (ev.target.checked) {
        const inp = document.getElementById('q-phone-input');
        if (inp && !inp.value) inp.focus();
      }
    });
  }

  const phoneInput = document.getElementById('q-phone-input');
  if (phoneInput) {
    phoneInput.addEventListener('input', (ev) => {
      state.profile.phone = ev.target.value;
      persist();
      const updated = renderLetter(entity, state.profile, { todayIST: today, includePhone: true });
      const pre = stage.querySelector('.draft-pre');
      if (pre) pre.textContent = `Subject: ${updated.subject}\n\n${updated.body}`;
      if (!isFormOnly) {
        const l = buildMailLinks(entity.email, updated.subject, updated.body);
        const gmailBtn = stage.querySelector('.composer-primary a.btn-primary');
        const mailtoBtn = stage.querySelector('.composer-primary a.btn-secondary, .composer-primary a.btn-outline');
        if (gmailBtn) gmailBtn.href = l.gmail;
        if (mailtoBtn) mailtoBtn.href = l.mailto;
      }
    });
  }

  document.getElementById('q-copy-body').addEventListener('click', () => {
    const latest = renderLetter(entity, state.profile, { todayIST: today, includePhone: state.phoneOptIn.has(entity.id) });
    copyText(`Subject: ${latest.subject}\n\n${latest.body}`, `Copied for ${entity.name}`);
  });

  const copyTo = document.getElementById('q-copy-to');
  if (copyTo) copyTo.addEventListener('click', () => copyText(entity.email, `Copied ${entity.email}`));

  document.getElementById('q-ics').addEventListener('click', () => {
    downloadFile(
      `chupcaller-${entity.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`,
      buildFollowUpIcs(entity.name, today, 30),
      'text/calendar;charset=utf-8'
    );
    toast('Downloaded .ics. Open it to add reminder.');
  });

  document.getElementById('q-prev').addEventListener('click', () => {
    if (idx === 0) navigate('you');
    else { state.queueIndex = idx - 1; renderSend(); }
  });

  document.getElementById('q-done-next').addEventListener('click', () => {
    state.sentIds.add(entity.id);
    persist();
    if (hasNext) {
      toast(`${doneCount + (isDone ? 0 : 1)} sent, ${queue.length - (doneCount + (isDone ? 0 : 1))} left`);
      state.queueIndex = idx + 1;
      renderSend();
    } else {
      navigate('done');
    }
  });
}

function renderSendFaster() {
  const queue = queueEntities();
  const hasProfile = Boolean(state.profile.name.trim() && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(state.profile.email.trim()));
  const emailQueue = queue.filter((e) => e.channel === 'email' && e.email);
  const doneCount = emailQueue.filter((e) => state.sentIds.has(e.id)).length;
  const remaining = emailQueue.length - doneCount;
  const today = todayIST();
  const shown = state.showAllFast ? emailQueue : emailQueue.slice(0, 6);

  const listHtml = queue.length === 0
    ? `<div class="empty-box">
        <p><strong>No companies picked yet.</strong></p>
        <a class="btn btn-primary btn-sm" href="#/companies">Pick companies &rarr;</a>
      </div>`
    : !hasProfile
      ? `<div class="empty-box">
          <p><strong>Add your name and email first.</strong></p>
          <a class="btn btn-primary btn-sm" href="#/you">Add details &rarr;</a>
        </div>`
      : `<div class="fast-list">
          ${shown.map((entity) => {
            const done = state.sentIds.has(entity.id);
            const draft = renderLetter(entity, state.profile, {
              todayIST: today,
              includePhone: state.phoneOptIn.has(entity.id),
            });
            const links = buildMailLinks(entity.email, draft.subject, draft.body);
            return `
              <div class="fast-row ${done ? 'is-done' : ''}">
                <div class="fast-row-main">
                  <strong>${escapeHtml(entity.name)}</strong>
                  <span>${escapeHtml(entity.email)}${done ? ' &middot; Opened' : ''}</span>
                </div>
                <a class="btn ${done ? 'btn-outline' : 'btn-primary'} btn-sm" data-fast-gmail="${escapeHtml(entity.id)}" href="${escapeHtml(links.gmail)}" target="_blank" rel="noopener noreferrer">
                  <img class="btn-icon" src="assets/icons/gmail.svg" alt="">${done ? 'Open again' : 'Open Gmail'}
                </a>
              </div>
            `;
          }).join('')}
        </div>
        ${emailQueue.length > 6 ? `<button type="button" class="mini-link" id="toggle-fast-all">${state.showAllFast ? 'Show fewer' : `Show all ${emailQueue.length} companies`}</button>` : ''}`;

  stage.innerHTML = `
    <section class="step-wrap view-enter">
      <div class="step-top-row">
        <p class="step-count">Step 5 of 5 &middot; Send faster${emailQueue.length ? ` &middot; ${doneCount}/${emailQueue.length} opened` : ''}</p>
        ${queue.length > 0 ? '<a class="mini-link" href="#/send">&larr; One by one</a>' : ''}
      </div>
      <h1 class="step-title">Send faster.</h1>
      <p class="step-sub">One tap per company opens Gmail without getting blocked by your browser.</p>

      <div class="card">
        ${emailQueue.length ? `<p class="muted small"><strong>${remaining} left</strong>. Tap each button to open Gmail and press Send.${!state.remember ? ' Turn on <em>Save progress</em> in Step 4 if finishing later.' : ''}</p>` : ''}
        ${listHtml}
      </div>

      <div class="two-col" id="fast-extras">
        <div class="info-card">
          <h3>Download spreadsheet</h3>
          <p>All selected drafts in one Excel / Google Sheets file.</p>
          <div class="card-actions">
            <button type="button" class="btn btn-outline btn-sm" id="export-csv" ${queue.length === 0 ? 'disabled' : ''}>Download spreadsheet</button>
          </div>
        </div>
        <div class="info-card">
          <h3>30-day reminders</h3>
          <p>Add a Google Calendar alert or download an <code>.ics</code> file on each company card.</p>
          <div class="card-actions">
            <a class="btn btn-outline btn-sm" href="${queue.length > 0 ? '#/send' : '#/companies'}">${queue.length > 0 ? 'Back to one-by-one' : 'Pick companies'}</a>
          </div>
        </div>
      </div>

      <div class="coming-soon-strip">
        <strong>Auto-send with Google</strong>
        <span>Coming soon (optional). You'll never have to sign in.</span>
      </div>

      <div class="step-nav">
        <a class="btn btn-text" href="${queue.length > 0 ? '#/send' : '#/companies'}">${queue.length > 0 ? '&larr; Back to one-by-one' : '&larr; Pick companies'}</a>
        ${queue.length > 0 ? '<a class="btn btn-primary" href="#/done">Done &rarr;</a>' : '<a class="btn btn-primary" href="#/companies">Pick companies &rarr;</a>'}
      </div>
    </section>
  `;

  stage.querySelectorAll('[data-fast-gmail]').forEach((a) => {
    a.addEventListener('click', () => {
      const id = a.getAttribute('data-fast-gmail');
      state.sentIds.add(id);
      persist();
      setTimeout(() => { if (state.route === 'send-faster') renderSendFaster(); }, 80);
    });
  });

  const toggleAll = document.getElementById('toggle-fast-all');
  if (toggleAll) {
    toggleAll.addEventListener('click', () => {
      state.showAllFast = !state.showAllFast;
      renderSendFaster();
    });
  }

  const csvBtn = document.getElementById('export-csv');
  if (csvBtn && queue.length > 0) {
    csvBtn.addEventListener('click', () => {
      const csv = buildCsvExport(queue, state.profile, {
        todayIST: today,
        phoneOptIn: state.phoneOptIn,
      });
      downloadFile('chupcaller-drafts.csv', csv, 'text/csv;charset=utf-8');
      toast('Downloaded spreadsheet');
    });
  }
}

function renderDone() {
  const queue = queueEntities();
  const sentCount = queue.filter((e) => state.sentIds.has(e.id)).length;
  const msg = sentCount > 0
    ? `${sentCount} ${sentCount === 1 ? 'company' : 'companies'} opened. Job calls stayed safe.`
    : 'Your 1909 DND shortcuts are ready anytime.';

  const idRefusal = 'Hello,\n\nI cannot share a government ID photo (like Aadhaar or PAN) over email. Please verify my request using the contact details already on record and stop all promotional calls, SMS, and marketing sharing.\n\nThank you.';
  const followUp30 = 'Hello,\n\nFollowing up on my opt-out and data deletion request from 30 days ago. Please confirm in writing that my details are removed from promotional lists. If this is unresolved, I may escalate through official channels (such as RBI CMS at cms.rbi.org.in for regulated lenders).\n\nThank you.';

  stage.innerHTML = `
    <section class="step-wrap view-enter">
      <div class="done-check">${BIG_CHECK_SVG}</div>
      <h1 class="step-title">All set.</h1>
      <p class="step-sub">${escapeHtml(msg)}</p>

      <div class="two-col">
        <div class="info-card">
          <h3>Still getting 10-digit spam?</h3>
          <p>Report within 30 days on Sanchar Saathi Chakshu.</p>
          <div class="card-actions">
            <a class="btn btn-outline btn-sm" href="https://www.sancharsaathi.gov.in/sfc/Home/ucc-complaint.jsp" target="_blank" rel="noopener noreferrer">Open Chakshu &rarr;</a>
          </div>
        </div>
        <div class="info-card">
          <h3>No reply after 30 days?</h3>
          <p>For banks or loan apps, file free at RBI CMS (14440).</p>
          <div class="card-actions">
            <a class="btn btn-outline btn-sm" href="https://cms.rbi.org.in" target="_blank" rel="noopener noreferrer">Open RBI CMS &rarr;</a>
          </div>
        </div>
      </div>

      <details class="more-info">
        <summary>If they ask for Aadhaar/PAN ID</summary>
        <div class="code-box">
          <pre id="tpl-id">${escapeHtml(idRefusal)}</pre>
          <button type="button" class="mini-copy" data-copy-tpl="tpl-id">Copy</button>
        </div>
      </details>

      <details class="more-info">
        <summary>If they stay silent for 30 days</summary>
        <div class="code-box">
          <pre id="tpl-30">${escapeHtml(followUp30)}</pre>
          <button type="button" class="mini-copy" data-copy-tpl="tpl-30">Copy</button>
        </div>
      </details>

      <div class="card after-card">
        <strong>Know someone flooded with spam calls?</strong>
        <p class="muted small share-lead">Send them this page. Free, no login, two minutes.</p>
        <div class="row-gap">
          <button type="button" class="btn btn-primary" id="share-btn">Share link</button>
          <a class="btn btn-outline" href="${queue.length > 0 ? '#/send' : '#/companies'}">${queue.length > 0 ? 'Back to queue' : 'Pick companies'}</a>
          <button type="button" class="btn btn-text" id="clear-all">Clear my data</button>
        </div>
      </div>
    </section>
  `;

  stage.querySelectorAll('[data-copy-tpl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pre = document.getElementById(btn.getAttribute('data-copy-tpl'));
      if (pre) copyText(pre.textContent, 'Copied reply template');
    });
  });

  document.getElementById('share-btn').addEventListener('click', async () => {
    const isHttp = location.protocol.startsWith('http');
    const shareData = {
      title: 'ChupCaller',
      text: 'Stop Indian spam calls while keeping real calls ringing. Free, runs on your device.',
      ...(isHttp ? { url: location.href.split('#')[0] } : {}),
    };
    if (navigator.share) {
      try { await navigator.share(shareData); return; } catch { /* fall through */ }
    }
    copyText(isHttp ? `${shareData.text} ${shareData.url}` : shareData.text, 'Copied share text');
  });

  document.getElementById('clear-all').addEventListener('click', () => {
    clearEverything();
    navigate('home');
  });
}

function renderDevs() {
  const cfg = typeof SITE_CONFIG !== 'undefined' ? SITE_CONFIG : {};
  const aiUrl = cfg.aiSetupRawUrl || 'https://raw.githubusercontent.com/parity-byte/chupcaller/main/AI-SETUP.md';
  const aiPrompt = `Set up ChupCaller on my computer so I can stop loan spam without blocking job calls. Read ${aiUrl} and follow it one step at a time. Ask me before each step.`;

  stage.innerHTML = `
    <section class="wide-wrap view-enter">
      <h1 class="step-title">For devs &amp; AI assistants.</h1>
      <p class="step-sub">Zero backend, zero tracking. Open DevTools &rarr; Network to verify.</p>

      <div class="stack-cards">
        <div class="info-card">
          <span class="tag tag-safe">Easiest if you're new</span>
          <h2>Let an AI assistant set it up</h2>
          <p>Paste this into Antigravity, Claude Code, Codex, Gemini CLI, or Cursor:</p>
          <div class="code-box">
            <pre id="ai-prompt">${escapeHtml(aiPrompt)}</pre>
            <button type="button" class="mini-copy" id="copy-ai-prompt">Copy</button>
          </div>
        </div>

        <div class="info-card">
          <h2>Run locally or on Android Termux</h2>
          <p>Python 3.8+ standard library only. Same 33 verified contacts.</p>
          <div class="code-box">
            <pre id="dev-cli">python3 chupcaller.py list
python3 chupcaller.py dnd
python3 chupcaller.py draft --id paisabazaar --name "Asha" --email "you@example.com"
python3 chupcaller.py serve</pre>
            <button type="button" class="mini-copy" id="copy-dev-cli">Copy</button>
          </div>
        </div>

        <div class="info-card">
          <h2>Run all checks</h2>
          <div class="code-box">
            <pre id="dev-test">python3 scripts/build.py
node --test tests/core.test.mjs
python3 -m unittest discover -s tests -p "test_*.py" -v
node tests/e2e.mjs</pre>
            <button type="button" class="mini-copy" id="copy-dev-test">Copy</button>
          </div>
        </div>
      </div>

      <div class="two-col">
        <div class="info-card">
          <h3>How contacts are verified</h3>
          <p>
            Every entry in <code>data/india_entities.json</code> is a role-based mailbox verified on <strong>2026-12-29</strong> from an official <code>https://</code> policy page. No employee names, no phone numbers, no accusations.
          </p>
        </div>
        <div class="info-card">
          <h3>Legal timing &amp; credits</h3>
          <p>
            Drafts cite each company's privacy policy today and switch automatically to India's DPDP Act, 2023 on 13 May 2027
            (<a href="https://www.pib.gov.in/PressReleasePage.aspx?PRID=2336151" target="_blank" rel="noopener noreferrer">PIB PRID 2336151</a>).
            MIT-licensed, adapted from <a href="${escapeHtml(cfg.upstreamUrl || 'https://github.com/gary23w/f-ck_data_brokers')}" target="_blank" rel="noopener noreferrer">gary23w/f-ck_data_brokers</a> (featured by SavvyNik).
          </p>
        </div>
      </div>

      <div class="step-nav">
        <div class="row-gap">
          <a class="btn btn-text" href="#/">&larr; Home</a>
          <button type="button" class="btn btn-outline btn-sm" id="dev-clear">Clear saved data</button>
          ${cfg.repoUrl ? `<a class="btn btn-outline btn-sm" href="${escapeHtml(cfg.repoUrl)}" target="_blank" rel="noopener noreferrer"><img class="btn-icon icon-ink" src="assets/icons/github.svg" alt="">GitHub</a>` : ''}
          ${cfg.linkedinUrl ? `<a class="btn btn-outline btn-sm" href="${escapeHtml(cfg.linkedinUrl)}" target="_blank" rel="noopener noreferrer">LinkedIn</a>` : ''}
        </div>
        <a class="btn btn-primary" href="#/pick-type">Start ChupCaller &rarr;</a>
      </div>
    </section>
  `;

  document.getElementById('copy-ai-prompt').addEventListener('click', () => copyText(aiPrompt, 'Copied AI setup prompt'));
  document.getElementById('copy-dev-cli').addEventListener('click', () => copyText(document.getElementById('dev-cli').textContent, 'Copied CLI'));
  document.getElementById('copy-dev-test').addEventListener('click', () => copyText(document.getElementById('dev-test').textContent, 'Copied tests'));
  document.getElementById('dev-clear').addEventListener('click', () => clearEverything());
}

function clearEverything() {
  state.profile = { name: '', email: '', phone: '' };
  state.phoneOptIn.clear();
  state.sentIds.clear();
  state.pickedIds.clear();
  state.remember = false;
  persist();
  toast('Cleared local data');
}

function render() {
  updateChrome();
  switch (state.route) {
    case 'pick-type': renderPickType(); break;
    case 'sms': renderSms(); break;
    case 'companies': renderCompanies(); break;
    case 'you': renderYou(); break;
    case 'send': renderSend(); break;
    case 'send-faster': renderSendFaster(); break;
    case 'done': renderDone(); break;
    case 'devs': renderDevs(); break;
    default: renderHome(); break;
  }
}

function wireChrome() {
  applyTheme(safeGet(THEME_KEY) || 'system');
  document.querySelectorAll('[data-theme-set]').forEach((btn) => {
    btn.addEventListener('click', () => applyTheme(btn.getAttribute('data-theme-set')));
  });
  const cycleBtn = document.getElementById('theme-cycle');
  if (cycleBtn) {
    cycleBtn.addEventListener('click', () => {
      const next = THEME_ORDER[(THEME_ORDER.indexOf(currentTheme) + 1) % THEME_ORDER.length];
      applyTheme(next);
    });
  }
  window.addEventListener('hashchange', () => {
    hideToast();
    state.route = routeFromHash();
    render();
    window.scrollTo({ top: 0, behavior: 'auto' });
  });
}

function init() {
  if (!state.catalog) {
    stage.innerHTML = '<section class="card fallback-card"><h1>Bundle missing</h1><p>Run <code>python3 scripts/build.py</code> and refresh.</p></section>';
    return;
  }
  loadSaved();
  wireChrome();
  renderFooter();
  state.route = routeFromHash();
  render();
}

init();
