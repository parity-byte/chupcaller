import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  selectEntities,
  renderLetter,
  buildMailLinks,
  buildSmsLink,
  escapeHtml,
  buildFollowUpIcs,
  formatIndianPhone,
  buildGoogleCalendarUrl,
  buildCsvExport,
} from '../src/core.js';

const catalog = JSON.parse(
  readFileSync(new URL('../data/india_entities.json', import.meta.url), 'utf8')
);

test('selectEntities excludes protected job entities even if their category is selected', () => {
  const result = selectEntities(catalog.entities, {
    categories: ['loans_credit', 'study_abroad_edu', 'b2b_leads', 'jobs_protected'],
    protectJobs: true,
  });
  assert.ok(result.length > 0);
  assert.equal(result.some((e) => e.protect_group === 'jobs'), false);
  assert.equal(result.some((e) => e.id === 'naukri'), false);
  assert.equal(result.some((e) => e.id === 'lusha'), false);
  assert.equal(result.some((e) => e.id === 'paisabazaar'), true);
});

test('renderLetter switches from privacy policy to DPDP Act on 2027-05-13 IST', () => {
  const entity = catalog.entities.find((e) => e.id === 'paisabazaar');
  const profile = { name: 'Asha Rao', email: 'asha@example.com', phone: '9876543210' };

  const before = renderLetter(entity, profile, { todayIST: '2026-12-29', includePhone: false });
  assert.match(before.body, /privacy policy/i);
  assert.doesNotMatch(before.body, /section 12\(1\)/i);
  assert.doesNotMatch(before.body, /9876543210/);
  assert.match(before.body, /Asha Rao/);
  assert.match(before.body, /asha@example\.com/);

  const onDate = renderLetter(entity, profile, { todayIST: '2027-05-13', includePhone: false });
  assert.match(onDate.body, /Digital Personal Data Protection Act, 2023/i);
  assert.match(onDate.body, /section 12\(1\)/i);
  assert.match(onDate.body, /90 days/i);
  assert.doesNotMatch(onDate.body, /9876543210/);
});

test('renderLetter includes phone number only when explicitly opted in for that entity', () => {
  const entity = catalog.entities.find((e) => e.id === 'avanse');
  const profile = { name: 'Asha Rao', email: 'asha@example.com', phone: '9876543210' };

  const without = renderLetter(entity, profile, { todayIST: '2026-12-29', includePhone: false });
  assert.doesNotMatch(without.body, /9876543210/);

  const withPhone = renderLetter(entity, profile, { todayIST: '2026-12-29', includePhone: true });
  assert.match(withPhone.body, /\+91 98765 43210/);
});

test('renderLetter adds RBI CMS escalation note only for RBI-regulated entities', () => {
  const profile = { name: 'Asha Rao', email: 'asha@example.com' };
  const nbfc = catalog.entities.find((e) => e.id === 'bajaj-finserv');
  const directory = catalog.entities.find((e) => e.id === 'justdial');

  assert.match(renderLetter(nbfc, profile, { todayIST: '2026-12-29' }).body, /cms\.rbi\.org\.in/);
  assert.doesNotMatch(renderLetter(directory, profile, { todayIST: '2026-12-29' }).body, /cms\.rbi\.org\.in/);
});

test('buildMailLinks safely encodes URIs, flags long mailto, and rejects CRLF injection', () => {
  const short = buildMailLinks('privacy@example.com', 'Opt-out & delete', 'Line 1\nLine 2');
  assert.ok(short.mailto.startsWith('mailto:privacy%40example.com?'));
  assert.ok(short.gmail.startsWith('https://mail.google.com/mail/?view=cm&fs=1&'));
  assert.equal(short.mailtoTooLong, false);

  const long = buildMailLinks('privacy@example.com', 'Subject', 'A'.repeat(2500));
  assert.equal(long.mailtoTooLong, true);
  assert.doesNotMatch(long.mailto, /body=/);

  assert.throws(() => buildMailLinks('bad@example.com\r\nBcc: evil@example.com', 'Hi', 'Body'));
  assert.throws(() => buildMailLinks('not-an-email', 'Hi', 'Body'));
});

