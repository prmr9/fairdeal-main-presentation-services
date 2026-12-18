#!/usr/bin/env python3
"""Security gate: normalise scanner output, apply the severity policy, write a summary.

One policy for every scanner (see SECURITY.md):
  * critical  -> always blocks
  * high      -> blocks a pull request / release when NEW (not in the base scan)
  * medium/low-> reported and tracked, never blocks
Secret findings are sanitised: raw values are never stored, printed or summarised.

Subcommands read the scanner's JSON and exit 1 when the policy blocks:
  trufflehog  --mode diff|full           (TruffleHog JSON lines on stdin)
  osv         --head H.json [--base B.json] --fail-on critical|high|none
  semgrep     --input S.json --fail-on error|warning|none
  grype       --input G.json --fail-on critical|high|none
  checkov     --input C.json
  zap         --input Z.json             (report only; ZAP's rules.tsv owns ZAP policy)
Python 3.9+ standard library only.
"""
import argparse
import json
import os
import sys
from pathlib import Path

RANK = {"none": 0, "unknown": 1, "low": 1, "medium": 2, "high": 3, "critical": 4}


def cvss_level(score):
    """OSV `max_severity` is a CVSS base score string (may be empty)."""
    try:
        value = float(score)
    except (TypeError, ValueError):
        return "unknown"
    if value >= 9.0:
        return "critical"
    if value >= 7.0:
        return "high"
    if value >= 4.0:
        return "medium"
    return "low" if value > 0 else "unknown"


def emit(title, rows, columns, verdict, summary_path, note=""):
    lines = ["### " + title, "", verdict, ""]
    if note:
        lines += [note, ""]
    if rows:
        lines.append("| " + " | ".join(columns) + " |")
        lines.append("|" + "---|" * len(columns))
        for row in rows[:200]:
            cells = [str(row.get(c, "")).replace("|", "\\|").replace("\n", " ")[:160] for c in columns]
            lines.append("| " + " | ".join(cells) + " |")
        if len(rows) > 200:
            lines.append("")
            lines.append("_%d more rows in the JSON report artifact._" % (len(rows) - 200))
    text = "\n".join(lines) + "\n"
    print(text)
    target = summary_path or os.environ.get("GITHUB_STEP_SUMMARY")
    if target:
        with open(target, "a", encoding="utf-8") as handle:
            handle.write(text)


def write_report(path, payload):
    if path:
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        Path(path).write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")


# ---------------------------------------------------------------- TruffleHog
def trufflehog(args):
    findings = []
    for line in sys.stdin:
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            item = json.loads(line)
        except ValueError:
            continue
        if "DetectorName" not in item:
            continue  # log line, not a finding
        meta = item.get("SourceMetadata", {}).get("Data", {})
        git = meta.get("Git") or meta.get("Filesystem") or {}
        verified = bool(item.get("Verified"))
        unknown = bool(item.get("VerificationError")) and not verified
        # Only non-secret location metadata is kept. Raw/RawV2/Redacted/ExtraData are dropped.
        findings.append({
            "detector": item.get("DetectorName"),
            "status": "verified" if verified else ("unknown" if unknown else "unverified"),
            "file": git.get("file", ""),
            "line": git.get("line", ""),
            "commit": (git.get("commit") or "")[:12],
            "author": "",  # deliberately omitted: personal data does not belong in CI reports
        })
    blocking = [f for f in findings if args.mode == "diff" or f["status"] in ("verified", "unknown")]
    write_report(args.report, {"mode": args.mode, "findings": findings, "blocking": len(blocking)})
    if blocking:
        verdict = ("**BLOCKED** - %d potential secret(s). Rotate any real credential first, then remove it "
                   "from the code (and history if it was pushed). See SECURITY.md > Credential exposure." % len(blocking))
    elif findings:
        verdict = "Passed with %d unverified candidate(s) to triage." % len(findings)
    else:
        verdict = "Passed - no secrets detected (%s scan)." % args.mode
    emit("Secret scan (TruffleHog)", findings, ["detector", "status", "file", "line", "commit"], verdict,
         args.summary, "Secret values are never printed; only the detector type and location are reported.")
    return 1 if blocking else 0


