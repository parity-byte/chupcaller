import {
  DPDP_START_DATE,
  buildFollowUpIcs,
  buildMailLinks,
  buildSmsLink,
  escapeHtml,
  renderLetter,
  selectEntities,
  todayIST,
} from './core.js';

const STORAGE_KEY = 'chupcaller_local_v2';
const THEME_KEY = 'chupcaller_theme';
const TOTAL_STEPS = 5;

const CHECK_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
const BIG_CHECK_SVG = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

const STEP_LABELS = {
  1: 'What calls you',
  2: 'Fast SMS fix',
  3: 'Pick companies',
  4: 'Your details',
  5: 'Send queue',
};

const CAT_UI = {
  loans_credit: {
    title: 'Loans & credit cards',
    desc: 'Personal loans, insurance sites, banks, NBFCs, credit bureaus.',
    sms: { code: '1', label: 'Block loan, bank & card promos' },
  },
  study_abroad_edu: {
    title: 'Study abroad & coaching',
    desc: 'Education loans, overseas consultants, college portals.',
    sms: { code: '3', label: 'Block education & coaching promos' },
  },
  b2b_leads: {
    title: 'Cold sales / call-center teams',
    desc: 'Contact list sites behind "we provide customer service" calls.',
    sms: null,
  },
  directories: {
    title: 'Caller-ID & directories',
    desc: 'Hide your number from public search. Does not block recruiters.',
    sms: null,
  },
};

const state = {
  catalog: typeof BUNDLED_CATALOG !== 'undefined' ? BUNDLED_CATALOG : null,
  step: 0, // 0 = home, 1..5 = wizard, 6 = done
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
  previewDpdp: false,
  errors: {},
};

const stage = document.getElementById('stage');
const progressTrack = document.getElementById('progress-track');
const progressFill = document.getElementById('progress-fill');
const toastEl = document.getElementById('toast');
const devDrawer = document.getElementById('dev-drawer');
const devBackdrop = document.getElementById('dev-backdrop');
const savedStatus = document.getElementById('saved-status');

let toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
}

function effectiveDate() {
  return state.previewDpdp ? DPDP_START_DATE : todayIST();
}

function safeStorageGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function safeStorageSet(key, val) {
  try { localStorage.setItem(key, val); } catch { /* ignore */ }
}
function safeStorageDel(key) {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}

function loadSaved() {
  const raw = safeStorageGet(STORAGE_KEY);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.remember) return;
    state.remember = true;
    state.profile = {
      name: String(parsed.profile?.name || ''),
      email: String(parsed.profile?.email || ''),
      phone: String(parsed.profile?.phone || ''),
    };
    state.sentIds = new Set(Array.isArray(parsed.sentIds) ? parsed.sentIds : []);
    state.pickedIds = new Set(Array.isArray(parsed.pickedIds) ? parsed.pickedIds : []);
  } catch { /* ignore corrupt storage */ }
}

function persist() {
  if (!state.remember) {
    safeStorageDel(STORAGE_KEY);
    savedStatus.textContent = 'Nothing saved on this device.';
    return;
  }
  safeStorageSet(
    STORAGE_KEY,
    JSON.stringify({
      remember: true,
      profile: state.profile,
      sentIds: [...state.sentIds],
      pickedIds: [...state.pickedIds],
    })
  );
  savedStatus.textContent = 'Saved in this browser only (localStorage). Never uploaded.';
}

