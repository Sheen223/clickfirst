#!/bin/bash
# Updates both Sprites, then takes a new clean snapshot of the clicking PC.
set -e; export MSYS_NO_PATHCONV=1; F="${FLY:-fly}"; cd "$(dirname "$0")"
tar -cf ../cf-app.tmp.tar package.json *.js *.sh *.nft public practice; trap 'rm -f ../cf-app.tmp.tar' EXIT
on(){ timeout 60 "$F" sprites exec -o personal -s clickfirst-$1 --stdin --timeout 50s -- bash; }
put(){ "$F" sprites file push -o personal -s clickfirst-$1 ../cf-app.tmp.tar /tmp/ >/dev/null
 echo 'set -e; sudo tar --no-same-owner -xf /tmp/cf-app.tmp.tar -C /srv/click; sudo rm /tmp/cf-app.tmp.tar' | on $1
 "$F" sprites services restart -o personal -s clickfirst-$1 http; }
# "bash deploy.sh web" updates only the website.
if [ "$1" = web ]; then put web; exit; fi
put pc; sleep 2
V=$("$F" sprites checkpoint create -o personal -s clickfirst-pc --comment clean | grep -oE 'Checkpoint v[0-9]+' | grep -oE 'v[0-9]+'); echo "clean snapshot: $V"; [ -n "$V" ]
cat <<X | on web
sudo python3 - <<'PY'
import json
p='/etc/clickfirst.json'; c=json.load(open(p)); c['pc']['clean']='$V'
json.dump(c,open(p,'w'))
PY
X
put web