# ---------------------------------------------------------------- OSV-Scanner
def osv_rows(path):
    rows = {}
    if not path or not Path(path).exists():
        return rows
    data = json.loads(Path(path).read_text(encoding="utf-8") or "{}")
    for result in data.get("results") or []:
        source = (result.get("source") or {}).get("path", "")
        source = source.split("/src/", 1)[-1] if "/src/" in source else source
        for package in result.get("packages") or []:
            pkg = package.get("package") or {}
            for group in package.get("groups") or []:
                ids = group.get("ids") or []
                key = (pkg.get("ecosystem"), pkg.get("name"), pkg.get("version"), ids[0] if ids else "")
                rows[key] = {
                    "id": ", ".join(ids[:2]), "package": pkg.get("name"), "version": pkg.get("version"),
                    "ecosystem": pkg.get("ecosystem"), "severity": cvss_level(group.get("max_severity")),
                    "cvss": group.get("max_severity") or "", "source": source,
                }
    return rows


def osv(args):
    head = osv_rows(args.head)
    base = osv_rows(args.base) if args.base else {}
    rows = sorted(head.values(), key=lambda r: -RANK[r["severity"]])
    for key, row in head.items():
        row["new"] = "yes" if args.base and key not in base else ("-" if not args.base else "no")
    threshold = RANK[args.fail_on]
    # With a base scan (pull request / push): only findings the change INTRODUCES block.
    # Without one (release / scheduled): everything at or above the threshold blocks.
    blocking = [r for k, r in head.items()
                if threshold and RANK[r["severity"]] >= threshold and (not args.base or k not in base)]
    write_report(args.report, {"vulnerabilities": rows, "blocking": blocking})
    verdict = ("**BLOCKED** - %d vulnerable dependency finding(s) at or above `%s`%s." % (
        len(blocking), args.fail_on, " (new versus base)" if args.base else "")) if blocking else (
        "Passed - %d known vulnerabilit%s, none blocking under policy `%s`." % (
            len(rows), "y" if len(rows) == 1 else "ies", args.fail_on))
    emit("Dependency vulnerabilities (OSV-Scanner)", rows,
         ["severity", "cvss", "id", "package", "version", "source", "new"], verdict, args.summary)
    return 1 if blocking else 0


# ---------------------------------------------------------------- Semgrep
def semgrep(args):
    data = json.loads(Path(args.input).read_text(encoding="utf-8") or "{}")
    rows = [{
        "severity": f.get("extra", {}).get("severity", "").lower(),
        "rule": f.get("check_id", "").rsplit(".", 1)[-1],
        "file": f.get("path"), "line": f.get("start", {}).get("line"),
        "message": f.get("extra", {}).get("message", "")[:140],
    } for f in data.get("results", [])]
    order = {"error": 3, "warning": 2, "info": 1}
    rows.sort(key=lambda r: -order.get(r["severity"], 0))
    limit = {"none": 99, "error": 3, "warning": 2}[args.fail_on]
    blocking = [r for r in rows if order.get(r["severity"], 0) >= limit]
    errors = data.get("errors") or []
    write_report(args.report, {"findings": rows, "blocking": len(blocking), "errors": len(errors)})
    verdict = ("**BLOCKED** - %d finding(s) at or above `%s`." % (len(blocking), args.fail_on)) if blocking else (
        "Passed - %d finding(s), none blocking under policy `%s`." % (len(rows), args.fail_on))
    if errors:
        verdict += " Scanner reported %d parse/config error(s): see the JSON artifact." % len(errors)
    emit("Static analysis (Semgrep)", rows, ["severity", "rule", "file", "line", "message"], verdict, args.summary,
         "Scope: %s." % args.scope if args.scope else "")
    return 1 if blocking or (args.strict and errors) else 0


