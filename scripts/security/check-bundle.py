#!/usr/bin/env python3
"""Fail if a built client bundle (admin dist, Expo web export) contains a privileged credential.

Browser and mobile bundles are public. They may contain the Supabase URL and the
*publishable* (anon) key, which is safe only because Row Level Security and the API enforce
access. They must never contain the Supabase secret / service_role key, SMTP or Brevo
credentials, database URLs with passwords, AWS keys or private keys.
Matched values are never printed: only the kind of credential and the file.

usage: check-bundle.py <build dir> [<build dir> ...]
"""
import base64
import json
import os
import re
import sys
from pathlib import Path

TEXT_SUFFIXES = {".js", ".mjs", ".cjs", ".html", ".json", ".map", ".css", ".txt", ".hbc"}
PATTERNS = {
    "Supabase secret key (sb_secret_)": re.compile(rb"sb_secret_[A-Za-z0-9_-]{10,}"),
    "Brevo API key (xkeysib-)": re.compile(rb"xkeysib-[A-Za-z0-9_-]{20,}"),
    "Brevo SMTP key (xsmtpsib-)": re.compile(rb"xsmtpsib-[A-Za-z0-9_-]{20,}"),
    "Database URL with password": re.compile(rb"postgres(?:ql)?://[^\s:/@\"']+:[^\s@\"']+@"),
    "AWS access key id": re.compile(rb"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b"),
    "Private key": re.compile(rb"-----BEGIN (?:RSA |EC |OPENSSH |)PRIVATE KEY-----"),
    "Server-only variable name": re.compile(rb"\b(?:SUPABASE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY|SMTP_PASS|BREVO_API_KEY)\b"),
}
JWT = re.compile(rb"eyJ[A-Za-z0-9_-]{8,}\.(eyJ[A-Za-z0-9_-]{8,})\.[A-Za-z0-9_-]{8,}")


def jwt_role(payload):
    try:
        padded = payload + b"=" * (-len(payload) % 4)
        return json.loads(base64.urlsafe_b64decode(padded)).get("role")
    except (ValueError, json.JSONDecodeError, AttributeError):
        return None


def main(dirs):
    findings, scanned = [], 0
    for root in map(Path, dirs):
        if not root.is_dir():
            print("Build directory missing: %s" % root, file=sys.stderr)
            return 2
        for path in root.rglob("*"):
            if not path.is_file() or path.suffix.lower() not in TEXT_SUFFIXES:
                continue
            data = path.read_bytes()
            scanned += 1
            for kind, pattern in PATTERNS.items():
                if pattern.search(data):
                    findings.append((kind, str(path)))
            for match in JWT.finditer(data):
                if jwt_role(match.group(1)) == "service_role":
                    findings.append(("Supabase service_role JWT", str(path)))
    if scanned == 0:
        print("No bundle files found in %s" % ", ".join(dirs), file=sys.stderr)
        return 2
    lines = ["### Client bundle secret check", ""]
    if findings:
        lines.append("**BLOCKED** - privileged credential material found in a public bundle:")
        lines += ["- %s in `%s`" % f for f in sorted(set(findings))]
    else:
        lines.append("Passed - %d bundle files contain no privileged credentials "
                     "(only publishable configuration is allowed)." % scanned)
    text = "\n".join(lines) + "\n"
    print(text)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as handle:
            handle.write(text)
    return 1 if findings else 0


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(__doc__, file=sys.stderr)
        sys.exit(2)
    sys.exit(main(sys.argv[1:]))
