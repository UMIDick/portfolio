import http from "node:http";import fs from "node:fs";import path from "node:path";
const R="C:/Claude/tmp/pfbuild/out",M={html:"text/html; charset=utf-8",js:"text/javascript",css:"text/css",json:"application/json",svg:"image/svg+xml",png:"image/png",jpg:"image/jpeg",webp:"image/webp",ttf:"font/ttf",wasm:"application/wasm",txt:"text/plain"};
http.createServer((q,s)=>{let u=decodeURIComponent(q.url.split("?")[0]);let c=[u,u+".html",path.posix.join(u,"index.html")].map(x=>path.join(R,x)).find(f=>fs.existsSync(f)&&fs.statSync(f).isFile());
 if(!c){s.writeHead(404,{"content-type":M.html});return s.end(fs.readFileSync(R+"/404.html"))}
 s.writeHead(200,{"content-type":M[c.split(".").pop()]||"application/octet-stream"});fs.createReadStream(c).pipe(s)}).listen(3011,"127.0.0.1");
