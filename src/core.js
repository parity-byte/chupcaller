// Pure client-side domain logic for ChupCaller (zero deps, browser + Node ESM).

export const DPDP_START_DATE = '2027-05-13';

export function todayIST(nowMs = Date.now()) {
  const ist = new Date(nowMs + 5.5 * 3600 * 1000);
  return ist.toISOString().slice(0, 10);
}

export function selectEntities(entities, { categories = [], protectJobs = true } = {}) {
  const chosen = new Set(categories);
  return entities.filter((entity) => {
    if (protectJobs && entity.protect_group === 'jobs') return false;
    return chosen.size === 0 || chosen.has(entity.category);
  });
}

function legalParagraph(dpdpActive) {
  if (!dpdpActive) {
    return (
      'I live in India. Under your privacy policy, please stop all promotional calls, SMS, ' +
      'and third-party marketing sharing involving my details, withdraw any consent I previously ' +
      'gave for marketing or partner sharing, delete any non-essential personal data you hold ' +
      'about me, and confirm in writing.'
    );
  }
  return (
    "Where India's Digital Personal Data Protection Act, 2023 applies, I withdraw under section 6(4) " +
    'any consent I gave you for promotional contact, marketing, or partner sharing. Under section 11, ' +
    'please share a summary of my personal data being processed and third parties it was shared with. ' +
    'Under section 12(1) and section 12(3), please erase my personal data unless retention is required ' +
    'for a specified ongoing service or applicable law. Under rule 14(3) of the DPDP Rules, 2025, ' +
    'please respond within 90 days; unresolved grievances may be escalated to the Data Protection Board ' +
    'of India (https://dpbi.gov.in).'
  );
}

export function formatIndianPhone(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  let digits = clean.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  return clean;
}

export function renderLetter(entity, profile, { todayIST: day = todayIST(), includePhone = false } = {}) {
  const name = String(profile?.name || '').trim();
  const email = String(profile?.email || '').trim();
  const phone = includePhone ? formatIndianPhone(profile?.phone) : '';
  const dpdpActive = day >= DPDP_START_DATE;

  const subject = dpdpActive
    ? `Consent withdrawal and data deletion request - ${entity.name}`
    : `Privacy policy opt-out and data deletion request - ${entity.name}`;

  const lines = [
    `Hello ${entity.name} Grievance / Privacy Team,`,
    '',
    legalParagraph(dpdpActive),
    '',
    'Please use the details below solely to process this request and not for any marketing or sharing:',
    `- Name: ${name || '[Your Name]'}`,
    `- Email: ${email || '[Your Email]'}`,
  ];
  if (phone) lines.push(`- Phone: ${phone}`);

  lines.push(
    '',
    'If I have an active regulated account or statutory credit record with you, please keep only what is required by law and stop all promotional/marketing outreach.',
    'I will not share government ID photos over email; please verify this request using the contact details already on record.'
  );

  if (entity.rbi_regulated) {
    lines.push(
      '',
      'If this grievance is not resolved within 30 days, I understand I may escalate eligible regulated-entity complaints through the RBI Complaint Management System (https://cms.rbi.org.in).'
    );
  }

  lines.push(
    '',
    `Source reference: ${entity.privacy_url}`,
    '',
    'Regards,',
    name || '[Your Name]'
  );

  return { subject, body: lines.join('\n'), dpdpActive };
}

const MAILTO_MAX_LEN = 1900;
const ALLOWED_DND_CODES = new Set(['1', '2', '3', '4', '5', '6', '7', '8', 'PROMO']);
const EMAIL_RE = /^[^@\s\r\n]+@[^@\s\r\n]+\.[^@\s\r\n]+$/;

