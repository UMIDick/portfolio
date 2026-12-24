T=/c/Claude/tmp/pfbuild; cd /c/Claude/portfolio/site
netstat -ano | grep ':3011.*LISTEN' | awk '{print $5}' | head -1 | xargs -I{} taskkill //PID {} //F >/dev/null 2>&1
(cd $T && ls -A | grep -v node_modules | xargs rm -rf)
tar --exclude=./.next --exclude=./node_modules --exclude=./.perf --exclude=./.model-debug -cf - . | tar -xf - -C $T
cd $T && npm run build 2>&1 | grep -iE "error|●|✓ Comp|Type" ; cp -r public .next/standalone/; cp -r .next/static .next/standalone/.next/
cd .next/standalone; (PORT=3011 HOSTNAME=127.0.0.1 nohup node server.js > /c/Claude/tmp/nf/srv.log 2>&1 &) ; sleep 2
