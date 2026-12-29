# ADR-001: Zero-Server Client-Only Architecture (Web + Optional Termux CLI)

## Status
Accepted (2026-12-29)

## Context
Users want zero server-side processing ("I don't want my servers doing the work / getting stuck in 'is this safe'"), low/zero operating cost, fast stable rollouts, and support for both non-technical mobile/desktop users and terminal/Termux power users. Prior art `dsremo/sanitize-me` (FastAPI + Next.js + Kotlin CA-cert MITM + API keys) failed to gain traction (0 stars / 0 forks).

## Decision
1. Ship a **100% static client-side web app** (`index.html`, `src/core.js`, `src/app.js`, `data/india_entities.json`) hosted on GitHub Pages — zero backend, zero build step, zero runtime npm dependencies, zero analytics/cookies.
2. Ship a **small optional stdlib-only Python CLI** (`chupcaller.py`, Python 3.8+, Termux-friendly) reading the **exact same `data/india_entities.json`** and producing identical outputs verified by shared behavioral contract tests (`tests/contract_cases.json`).
3. Keep automated SMTP/IMAP, OAuth tokens, and MCP servers **out of v1**; rely on `mailto:`, Gmail web compose, copy buttons, `sms:1909`, and optional `.ics` 30-day follow-up calendar files so the user always clicks Send.

## Consequences
- Easier: zero hosting bill, zero breach honeypot, 5-minute code auditability, works offline and on Android/iOS/Termux, rapid stable releases.
- Harder: no automatic inbox reply classification in v1; small logic duplication between `src/core.js` and `chupcaller.py`, strictly mitigated by shared `tests/contract_cases.json`.

