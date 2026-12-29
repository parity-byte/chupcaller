#!/usr/bin/env python3
"""ChupCaller CLI — zero-dependency, Termux-friendly helper reading data/india_entities.json.

Everything runs locally on your device. No server, no analytics, no automatic sending.
"""

from __future__ import annotations

import argparse
import datetime as dt
import functools
import http.server
import json
import sys
import urllib.parse
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
DATA_FILE = ROOT / "data" / "india_entities.json"
DPDP_START_DATE = "2027-05-13"
ALLOWED_DND_CODES = {"1", "2", "3", "4", "5", "6", "7", "8", "PROMO"}


def today_ist() -> str:
    return (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=5, minutes=30)).strftime("%Y-%m-%d")


def load_catalog() -> dict[str, Any]:
    return json.loads(DATA_FILE.read_text(encoding="utf-8"))


def select_entities(entities: list[dict[str, Any]], categories: list[str] | None = None, protect_jobs: bool = True) -> list[dict[str, Any]]:
    chosen = set(categories or [])
    return [
        e for e in entities
        if not (protect_jobs and e.get("protect_group") == "jobs")
        and (not chosen or e.get("category") in chosen)
    ]


def format_indian_phone(raw: str) -> str:
    clean = str(raw or "").strip()
    if not clean:
        return ""
    digits = "".join(ch for ch in clean if ch.isdigit())
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    if len(digits) == 10:
        return f"+91 {digits[:5]} {digits[5:]}"
    return clean


def render_letter(
    entity: dict[str, Any],
    name: str,
    email: str,
    phone: str = "",
    *,
    today: str | None = None,
    include_phone: bool = False,
) -> dict[str, Any]:
    day = today or today_ist()
    dpdp_active = day >= DPDP_START_DATE
    clean_name = name.strip()
    clean_email = email.strip()
    clean_phone = format_indian_phone(phone) if include_phone else ""

    if not dpdp_active:
        legal = (
            "I live in India. Under your privacy policy, please stop all promotional calls, SMS, "
            "and third-party marketing sharing involving my details, withdraw any consent I previously "
            "gave for marketing or partner sharing, delete any non-essential personal data you hold "
            "about me, and confirm in writing."
        )
        subject = f"Privacy policy opt-out and data deletion request - {entity['name']}"
    else:
        legal = (
            "Where India's Digital Personal Data Protection Act, 2023 applies, I withdraw under section 6(4) "
            "any consent I gave you for promotional contact, marketing, or partner sharing. Under section 11, "
            "please share a summary of my personal data being processed and third parties it was shared with. "
            "Under section 12(1) and section 12(3), please erase my personal data unless retention is required "
            "for a specified ongoing service or applicable law. Under rule 14(3) of the DPDP Rules, 2025, "
            "please respond within 90 days; unresolved grievances may be escalated to the Data Protection Board "
            "of India (https://dpbi.gov.in)."
        )
        subject = f"Consent withdrawal and data deletion request - {entity['name']}"

    lines = [
        f"Hello {entity['name']} Grievance / Privacy Team,",
        "",
        legal,
        "",
        "Please use the details below solely to process this request and not for any marketing or sharing:",
        f"- Name: {clean_name or '[Your Name]'}",
        f"- Email: {clean_email or '[Your Email]'}",
    ]
    if clean_phone:
        lines.append(f"- Phone: {clean_phone}")
    lines.extend([
        "",
        "If I have an active regulated account or statutory credit record with you, please keep only what is required by law and stop all promotional/marketing outreach.",
        "I will not share government ID photos over email; please verify this request using the contact details already on record.",
    ])
    if entity.get("rbi_regulated"):
        lines.extend([
            "",
            "If this grievance is not resolved within 30 days, I understand I may escalate eligible regulated-entity complaints through the RBI Complaint Management System (https://cms.rbi.org.in).",
        ])
    lines.extend([
        "",
        f"Source reference: {entity['privacy_url']}",
        "",
        "Regards,",
        clean_name or "[Your Name]",
    ])
    return {"subject": subject, "body": "\n".join(lines), "dpdpActive": dpdp_active}


