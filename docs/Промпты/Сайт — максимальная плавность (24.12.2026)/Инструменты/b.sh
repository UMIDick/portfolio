# Сборка в C:\Claude\tmp\pfbuild с кэшем Next и копия готового сайта: b.sh <имя>. public не копируется (в шаге 3 не менялся)
T=/c/Claude/tmp/pfbuild; cd /c/Claude/portfolio/site; s=$SECONDS
tar -cf - app components lib content scripts/*.mjs *.json *.ts *.mjs 2>/dev/null | tar -xf - -C $T; echo "копия $((SECONDS-s)) с"
cd $T && SITE_URL=${2:-http://localhost:3000} node scripts/build-static.mjs > /c/Claude/tmp/pf-smooth/s3/build-$1.log 2>&1 || { tail -30 /c/Claude/tmp/pf-smooth/s3/build-$1.log; exit 1; }
echo "сборка $((SECONDS-s)) с"; tail -1 /c/Claude/tmp/pf-smooth/s3/build-$1.log
mkdir -p /c/Claude/tmp/pf-smooth/s3/$1 && cp -rl out/. /c/Claude/tmp/pf-smooth/s3/$1/; echo "всего $((SECONDS-s)) с"
