# Сборка в C:\Claude\tmp\pfbuild с кэшем Next, вместе с копией прогулки: b5.sh <имя> [адрес сайта]. Готовое — C:\Claude\tmp\pf-smooth\s5\<имя>
T=/c/Claude/tmp/pfbuild; O=/c/Claude/tmp/pf-smooth/s5; mkdir -p $O; cd /c/Claude/portfolio/site; s=$SECONDS
tar --exclude=scripts/perf -cf - app components lib content scripts *.json *.ts *.mjs 2>/dev/null | tar -xf - -C $T
OUT_DIR=C:/Claude/tmp/pfbuild/public node scripts/copy-walk.mjs || exit 1; echo "копия $((SECONDS-s)) с"
cd $T && SITE_URL=${2:-http://localhost:3000} node scripts/build-static.mjs > $O/build-$1.log 2>&1 || { tail -30 $O/build-$1.log; exit 1; }
echo "сборка $((SECONDS-s)) с"; tail -1 $O/build-$1.log
rm -rf "${O:?}/${1:?}"; mkdir -p "$O/$1" && cp -rl out/. "$O/$1/"; echo "всего $((SECONDS-s)) с"