function applyTheme(theme) {
  if (theme === 'system') {
    document.documentElement.removeAttribute('data-theme');
    safeStorageDel(THEME_KEY);
  } else {
    document.documentElement.setAttribute('data-theme', theme);
    safeStorageSet(THEME_KEY, theme);
  }
  document.querySelectorAll('[data-theme-set]').forEach((btn) => {
    btn.setAttribute('aria-checked', String(btn.getAttribute('data-theme-set') === theme));
  });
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

function downloadIcs(entityName) {
  const ics = buildFollowUpIcs(entityName, todayIST(), 30);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `chupcaller-${entityName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast('Saved 30-day reminder');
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

function go(step) {
  state.step = step;
  state.errors = {};
  if (step === 5) {
    const q = queueEntities();
    if (state.queueIndex >= q.length) state.queueIndex = 0;
  }
  render();
  window.scrollTo({ top: 0, behavior: 'auto' });
  stage.focus({ preventScroll: true });
}

function updateProgress() {
  if (state.step === 0 || state.step === 6) {
    progressTrack.hidden = true;
    return;
  }
  progressTrack.hidden = false;
  progressFill.style.width = `${Math.round((state.step / TOTAL_STEPS) * 100)}%`;
}

/* ---------- Views ---------- */

function renderHome() {
  const quiet = state.heroQuiet;
  stage.innerHTML = `
    <section class="view-enter">
      <div class="hero-grid">
        <div>
          <div class="hero-kicker">India &middot; Free &middot; Runs in your browser</div>
          <h1 class="hero-title">
            Waiting for an interview.<br>
            <span class="muted-line">Getting loan calls instead.</span>
          </h1>
          <p class="hero-copy">
            I got tired of loan, study-abroad, and cold sales calls drowning out real HR calls.
            So I put the TRAI SMS shortcuts and verified privacy emails in one calm flow. Nothing leaves your phone or laptop.
          </p>
          <div class="hero-cta-row">
            <button type="button" class="btn btn-primary btn-lg" id="start-flow">Start &middot; takes 2 mins</button>
            <button type="button" class="btn btn-outline btn-lg" id="jump-sms">Just the 1909 SMS</button>
          </div>
          <div class="hero-meta">
            <span>Zero server</span>
            <span>No login</span>
            <span>You hit Send yourself</span>
          </div>
        </div>

        <div class="phone-frame ${quiet ? 'is-quiet' : ''}" id="hero-phone" aria-label="Interactive call example">
          <div class="phone-notch" aria-hidden="true"></div>
          <div class="phone-status">
            <span>10:42 AM</span>
            <span>${quiet ? 'Filtered' : '4 calls before lunch'}</span>
          </div>
          <div class="call-stack">
            <div class="call-item is-job">
              <div class="call-main">
                <span class="call-name">Priya &middot; Talent Team</span>
                <span class="call-sub">Interview slot &middot; regular line</span>
              </div>
              <span class="call-tag">Ringing</span>
            </div>
            <div class="call-item is-spam">
              <div class="call-main">
                <span class="call-name">Personal Loan Pre-Approved</span>
                <span class="call-sub">140-892-XXXX</span>
              </div>
              <span class="call-tag">${quiet ? 'Quiet' : 'Spam'}</span>
            </div>
            <div class="call-item is-spam">
              <div class="call-main">
                <span class="call-name">Study Abroad Loan Offer</span>
                <span class="call-sub">unknown &middot; edu promo</span>
              </div>
              <span class="call-tag">${quiet ? 'Quiet' : 'Spam'}</span>
            </div>
            <div class="call-item is-spam">
              <div class="call-main">
                <span class="call-name">"Customer service team"</span>
                <span class="call-sub">cold sales list</span>
              </div>
              <span class="call-tag">${quiet ? 'Quiet' : 'Spam'}</span>
            </div>
          </div>
          <button type="button" class="phone-toggle" id="hero-toggle" aria-pressed="${quiet}">
            <span>${quiet ? 'Spam quieted, job calls safe' : 'Tap to quiet the spam'}</span>
            <span class="phone-toggle-knob" aria-hidden="true"></span>
          </button>
        </div>
      </div>

      <div class="how-strip">
        <div class="how-item">
          <strong>1. Stop promo calls fast</strong>
          <p>One SMS to 1909 blocks loan and education promos without touching OTPs or HR numbers.</p>
        </div>
        <div class="how-item">
          <strong>2. Pick only who calls you</strong>
          <p>No mass blasting strangers. Tap the exact companies you already signed up with.</p>
        </div>
        <div class="how-item">
          <strong>3. Send one email at a time</strong>
          <p>Opens in Gmail or your mail app with their official grievance inbox already filled in.</p>
        </div>
      </div>
    </section>
  `;

  document.getElementById('start-flow').addEventListener('click', () => go(1));
  document.getElementById('jump-sms').addEventListener('click', () => go(2));
  document.getElementById('hero-toggle').addEventListener('click', () => {
    state.heroQuiet = !state.heroQuiet;
    renderHome();
  });
}

function renderStep1() {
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
      <div class="step-eyebrow">Step 1 of 5 &middot; ${STEP_LABELS[1]}</div>
      <h1 class="step-title">What is blowing up your phone?</h1>
      <p class="step-sub">Pick everything that sounds familiar. You can change this anytime.</p>

      <div class="choice-grid">${cards}</div>

      <div class="safe-bar">
        <div class="safe-bar-text">
          <strong>Job calls stay safe</strong>
          <span>${state.protectJobs ? 'Naukri and Lusha are skipped so recruiters can still reach you.' : 'Off. Naukri and Lusha will show up in Step 3.'}</span>
        </div>
        <label class="switch-row switch-safe" aria-label="Protect job and recruiter calls">
          <input type="checkbox" id="toggle-protect" ${state.protectJobs ? 'checked' : ''}>
          <span class="switch-ui" aria-hidden="true"></span>
        </label>
      </div>

      <div class="step-nav">
        <button type="button" class="btn btn-text" id="back-home">&larr; Back</button>
        <button type="button" class="btn btn-primary" id="to-step2">Next &rarr;</button>
      </div>
    </section>
  `;

  stage.querySelectorAll('[data-pick-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.getAttribute('data-pick-cat');
      if (state.categories.has(k)) state.categories.delete(k);
      else state.categories.add(k);
      renderStep1();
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
    renderStep1();
  });

  document.getElementById('back-home').addEventListener('click', () => go(0));
  document.getElementById('to-step2').addEventListener('click', () => go(2));
}