test('buildSmsLink generates valid TRAI 1909 partial DND commands', () => {
  assert.equal(buildSmsLink('1'), 'sms:1909?body=BLOCK%201');
  assert.equal(buildSmsLink('3'), 'sms:1909?body=BLOCK%203');
  assert.equal(buildSmsLink('PROMO'), 'sms:1909?body=BLOCK%20PROMO');
  assert.throws(() => buildSmsLink('999'));
});

test('escapeHtml neutralizes HTML injection', () => {
  assert.equal(
    escapeHtml('<script>alert("x&y")</script>'),
    '&lt;script&gt;alert(&quot;x&amp;y&quot;)&lt;/script&gt;'
  );
});

test('buildFollowUpIcs produces valid 30-day calendar reminder', () => {
  const ics = buildFollowUpIcs('Paisabazaar', '2026-12-29', 30);
  assert.match(ics, /^BEGIN:VCALENDAR/m);
  assert.match(ics, /DTSTART;VALUE=DATE:20270128/);
  assert.match(ics, /SUMMARY:Follow up: Paisabazaar privacy\/deletion request/);
  assert.match(ics, /END:VCALENDAR$/m);
});

test('india_entities.json satisfies ADR-003 verification, role-email, and anti-defamation rules', () => {
  const seen = new Set();
  const bannedPersonalDomains = /@(gmail|yahoo|hotmail|outlook|icloud|proton\.me)\./i;
  const bannedAccusations = /\b(scammer|scam|stole|stolen|thief|illegal(ly)?|fraudster|crook)\b/i;

  assert.ok(catalog.entities.length >= 25 && catalog.entities.length <= 40);
  for (const e of catalog.entities) {
    assert.ok(e.id && !seen.has(e.id), `duplicate/empty id: ${e.id}`);
    seen.add(e.id);
    assert.ok(e.name && catalog.categories[e.category], `bad category on ${e.id}`);
    assert.ok(e.protect_group === 'none' || e.protect_group === 'jobs', `bad protect_group on ${e.id}`);
    assert.ok(e.channel === 'email' || e.channel === 'form', `bad channel on ${e.id}`);
    assert.ok(e.privacy_url.startsWith('https://'), `non-https url on ${e.id}`);
    if (e.channel === 'email') {
      assert.match(e.email, /^[^@\s]+@[^@\s]+\.[^@\s]+$/, `bad email on ${e.id}`);
      assert.doesNotMatch(e.email, bannedPersonalDomains, `personal domain email on ${e.id}`);
    }
    assert.match(e.checked_date, /^\d{4}-\d{2}-\d{2}$/, `bad checked_date on ${e.id}`);
    assert.ok(e.evidence_quote.length >= 20, `missing quote on ${e.id}`);
    assert.doesNotMatch(e.evidence_quote, bannedAccusations, `accusatory wording on ${e.id}`);
    assert.doesNotMatch(JSON.stringify(e), /(?:\+91[\s-]?)?\b[6-9]\d{9}\b/, `phone number found on ${e.id}`);
  }
});

test('core.js matches shared contract cases', () => {
  const cases = JSON.parse(
    readFileSync(new URL('./contract_cases.json', import.meta.url), 'utf8')
  );
  for (const tc of cases) {
    const entity = catalog.entities.find((e) => e.id === tc.entity_id);
    const out = renderLetter(entity, tc.profile, {
      todayIST: tc.today,
      includePhone: tc.include_phone,
    });
    assert.equal(out.dpdpActive, tc.expect_dpdp, tc.name);
    const formatted = formatIndianPhone(tc.profile.phone);
    if (tc.include_phone) assert.ok(out.body.includes(formatted), tc.name);
    else assert.equal(out.body.includes(formatted), false, tc.name);
  }
});

