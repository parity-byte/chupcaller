# ADR-002: Per-Entity Opt-In Phone Number Handling

## Status
Accepted (2026-12-29)

## Context
Unlike US people-search brokers indexed by name + address + email, Indian loan/study-abroad/B2B call spam primarily tracks people by 10-digit mobile number. However, injecting a user's mobile number into every draft risks handing it to companies that never had it.

## Decision
Adopt the upstream `f-ck_data_brokers` `telecom.py` (`with_phone`) invariant:
- Phone number is **excluded from every draft by default**.
- Users can toggle **"Include my phone number in this draft"** **per individual entity**, accompanied by a plain-English warning ("Only turn this on if you already gave this company your number or receive calls from them").
- User details stay in memory by default; saving to `localStorage` is opt-in with a one-click **Clear saved details** button.

## Consequences
- Easier: reduces accidental disclosure while letting users actually locate their record at lenders/aggregators that index by mobile number.
- Harder: one extra per-entity toggle for users who want to include their number across several lenders they already used.