function renderStep2() {
  const smsItems = [];
  if (state.categories.has('loans_credit')) {
    smsItems.push({ code: '1', title: 'Loans, banks, insurance & credit cards', text: 'BLOCK 1' });
  }
  if (state.categories.has('study_abroad_edu')) {
    smsItems.push({ code: '3', title: 'Education, coaching & study abroad', text: 'BLOCK 3' });
  }
  if (smsItems.length === 0) {
    smsItems.push({ code: '1', title: 'Loans, banks, insurance & credit cards', text: 'BLOCK 1' });
    smsItems.push({ code: '3', title: 'Education, coaching & study abroad', text: 'BLOCK 3' });
  }
  smsItems.push({ code: 'PROMO', title: 'Or stop every promotional category', text: 'BLOCK PROMO' });

  stage.innerHTML = `
    <section class="step-wrap view-enter">
      <div class="step-eyebrow">Step 2 of 5 &middot; ${STEP_LABELS[2]}</div>
      <h1 class="step-title">Do the 20-second SMS first.</h1>
      <p class="step-sub">Emails take days. Blocking promotional categories on <strong>1909</strong> cuts off registered <code>140xx</code> callers fast.</p>

      <div class="reassure">
        Safe for job hunting. Bank OTPs, order alerts, and recruiters calling from normal mobile numbers still reach you.
      </div>

      <div class="sms-list">
        ${smsItems.map((item) => `
          <div class="sms-card">
            <div class="sms-card-main">
              <strong>${escapeHtml(item.title)}</strong>
              <span class="sms-bubble">SMS to 1909: ${escapeHtml(item.text)}</span>
            </div>
            <div class="sms-actions">
              <a class="btn btn-primary btn-sm" href="${escapeHtml(buildSmsLink(item.code))}">Open SMS</a>
              <button type="button" class="btn btn-outline btn-sm" data-copy-sms="${escapeHtml(item.text)}">Copy</button>
            </div>
          </div>
        `).join('')}
      </div>

      <details class="more-info">
        <summary>Random 10-digit numbers still calling?</summary>
        <p>
          Some agents bypass <code>140xx</code> rules by using regular SIM cards. Report those numbers within 30 days on DoT's Sanchar Saathi Chakshu:
          <a href="https://www.sancharsaathi.gov.in/sfc/Home/ucc-complaint.jsp" target="_blank" rel="noopener noreferrer">Report spam (UCC)</a> or
          <a href="https://www.sancharsaathi.gov.in/sfc/Home/sfc-complaint.jsp" target="_blank" rel="noopener noreferrer">Report fraud</a>.
          To undo a 1909 block later, text <code>UNBLOCK 91</code> (loans) or <code>UNBLOCK 93</code> (education).
        </p>
      </details>

      <div class="step-nav">
        <button type="button" class="btn btn-text" id="back-1">&larr; Back</button>
        <button type="button" class="btn btn-primary" id="to-3">Done or skip &rarr;</button>
      </div>
    </section>
  `;

  stage.querySelectorAll('[data-copy-sms]').forEach((btn) => {
    btn.addEventListener('click', () => copyText(btn.getAttribute('data-copy-sms'), `Copied "${btn.getAttribute('data-copy-sms')}"`));
  });
  document.getElementById('back-1').addEventListener('click', () => go(1));
  document.getElementById('to-3').addEventListener('click', () => go(3));
}

