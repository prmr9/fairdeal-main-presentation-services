#!/usr/bin/env python3
"""Verify a customer APK contains the intended fixed server, not known demo endpoints.
Hermes shares prefixes/suffixes in its string table, so match the hostname bytes.
"""
import ipaddress, sys, zipfile
from urllib.parse import urlparse
apk,origin=sys.argv[1:]
u=urlparse(origin)
assert u.scheme=='https' and u.hostname and u.path in ('','/') and not u.query and not u.fragment
ipaddress.IPv4Address(u.hostname)
with zipfile.ZipFile(apk) as archive:bundle=archive.read('assets/index.android.bundle')
assert u.hostname.encode() in bundle, 'Expected production IP absent from compiled JavaScript'
for forbidden in ('3.7.186.201','35.154.6.40'):
    assert forbidden.encode() not in bundle, 'Compiled JavaScript contains an obsolete/demo endpoint'
print('PASS: compiled customer APK endpoint '+origin)
