#!/usr/bin/env bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
version="$(psql -X -At -d postgres -c 'SHOW server_version_num')"
if (( version / 10000 != 17 )); then
  echo 'PostgreSQL 17 necessario' >&2
  exit 1
fi
tmp="$(mktemp -d)"
source_db="synthetic_source_$(date +%s)_$$"
target_db="synthetic_target_$(date +%s)_$$"
source_created=0
target_created=0
cleanup() {
  if (( target_created )); then dropdb --if-exists "$target_db"; fi
  if (( source_created )); then dropdb --if-exists "$source_db"; fi
  rm -rf -- "$tmp"
  echo 'Bancos e arquivos temporarios encerrados.'
}
trap cleanup EXIT
createdb --template=template0 "$source_db"
source_created=1
createdb --template=template0 "$target_db"
target_created=1
echo 'Bancos de origem e destino preparados.'
psql -X -v ON_ERROR_STOP=1 -d "$source_db" -f "$here/fixture.sql" >/dev/null
echo 'Dados sinteticos criados.'
pg_dump --format=custom --schema=public --no-owner --no-acl --file="$tmp/synthetic.dump" "$source_db"
pg_restore --list "$tmp/synthetic.dump" > "$tmp/catalog"
test -s "$tmp/catalog"
echo 'Dump custom e catalogo validados.'
psql -X -v ON_ERROR_STOP=1 -d "$target_db" -c 'DROP SCHEMA public' >/dev/null
pg_restore --exit-on-error --schema-only --no-owner --no-acl --dbname="$target_db" "$tmp/synthetic.dump"
# The destination already has foreign keys. Load parent tables first.
for table in services professionals professional_services bookings settings audit_log; do
  grep -E "^[0-9]+; [0-9]+ [0-9]+ TABLE DATA public ${table} " "$tmp/catalog" >> "$tmp/data.list"
done
test "$(wc -l < "$tmp/data.list")" -eq 6
pg_restore --exit-on-error --data-only --no-owner --no-acl --use-list="$tmp/data.list" --dbname="$target_db" "$tmp/synthetic.dump"
echo 'Dados restaurados.'
psql -X -v ON_ERROR_STOP=1 -d "$target_db" -f "$here/verify.sql" >/dev/null
psql -X -v ON_ERROR_STOP=1 -At -d "$source_db" -f "$here/snapshot.sql" > "$tmp/source"
psql -X -v ON_ERROR_STOP=1 -At -d "$target_db" -f "$here/snapshot.sql" > "$tmp/target"
diff -u "$tmp/source" "$tmp/target"
echo 'Contagens, conteudo e relacionamentos validados.'
echo 'Restauracao sintetica validada.'