function renderStep3() {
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

  const groupHtml = filtered.length === 0
    ? `<div class="empty-box">
        <p><strong>No match for "${escapeHtml(state.search)}".</strong></p>
        <p class="muted small">Try a shorter word, or clear the search box. Only public verified contacts are listed right now.</p>
        <button type="button" class="btn btn-outline btn-sm" id="clear-search">Clear search</button>
      </div>`
    : [...grouped.entries()].map(([catKey, items]) => {
        const title = state.catalog.categories[catKey]?.label || catKey;
        return `
          <div class="picker-group">
            <h3>${escapeHtml(title)}</h3>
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
      <div class="step-eyebrow">Step 3 of 5 &middot; ${STEP_LABELS[3]}</div>
      <h1 class="step-title">Only tap companies you recognize.</h1>
      <p class="step-sub">
        Don't email strangers. It just tells them your address works. Pick the ones you actually used or keep hearing from.
      </p>

      <input type="search" class="search-input" id="company-search" placeholder="Search across all ${state.protectJobs ? 31 : 33} verified companies (e.g. Avanse, Paisabazaar)..." value="${escapeHtml(state.search)}" aria-label="Search companies">

      <div class="picker-meta">
        <span>${filtered.length} ${filtered.length === 1 ? 'company' : 'companies'} shown ${state.protectJobs ? '&middot; Job sites hidden' : ''}</span>
        ${pickedCount > 0 ? `<button type="button" class="btn-text" id="clear-picks">Clear picked</button>` : ''}
      </div>

      ${groupHtml}

      <div class="sticky-bar">
        <button type="button" class="btn btn-text" id="back-2">&larr; Back</button>
        <button type="button" class="btn btn-primary" id="to-4">
          ${pickedCount > 0 ? `Continue (${pickedCount} picked) &rarr;` : 'Skip emails &rarr;'}
        </button>
      </div>
    </section>
  `;

  const searchInput = document.getElementById('company-search');
  searchInput.addEventListener('input', () => {
    const pos = searchInput.selectionStart;
    state.search = searchInput.value;
    renderStep3();
    const next = document.getElementById('company-search');
    if (next) {
      next.focus();
      if (pos !== null) next.setSelectionRange(pos, pos);
    }
  });

  const clearSearch = document.getElementById('clear-search');
  if (clearSearch) clearSearch.addEventListener('click', () => { state.search = ''; renderStep3(); });

  const clearPicks = document.getElementById('clear-picks');
  if (clearPicks) clearPicks.addEventListener('click', () => { state.pickedIds.clear(); persist(); renderStep3(); });

  stage.querySelectorAll('[data-pick-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-pick-id');
      if (state.pickedIds.has(id)) state.pickedIds.delete(id);
      else state.pickedIds.add(id);
      persist();
      renderStep3();
    });
  });

  document.getElementById('back-2').addEventListener('click', () => go(2));
  document.getElementById('to-4').addEventListener('click', () => go(pickedCount > 0 ? 4 : 6));
}

