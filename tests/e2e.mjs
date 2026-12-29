// Zero-dependency outcome-based headless Chrome E2E tests via Chrome DevTools Protocol.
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
  '.webp': 'image/webp',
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
      await waitMs(160);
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
          .map(el => el.tagName + (el.id ? '#' + el.id : ''))
      `);
      check(`${label} [hidden] elements stay hidden`, () => assert.deepEqual(bad, []));
    };
    const assertNoOverflow = async (label) => {
      const stats = await evalJs(`({
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
        topbarOverflow: (() => {
          const nav = document.querySelector('.topbar-inner');
          return nav ? Math.ceil(nav.scrollWidth - nav.clientWidth) : 0;
        })()
      })`);
      check(`${label} no horizontal overflow`, () => {
        assert.ok(stats.scrollW <= stats.innerW + 1, `scrollWidth ${stats.scrollW} > innerWidth ${stats.innerW}`);
        assert.ok(stats.topbarOverflow <= 1, `topbar overflow ${stats.topbarOverflow}px`);
      });
    };

    // 1. file:// check (Avanse search + bundled hero art)
    const fileUrl = pathToFileURL(path.join(ROOT, 'index.html')).href;
    await setViewport(1440, 900, false);
    await navTo(`${fileUrl}#/`);
    const fileImgOk = await evalJs(`new Promise((resolve) => {
      const deadline = Date.now() + 3000;
      const check = () => {
        const img = document.querySelector('.hero-illustration');
        if (img && img.complete && img.naturalWidth > 0) return resolve(true);
        if (Date.now() > deadline) return resolve(false);
        setTimeout(check, 50);
      };
      check();
    })`);
    check('file:// loads hero WebP illustration cleanly', () => assert.equal(fileImgOk, true));

    await navTo(`${fileUrl}#/companies`);
    await evalJs(`(() => {
      const s = document.getElementById('company-search');
      s.value = 'Avanse';
      s.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await waitMs(150);
    const fileAvanse = await evalJs(`document.querySelectorAll('[data-pick-id]').length >= 1 && document.body.innerText.includes('Avanse')`);
    check('file:// loads catalog and Avanse search returns results', () => assert.equal(fileAvanse, true));

    // 2. HTTP Home desktop light & dark + opaque header + footer links
    await navTo(`${baseUrl}/index.html#/`);
    await evalJs(`document.querySelector('[data-theme-set="light"]').click()`);
    await waitMs(220);
    await assertHiddenCompliance('home desktop');
    await assertNoOverflow('home 1440px light');

    const headerAlpha = await evalJs(`(() => {
      const bg = getComputedStyle(document.querySelector('.topbar')).backgroundColor;
      const m = bg.match(/rgba?\\(\\s*\\d+,\\s*\\d+,\\s*\\d+(?:,\\s*([\\d.]+))?\\s*\\)/);
      return m && m[1] !== undefined ? Number(m[1]) : 1;
    })()`);
    check('Sticky header background is solid opaque (no text bleed)', () => assert.ok(headerAlpha >= 0.98, `alpha=${headerAlpha}`));

    const heroLines = await evalJs(`(() => {
      const h = document.querySelector('.hero-title');
      return { lines: Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight)), text: h.innerText };
    })()`);
    check('Hero headline is universal and fits cleanly on 2 lines at 1440px', () => {
      assert.ok(heroLines.lines <= 2, `lines=${heroLines.lines}`);
      assert.match(heroLines.text, /Stop spam calls in India/i);
    });

    const footerLinks = await evalJs(`[...document.querySelectorAll('footer a')].map(a => a.getAttribute('href'))`);
    check('Footer includes GitHub and LinkedIn links', () => {
      assert.ok(footerLinks.includes('https://github.com/parity-byte/chupcaller'));
      assert.ok(footerLinks.includes('https://www.linkedin.com/in/parth-ag'));
    });

    await shot('home-desktop-light');
    await evalJs(`document.querySelector('[data-theme-set="dark"]').click()`);
    await waitMs(220);
    await shot('home-desktop-dark');

    // Interactive demo toggle
    const beforeP = await evalJs(`document.getElementById('hero-toggle').getAttribute('aria-pressed')`);
    await evalJs(`document.getElementById('hero-toggle').click()`);
    await waitMs(120);
    const afterP = await evalJs(`document.getElementById('hero-toggle').getAttribute('aria-pressed')`);
    check('Landing spam-quiet demo toggle flips state', () => assert.notEqual(beforeP, afterP));
    await evalJs(`document.getElementById('hero-toggle').click()`);

    // 3. Empty Send Faster guard (must NOT say "Start guided flow")
    await evalJs(`location.hash = '#/send-faster'`);
    await waitMs(200);
    const emptyFastText = await evalJs(`document.body.innerText`);
    check('Empty #/send-faster guides user to Pick companies (not Start guided flow)', () => {
      assert.match(emptyFastText, /Pick companies/i);
      assert.doesNotMatch(emptyFastText, /Start guided flow/i);
      assert.match(emptyFastText, /Coming soon/i);
      assert.doesNotMatch(emptyFastText, /restricted-scope|security audit|desktop oauth/i);
    });

    // 4. Desktop light guided flow + round-trip Send Faster continuity
    await evalJs(`document.querySelector('[data-theme-set="light"]').click()`);
    await evalJs(`location.hash = '#/pick-type'`);
    await waitMs(220);
    const protectDefault = await evalJs(`document.getElementById('toggle-protect').checked`);
    check('Step 1 keeps job calls protected by default', () => assert.equal(protectDefault, true));
    await shot('desktop-step1');

    await evalJs(`location.hash = '#/sms'`);
    await waitMs(220);
    const smsInfo = await evalJs(`({
      hrefs: [...document.querySelectorAll('a[href^="sms:"]')].map(a => a.getAttribute('href')),
      chakshuVisible: (() => { const a = document.querySelector('a[href*="ucc-complaint.jsp"]'); return !!(a && a.offsetParent !== null); })()
    })`);
    check('Step 2 includes TRAI 1909 links and always-visible Chakshu link', () => {
      assert.ok(smsInfo.hrefs.includes('sms:1909?body=BLOCK%201'));
      assert.ok(smsInfo.hrefs.includes('sms:1909?body=BLOCK%203'));
      assert.equal(smsInfo.chakshuVisible, true);
    });

    await evalJs(`location.hash = '#/companies'`);
    await waitMs(220);
    const protectedCheck = await evalJs(`({
      naukri: !!document.querySelector('[data-pick-id="naukri"]'),
      lusha: !!document.querySelector('[data-pick-id="lusha"]'),
      shown: document.querySelectorAll('[data-pick-id]').length
    })`);
    check('Step 3 hides Naukri and Lusha when Protect Jobs is ON', () => {
      assert.equal(protectedCheck.naukri, false);
      assert.equal(protectedCheck.lusha, false);
      assert.ok(protectedCheck.shown >= 20);
    });

    // Select all + Clear + Per-group toggle
    await evalJs(`document.getElementById('select-all-visible').click()`);
    await waitMs(100);
    const pickedAllText = await evalJs(`document.getElementById('continue-picks').innerText`);
    check('Select all picks every visible company', () => assert.match(pickedAllText, new RegExp(`Continue \\(${protectedCheck.shown}\\)`)));
    await evalJs(`document.getElementById('clear-all-picks').click()`);
    await waitMs(100);
    const clearedText = await evalJs(`document.getElementById('continue-picks').innerText`);
    check('Clear unselects all companies', () => assert.match(clearedText, /Skip emails/));

    await evalJs(`(() => {
      const s = document.getElementById('company-search');
      s.value = 'NoSuchLoanApp';
      s.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await waitMs(100);
    const suggestHref = await evalJs(`document.getElementById('suggest-company')?.getAttribute('href') || ''`);
    check('Empty search offers pre-filled GitHub link to suggest missing company', () => {
      assert.match(suggestHref, /^https:\/\/github\.com\/parity-byte\/chupcaller\/issues\/new\?title=/);
    });
    await evalJs(`document.getElementById('clear-search').click()`);
    await waitMs(80);

    // Pick 3 specific companies: Avanse, Paisabazaar, KreditBee
    for (const id of ['avanse', 'paisabazaar', 'kreditbee']) {
      await evalJs(`(() => {
        const s = document.getElementById('company-search');
        s.value = ${JSON.stringify(id)};
        s.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
      await waitMs(100);
      await evalJs(`document.querySelector('[data-pick-id="${id}"]').click()`);
      await waitMs(60);
    }
    await evalJs(`(() => {
      const s = document.getElementById('company-search');
      s.value = '';
      s.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);

    // Step 4 validation & live clear & +91
    await evalJs(`location.hash = '#/you'`);
    await waitMs(220);
    await evalJs(`document.getElementById('to-send').click()`);
    await waitMs(100);
    const errCount1 = await evalJs(`document.querySelectorAll('.field-err').length`);
    check('Step 4 validates empty name and email on submit', () => assert.equal(errCount1, 2));
    const prefix = await evalJs(`document.querySelector('.phone-prefix')?.textContent?.trim()`);
    check('Step 4 shows default +91 prefix', () => assert.equal(prefix, '+91'));

    await evalJs(`(() => {
      const n = document.getElementById('f-name'); n.value = 'Asha Rao'; n.dispatchEvent(new Event('input', { bubbles: true }));
      const e = document.getElementById('f-email'); e.value = 'asha@example.com'; e.dispatchEvent(new Event('input', { bubbles: true }));
      const p = document.getElementById('f-phone'); p.value = '9876543210'; p.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await waitMs(100);
    const errCount2 = await evalJs(`document.querySelectorAll('.field-err').length`);
    check('Step 4 clears errors live while typing valid details', () => assert.equal(errCount2, 0));
    await evalJs(`document.getElementById('to-send').click()`);
    await waitMs(220);

    // Step 5: Avanse phone opt-in, mark sent -> lands on Paisabazaar (#2)
    await evalJs(`document.querySelector('.preview-box').open = true`);
    const beforePhone = await evalJs(`document.querySelector('.draft-pre')?.textContent || ''`);
    check('Step 5 omits phone by default', () => assert.doesNotMatch(beforePhone, /98765/));
    await evalJs(`document.getElementById('q-phone-toggle').click()`);
    await waitMs(120);
    await evalJs(`document.querySelector('.preview-box').open = true`);
    const withPhone = await evalJs(`document.querySelector('.draft-pre')?.textContent || ''`);
    check('Step 5 inserts +91 phone live for Avanse only', () => assert.match(withPhone, /\+91 98765 43210/));

    // Mark Avanse sent -> advances to Paisabazaar (#2)
    await evalJs(`document.getElementById('q-done-next').click()`);
    await waitMs(180);
    await evalJs(`document.querySelector('.preview-box').open = true`);
    const onPaisa = await evalJs(`({
      name: document.querySelector('.composer-head h2')?.textContent,
      body: document.querySelector('.draft-pre')?.textContent || '',
      checked: document.getElementById('q-phone-toggle').checked
    })`);
    check('Phone opt-in does NOT leak to Paisabazaar (#2)', () => {
      assert.equal(onPaisa.name, 'Paisabazaar');
      assert.equal(onPaisa.checked, false);
      assert.doesNotMatch(onPaisa.body, /98765/);
    });

    // Jump to #/send-faster -> verify progress bar stays Step 5, direct <a> links exist (NO popup loop!), Back returns to #2!
    await evalJs(`document.querySelector('a[href="#/send-faster"]').click()`);
    await waitMs(220);
    const fastCheck = await evalJs(`({
      step: document.getElementById('progress-fill')?.getAttribute('data-step'),
      trackHidden: document.getElementById('progress-track')?.hidden,
      gmailLinks: [...document.querySelectorAll('a[data-fast-gmail]')].map(a => ({ id: a.getAttribute('data-fast-gmail'), href: a.getAttribute('href'), target: a.getAttribute('target') })),
      backText: document.querySelector('.step-nav a.btn-text')?.textContent?.trim(),
      bodyText: document.body.innerText
    })`);
    check('Send faster keeps Step 5 progress bar and direct Gmail links (popup-blocker safe)', () => {
      assert.equal(fastCheck.trackHidden, false);
      assert.equal(fastCheck.step, '5');
      assert.equal(fastCheck.gmailLinks.length, 3);
      assert.ok(fastCheck.gmailLinks.every((l) => l.target === '_blank' && l.href.startsWith('https://mail.google.com/mail/?view=cm')));
      assert.match(fastCheck.backText || '', /Back to one-by-one/i);
      assert.doesNotMatch(fastCheck.bodyText, /Start guided flow/i);
    });
    await shot('desktop-send-faster');

    // Back to one-by-one returns to Paisabazaar (#2) with Avanse still marked sent!
    await evalJs(`document.querySelector('.step-nav a.btn-text').click()`);
    await waitMs(200);
    const returnedCheck = await evalJs(`({
      name: document.querySelector('.composer-head h2')?.textContent,
      doneDots: document.querySelectorAll('.q-dot.is-done').length
    })`);
    check('Back to one-by-one restores exact company (#2) and sent state', () => {
      assert.equal(returnedCheck.name, 'Paisabazaar');
      assert.equal(returnedCheck.doneDots, 1);
    });

    // #/done post-send reply templates
    await evalJs(`location.hash = '#/done'`);
    await waitMs(180);
    const doneInfo = await evalJs(`({ text: document.body.innerText, hasIdTpl: !!document.getElementById('tpl-id'), has30Tpl: !!document.getElementById('tpl-30') })`);
    check('#/done provides ID-refusal and 30-day follow-up reply templates', () => {
      assert.equal(doneInfo.hasIdTpl, true);
      assert.equal(doneInfo.has30Tpl, true);
      assert.match(doneInfo.text, /Aadhaar\/PAN ID/);
      assert.match(doneInfo.text, /silent for 30 days/);
    });
    await shot('desktop-done');

    // Desktop For Devs & AI prompt check
    await evalJs(`location.hash = '#/devs'`);
    await waitMs(220);
    const devsText = await evalJs(`document.body.innerText`);
    check('For devs includes AI assistant setup prompt and excludes DPDP preview toggle', () => {
      assert.match(devsText, /parity-byte\/chupcaller\/main\/AI-SETUP\.md/);
      assert.doesNotMatch(devsText, /Preview 13 May 2027/i);
    });
    await shot('desktop-devs');

    // 5. Real Mobile Phone Audit across EVERY route at 390x844 (iPhone) & 360x800 (Indian Android)
    await setViewport(390, 844, true);
    const mobileRoutes = [
      ['home', '#/', 'mobile-home'],
      ['pick-type', '#/pick-type', 'mobile-step1'],
      ['sms', '#/sms', 'mobile-step2'],
      ['companies', '#/companies', 'mobile-step3'],
      ['you', '#/you', 'mobile-step4'],
      ['send', '#/send', 'mobile-step5'],
      ['send-faster', '#/send-faster', 'mobile-send-faster'],
      ['devs', '#/devs', 'mobile-devs'],
    ];
    for (const [label, hash, shotName] of mobileRoutes) {
      await evalJs(`location.hash = ${JSON.stringify(hash)}`);
      await waitMs(220);
      await assertNoOverflow(`mobile 390px ${label}`);
      if (label === 'home') await shot(`${shotName}-light`);
      else await shot(shotName);
    }
    await evalJs(`location.hash = '#/'; document.getElementById('theme-cycle').click();`);
    await waitMs(180);
    await evalJs(`document.getElementById('theme-cycle').click();`); // cycle to dark (from light -> dark or system)
    await waitMs(180);
    await shot('mobile-home-dark');

    // 360x800 Indian Android overflow check
    await setViewport(360, 800, true);
    for (const hash of ['#/', '#/sms', '#/companies', '#/send', '#/send-faster', '#/devs']) {
      await evalJs(`location.hash = ${JSON.stringify(hash)}`);
      await waitMs(160);
      await assertNoOverflow(`android 360px ${hash}`);
    }

    // 320x720 narrowest check
    await setViewport(320, 720, true);
    await evalJs(`location.hash = '#/'`);
    await waitMs(160);
    await assertNoOverflow('narrow 320px home');

    // Runtime hygiene
    const cspViolations = await evalJs(`window.__cspViolations`);
    check('zero CSP violations', () => assert.deepEqual(cspViolations, []));
    check('zero external HTTP requests', () => assert.deepEqual(externalRequests, []));
    check('zero console/page errors', () => assert.deepEqual(pageErrors, []));
  } finally {
    if (cdp) cdp.close();
    if (chromeProc) chromeProc.kill('SIGKILL');
    server.close();
    try { rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* ignore temp cleanup race */ }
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
