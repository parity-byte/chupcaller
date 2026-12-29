"""Behavioral parity (JS <-> Python), CLI smoke tests, and repository leak check."""

from __future__ import annotations

import io
import json
import re
import subprocess
import unittest
from contextlib import redirect_stdout
from pathlib import Path

import chupcaller

ROOT = Path(__file__).resolve().parent.parent


class ChupCallerParityAndRepoTests(unittest.TestCase):
    def test_python_matches_js_byte_for_byte_on_contract_cases(self) -> None:
        cases = json.loads((ROOT / "tests" / "contract_cases.json").read_text(encoding="utf-8"))
        catalog = chupcaller.load_catalog()
        by_id = {e["id"]: e for e in catalog["entities"]}

        py_results = [
            chupcaller.render_letter(
                by_id[c["entity_id"]],
                c["profile"]["name"],
                c["profile"]["email"],
                c["profile"]["phone"],
                today=c["today"],
                include_phone=c["include_phone"],
            )
            for c in cases
        ]
        node_script = (
            "import { readFileSync } from 'node:fs';"
            "import { renderLetter } from './src/core.js';"
            "const cat = JSON.parse(readFileSync('./data/india_entities.json','utf8'));"
            "const cases = JSON.parse(readFileSync('./tests/contract_cases.json','utf8'));"
            "const byId = Object.fromEntries(cat.entities.map(e => [e.id, e]));"
            "console.log(JSON.stringify(cases.map(c => renderLetter(byId[c.entity_id], c.profile, {todayIST:c.today, includePhone:c.include_phone}))));"
        )
        proc = subprocess.run(
            ["node", "--input-type=module", "-e", node_script],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=True,
        )
        js_results = json.loads(proc.stdout)
        self.assertEqual(py_results, js_results)

    def test_cli_list_protects_jobs_by_default_and_draft_hides_phone_by_default(self) -> None:
        buf = io.StringIO()
        with redirect_stdout(buf):
            rc = chupcaller.main(["list"])
        self.assertEqual(rc, 0)
        self.assertNotIn("naukri", buf.getvalue())
        self.assertNotIn("lusha", buf.getvalue())
        self.assertIn("paisabazaar", buf.getvalue())

        buf = io.StringIO()
        with redirect_stdout(buf):
            rc = chupcaller.main(["draft", "--id", "avanse", "--name", "Asha Rao", "--email", "asha@example.com", "--phone", "9876543210"])
        self.assertEqual(rc, 0)
        self.assertNotIn("98765 43210", buf.getvalue())

        buf = io.StringIO()
        with redirect_stdout(buf):
            rc = chupcaller.main(["draft", "--id", "avanse", "--name", "Asha Rao", "--email", "asha@example.com", "--phone", "9876543210", "--include-phone"])
        self.assertEqual(rc, 0)
        self.assertIn("+91 98765 43210", buf.getvalue())

    def test_sms_links_match_trai_1909_codes(self) -> None:
        self.assertEqual(chupcaller.build_sms_link("1"), "sms:1909?body=BLOCK%201")
        self.assertEqual(chupcaller.build_sms_link("3"), "sms:1909?body=BLOCK%203")
        with self.assertRaises(ValueError):
            chupcaller.build_sms_link("99")

    def test_nothing_personal_or_secret_in_repository(self) -> None:
        """Adapted from upstream gary23w/f-ck_data_brokers leak check."""
        paths = [
            p for p in ROOT.rglob("*")
            if p.is_file()
            and ".git" not in p.parts
            and "__pycache__" not in p.parts
            and p.suffix not in {".png", ".jpg", ".gif", ".ico", ".webp", ".woff2"}
        ]
        secret_shapes = {
            "user path": r"[A-Za-z]:\\{1,2}Users\\{1,2}[^\\\s<]|/(?:home|Users)/(?!runner/)[a-z][a-z0-9_.-]+/",
            "private ip": r"\b(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b",
            "token": r"gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|sk-[A-Za-z0-9_-]{24,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----",
        }
        allowed_email = re.compile(r"@(?:[a-z0-9-]+\.)*example(?:\.(?:com|org|net))?$|@chupcaller\.local$")
        leaks: list[str] = []
        for p in paths:
            rel = str(p.relative_to(ROOT))
            text = p.read_text(encoding="utf-8", errors="replace")
            if p.name == "test_cli_and_repo.py":
                text = text.split("    def test_nothing_personal_or_secret_in_repository")[0]
            for label, pat in secret_shapes.items():
                for hit in re.finditer(pat, text):
                    leaks.append(f"{rel}: {label}: {hit.group(0)[:40]}")
            if rel in {"data/india_entities.json", "docs/upstream-pr-notes.md", "app.bundle.js"}:
                continue
            for addr in set(re.findall(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", text)):
                if not allowed_email.search(addr.lower()):
                    leaks.append(f"{rel}: unexpected email: {addr}")
        self.assertEqual(leaks, [])

    def test_app_bundle_matches_build_script(self) -> None:
        from scripts import build

        expected = build.build()
        actual = (ROOT / "app.bundle.js").read_text(encoding="utf-8")
        self.assertEqual(actual, expected, "Run `python3 scripts/build.py` to refresh app.bundle.js")


if __name__ == "__main__":
    unittest.main()