function renderStep4() {
  const count = queueEntities().length;
  stage.innerHTML = `
    <section class="step-wrap view-enter">
      <div class="step-eyebrow">Step 4 of 5 &middot; ${STEP_LABELS[4]}</div>
      <h1 class="step-title">Who should the emails come from?</h1>
      <p class="step-sub">Stays right here in your browser. Used only to fill in the ${count} ${count === 1 ? 'draft' : 'drafts'} you picked.</p>

      <div class="card">
        <form id="profile-form" novalidate>
          <div class="field">
            <label for="f-name">Your name</label>
            <input id="f-name" type="text" autocomplete="name" placeholder="Asha Rao" value="${escapeHtml(state.profile.name)}">
            ${state.errors.name ? `<span class="field-err">${escapeHtml(state.errors.name)}</span>` : ''}
          </div>
          <div class="field">
            <label for="f-email">Your email</label>
            <input id="f-email" type="email" autocomplete="email" placeholder="you@example.com" value="${escapeHtml(state.profile.email)}">
            ${state.errors.email ? `<span class="field-err">${escapeHtml(state.errors.email)}</span>` : ''}
          </div>
          <div class="field">
            <label for="f-phone">Mobile number <span class="opt">(optional)</span></label>
            <input id="f-phone" type="tel" autocomplete="tel" placeholder="Only added when you flip a company's toggle ON" value="${escapeHtml(state.profile.phone)}">
            <span class="field-hint">Left out by default on every single email.</span>
          </div>
          <label class="switch-row">
            <input type="checkbox" id="f-remember" ${state.remember ? 'checked' : ''}>
            <span class="switch-ui" aria-hidden="true"></span>
            <span>Remember on this device only</span>
          </label>
        </form>
      </div>

      <div class="step-nav">
        <button type="button" class="btn btn-text" id="back-3">&larr; Back</button>
        <button type="button" class="btn btn-primary" id="to-5">Build my ${count === 1 ? 'draft' : `${count} drafts`} &rarr;</button>
      </div>
    </section>
  `;

  document.getElementById('f-name').addEventListener('input', (e) => { state.profile.name = e.target.value; persist(); });
  document.getElementById('f-email').addEventListener('input', (e) => { state.profile.email = e.target.value; persist(); });
  document.getElementById('f-phone').addEventListener('input', (e) => { state.profile.phone = e.target.value; persist(); });
  document.getElementById('f-remember').addEventListener('change', (e) => { state.remember = e.target.checked; persist(); });

  const proceed = () => {
    const errs = {};
    if (!state.profile.name.trim()) errs.name = 'Add the name they should look up.';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(state.profile.email.trim())) errs.email = 'Enter a valid email address.';
    state.errors = errs;
    if (Object.keys(errs).length > 0) {
      renderStep4();
      const firstErr = stage.querySelector(errs.name ? '#f-name' : '#f-email');
      if (firstErr) firstErr.focus();
      return;
    }
    state.queueIndex = 0;
    go(5);
  };

  document.getElementById('profile-form').addEventListener('submit', (e) => { e.preventDefault(); proceed(); });
  document.getElementById('to-5').addEventListener('click', proceed);
  document.getElementById('back-3').addEventListener('click', () => go(3));
}

