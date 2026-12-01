#!/bin/bash
if ! pg_isready -h localhost -p 5432 -q; then rm -f /tmp/pg/data/postmaster.pid; su postgres -c "/usr/lib/postgresql/16/bin/pg_ctl -D /tmp/pg/data -o '-p 5432 -k /tmp' -l /tmp/pg/log start" >/dev/null 2>&1; sleep 3; fi
if [ "$(curl -s -o /dev/null -w '%{http_code}' localhost:3000/api/v1/health/ready)" != "200" ]; then pkill -f "next dev" ; cd /home/claude/cyprus_taxi && (set -a; . /tmp/dev.env; set +a; unset NEXT_PUBLIC_GOOGLE_MAPS_API_KEY; nohup npx next dev -p 3000 > /tmp/dev.log 2>&1 &); for i in $(seq 1 40); do sleep 2; [ "$(curl -s -o /dev/null -w '%{http_code}' localhost:3000/api/v1/health/ready)" = "200" ] && break; done; fi
curl -s -o /dev/null -w "up %{http_code}\n" localhost:3000/api/v1/health/ready