test('formatIndianPhone defaults to +91 formatting for 10-digit Indian mobiles', () => {
  assert.equal(formatIndianPhone(''), '');
  assert.equal(formatIndianPhone('9876543210'), '+91 98765 43210');
  assert.equal(formatIndianPhone('+91 98765-43210'), '+91 98765 43210');
  assert.equal(formatIndianPhone('09876543210'), '+91 98765 43210');
  assert.equal(formatIndianPhone('919876543210'), '+91 98765 43210');
});

test('renderLetter formats opted-in phone with +91 prefix', () => {
  const entity = catalog.entities.find((e) => e.id === 'avanse');
  const out = renderLetter(entity, { name: 'Asha Rao', email: 'asha@example.com', phone: '9876543210' }, { todayIST: '2026-12-29', includePhone: true });
  assert.match(out.body, /- Phone: \+91 98765 43210/);
});

test('buildGoogleCalendarUrl creates a zero-OAuth 30-day event link', () => {
  const url = buildGoogleCalendarUrl('Paisabazaar', '2026-12-29', 30);
  assert.ok(url.startsWith('https://calendar.google.com/calendar/render?'));
  assert.match(url, /action=TEMPLATE/);
  assert.match(url, /dates=20270128%2F20270129/);
  assert.match(url, /Paisabazaar/);
});

test('buildCsvExport escapes quotes and omits phone unless opted in', () => {
  const e = catalog.entities.find((x) => x.id === 'paisabazaar');
  const csvNoPhone = buildCsvExport([e], { name: 'Asha "A" Rao', email: 'asha@example.com', phone: '9876543210' }, { todayIST: '2026-12-29' });
  assert.doesNotMatch(csvNoPhone, /98765/);
  assert.match(csvNoPhone, /- Name: Asha ""A"" Rao/);
  assert.match(csvNoPhone, /^"Company","Channel","To \/ Form URL","Subject","Body","Source URL"\r\n"Paisabazaar","email"/);
});

test('UI copy stays free of em dashes, DPDP preview toggle, and consumer jargon', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const appJs = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const configJs = readFileSync(new URL('../src/config.js', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /\u2014/, 'index.html should not contain em dashes');
  assert.doesNotMatch(appJs, /\u2014/, 'src/app.js should not contain em dashes');
  assert.doesNotMatch(configJs, /\u2014/, 'src/config.js should not contain em dashes');
  assert.doesNotMatch(appJs, /Preview 13 May 2027/i, 'DPDP preview toggle must stay out of the UI');
  assert.doesNotMatch(appJs, /dev-drawer/i, 'Floating dev drawer must stay removed');
  assert.doesNotMatch(appJs, /batch option|batch send|open next 3|restricted-scope|security audit|desktop oauth|Just 1909 SMS/i, 'Consumer UI must use plain language, not dev/insider jargon');
  assert.match(appJs, /Stop spam calls in India\./);
  assert.match(appJs, /Quick DND \(20 sec\)/);
  assert.match(appJs, /If they ask for Aadhaar\/PAN ID/);
  assert.match(appJs, /If they stay silent for 30 days/);
});

test('Public links, AI setup guide, and Vercel static config are valid', () => {
  const configJs = readFileSync(new URL('../src/config.js', import.meta.url), 'utf8');
  assert.match(configJs, /https:\/\/github\.com\/parity-byte\/chupcaller/);
  assert.match(configJs, /https:\/\/www\.linkedin\.com\/in\/parth-ag/);
  const aiGuide = readFileSync(new URL('../AI-SETUP.md', import.meta.url), 'utf8');
  assert.match(aiGuide, /parity-byte\/chupcaller/);
  assert.match(aiGuide, /Going back/i);
  const vercelCfg = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.equal(vercelCfg.cleanUrls, true);
  assert.ok(Array.isArray(vercelCfg.headers) && vercelCfg.headers.length >= 2);
});