def build_sms_link(code: str) -> str:
    clean = code.strip().upper()
    if clean not in ALLOWED_DND_CODES:
        raise ValueError(f"Unsupported TRAI 1909 DND code: {code}")
    return f"sms:1909?body={urllib.parse.quote(f'BLOCK {clean}')}"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="ChupCaller: local-only Indian spam & grievance helper.")
    sub = parser.add_subparsers(dest="cmd")

    p_list = sub.add_parser("list", help="list verified Indian grievance/privacy contacts")
    p_list.add_argument("--category", action="append", default=[], help="filter by category id (repeatable)")
    p_list.add_argument("--include-jobs", action="store_true", help="include protected job/recruiter entries")

    p_draft = sub.add_parser("draft", help="print a ready-to-send email draft (sends nothing)")
    p_draft.add_argument("--id", required=True, help="entity id from `list`")
    p_draft.add_argument("--name", required=True, help="your name")
    p_draft.add_argument("--email", required=True, help="your email")
    p_draft.add_argument("--phone", default="", help="optional mobile number (only used with --include-phone)")
    p_draft.add_argument("--include-phone", action="store_true", help="opt in to insert --phone in this single draft")
    p_draft.add_argument("--date", default=None, help="override IST date YYYY-MM-DD (e.g. 2027-05-13)")

    sub.add_parser("dnd", help="show TRAI 1909, Chakshu, and RBI CMS quick links")

    p_serve = sub.add_parser("serve", help="serve the static web app locally on 127.0.0.1 (zero external calls)")
    p_serve.add_argument("--port", type=int, default=8765)

    args = parser.parse_args(argv)
    catalog = load_catalog()

    if args.cmd == "list":
        rows = select_entities(catalog["entities"], args.category, protect_jobs=not args.include_jobs)
        for e in rows:
            dest = e["email"] or f"FORM: {e.get('action_url') or e['privacy_url']}"
            print(f"{e['id']:22s} | {e['category']:16s} | {e['name']} | {dest}")
        print(f"\nTotal: {len(rows)} (last verified {catalog['last_verified']})")
        return 0

    if args.cmd == "draft":
        entity = next((e for e in catalog["entities"] if e["id"] == args.id), None)
        if not entity:
            print(f"Unknown entity id: {args.id}. Run `python3 chupcaller.py list`.", file=sys.stderr)
            return 1
        out = render_letter(
            entity, args.name, args.email, args.phone, today=args.date, include_phone=args.include_phone
        )
        to = entity["email"] or f"[Use official form: {entity.get('action_url') or entity['privacy_url']}]"
        print(f"To: {to}")
        print(f"Subject: {out['subject']}\n")
        print(out["body"])
        return 0

    if args.cmd == "dnd":
        print("TRAI 1909 Partial DND (does NOT block bank OTPs or normal recruiter numbers):")
        print("  SMS 'BLOCK 1' to 1909  -> Loans, Banks, Insurance, Credit Cards   ", build_sms_link("1"))
        print("  SMS 'BLOCK 3' to 1909  -> Education / Study Abroad               ", build_sms_link("3"))
        print("  SMS 'BLOCK PROMO'      -> All promotional 140xx categories       ", build_sms_link("PROMO"))
        print("  Undo: 'UNBLOCK 91' (Cat 1), 'UNBLOCK 93' (Cat 3)")
        print("\nSanchar Saathi Chakshu (report within 30 days):")
        print("  Spam (UCC): https://www.sancharsaathi.gov.in/sfc/Home/ucc-complaint.jsp")
        print("  Fraud:      https://www.sancharsaathi.gov.in/sfc/Home/sfc-complaint.jsp")
        print("\nRBI Complaint Management System (regulated lenders after 30 days):")
        print("  https://cms.rbi.org.in  (Helpline: 14440)")
        return 0

    if args.cmd == "serve":
        class _StaticHandler(http.server.SimpleHTTPRequestHandler):
            extensions_map = {
                **http.server.SimpleHTTPRequestHandler.extensions_map,
                ".webp": "image/webp",
                ".woff2": "font/woff2",
                ".svg": "image/svg+xml",
            }

        handler = functools.partial(_StaticHandler, directory=str(ROOT))
        with http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
            print(f"ChupCaller running locally at http://127.0.0.1:{args.port}  (Ctrl+C to stop)")
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                return 0

    parser.print_help()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