function renderStep5() {
  const queue = queueEntities();
  if (queue.length === 0) { go(6); return; }
  const idx = Math.max(0, Math.min(state.queueIndex, queue.length - 1));
  state.queueIndex = idx;
  const entity = queue[idx];
  const isFormOnly = entity.channel === 'form' || !entity.email;
  const includePhone = state.phoneOptIn.has(entity.id);
  const isDone = state.sentIds.has(entity.id);
  const draft = renderLetter(entity, state.profile, { todayIST: effectiveDate(), includePhone });
  const links = !isFormOnly ? buildMailLinks(entity.email, draft.subject, draft.body) : null;
  const doneCount = queue.filter((e) => state.sentIds.has(e.id)).length;
  const hasNext = idx < queue.length - 1;

  stage.innerHTML = `
    <section class="step-wrap view-enter">
      <div class="step-eyebrow">Step 5 of 5 &middot; ${idx + 1} of ${queue.length} ${doneCount > 0 ? `&middot; ${doneCount} sent` : ''}</div>

      <div class="queue-dots" aria-label="Jump to company">
        ${queue.map((item, i) => `
          <button type="button" class="q-dot ${i === idx ? 'is-current' : ''} ${state.sentIds.has(item.id) ? 'is-done' : ''}" data-q-idx="${i}" title="${escapeHtml(item.name)}" aria-label="${escapeHtml(item.name)}${state.sentIds.has(item.id) ? ' (sent)' : ''}">
            ${state.sentIds.has(item.id) ? CHECK_SVG : i + 1}
          </button>
        `).join('')}
      </div>

      <article class="card">
        <div class="composer-head">
          <h2>${escapeHtml(entity.name)}</h2>
          <div class="badges">
            ${entity.rbi_regulated ? '<span class="tag tag-rbi">RBI CMS (30d)</span>' : ''}
            ${isFormOnly ? '<span class="tag tag-warn">Web form</span>' : ''}
            ${isDone ? '<span class="tag tag-safe">Sent</span>' : ''}
          </div>
        </div>

        <p class="to-line">
          ${isFormOnly ? 'Uses their official page' : `To: <code>${escapeHtml(entity.email)}</code>`} &middot;
          <a href="${escapeHtml(entity.privacy_url)}" target="_blank" rel="noopener noreferrer">Verified ${escapeHtml(entity.checked_date)}</a>
        </p>

        ${entity.account_steps ? `<div class="inline-note">${escapeHtml(entity.account_steps)}</div>` : ''}

        ${!isFormOnly ? `
          <div class="phone-box">
            <label class="switch-row">
              <input type="checkbox" id="q-phone-toggle" ${includePhone ? 'checked' : ''}>
              <span class="switch-ui" aria-hidden="true"></span>
              <span>Add my phone number to this email</span>
            </label>
            <p class="phone-box-hint">Leave off unless ${escapeHtml(entity.name)} already has your number.</p>
            ${includePhone ? `
              <input type="tel" class="phone-inline-input" id="q-phone-input" placeholder="Enter mobile number for this draft" value="${escapeHtml(state.profile.phone)}" aria-label="Mobile number for this draft">
            ` : ''}
          </div>
        ` : ''}

        <details class="preview-box" ${draft.dpdpActive ? 'open' : ''}>
          <summary>Read the exact message ${draft.dpdpActive ? '(DPDP 2027 preview)' : '(privacy policy)'}</summary>
          <pre class="draft-pre">Subject: ${escapeHtml(draft.subject)}

${escapeHtml(draft.body)}</pre>
        </details>

        <div class="composer-primary">
          ${isFormOnly ? `
            <a class="btn btn-primary btn-lg" href="${escapeHtml(entity.action_url || entity.privacy_url)}" target="_blank" rel="noopener noreferrer">Open official page</a>
            <button type="button" class="btn btn-secondary btn-lg" id="q-copy-body">Copy message</button>
          ` : `
            <a class="btn btn-primary btn-lg" href="${escapeHtml(links.gmail)}" target="_blank" rel="noopener noreferrer">Open in Gmail</a>
            <a class="btn btn-secondary btn-lg" href="${escapeHtml(links.mailto)}">${links.mailtoTooLong ? 'Mail app (paste body)' : 'Mail app'}</a>
          `}
        </div>

        <div class="composer-secondary">
          ${!isFormOnly ? '<button type="button" class="btn btn-outline btn-sm" id="q-copy-body">Copy message</button>' : ''}
          ${!isFormOnly ? '<button type="button" class="btn btn-outline btn-sm" id="q-copy-to">Copy email</button>' : ''}
          <button type="button" class="btn btn-outline btn-sm" id="q-ics">30-day reminder</button>
        </div>
      </article>

      <div class="step-nav">
        <button type="button" class="btn btn-text" id="q-prev">${idx === 0 ? '&larr; Details' : '&larr; Previous'}</button>
        <button type="button" class="btn btn-primary" id="q-done-next">
          ${hasNext ? 'Sent, next &rarr;' : 'Finish &rarr;'}
        </button>
      </div>
    </section>
  `;

  stage.querySelectorAll('[data-q-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.queueIndex = Number(btn.getAttribute('data-q-idx'));
      renderStep5();
    });
  });

  const phoneToggle = document.getElementById('q-phone-toggle');
  if (phoneToggle) {
    phoneToggle.addEventListener('change', (ev) => {
      if (ev.target.checked) state.phoneOptIn.add(entity.id);
      else state.phoneOptIn.delete(entity.id);
      renderStep5();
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
      const updated = renderLetter(entity, state.profile, { todayIST: effectiveDate(), includePhone: true });
      const pre = stage.querySelector('.draft-pre');
      if (pre) pre.textContent = `Subject: ${updated.subject}\n\n${updated.body}`;
      if (!isFormOnly) {
        const l = buildMailLinks(entity.email, updated.subject, updated.body);
        const gmailBtn = stage.querySelector('.composer-primary a.btn-primary');
        const mailtoBtn = stage.querySelector('.composer-primary a.btn-secondary');
        if (gmailBtn) gmailBtn.href = l.gmail;
        if (mailtoBtn) mailtoBtn.href = l.mailto;
      }
    });
  }

  document.getElementById('q-copy-body').addEventListener('click', () => {
    const latest = renderLetter(entity, state.profile, { todayIST: effectiveDate(), includePhone: state.phoneOptIn.has(entity.id) });
    copyText(`Subject: ${latest.subject}\n\n${latest.body}`, `Copied message for ${entity.name}`);
  });

  const copyTo = document.getElementById('q-copy-to');
  if (copyTo) copyTo.addEventListener('click', () => copyText(entity.email, `Copied ${entity.email}`));

  document.getElementById('q-ics').addEventListener('click', () => downloadIcs(entity.name));

  document.getElementById('q-prev').addEventListener('click', () => {
    if (idx === 0) go(4);
    else { state.queueIndex = idx - 1; renderStep5(); }
  });

  document.getElementById('q-done-next').addEventListener('click', () => {
    state.sentIds.add(entity.id);
    persist();
    if (hasNext) {
      toast(`${doneCount + (isDone ? 0 : 1)} down, ${queue.length - (doneCount + (isDone ? 0 : 1))} left`);
      state.queueIndex = idx + 1;
      renderStep5();
    } else {
      go(6);
    }
  });
}

