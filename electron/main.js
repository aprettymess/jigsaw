/**
 * Desktop shell: serves the exported web build (dist-web/) over a loopback
 * HTTP server and opens it in an Electron window. file:// can't be used
 * because the export uses absolute asset paths.
 *
 *   npm run build:web   # export the web bundle (re-run after code changes)
 *   npm run desktop     # launch this shell
 */
const { app, BrowserWindow } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, '..', 'dist-web');
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wav': 'audio/wav',
};

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (pathname === '/') pathname = '/index.html';
      const file = path.normalize(path.join(DIST, pathname));
      if (!file.startsWith(DIST)) {
        res.writeHead(403).end();
        return;
      }
      fs.readFile(file, (err, data) => {
        if (err) {
          // SPA fallback to index.html for client-side routes.
          fs.readFile(path.join(DIST, 'index.html'), (err2, index) => {
            if (err2) {
              res.writeHead(404).end('run "npm run build:web" first');
              return;
            }
            res.writeHead(200, { 'Content-Type': 'text/html' }).end(index);
          });
          return;
        }
        res
          .writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' })
          .end(data);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

app.whenReady().then(async () => {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) {
    console.error('dist-web/ missing — run "npm run build:web" first.');
    app.quit();
    return;
  }
  const port = await serve();
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    backgroundColor: '#101418',
    autoHideMenuBar: true,
    title: 'Jigsaw Puzzles',
  });
  void win.loadURL(`http://127.0.0.1:${port}`);
});

app.on('window-all-closed', () => app.quit());
