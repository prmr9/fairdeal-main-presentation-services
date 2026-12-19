#!/usr/bin/env python3
"""Run ONE FairDeal host deployment through SSM and report it (used by the deploy workflows).

    fairdeal_deploy.py --environment staging --deploy-id ID [--image-digest sha256:...]
                       [--approval TOKEN] [--action deploy|rollback|status] [--commit SHA]

The component, SSM document and endpoints come from ci/aws.json. The commit deployed is the
approval's git_sha when an approval is supplied (the HOST verifies the signature and every
binding), otherwise --commit (Development rollbacks) or GITHUB_SHA. Staging and production hosts refuse a deployment without a valid
FairDeal console approval; an unsigned request is still sent so that the refusal is recorded and
alerted on the AWS side. Exits non-zero unless the host reports success. Prints no secrets: the
runtime configuration never leaves the host.
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import re
import subprocess
import sys
import tempfile
import time

CFG = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "aws.json")))


def aws(*args: str) -> object:
    out = subprocess.run(["aws", *args, "--region", CFG["region"], "--output", "json"],
                         capture_output=True, text=True)
    if out.returncode != 0:
        raise RuntimeError(out.stderr.strip()[-600:])
    return json.loads(out.stdout) if out.stdout.strip() else None


def approval_commit(token: str) -> str:
    seg = token.split(".", 1)[0]
    payload = json.loads(base64.urlsafe_b64decode(seg + "=" * (-len(seg) % 4)))
    sha = str(payload.get("git_sha", ""))
    if not re.fullmatch(r"[a-f0-9]{40}", sha):
        raise SystemExit("::error::the approval names no valid commit")
    print(f"Console approval {payload.get('id')} for {payload.get('env')} / {payload.get('component')} "
          f"commit {sha[:12]} deploy {payload.get('deploy_id')} (verified on the host)")
    return sha


def summary(lines: list[str]) -> None:
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if path:
        with open(path, "a", encoding="utf-8") as fh:
            fh.write("\n".join(lines) + "\n")


def output(**kv: str) -> None:
    path = os.environ.get("GITHUB_OUTPUT")
    if path:
        with open(path, "a", encoding="utf-8") as fh:
            for k, v in kv.items():
                fh.write(f"{k}={v}\n")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--environment", required=True, choices=sorted(CFG["endpoints"]))
    ap.add_argument("--deploy-id", required=True)
    ap.add_argument("--image-digest", default="")
    ap.add_argument("--approval", default="")
    ap.add_argument("--action", default="deploy", choices=["deploy", "rollback", "status"])
    ap.add_argument("--commit", default="")
    a = ap.parse_args()
    env, comp = a.environment, CFG["component"]
    deploy_id = a.deploy_id.strip()
    if not re.fullmatch(r"[A-Za-z0-9._:-]{1,64}", deploy_id):
        raise SystemExit("::error::deploy_id must match [A-Za-z0-9._:-]{1,64}")
    digest = a.image_digest.strip() or "none"
    if digest != "none" and not re.fullmatch(r"sha256:[a-f0-9]{64}", digest):
        raise SystemExit("::error::image_digest must be sha256:<64 hex>")
    token = a.approval.strip() or "none"
    sha = approval_commit(token) if token != "none" else (a.commit.strip() or os.environ["GITHUB_SHA"])
    if not re.fullmatch(r"[a-f0-9]{40}", sha):
        raise SystemExit("::error::commit must be a full 40-character SHA")
    if env in CFG["approval_required"] and token == "none":
        print(f"::warning::{env} requires a FairDeal console approval; the host will refuse this request")
    run_url = "%s/%s/actions/runs/%s" % (os.environ.get("GITHUB_SERVER_URL", "https://github.com"),
                                         os.environ.get("GITHUB_REPOSITORY", ""), os.environ.get("GITHUB_RUN_ID", "0"))
    ids = aws("ec2", "describe-instances", "--filters", "Name=tag:Project,Values=fairdeal",
              f"Name=tag:Environment,Values={env}", "Name=instance-state-name,Values=running",
              "--query", "Reservations[].Instances[].InstanceId")
    if not ids or len(ids) != 1:
        raise SystemExit(f"::error::expected one running {env} host, found {ids}")
    params = {"Action": [a.action], "GitSha": [sha], "Artifact": [digest], "DeployId": [deploy_id],
              "Approval": [token], "RunUrl": [run_url]}
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
        json.dump(params, fh)
        pfile = fh.name
    cmd = aws("ssm", "send-command", "--instance-ids", ids[0], "--document-name", CFG["document"],
              "--parameters", f"file://{pfile}", "--timeout-seconds", "900",
              "--comment", f"{comp} {env} {deploy_id}"[:100],
              "--cloud-watch-output-config",
              f"CloudWatchOutputEnabled=true,CloudWatchLogGroupName=/fairdeal/{env}/deploy")
    os.unlink(pfile)
    cid = cmd["Command"]["CommandId"]
    print(f"SSM command {cid} -> {ids[0]} ({CFG['document']}, {a.action}, commit {sha[:12]})")
    inv = {}
    for _ in range(200):
        time.sleep(5)
        try:
            inv = aws("ssm", "get-command-invocation", "--command-id", cid, "--instance-id", ids[0])
        except RuntimeError as exc:
            if "InvocationDoesNotExist" in str(exc):
                continue
            raise
        if inv["Status"] not in ("Pending", "InProgress", "Delayed"):
            break
    out = (inv.get("StandardOutputContent") or "") + (inv.get("StandardErrorContent") or "")
    print(out)
    events = [json.loads(l.split(" ", 1)[1]) for l in out.splitlines() if l.startswith("FAIRDEAL_EVENT ")]
    final = events[-1] if events else {}
    status = inv.get("Status", "Unknown")
    url = CFG["endpoints"][env] + CFG["health_path"]
    lines = [f"### {comp} -> {env}: {status}", "",
             f"- Commit: `{sha}`", f"- deploy_id: `{deploy_id}`", f"- Endpoint: {CFG['endpoints'][env]}/",
             f"- Host decision: **{final.get('decision', 'none')}** {final.get('reason', '')}",
             f"- Artefact: `{final.get('artifact', digest)}`", f"- SSM command: `{cid}`", "",
             "| time | decision | detail |", "|---|---|---|"]
    lines += [f"| {e.get('ts', '')} | {e.get('decision', '')} | {e.get('reason', e.get('approval', ''))} |" for e in events]
    summary(lines)
    output(status=status, git_sha=sha, decision=final.get("decision", ""), url=url,
           image_digest=final.get("artifact", ""))
    if status != "Success":
        print(f"::error::{comp} deployment to {env} did not succeed: {final.get('decision', status)} {final.get('reason', '')}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
