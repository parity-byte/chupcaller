# Contributing to ChupCaller

Thanks for helping expand verified, non-defamatory Indian grievance/privacy coverage!

## Adding or Updating an Entity (`data/india_entities.json`)

Every PR must pass CI (`node --test` + `python3 -m unittest`). Follow [ADR-003](docs/adr/003-data-integrity-and-anti-defamation.md):

1. **Official `https://` Proof URL only** — link directly to the company's own privacy policy, grievance page, or regulated-entity partner disclosure. No blogs, screenshots, or hearsay.
2. **Role-based email only** — e.g. `privacy@company.example`, `grievance@company.example`, `dpo@company.example`, `pno@company.example`. Never personal `gmail`/`yahoo` addresses, individual employee names, or phone numbers.
3. **Neutral factual `evidence_quote`** — describe what the official page publishes. No accusations ("scammer", "stole", "leaked illegally", etc.).
4. **Update `checked_date`** in `YYYY-MM-DD` format.
5. **Job-related platforms** must use `"protect_group": "jobs"` so the default `Protect Job & Recruiter Calls` toggle shields them.

## Local Checks

```bash
node --test tests/core.test.mjs
python3 -m unittest discover -s tests -p "test_*.py" -v
```

