<div align="center">

# ChupCaller

**Stop spam calls in India. Keep real calls ringing.**

Loan offers, study-abroad promos, and cold sales calls quieted with TRAI `1909` DND and 33 verified privacy emails. Free, zero login, zero servers.

[![CI](https://github.com/parity-byte/chupcaller/actions/workflows/ci.yml/badge.svg)](https://github.com/parity-byte/chupcaller/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-0d6e52.svg)](LICENSE)
[![Verified contacts](https://img.shields.io/badge/Contacts-33%20verified-131a1f.svg)](data/india_entities.json)
[![Dependencies: 0](https://img.shields.io/badge/Dependencies-0-131a1f.svg)](chupcaller.py)

**[Open ChupCaller](https://chupcaller.vercel.app)** · [GitHub](https://github.com/parity-byte/chupcaller) · [Quick Start](#quick-start-browser) · [AI Assistant Setup](#or-let-an-ai-assistant-set-it-up) · [What Their Replies Mean](#what-their-replies-mean) · [Termux CLI](#termux--terminal-cli)

</div>

> **Policy & Legal Timing (read first)**
> - **You stay responsible:** ChupCaller is free, MIT-licensed, not legal advice, and comes with no warranty. You review and press Send yourself from your own email app. Nothing is ever sent automatically or uploaded to any server.
> - **DPDP Act, 2023 timing:** Per [PIB Press Release ID 2336151 (14 Nov 2026)](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2336151), India's Consent Manager framework opened on **13 Nov 2026** ([dpbi.gov.in](https://dpbi.gov.in)), and **core Data Principal rights, obligations, and DPBI inquiry/penalty powers start on 13 May 2027**. Today, drafts cite each company's own published privacy policy; starting **13 May 2027** (IST), drafts automatically cite sections 6(4), 11, and 12 of the DPDP Act, 2023 and rule 14(3) of the DPDP Rules, 2025.
> - **Official complaint channels:** [TRAI DND (`1909`)](https://www.trai.gov.in) · [Sanchar Saathi Chakshu (UCC spam & fraud)](https://www.sancharsaathi.gov.in/sfc/) · [RBI CMS](https://cms.rbi.org.in) (`14440`, after 30 days unresolved with an RBI-regulated lender).
> - **No accusations:** Every entry in [`data/india_entities.json`](data/india_entities.json) is a **publicly published, role-based privacy or grievance contact** verified on `2026-12-29` with its official `https://` source URL. Listing a company does **not** claim it broke the law.

---

I built ChupCaller because I was tired of getting personal-loan calls, study-abroad loan calls, and *"we provide customer service calls team"* cold pitches drowning out real calls (like interviews, bank OTPs, and family).

Existing global data-removal tools target US/EU brokers, and random Indian "spam cleaner" apps want your call logs or contacts. This takes the opposite approach: **100% on-device**, inspired by [`gary23w/f-ck_data_brokers`](https://github.com/gary23w/f-ck_data_brokers) (featured in SavvyNik's video).

## Quick Start (Browser)

Open `index.html` directly, use the hosted site, or run locally:

```bash
python3 chupcaller.py serve
```

Then visit `http://127.0.0.1:8765`. Each screen handles one step:

1. **What's calling you? (`#/pick-type`)** — Tap loan offers, study-abroad promos, cold sales, or directories. **Keep job calls safe** stays **ON** by default (Naukri and Lusha stay hidden).
2. **Quick DND (`#/sms`)** — Tap official `1909` SMS links (`BLOCK 1` loans/banks, `BLOCK 3` education, `BLOCK PROMO`). Stops registered `140xx` promo calls without blocking bank OTPs or personal numbers.
3. **Pick who calls you (`#/companies`)** — Search, pick individual companies, or use `Select all` / `Clear` (global and per group). If a company is missing, click **Suggest on GitHub**.
4. **Your details (`#/you`)** — Name, email, and optional mobile with default `+91` prefix. Saving progress to `localStorage` is opt-in and OFF by default.
5. **Send (`#/send` or `#/send-faster`)** — Send one by one (with per-company phone toggle, **1-click Google Calendar 30-day alert**, and `.ics` download for Apple/Outlook Calendar), **or** switch to **Send faster** for direct 1-tap Gmail draft links (browser popup-blocker safe) and **Download spreadsheet** (Excel / Google Sheets).

## Or let an AI assistant set it up

New to terminals or GitHub? Open Antigravity, Claude Code, Codex, Gemini CLI, or Cursor and paste:

```text
Set up ChupCaller on my computer so I can stop loan spam without blocking job calls. Read https://raw.githubusercontent.com/parity-byte/chupcaller/main/AI-SETUP.md and follow it one step at a time. Ask me before each step.
```

See [`AI-SETUP.md`](AI-SETUP.md) for the exact steps (including *"Going back / removing everything"*).

## Termux / Terminal CLI

No packages to install. Python 3.8+ standard library only:

```bash
# List verified contacts (job/recruiter platforms excluded by default)
python3 chupcaller.py list

# Show TRAI 1909 SMS codes, Chakshu & RBI CMS links
python3 chupcaller.py dnd

# Print one draft (phone omitted unless --include-phone is passed)
python3 chupcaller.py draft --id paisabazaar --name "Your Name" --email "you@example.com"

# Include your mobile number for THAT single company only
python3 chupcaller.py draft --id avanse --name "Your Name" --email "you@example.com" --phone "98XXXXXXXX" --include-phone

# Start the zero-network local web UI
python3 chupcaller.py serve
```

## What their replies mean

| They say | What it means | What to do next |
| --- | --- | --- |
| *"We removed / suppressed your data"* | Request acknowledged as done | Save the reply; keep your 30-day reminder |
| *"We found no records"* | They say they don't hold your details | Close it out |
| *"We received your request"* | Automated ticket receipt | Keep the 30-day clock running |
| *"Please send Aadhaar / PAN / ID photo"* | Asking for extra sensitive ID over email | Use the copy-paste **ID refusal** template on `#/done` |
| *"Use our web form"* | They require a portal/CAPTCHA | Submit it yourself; never share extra optional fields |
| *Silent for 30 days* | No resolution | Send the **30-day follow-up** template; for RBI-regulated lenders/banks, file free at [cms.rbi.org.in](https://cms.rbi.org.in) (`14440`) |

## What ChupCaller will NEVER do

- Send your email automatically or ask for your Gmail password.
- Upload your name, email, or phone number to any server.
- Insert your phone number across every company automatically (it is opt-in per company, default OFF).
- Include Aadhaar/PAN IDs or click verification links for you.
- Target Naukri or Lusha unless you intentionally flip **Keep job calls safe** OFF.

## Am I handing my details to companies that never heard of me?

**Sometimes, yes.** An opt-out email has to say who you are so a company can look up your record. That is why ChupCaller tells you to **only pick companies you used or already hear from** — do not mass-blast strangers.

- Email and name are sent **only** when you click Send yourself.
- Phone number stays **OFF** unless you toggle it on for that single company.
- Drafts explicitly ask companies to use your details solely to process the opt-out, never for marketing.
- Random 10-digit SIM-box callers ignore privacy emails; report those within 30 days on [Sanchar Saathi Chakshu](https://www.sancharsaathi.gov.in/sfc/Home/ucc-complaint.jsp).

## Verified Indian Contacts (`33` entries)

| Category | Count | Examples |
| --- | ---: | --- |
| Personal Loans, Credit Cards & Bureaus | 19 | Paisabazaar, Policybazaar, BankBazaar, Bajaj Finserv, KreditBee, CRED, TransUnion CIBIL, Experian India, CRIF High Mark, HDFC Bank (`.bank.in`), Axis Bank (`.bank.in`), IDFC FIRST Bank, YES BANK (`.bank.in`), Aditya Birla Capital, Poonawalla Fincorp, EarlySalary/Fibe, L&T Finance, DMI Finance, WhizDM Finance |
| Study Abroad & Education Loans | 5 | Avanse, Auxilo, Prodigy Finance, MPOWER Financing, Shiksha (Info Edge — warns not to write to Naukri's shared mailbox) |
| B2B & Cold-Call Lead Databases | 3 | Datavanta India, B2B DataMart, India Biz Data |
| Caller-ID & Local Directories | 4 | Justdial, Truecaller India, CallApp, IndiaMART |
| Job Boards & Recruiting (Protected by default) | 2 | Naukri (Info Edge), Lusha Systems, Inc |

*Every entry was verified live on `2026-12-29` against an official `https://` page. Role-based emails only — no personal employee names or phone numbers are committed.*

**Know a missing Indian loan app, NBFC, or cold-call list?** [Open an issue](https://github.com/parity-byte/chupcaller/issues/new) with the company name and its official `https://` privacy/grievance URL. See [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Where your data lives

- **By default:** Nowhere. Close the tab and everything in memory is gone.
- **If you flip "Save progress on this device only" ON:** Saved only in your browser's `localStorage`. Click **Clear my data** on `#/done` or `#/devs` anytime to wipe it.
- **Optional Google Sign-In:** Marked *Coming soon (optional)* on `#/send-faster`. If you want local automated Gmail sending today using your own Google Desktop OAuth, see upstream [`gary23w/f-ck_data_brokers`](https://github.com/gary23w/f-ck_data_brokers#gmail-with-google-sign-in).

## Hosting on Vercel (Free Tier)

[`vercel.json`](vercel.json) runs ChupCaller as a pure static Edge site (~196 KB total, zero serverless functions, `cleanUrls`, immutable caching for `assets/`, strict security headers matching `index.html`).

- **Public links (`src/config.js`):** Configured for [`github.com/parity-byte/chupcaller`](https://github.com/parity-byte/chupcaller) and [`linkedin.com/in/parth-ag`](https://www.linkedin.com/in/parth-ag). Edit and run `python3 scripts/build.py` anytime.
- **Privacy vs. analytics:** `connect-src 'self'` keeps zero external requests. Enabling Vercel Web Analytics later would add an external script request and require loosening CSP.

## Run tests (zero dependencies)

```bash
python3 scripts/build.py
node --test tests/core.test.mjs
python3 -m unittest discover -s tests -p "test_*.py" -v
node tests/e2e.mjs
```

Checks JS↔Python byte-for-byte parity, `+91` formatting, `Select all`/`Clear`/group toggles, Protect-Jobs safety, per-company phone isolation, the `2027-05-13` DPDP switch, ADR-003 catalog rules, plain-language jargon/em-dash bans, repository leak checks, bundle freshness, and real headless Chrome E2E across `file://`, `http://127.0.0.1`, `1440px`, `390px`, `360px`, and `320px`.

## Docs, License & Credits

- **Docs:** [`PRODUCT.md`](PRODUCT.md) · [`DESIGN.md`](DESIGN.md) · [`GLOSSARY.md`](GLOSSARY.md) · [`docs/adr/`](docs/adr/) · [`docs/upstream-pr-notes.md`](docs/upstream-pr-notes.md) · [`AI-SETUP.md`](AI-SETUP.md)
- **License:** MIT — see [`LICENSE`](LICENSE). Adapted from patterns in [`gary23w/f-ck_data_brokers`](https://github.com/gary23w/f-ck_data_brokers) (`The fuck_data_brokers contributors`, featured by SavvyNik).
- **Assets:** Self-hosted OFL fonts (`Bricolage Grotesque`, `Instrument Sans` under [`assets/fonts/`](assets/fonts/)), CC0-1.0 icons (`github.svg`, `gmail.svg` under [`assets/icons/`](assets/icons/)), [`assets/bg-signal.svg`](assets/bg-signal.svg), and [`assets/hero-filter.webp`](assets/hero-filter.webp).
- **Author:** [Parth Agrawal (`parity-byte`)](https://github.com/parity-byte) · [LinkedIn](https://www.linkedin.com/in/parth-ag)
