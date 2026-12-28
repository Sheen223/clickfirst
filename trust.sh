#!/bin/bash
# Clicking PC only: lets Chrome trust the certificate Fly.io's internet filter uses. Run as root.
set -e
python3 - <<'PY'
import ssl, json, os, base64, subprocess
pems = open('/etc/ssl/certs/ca-certificates.crt').read().split('-----END CERTIFICATE-----')
hits = set()
for p in pems:
    if 'BEGIN' not in p: continue
    pem = p[p.index('-----BEGIN'):] + '-----END CERTIFICATE-----\n'
    if 'Sprite egress CA' in subprocess.run(['openssl', 'x509', '-noout', '-subject'], input=pem, capture_output=True, text=True).stdout:
        hits.add(base64.b64encode(ssl.PEM_cert_to_DER_cert(pem)).decode())
assert len(hits) == 1, f'expected one Sprite certificate, found {len(hits)}'
os.makedirs('/etc/opt/chrome/policies/managed', exist_ok=True)
json.dump({'CACertificates': list(hits)}, open('/etc/opt/chrome/policies/managed/sprite.json', 'w'))
print('Chrome now trusts the Sprite certificate')
PY
