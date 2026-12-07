import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mime = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2','.json':'application/json','.csv':'text/csv; charset=utf-8','.txt':'text/plain; charset=utf-8','.ico':'image/x-icon' };
const server = http.createServer(async (req,res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(req.method!=='GET' && req.method!=='HEAD'){res.writeHead(405);return res.end();}
    const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
    if (!/^(index\.html|app\/|assets\/|examples\/|favicon\.svg)/.test(relative) || relative.split(/[\\/]/).some(p=>p==='..' || p.startsWith('.'))) throw new Error('Not found');
    const dest=path.resolve(root,relative);
    if(!dest.startsWith(root+path.sep) || !(await stat(dest)).isFile()) throw new Error('Not found');
    res.writeHead(200,{'Content-Type':mime[path.extname(dest)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
    res.end(req.method==='HEAD'?undefined:await readFile(dest));
  } catch {res.writeHead(404,{'Content-Type':'text/plain'});res.end('Not found');}
});
const port=Number(process.env.PORT || 4173);
server.on('error',e=>{if(e.code==='EADDRINUSE'){console.error(`Port ${port} is in use. Open http://127.0.0.1:${port}/ or choose another PORT.`);}else console.error(e);process.exit(1);});
server.listen(port,'127.0.0.1',()=>console.log(`SMD Label Studio: http://127.0.0.1:${port}/`));
