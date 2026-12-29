# ChupCaller

> **Important Legal & Regulatory Notices (read first)**
> - **DPDP Act, 2023 timing:** Per [PIB Press Release ID 2336151 (14 Nov 2026)](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2336151), India's Consent Manager registration framework went live on **13 November 2026** ([dpbi.gov.in](https://dpbi.gov.in)), and **core Data Principal rights, Data Fiduciary obligations, and DPBI inquiry/penalty processes take effect on 13 May 2027**. Until **13 May 2027**, ChupCaller drafts cite each company's own published privacy policy; starting **13 May 2027** (IST), drafts automatically cite sections 6(4), 11, and 12 of the DPDP Act, 2023 and rule 14(3) of the DPDP Rules, 2025.
> - **Report spam & fraud officially:** [TRAI DND (`1909`)](https://www.trai.gov.in) · [DoT Sanchar Saathi Chakshu (UCC/Spam & Suspected Fraud)](https://www.sancharsaathi.gov.in/sfc/) · [RBI Complaint Management System](https://cms.rbi.org.in) (helpline `14440`, after 30 days unresolved with an RBI-regulated lender).
> - **Not legal advice & no accusations:** Every entry in [`data/india_entities.json`](data/india_entities.json) is a **publicly published, role-based privacy or grievance contact** verified on `2026-12-29` with its official `https://` source link. Listing an organization here does **not** mean it broke the law, leaked data, or sold data without consent.

**Stop loan, study-abroad loan, and cold-calling spam in India — without missing interview or recruiter calls.**

- **100% client-side / on-device:** Zero servers, zero accounts, zero analytics, zero ads, zero runtime dependencies. A strict Content Security Policy in [`index.html`](index.html) blocks external requests.
- **You stay in control:** ChupCaller never sends anything automatically — it opens your own Gmail compose tab or mail app (`mailto:`), or prints drafts in your terminal.
- **Job calls protected by default:** `Protect Job & Recruiter Calls` is **ON** by default, excluding Naukri and Lusha unless you intentionally uncheck it.
- **Opt-in phone number per company:** Mobile numbers are **never** inserted globally — only into individual drafts where you explicitly flip the toggle ON.
- **Inspired by open source:** Built on the MIT-licensed patterns and DPDP date-gate approach from [`gary23w/f-ck_data_brokers`](https://github.com/gary23w/f-ck_data_brokers) (featured in SavvyNik's video, *Data Brokers HATE This Free Open Source Tool*).

---

## Quick Start (Non-Technical — Browser)

Open `index.html` directly, visit your hosted static page (GitHub Pages / Vercel), **or** run locally:

```bash
python3 chupcaller.py serve
```

and open `http://127.0.0.1:8765`. Each screen focuses on one task with minimal text:

- **Landing (`#/`):** Interactive spam-quiet example plus direct doors for everyday users, batch automations, and devs/Termux.
- **Step 1 (`#/pick-type`):** Pick what calls you. `Keep job calls safe` is **ON** by default (Naukri and Lusha stay hidden).
- **Step 2 (`#/sms`):** One-tap `1909` SMS links (`BLOCK 1` loans/banks, `BLOCK 3` education, `BLOCK PROMO`) stopping registered `140xx` calls without blocking OTPs or recruiters.
- **Step 3 (`#/companies`):** Search, pick individual companies, or use `Select all` / `Clear` (global and per group). *Best to pick only companies you actually used.*
- **Step 4 (`#/you`):** Name, email, and optional mobile with default `+91` prefix. Saving to `localStorage` is opt-in and OFF by default.
- **Step 5 (`#/send`):** Per-company draft composer with live per-entity phone opt-in (default OFF), `Open in Gmail` / `Mail app`, **1-click Google Calendar (30d)** link, and `.ics` download (open once to add a 30-day alert in Apple or Outlook Calendar).
- **Batch & Automation (`#/automate`):** `Open next 3 Gmail tabs`, `Download all drafts (CSV)`, zero-OAuth Google Calendar reminder guide, and an honest note about optional Google Sign-In.
- **Devs & Skeptical Readers (`#/devs`):** Zero-network CSP check instructions, Termux CLI commands, test commands, and legal timing / upstream credits.

## Automations & Optional Google Sign-In

Any Google Sign-In, auto-emailing, calendar sync, or reply reading feature would be **optional convenience only** — ChupCaller works 100% free with zero accounts.

- **Works today with zero OAuth:** Batch-opening up to 3 pre-filled Gmail compose tabs (`#/automate`), CSV export for spreadsheets/mail merge, and direct Google Calendar event links (`https://calendar.google.com/calendar/render?...`) plus `.ics` reminders.
- **Why there is no fake "Sign in with Google" button on the static site:** Sending mail (`gmail.send`) or reading replies (`gmail.readonly`) from a public web button requires Google's restricted-scope security review (CASA) to avoid scary unverified-app warnings. If you want automated Gmail sending or reply tracking using your own free Google Desktop OAuth / app password locally, use upstream [`gary23w/f-ck_data_brokers`](https://github.com/gary23w/f-ck_data_brokers#gmail-with-google-sign-in) on your computer.

## Hosting, Links & Optional Analytics

- **Public links (`src/config.js`):** Add your `repoUrl` (GitHub) and `linkedinUrl` in [`src/config.js`](src/config.js), then rebuild with `python3 scripts/build.py`. Footer and `#/devs` links appear automatically once set.
- **Strict CSP vs. Vercel Web Analytics:** By default, [`index.html`](index.html) enforces `connect-src 'self'` so **zero** external requests leave the user's browser — the strongest privacy promise for skeptical Reddit readers. If you deploy to Vercel and want basic dashboard traffic counts, note that enabling Vercel Web Analytics adds an external script request and would require loosening the CSP header/meta tag and disclosing it clearly in `#/devs` and this README.

## Quick Start (Android Termux / Terminal)

No packages to install — Python 3.8+ standard library only:

```bash
# List verified contacts (job/recruiter platforms excluded by default)
python3 chupcaller.py list

# Show TRAI 1909 SMS commands, Chakshu & RBI CMS links
python3 chupcaller.py dnd

# Print one ready-to-send draft (phone omitted unless --include-phone is passed)
python3 chupcaller.py draft --id paisabazaar --name "Your Name" --email "you@example.com"

# Include your mobile number for THAT single entity only
python3 chupcaller.py draft --id avanse --name "Your Name" --email "you@example.com" --phone "98XXXXXXXX" --include-phone

# Start the zero-network local web UI on your phone/laptop
python3 chupcaller.py serve
```

## What's Inside `data/india_entities.json` (33 verified entries)

| Category | Count | Examples |
|---|---:|---|
| Personal Loans, Credit Cards & Bureaus | 19 | Paisabazaar, Policybazaar, BankBazaar, Bajaj Finserv, KreditBee, CRED, TransUnion CIBIL, Experian India, CRIF High Mark, HDFC Bank (`.bank.in`), Axis Bank (`.bank.in`), IDFC FIRST Bank, YES BANK (`.bank.in`), Aditya Birla Capital, Poonawalla Fincorp, EarlySalary/Fibe, L&T Finance, DMI Finance, WhizDM Finance |
| Study Abroad & Education Loans | 5 | Avanse, Auxilo, Prodigy Finance, MPOWER Financing, Shiksha (Info Edge — with warning not to write to Naukri's shared mailbox) |
| B2B & Cold-Call Lead Databases | 3 | Datavanta India, B2B DataMart, India Biz Data |
| Caller-ID & Local Directories | 4 | Justdial, Truecaller India, CallApp, IndiaMART |
| Job Boards & Recruiting (Protected by default) | 2 | Naukri (Info Edge), Lusha Systems, Inc |

*Every entry was verified live on `2026-12-29` against an official published `https://` policy or grievance page. Role-based emails only — no personal employee names or phone numbers are committed to this repository.*

## Honest Tradeoffs (What ChupCaller Will *Not* Fix)

- **Rogue 10-digit SIM-box callers** ignore privacy emails. Use **TRAI `1909` + [Sanchar Saathi Chakshu](https://www.sancharsaathi.gov.in/sfc/Home/ucc-complaint.jsp)** (within 30 days) for those.
- **Emailing a company that never had your data** can confirm your email (or phone, if toggled ON) exists. Select *only* companies you used or suspect hold your details.
- **Unlisting from Truecaller / CallApp** hides public search results; it does not block recruiters who already have your number from your resume or job portals.
- **Regulated credit bureaus & active loan accounts** retain statutory records required by law; drafts explicitly ask only to stop promotional/marketing contact while keeping essential alerts active.
- **Zero automated sending or inbox reading:** You always review and press Send yourself.

## For Creators & Contributors

- **YouTube / Reels / Shorts friendly:** Free, MIT-licensed, profanity-free name, zero ads, zero login, zero data leaves the user's device. Feel free to feature, fork, or translate.
- **Docs:** [`GLOSSARY.md`](GLOSSARY.md) · [`docs/adr/`](docs/adr/) · [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`docs/upstream-pr-notes.md`](docs/upstream-pr-notes.md)
- **Rebuild bundle & run all tests (zero npm/pip dependencies):**
  ```bash
  python3 scripts/build.py
  node --test tests/core.test.mjs
  python3 -m unittest discover -s tests -p "test_*.py" -v
  node tests/e2e.mjs
  ```
  The test suite verifies byte-for-byte parity between `src/core.js` and `chupcaller.py`, `+91` formatting, `Select all`/`Clear`/group selection, Protect-Jobs safety, per-entity opt-in phone gating, the `2027-05-13` DPDP date switch, ADR-003 catalog rules, zero em dashes/DPDP preview toggle in UI, repository leak prevention, bundle freshness, and real headless Chrome E2E across both `file://` and `http://127.0.0.1` (zero CSP violations, zero external requests, zero console errors, zero horizontal overflow at `1440px`, `390px`, and `320px`).

## License & Credits

MIT License — see [`LICENSE`](LICENSE). Adapted from patterns in [`gary23w/f-ck_data_brokers`](https://github.com/gary23w/f-ck_data_brokers) (`The fuck_data_brokers contributors`, featured by SavvyNik).

- **Self-hosted fonts (SIL Open Font License 1.1):** `Bricolage Grotesque` and `Instrument Sans` under [`assets/fonts/`](assets/fonts/) (with license texts included).
- **Icons (CC0-1.0):** `github.svg` and `gmail.svg` under [`assets/icons/`](assets/icons/).
- **Background vector:** [`assets/bg-signal.svg`](assets/bg-signal.svg) (local inline-free SVG contours).

