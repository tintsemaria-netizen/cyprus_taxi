set -a; . /tmp/dev.env; set +a
export DATABASE_URL="$(echo "${DATABASE_URL%%\?*}" | sed 's#/[^/]*$#/taxi_cyprus_test#')?schema=public"
export DEMO_PASSWORD=<есть: в /tmp/dev.env облачной сессии, локальный тестовый>