function renderDone() {
  const queue = queueEntities();
  const sentCount = queue.filter((e) => state.sentIds.has(e.id)).length;
  const msg = sentCount > 0
    ? `You handled ${sentCount} ${sentCount === 1 ? 'company' : 'companies'}${state.protectJobs ? ', and your job calls stayed protected' : ''}.`
    : 'Your 1909 shortcuts are ready whenever spam starts up again.';

  stage.innerHTML = `
    <section class="step-wrap view-enter">
      <div class="done-check">${BIG_CHECK_SVG}</div>
      <h1 class="step-title">Good call. You're done for today.</h1>
      <p class="step-sub">${escapeHtml(msg)}</p>

      <div class="next-grid">
        <div class="next-box">
          <strong>If 10-digit callers ignore this</strong>
          <p>Report the number within 30 days on DoT's Sanchar Saathi Chakshu portal.</p>
          <a href="https://www.sancharsaathi.gov.in/sfc/Home/ucc-complaint.jsp" target="_blank" rel="noopener noreferrer">Open Chakshu spam report &rarr;</a>
        </div>
        <div class="next-box">
          <strong>If a bank or NBFC stays silent</strong>
          <p>Wait 30 days after emailing their grievance officer, then escalate free at RBI CMS.</p>
          <a href="https://cms.rbi.org.in" target="_blank" rel="noopener noreferrer">Open cms.rbi.org.in &rarr;</a>
        </div>
      </div>

      <div class="card">
        <strong>Know someone getting 10 loan calls a day?</strong>
        <p class="muted small share-lead">Send them this link. Zero logins, zero servers, takes two minutes on a phone.</p>
        <div class="composer-primary composer-tight">
          <button type="button" class="btn btn-primary" id="share-btn">Share with a friend</button>
          <button type="button" class="btn btn-outline" id="review-queue">${queue.length > 0 ? 'Back to queue' : 'Pick companies'}</button>
          <button type="button" class="btn btn-text" id="clear-all">Clear my data</button>
        </div>
      </div>
    </section>
  `;

  document.getElementById('share-btn').addEventListener('click', async () => {
    const isHttp = location.protocol.startsWith('http');
    const shareData = {
      title: 'ChupCaller',
      text: 'Stop loan & study-abroad spam calls in India without blocking recruiter calls. Free, runs in your browser.',
      ...(isHttp ? { url: location.href } : {}),
    };
    if (navigator.share) {
      try { await navigator.share(shareData); return; } catch { /* fall through */ }
    }
    copyText(isHttp ? `${shareData.text} ${shareData.url}` : shareData.text, 'Copied share text');
  });

  document.getElementById('review-queue').addEventListener('click', () => {
    if (queue.length > 0) go(5);
    else go(3);
  });

  document.getElementById('clear-all').addEventListener('click', () => {
    clearEverything();
    go(0);
  });
}

