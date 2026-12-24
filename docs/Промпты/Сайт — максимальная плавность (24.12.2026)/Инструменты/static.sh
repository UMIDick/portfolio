T=/c/Claude/tmp/pfbuild; cd /c/Claude/portfolio/site
(cd $T && ls -A | grep -v node_modules | xargs rm -rf)
tar --exclude=./.next --exclude=./node_modules --exclude=./.perf --exclude=./.model-debug --exclude=./out -cf - . | tar -xf - -C $T
cd $T && SITE_URL=${1:-http://localhost:3000} node scripts/build-static.mjs 2>&1 | tail -25