# ---------------------------------------------------------------- Grype
def grype(args):
    data = json.loads(Path(args.input).read_text(encoding="utf-8") or "{}")
    rows = []
    for match in data.get("matches", []):
        vuln, art = match.get("vulnerability", {}), match.get("artifact", {})
        rows.append({
            "severity": vuln.get("severity", "Unknown").lower(), "id": vuln.get("id"),
            "package": art.get("name"), "version": art.get("version"), "type": art.get("type"),
            "fixed_in": ", ".join((vuln.get("fix") or {}).get("versions") or []) or "-",
        })
    rows.sort(key=lambda r: -RANK.get(r["severity"], 1))
    threshold = RANK[args.fail_on]
    blocking = [r for r in rows if threshold and RANK.get(r["severity"], 1) >= threshold]
    write_report(args.report, {"target": args.label, "matches": rows, "blocking": len(blocking)})
    verdict = ("**BLOCKED** - %d finding(s) at or above `%s` in %s." % (len(blocking), args.fail_on, args.label)
               ) if blocking else "Passed - %d finding(s) in %s, none at or above `%s`." % (
        len(rows), args.label, args.fail_on)
    emit("SBOM / image vulnerabilities (Grype): " + args.label, rows,
         ["severity", "id", "package", "version", "type", "fixed_in"], verdict, args.summary)
    return 1 if blocking else 0


# ---------------------------------------------------------------- Checkov
def checkov(args):
    data = json.loads(Path(args.input).read_text(encoding="utf-8") or "[]")
    data = data if isinstance(data, list) else [data]
    rows = []
    for framework in data:
        for check in (framework.get("results") or {}).get("failed_checks", []):
            rows.append({"framework": framework.get("check_type"), "check": check.get("check_id"),
                         "name": (check.get("check_name") or "")[:90], "file": check.get("file_path"),
                         "resource": check.get("resource")})
    write_report(args.report, {"failed": rows})
    verdict = ("**BLOCKED** - %d new infrastructure policy failure(s) (not in .checkov.baseline)." % len(rows)
               ) if rows else "Passed - no infrastructure policy failures beyond the recorded baseline."
    emit("Infrastructure as code (Checkov)", rows, ["framework", "check", "name", "file", "resource"],
         verdict, args.summary)
    return 1 if rows else 0


# ---------------------------------------------------------------- ZAP
def zap(args):
    data = json.loads(Path(args.input).read_text(encoding="utf-8") or "{}")
    rows = []
    for site in data.get("site", []):
        for alert in site.get("alerts", []):
            rows.append({"risk": (alert.get("riskdesc") or "").split(" ")[0], "plugin": alert.get("pluginid"),
                         "alert": alert.get("alert") or alert.get("name"), "instances": alert.get("count"),
                         "site": site.get("@name")})
    order = {"High": 3, "Medium": 2, "Low": 1}
    rows.sort(key=lambda r: -order.get(r["risk"], 0))
    write_report(args.report, {"label": args.label, "alerts": rows})
    emit("DAST (OWASP ZAP): " + args.label, rows, ["risk", "plugin", "alert", "instances", "site"],
         "%d alert type(s). Pass/fail is decided by ZAP against .zap/rules.tsv." % len(rows), args.summary)
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--summary", help="Markdown summary file (default: $GITHUB_STEP_SUMMARY)")
    parser.add_argument("--report", help="Sanitised JSON report to write")
    sub = parser.add_subparsers(dest="command", required=True)
    p = sub.add_parser("trufflehog")
    p.add_argument("--mode", choices=["diff", "full"], required=True)
    p = sub.add_parser("osv")
    p.add_argument("--head", required=True)
    p.add_argument("--base")
    p.add_argument("--fail-on", choices=["critical", "high", "none"], default="high")
    p = sub.add_parser("semgrep")
    p.add_argument("--input", required=True)
    p.add_argument("--fail-on", choices=["error", "warning", "none"], default="error")
    p.add_argument("--scope", default="")
    p.add_argument("--strict", action="store_true", help="Also fail on scanner errors")
    p = sub.add_parser("grype")
    p.add_argument("--input", required=True)
    p.add_argument("--label", required=True)
    p.add_argument("--fail-on", choices=["critical", "high", "none"], default="critical")
    p = sub.add_parser("checkov")
    p.add_argument("--input", required=True)
    p = sub.add_parser("zap")
    p.add_argument("--input", required=True)
    p.add_argument("--label", required=True)
    args = parser.parse_args()
    return {"trufflehog": trufflehog, "osv": osv, "semgrep": semgrep, "grype": grype,
            "checkov": checkov, "zap": zap}[args.command](args)


if __name__ == "__main__":
    sys.exit(main())
