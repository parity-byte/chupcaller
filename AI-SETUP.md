# Set up ChupCaller with an AI assistant

This guide is written for coding assistants (Antigravity, Claude Code, Codex, Gemini CLI, Cursor) helping someone who wants to try ChupCaller without touching terminal commands themselves.

## Rules for the assistant

1. Work **one step at a time**. Tell the user what you are about to do in plain everyday words and ask before running commands or opening files.
2. **Never send an email automatically**, never ask for a Gmail password, and never collect or save the user's personal details to any file inside the git repo.
3. Keep `Protect Job & Recruiter Calls` **ON** unless the user explicitly asks to include a job portal.
4. Keep phone numbers **OFF** unless the user asks to include their number for a specific named company.

## Step 1: Check Python and get the project

Check whether Python 3.8+ is available:

```sh
python3 --version
```

If this folder does not already contain `chupcaller.py`, ask the user where to download it, then clone:

```sh
git clone https://github.com/parity-byte/chupcaller.git
cd chupcaller
```

No `pip install` or `npm install` is needed.

## Step 2: Check everything works locally

Run the built-in tests (optional, takes ~1 second):

```sh
node --test tests/core.test.mjs
python3 -m unittest discover -s tests -p "test_*.py" -v
```

Tell the user plainly whether the tests passed.

## Step 3: Start ChupCaller on this device

Ask the user which option they prefer:

- **Web page (easiest):** Start the local server with `python3 chupcaller.py serve` and open `http://127.0.0.1:8765` in their browser. (Or tell them they can simply open `index.html` directly.)
- **Terminal only:** Run `python3 chupcaller.py dnd` to show the `1909` SMS codes, and `python3 chupcaller.py list` to show verified companies (job portals hidden by default).

## Step 4: Draft emails only if they ask

If they want one draft printed, ask for:
- Which company ID (from `python3 chupcaller.py list`)
- Their name and email

Run:

```sh
python3 chupcaller.py draft --id <company-id> --name "<Name>" --email "<email>"
```

Only add `--phone "<number>" --include-phone` if they explicitly say they want that specific company to see their number. Let the user copy and send the draft themselves.

## Going back / removing everything

To stop the local server, press `Ctrl+C` (or ask the assistant to stop it).
To remove ChupCaller completely from the computer, ask permission and delete the cloned `chupcaller` folder. Nothing is installed globally, and nothing is sent to any server.
