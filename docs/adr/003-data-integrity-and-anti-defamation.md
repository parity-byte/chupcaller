# ADR-003: Verified Catalog Schema & Anti-Defamation Gate

## Status
Accepted (2026-12-29)

## Context
Under Section 356 of India's Bharatiya Nyaya Sanhita (BNS), 2023, defamation covers imputations against companies, and truth alone is not a complete defense without public good / good faith. Stale or unverified emails also break user trust and risk harassing unrelated individuals.

## Decision
Every record in `data/india_entities.json` must pass automated CI validation:
1. Required fields: `id`, `name`, `category` (enum), `protect_group` (`"none"` | `"jobs"`), `channel` (`"email"` | `"form"`), `email` (empty only if `channel === "form"`), `privacy_url` (`https://`), `source_label`, `evidence_quote` (neutral, factual), `checked_date` (`YYYY-MM-DD`).
2. **Role-based emails only** (reject personal domains like `gmail.com`, `yahoo.com`, `hotmail.com`, `outlook.com`, `icloud.com`).
3. **Zero personal names of officers and zero phone numbers** in the catalog JSON (links to the official page where users can view phone numbers if desired).
4. **Zero accusatory language** in `evidence_quote` or UI copy (automated blocklist check for words like "stole", "scammer", "leaked illegally", "fraud").
5. **Repo leak check** (adapted from upstream `tests/test_repository.py`) blocks committed user paths, private IPs, tokens, passwords, and non-example email addresses outside `data/india_entities.json`.

## Consequences
- Easier: lower legal risk, zero personal data in git history, trustworthy PR review bar for Reddit contributors.
- Harder: slower catalog growth (v1 ships 30 verified entries rather than 200 scraped ones) and occasional `checked_date` refreshes needed when companies change domains (e.g., `.com` → `.bank.in`).

