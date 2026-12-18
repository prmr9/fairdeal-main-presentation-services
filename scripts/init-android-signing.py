#!/usr/bin/env python3
"""Create a PRIVATE pilot signing identity. Never prints the password. Back up both files."""
import argparse
import os
from pathlib import Path
import secrets
import subprocess
p = argparse.ArgumentParser(description=__doc__)
p.add_argument('--keytool', required=True)
p.add_argument('--directory', default='ci-output/android-signing')
p.add_argument('--identity', choices=['pilot', 'production'], default='pilot')
a = p.parse_args()
root = Path(a.directory).resolve()
root.mkdir(parents=True, exist_ok=True, mode=0o700)
# nosemgrep: insecure-file-permissions -- 0o700 is owner-only, the correct mode for a private signing-key directory
os.chmod(root, 0o700)
key, password = root / (a.identity+'.p12'), root / (a.identity+'-password.txt')
if key.exists() or password.exists():
    raise SystemExit('Signing files already exist. Reuse them; never overwrite an update identity.')
secret = secrets.token_urlsafe(36)
fd = os.open(password, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
with os.fdopen(fd, 'w') as f: f.write(secret)
# nosemgrep: dangerous-subprocess-use-tainted-env-args -- operator-run local tool; argv list (no shell), keytool path comes from the operator's own CLI flag
subprocess.run([a.keytool, '-genkeypair', '-keystore', str(key), '-storetype', 'PKCS12', '-alias', 'kirana', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '10000', '-dname', 'CN=Kirana Quick '+a.identity.title(), '-storepass:env', 'KIRANA_SIGNING_PASSWORD', '-keypass:env', 'KIRANA_SIGNING_PASSWORD'], env={**os.environ, 'KIRANA_SIGNING_PASSWORD': secret}, check=True, stdout=subprocess.DEVNULL)
os.chmod(key, 0o600)
print('Private '+a.identity+' signing files created in ' + str(root) + '. Back up both files securely; do not upload them or commit them.')
