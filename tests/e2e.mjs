// Zero-dependency headless Chrome E2E tests via Chrome DevTools Protocol.
// Run: node tests/e2e.mjs
// Optional: SAVE_SCREENSHOTS=1 node tests/e2e.mjs (saves to .taste-skill/e2e/)

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SAVE_SHOTS = process.env.SAVE_SCREENSHOTS === '1';
const SHOTS_DIR = path.join(ROOT, '.taste-skill', 'e2e');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
};

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return null;
}

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const safeRel = path.normalize(urlPath === '/' ? '/index.html' : urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
      const fullPath = path.join(ROOT, safeRel);
      if (!fullPath.startsWith(ROOT) || !existsSync(fullPath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(fullPath);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      res.end(readFileSync(fullPath));
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function startChrome(chromePath, userDataDir) {
  return new Promise((resolve, reject) => {
    const proc = spawn(chromePath, [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ], { stdio: ['ignore', 'ignore', 'pipe'] });

    let stderr = '';
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      reject(new Error(`Timed out starting Chrome. stderr: ${stderr}`));
    }, 15000);

    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve({ proc, wsUrl: m[1] });
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early (${code}): ${stderr}`));
    });
  });
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id) {
        const p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(JSON.stringify(msg.error)));
          else p.resolve(msg.result);
        }
      } else if (msg.method) {
        for (const fn of this.listeners.get(msg.method) || []) fn(msg.params);
      }
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }

  send(method, params = {}, sessionId = undefined) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
    });
  }

  close() {
    this.ws.close();
  }
}

async function run() {
  const chromePath = findChrome();
  if (!chromePath) {
    console.log('SKIP: No Chrome/Chromium binary found (set CHROME_PATH to enable E2E).');
    return;
  }

  if (SAVE_SHOTS) mkdirSync(SHOTS_DIR, { recursive: true });
  const userDataDir = mkdtempSync(path.join(os.tmpdir(), 'chupcaller-e2e-'));
  const { server, baseUrl } = await startStaticServer();
  let chromeProc = null;
  let cdp = null;
  const failures = [];
  const check = (name, fn) => {
    try {
      fn();
      console.log(`PASS ${name}`);
    } catch (err) {
      failures.push(`${name}: ${err.message}`);
      console.error(`FAIL ${name}: ${err.message}`);
    }
  };

  try {
    const started = await startChrome(chromePath, userDataDir);
    chromeProc = started.proc;
    cdp = new CdpClient(started.wsUrl);
    await cdp.ready;

    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });

    const pageErrors = [];
    const externalRequests = [];
    cdp.on('Runtime.exceptionThrown', (p) => pageErrors.push(p.exceptionDetails?.text || 'Runtime exception'));
    cdp.on('Log.entryAdded', (p) => {
      if (p.entry?.level === 'error') pageErrors.push(p.entry.text);
    });
    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') pageErrors.push(p.args.map((a) => a.value || a.description || '').join(' '));
    });
    cdp.on('Network.requestWillBeSent', (p) => {
      const u = p.request?.url || '';
      if (/^https?:\/\//i.test(u) && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i.test(u)) {
        externalRequests.push(u);
      }
    });

    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);
    await cdp.send('Log.enable', {}, sessionId);
    await cdp.send('Network.enable', {}, sessionId);
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `window.__cspViolations = []; document.addEventListener('securitypolicyviolation', (e) => window.__cspViolations.push(e.violatedDirective + ':' + e.blockedURI));`,
    }, sessionId);

    const evalJs = async (expression) => {
      const res = await cdp.send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
      }, sessionId);
      if (res.exceptionDetails) {
        throw new Error(`Eval error: ${res.exceptionDetails.text || JSON.stringify(res.exceptionDetails)}`);
      }
      return res.result?.value;
    };

    const waitMs = (ms) => new Promise((r) => setTimeout(r, ms));
    const navTo = async (url) => {
      await cdp.send('Page.navigate', { url }, sessionId);
      await waitMs(450);
    };
    const setViewport = async (width, height, mobile = false) => {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 2,
        mobile,
      }, sessionId);
      await waitMs(180);
    };
    const shot = async (name) => {
      if (!SAVE_SHOTS) return;
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 86 }, sessionId);
      writeFileSync(path.join(SHOTS_DIR, `${name}.jpg`), Buffer.from(data, 'base64'));
    };
    const assertHiddenCompliance = async (label) => {
      const bad = await evalJs(`
        [...document.querySelectorAll('[hidden]')]
          .filter(el => getComputedStyle(el).display !== 'none')
          .map(el => el.tagName + (el.id ? '#' + el.id : '') + (el.className ? '.' + String(el.className).replace(/\\s+/g, '.') : ''))
      `);
      check(`${label} [hidden] elements stay hidden`, () => assert.deepEqual(bad, []));
    };
    const assertNoOverflow = async (label) => {
      const stats = await evalJs(`({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth, topbarOverflow: (() => { const nav = document.querySelector('.topbar-inner'); return nav ? Math.ceil(nav.scrollWidth - nav.clientWidth) : 0; })() })`);
      check(`${label} no horizontal overflow`, () => {
        assert.ok(stats.scrollW <= stats.innerW + 1, `scrollWidth ${stats.scrollW} > innerWidth ${stats.innerW}`);
        assert.ok(stats.topbarOverflow <= 1, `topbar overflow ${stats.topbarOverflow}px`);
      });
    };

    // 1. file:// check (exact bug from v1!)
    const fileUrl = pathToFileURL(path.join(ROOT, 'index.html')).href;
    await setViewport(1440, 900, false);
    await navTo(`${fileUrl}#/companies`);
    await evalJs(`(() => {
      const s = document.getElementById('company-search');
      s.value = 'Avanse';
      s.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await waitMs(150);
    const fileAvanse = await evalJs(`document.body.innerText.includes('Avanse Financial Services') || document.body.innerText.includes('Avanse')`);
    const fileCount = await evalJs(`document.querySelectorAll('[data-pick-id]').length`);
    check('file:// loads catalog and search for Avanse finds Avanse', () => {
      assert.ok(fileAvanse, 'Avanse missing on file://');
      assert.ok(fileCount >= 1, `Expected >=1 Avanse chip, got ${fileCount}`);
    });

    // 2. HTTP full flow: desktop dark + light
    await navTo(`${baseUrl}/index.html#/`);
    await evalJs(`document.documentElement.setAttribute('data-theme', 'dark')`);
    await waitMs(150);
    await assertHiddenCompliance('home desktop');
    await assertNoOverflow('home 1440px dark');
    const heroLines = await evalJs(`(() => { const h = document.querySelector('.hero-title'); const r = document.createRange(); r.selectNodeContents(h); return { lines: Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight)), text: h.innerText }; })()`);
    check('hero headline fits on 2 lines at 1440px', () => {
      assert.ok(heroLines.lines <= 2, `Expected <=2 lines, got ${heroLines.lines}: ${JSON.stringify(heroLines.text)}`);
    });
    await shot('home-desktop-dark');

    // Interactive hero toggle
    const beforePressed = await evalJs(`document.getElementById('hero-toggle').getAttribute('aria-pressed')`);
    await evalJs(`document.getElementById('hero-toggle').click()`);
    await waitMs(120);
    const afterPressed = await evalJs(`document.getElementById('hero-toggle').getAttribute('aria-pressed')`);
    check('hero interactive toggle flips state', () => assert.notEqual(beforePressed, afterPressed));
    await evalJs(`document.getElementById('hero-toggle').click()`);

    // Light theme desktop
    await evalJs(`document.querySelector('[data-theme-set="light"]').click()`);
    await waitMs(220);
    await shot('home-desktop-light');

    // Mobile 390px and 320px checks
    await setViewport(390, 844, true);
    await waitMs(200);
    await assertNoOverflow('home 390px');
    await shot('home-mobile-light');
    await evalJs(`document.getElementById('theme-cycle').click()`);
    await waitMs(200);
    await assertNoOverflow('home 390px dark');
    await shot('home-mobile-dark');

    await setViewport(320, 720, true);
    await waitMs(150);
    await assertNoOverflow('home 320px');

    // Back to desktop light for flow screenshots
    await setViewport(1440, 900, false);
    await evalJs(`document.querySelector('[data-theme-set="light"]').click()`);
    await waitMs(150);

    // #/pick-type
    await evalJs(`location.hash = '#/pick-type'`);
    await waitMs(250);
    const protectDefault = await evalJs(`document.getElementById('toggle-protect').checked`);
    check('Protect Jobs is ON by default', () => assert.equal(protectDefault, true));
    await shot('step1-pick-type');

    // #/sms
    await evalJs(`location.hash = '#/sms'`);
    await waitMs(250);
    const smsHrefs = await evalJs(`[...document.querySelectorAll('a[href^="sms:"]')].map(a => a.getAttribute('href'))`);
    check('SMS 1909 links include BLOCK 1 and BLOCK 3', () => {
      assert.ok(smsHrefs.includes('sms:1909?body=BLOCK%201'));
      assert.ok(smsHrefs.includes('sms:1909?body=BLOCK%203'));
    });
    await shot('step2-sms');

    // #/companies
    await evalJs(`location.hash = '#/companies'`);
    await waitMs(250);
    const protectedCheck = await evalJs(`({ naukri: !!document.querySelector('[data-pick-id="naukri"]'), lusha: !!document.querySelector('[data-pick-id="lusha"]'), shown: document.querySelectorAll('[data-pick-id]').length })`);
    check('Naukri and Lusha excluded while Protect Jobs is ON', () => {
      assert.equal(protectedCheck.naukri, false);
      assert.equal(protectedCheck.lusha, false);
      assert.ok(protectedCheck.shown >= 20, `Expected >=20 default shown, got ${protectedCheck.shown}`);
    });

    await evalJs(`document.getElementById('select-all-visible').click()`);
    await waitMs(120);
    const allPickedLabel = await evalJs(`document.getElementById('continue-picks').innerText`);
    check('Select all picks every visible company', () => {
      assert.match(allPickedLabel, new RegExp(`Continue \\(${protectedCheck.shown}\\)`));
    });
    await evalJs(`document.getElementById('clear-all-picks').click()`);
    await waitMs(120);
    const clearedLabel = await evalJs(`document.getElementById('continue-picks').innerText`);
    check('Clear button unselects all companies', () => assert.match(clearedLabel, /Skip emails/));

    // Group toggle test
    await evalJs(`document.querySelector('[data-group-toggle="study_abroad_edu"]').click()`);
    await waitMs(100);
    const grpCount = await evalJs(`document.querySelectorAll('.pick-chip.is-picked').length`);
    check('Per-group Select group picks category', () => assert.ok(grpCount >= 5, `Expected >=5 in edu group, got ${grpCount}`));
    await evalJs(`document.querySelector('[data-group-toggle="study_abroad_edu"]').click()`);
    await waitMs(100);

    // Search Avanse and select Paisabazaar + Avanse
    await evalJs(`(() => {
      const s = document.getElementById('company-search');
      s.value = 'Avanse';
      s.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await waitMs(120);
    await evalJs(`document.querySelector('[data-pick-id="avanse"]').click()`);
    await waitMs(80);
    await evalJs(`(() => {
      const s = document.getElementById('company-search');
      s.value = 'Paisabazaar';
      s.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await waitMs(120);
    await evalJs(`document.querySelector('[data-pick-id="paisabazaar"]').click()`);
    await waitMs(80);
    await evalJs(`(() => {
      const s = document.getElementById('company-search');
      s.value = '';
      s.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await waitMs(150);
    await shot('step3-companies');

    // Verify Protect Jobs OFF unlocks Naukri/Lusha
    await evalJs(`location.hash = '#/pick-type'`);
    await waitMs(120);
    await evalJs(`document.getElementById('toggle-protect').click()`);
    await waitMs(120);
    await evalJs(`location.hash = '#/companies'`);
    await waitMs(150);
    const unlocked = await evalJs(`({ naukri: !!document.querySelector('[data-pick-id="naukri"]'), lusha: !!document.querySelector('[data-pick-id="lusha"]') })`);
    check('Turning Protect Jobs OFF unlocks Naukri and Lusha', () => {
      assert.equal(unlocked.naukri, true);
      assert.equal(unlocked.lusha, true);
    });
    // Turn Protect Jobs back ON
    await evalJs(`location.hash = '#/pick-type'`);
    await waitMs(120);
    await evalJs(`document.getElementById('toggle-protect').click()`);
    await waitMs(120);

    // #/you validation + +91 prefix
    await evalJs(`location.hash = '#/you'`);
    await waitMs(250);
    await evalJs(`document.getElementById('to-send').click()`);
    await waitMs(120);
    const errs = await evalJs(`document.body.innerText`);
    check('Step 4 validates empty name and email', () => {
      assert.match(errs, /Enter your name\./);
      assert.match(errs, /Enter a valid email\./);
    });
    const prefixText = await evalJs(`document.querySelector('.phone-prefix')?.textContent?.trim()`);
    check('Phone input shows default +91 prefix', () => assert.equal(prefixText, '+91'));
    await evalJs(`(() => {
      const n = document.getElementById('f-name'); n.value = 'Asha Rao'; n.dispatchEvent(new Event('input', { bubbles: true }));
      const e = document.getElementById('f-email'); e.value = 'asha@example.com'; e.dispatchEvent(new Event('input', { bubbles: true }));
      const p = document.getElementById('f-phone'); p.value = '9876543210'; p.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await waitMs(120);
    const clearedErrs = await evalJs(`document.querySelectorAll('.field-err').length`);
    check('Step 4 clears validation errors live as user types valid values', () => assert.equal(clearedErrs, 0));
    await shot('step4-you');
    await evalJs(`document.getElementById('to-send').click()`);
    await waitMs(250);

    // #/send per-entity phone opt-in + Google Calendar + .ics hint
    await evalJs(`document.querySelector('.preview-box').open = true`);
    const sendInfo = await evalJs(`({
      heading: document.querySelector('.composer-head h2')?.textContent,
      body: document.querySelector('.draft-pre')?.textContent,
      gcal: document.querySelector('a[href^="https://calendar.google.com/calendar/render"]')?.getAttribute('href'),
      calHint: document.querySelector('.cal-hint')?.textContent,
    })`);
    check('Step 5 omits phone by default and shows GCal + .ics hint', () => {
      assert.equal(sendInfo.heading, 'Avanse Financial Services');
      assert.doesNotMatch(sendInfo.body || '', /98765/);
      assert.ok(sendInfo.gcal?.startsWith('https://calendar.google.com/calendar/render?action=TEMPLATE'));
      assert.match(sendInfo.calHint || '', /\.ics/);
      assert.match(sendInfo.calHint || '', /Apple|Outlook/);
    });
    await evalJs(`document.getElementById('q-phone-toggle').click()`);
    await waitMs(150);
    await evalJs(`document.querySelector('.preview-box').open = true`);
    const avanseWithPhone = await evalJs(`document.querySelector('.draft-pre')?.textContent`);
    check('Step 5 adds +91 phone live when toggled ON for Avanse', () => {
      assert.match(avanseWithPhone || '', /\+91 98765 43210/);
    });
    await shot('step5-send');

    // Switch to Paisabazaar (second item) — phone must stay OFF!
    await evalJs(`document.getElementById('q-done-next').click()`);
    await waitMs(200);
    await evalJs(`document.querySelector('.preview-box').open = true`);
    const paisaCheck = await evalJs(`({ heading: document.querySelector('.composer-head h2')?.textContent, body: document.querySelector('.draft-pre')?.textContent, checked: document.getElementById('q-phone-toggle').checked })`);
    check('Phone opt-in does NOT leak to Paisabazaar', () => {
      assert.equal(paisaCheck.heading, 'Paisabazaar');
      assert.equal(paisaCheck.checked, false);
      assert.doesNotMatch(paisaCheck.body || '', /98765/);
    });
    await evalJs(`document.getElementById('q-done-next').click()`);
    await waitMs(200);
    const doneTitle = await evalJs(`document.querySelector('.step-title')?.textContent`);
    check('Finishing queue navigates to #/done', () => assert.equal(doneTitle, 'All set.'));

    // #/automate
    await evalJs(`location.hash = '#/automate'`);
    await waitMs(250);
    const autoInfo = await evalJs(`({ text: document.body.innerText, csvDisabled: document.getElementById('export-csv')?.disabled })`);
    check('#/automate labels Google Sign-In optional convenience only', () => {
      assert.match(autoInfo.text, /Optional convenience only/i);
      assert.equal(autoInfo.csvDisabled, false);
    });
    await shot('automate-light');

    // #/devs
    await evalJs(`location.hash = '#/devs'`);
    await waitMs(250);
    const devsInfo = await evalJs(`({ text: document.body.innerText, hasDrawer: !!document.getElementById('dev-drawer') })`);
    check('#/devs has no DPDP preview toggle and no floating drawer', () => {
      assert.doesNotMatch(devsInfo.text, /Preview 13 May 2027/i);
      assert.equal(devsInfo.hasDrawer, false);
    });
    await shot('devs-light');

    // Global runtime hygiene checks
    const cspViolations = await evalJs(`window.__cspViolations`);
    check('zero CSP violations', () => assert.deepEqual(cspViolations, []));
    check('zero external HTTP requests', () => assert.deepEqual(externalRequests, []));
    check('zero console/page errors', () => assert.deepEqual(pageErrors, []));
  } finally {
    if (cdp) cdp.close();
    if (chromeProc) chromeProc.kill('SIGKILL');
    server.close();
    rmSync(userDataDir, { recursive: true, force: true });
  }

  if (failures.length > 0) {
    console.error(`\n${failures.length} E2E check(s) failed.`);
    process.exit(1);
  }
  console.log('\nAll E2E checks passed.');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
