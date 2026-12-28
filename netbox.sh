#!/bin/sh
# Runs one program with no internet at all, and notes every name it tries to look up.
# Use: unshare --net --mount sh netbox.sh NODE CONTACTS HOME PROGRAM
set -e
NODE=$1; LOG=$2; H=$3; APP=$4
ip link set lo up
# Hide the Sprite's own controls, so the program can't touch snapshots or services.
mount -t tmpfs tmpfs /.sprite
echo 'nameserver 127.0.0.1' > /run/netbox-resolv; mount --bind /run/netbox-resolv "$(readlink -f /etc/resolv.conf)"
"$NODE" "$(dirname "$0")/dnslog.js" "$LOG" & D=$!
i=0; while [ ! -e "$LOG" ] && [ $i -lt 50 ]; do sleep 0.1; i=$((i+1)); done
cd "$H"; set +e
case "$APP" in *.mjs) set -- "$NODE" "$APP";; *) set -- "$APP";; esac
timeout -k 1 15 setpriv --reuid=guest --regid=guest --clear-groups --no-new-privs env -i HOME="$H" PATH=/usr/bin:/bin "$@"
S=$?; kill $D; exit $S