export function buildMailLinks(to, subject, body) {
  const cleanTo = String(to || '');
  if (!EMAIL_RE.test(cleanTo) || /[\r\n]/.test(cleanTo + subject)) {
    throw new Error('Invalid email address or header control character.');
  }
  const encTo = encodeURIComponent(cleanTo);
  const encSubject = encodeURIComponent(String(subject || ''));
  const encBody = encodeURIComponent(String(body || ''));
  const fullMailto = `mailto:${encTo}?subject=${encSubject}&body=${encBody}`;
  const mailtoTooLong = fullMailto.length > MAILTO_MAX_LEN;
  const mailto = mailtoTooLong ? `mailto:${encTo}?subject=${encSubject}` : fullMailto;
  const gmail = `https://mail.google.com/mail/?view=cm&fs=1&to=${encTo}&su=${encSubject}&body=${encBody}`;
  return { mailto, gmail, mailtoTooLong };
}

export function buildSmsLink(code) {
  const clean = String(code || '').trim().toUpperCase();
  if (!ALLOWED_DND_CODES.has(clean)) {
    throw new Error(`Unsupported TRAI 1909 DND code: ${code}`);
  }
  return `sms:1909?body=${encodeURIComponent(`BLOCK ${clean}`)}`;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildFollowUpIcs(entityName, sentDateISO = todayIST(), days = 30) {
  const sent = new Date(`${sentDateISO}T00:00:00Z`);
  if (Number.isNaN(sent.getTime())) throw new Error('Invalid sent date.');
  const due = new Date(sent.getTime() + days * 86400 * 1000);
  const ymd = due.toISOString().slice(0, 10).replace(/-/g, '');
  const safeName = String(entityName || 'Company').replace(/[\r\n]+/g, ' ').trim();
  const uid = `${ymd}-${safeName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'req'}@chupcaller.local`;
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ChupCaller//Local Reminder//EN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${ymd}T033000Z`,
    `DTSTART;VALUE=DATE:${ymd}`,
    `SUMMARY:Follow up: ${safeName} privacy/deletion request`,
    'DESCRIPTION:Check if they replied. For RBI-regulated lenders/banks with no resolution in 30 days, consider https://cms.rbi.org.in. From 13 May 2027, unresolved DPDP grievances can go to https://dpbi.gov.in (90-day outer window).',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export function buildGoogleCalendarUrl(entityName, sentDateISO = todayIST(), days = 30) {
  const sent = new Date(`${sentDateISO}T00:00:00Z`);
  if (Number.isNaN(sent.getTime())) throw new Error('Invalid sent date.');
  const start = new Date(sent.getTime() + days * 86400 * 1000);
  const end = new Date(start.getTime() + 86400 * 1000);
  const fmt = (d) => d.toISOString().slice(0, 10).replace(/-/g, '');
  const title = `Follow up: ${String(entityName || 'Company').trim()} privacy request`;
  const details =
    'Check if they replied. If an RBI-regulated lender or bank has not resolved this in 30 days, file free at https://cms.rbi.org.in (helpline 14440).';
  return (
    'https://calendar.google.com/calendar/render?action=TEMPLATE' +
    `&text=${encodeURIComponent(title)}` +
    `&dates=${encodeURIComponent(`${fmt(start)}/${fmt(end)}`)}` +
    `&details=${encodeURIComponent(details)}`
  );
}

function csvCell(value) {
  const str = String(value ?? '').replace(/"/g, '""');
  return `"${str}"`;
}

export function buildCsvExport(entities, profile, { todayIST: day = todayIST(), phoneOptIn = new Set() } = {}) {
  const header = ['Company', 'Channel', 'To / Form URL', 'Subject', 'Body', 'Source URL'].map(csvCell).join(',');
  const rows = entities.map((entity) => {
    const includePhone = phoneOptIn instanceof Set ? phoneOptIn.has(entity.id) : Boolean(phoneOptIn[entity.id]);
    const draft = renderLetter(entity, profile, { todayIST: day, includePhone });
    const dest = entity.channel === 'email' && entity.email ? entity.email : (entity.action_url || entity.privacy_url);
    return [entity.name, entity.channel, dest, draft.subject, draft.body, entity.privacy_url].map(csvCell).join(',');
  });
  return [header, ...rows].join('\r\n');
}
