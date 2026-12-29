# Upstream PR Notes for `gary23w/f-ck_data_brokers`

All items below were verified live on `2026-12-29` against official `https://` pages and are formatted for clean review if submitted upstream to `gary23w/f-ck_data_brokers` (`src/fuck_data_brokers/data/more_brokers.json`).

## 1. Correction to Existing Entry: Datavanta

- Upstream currently has `email: ""` (form-only) for `Datavanta` (`https://datavanta.in/data-compliance`).
- On `2026-12-29`, `https://datavanta.in/data-compliance` explicitly publishes: *"Submit the form on this page or email `sales@datavanta.in`."*
- Suggested update: set `"email": "sales@datavanta.in"` (keep `"rights_url": "https://datavanta.in/data-compliance"`).

## 2. Candidate Indian Entries to Discuss / Verify Against Upstream Broker Criteria

Upstream `more_brokers.json` distinguishes **data brokers** (companies selling/sharing lists of people who never used them) from first-party **consumer services** (aggregators/lenders you signed up with). Before opening a PR for any Indian entry below, check upstream's criteria so reviewers aren't flooded with off-criteria entries:

- **`Justdial`** (`more-justdial`, already present): also publishes `grievanceofficer@justdial.com` alongside `privacy@justdial.com` on `https://www.justdial.com/privacy-policy`.
- **`B2B DataMart`** (`more-b2b-datamart`, already present): `info@b2bdata.co.in` re-verified live on `https://www.b2bdata.co.in/data-removal`.
- **`India Biz Data`** (`more-india-biz-data`, already present): `https://www.indiabizdata.com/opt-out/` live opt-out page references DPDP grievance timelines once operative (form confirmed live).
- **`Truecaller India`** (`more-truecaller-india`, already present): `rgo.india@truecaller.com` re-verified live on `https://www.truecaller.com/privacy-policy`; unlisting page `https://www.truecaller.com/unlisting` confirmed live (up to 24h).
- First-party Indian lenders/aggregators (`Paisabazaar`, `Policybazaar`, `BankBazaar`, `Bajaj Finance`, `KreditBee`, `CRED`, credit bureaus, education lenders) are **Data Fiduciaries** rather than US-style data brokers — best kept in ChupCaller rather than PR'd into upstream's broker list unless upstream adds a first-party Indian consumer category.