function clearEverything() {
  state.profile = { name: '', email: '', phone: '' };
  state.phoneOptIn.clear();
  state.sentIds.clear();
  state.pickedIds.clear();
  state.remember = false;
  state.previewDpdp = false;
  document.getElementById('preview-dpdp').checked = false;
  persist();
  toast('Cleared local data');
}

function render() {
  updateProgress();
  if (state.step === 0) renderHome();
  else if (state.step === 1) renderStep1();
  else if (state.step === 2) renderStep2();
  else if (state.step === 3) renderStep3();
  else if (state.step === 4) renderStep4();
  else if (state.step === 5) renderStep5();
  else renderDone();
}

/* ---------- Drawer & Topbar Wiring ---------- */
function setDrawer(open) {
  devDrawer.hidden = !open;
  devBackdrop.hidden = !open;
  if (open) document.getElementById('close-devs').focus();
  else document.getElementById('open-devs').focus();
}

function wireChrome() {
  const savedTheme = safeStorageGet(THEME_KEY) || 'system';
  applyTheme(savedTheme);

  document.querySelectorAll('[data-theme-set]').forEach((btn) => {
    btn.addEventListener('click', () => applyTheme(btn.getAttribute('data-theme-set')));
  });

  document.getElementById('nav-home').addEventListener('click', () => go(0));
  document.getElementById('open-devs').addEventListener('click', () => setDrawer(true));
  document.getElementById('close-devs').addEventListener('click', () => setDrawer(false));
  devBackdrop.addEventListener('click', () => setDrawer(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !devDrawer.hidden) setDrawer(false);
  });

  document.getElementById('preview-dpdp').addEventListener('change', (ev) => {
    state.previewDpdp = ev.target.checked;
    toast(state.previewDpdp ? 'Previewing 13 May 2027 DPDP wording' : 'Back to today\'s privacy-policy wording');
    if (state.step === 5) renderStep5();
  });

  document.getElementById('copy-cli').addEventListener('click', () => {
    copyText(document.getElementById('cli-snippet').textContent, 'Copied commands');
  });

  document.getElementById('dev-clear').addEventListener('click', () => {
    clearEverything();
    render();
  });
}

function init() {
  if (!state.catalog) {
    stage.innerHTML = '<section class="card fallback-card"><h1>Bundle missing</h1><p>Run <code>python3 scripts/build.py</code> to build <code>app.bundle.js</code>, then refresh.</p></section>';
    return;
  }
  loadSaved();
  persist();
  wireChrome();
  render();
}

init();
