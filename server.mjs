// 零依赖静态服务器：本地预览与调试用（GitHub Pages 不需要它）
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 4173);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8',
};

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const filePath = path.resolve(root, rel);
    if (filePath !== root && !filePath.startsWith(root + path.sep)) {
      res.writeHead(403); res.end('Forbidden'); return;
    }
    const st = await stat(filePath).catch(() => null);
    if (!st || st.isDirectory()) { res.writeHead(404); res.end('Not Found'); return; }
    const data = await readFile(filePath);
    res.writeHead(200, {
      'Content-Type': types[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  } catch (err) {
    res.writeHead(500); res.end('Server Error');
  }
});

server.on('error', (err) => {
  console.error('Server error:', err.message);
  process.exit(1);
});
server.listen(port, '127.0.0.1', () => {
  console.log(`Pocket Battlegrounds running at http://127.0.0.1:${port}`);
});
// 某些嵌入式 Node 运行时不会因 HTTP server 句柄而保持事件循环
setInterval(() => {}, 1 << 30);
