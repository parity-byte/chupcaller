# Glossary

Shared project vocabulary so code, UI, tests, and docs use one word per concept (adapted from `mattpocock/skills` domain-modeling discipline).

| Term | Meaning in ChupCaller | Avoid saying |
|---|---|---|
| **Data Fiduciary** | An organization in India that collects or decides how to process your personal data (e.g., loan aggregator, NBFC, credit bureau, directory). Listing one here does **not** claim it broke any law. | "spammer", "culprit", "data thief", "scammer" |
| **Grievance Officer** | The role-based contact (GRO / Nodal Officer / PNO / DPO) a company publishes to receive privacy, consent-withdrawal, and erasure requests. | "agent", "person", named individual in JSON |
| **Role-Based Email** | A generic organizational mailbox (e.g., `grievance@...`, `privacy@...`, `dpo@...`, `pno@...`, `nodalofficer@...`). Never a named employee's personal address. | personal email |
| **Proof URL** | The live `https://` official policy or grievance page where an entry's contact details were verified on `checked_date`. | "source blog", "Reddit rumor" |
| **Protect-Jobs Preset** | The default-ON safety toggle that excludes all entries with `protect_group: "jobs"` so deletion drafts never accidentally target active job-search / recruiter platforms. | "whitelist" |
| **Opt-In Phone** | Per-entity toggle (default OFF) controlling whether the user's mobile number is inserted into **that single** draft — never injected globally across all companies. | "global phone field" |
| **DND Partial Block** | TRAI `1909` SMS command (`BLOCK 1` = Banking/Loans/Insurance, `BLOCK 3` = Education) stopping promotional `140xx` calls without blocking OTPs or regular mobile numbers. | "full DND" |
| **UCC** | Unsolicited Commercial Communication — promotional call/SMS not matching consent or registered DND preference. Reportable within 30 days on TRAI DND app or Sanchar Saathi Chakshu. | "fraud" (use *Suspected Fraud* for KYC/impersonation scams) |
| **DPDP Date Gate** | Automatic IST-date check (`2027-05-13`): before that date, drafts cite the company's own privacy policy; from `2027-05-13` onward, drafts also cite India's DPDP Act, 2023 (sections 6(4), 11, 12) and DPBI escalation. | "DPDP active today" (false before 13 May 2027) |
| **Client-Only** | All filtering, letter rendering, URI generation, and optional `localStorage` persistence run solely on the user's device. Zero server processing, zero accounts, zero telemetry. | "cloud", "our server" |

