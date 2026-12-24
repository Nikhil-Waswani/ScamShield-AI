from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

BASE = Path(__file__).resolve().parent
PUBLIC = BASE / 'public' if (BASE / 'public/index.html').exists() else BASE
FOLDERS = {'assets', 'speech', 'ocr', 'licenses'}
FILES = {'index.html', 'app.js', 'detect.js', 'claims.js', 'verify.js', 'icons.js', 'media.js', 'model.js', 'style.css', 'words.js'}


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm',
        '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml',
        '.gz': 'application/octet-stream'
    }

    def send_head(self):
        path = Path(self.translate_path(urlsplit(self.path).path)).resolve()
        if path == PUBLIC:
            path = path / 'index.html'
        if not path.is_relative_to(PUBLIC) or not path.is_file():
            return self.send_error(404)
        key = path.relative_to(PUBLIC).parts[0]
        if key not in FILES and key not in FOLDERS:
            return self.send_error(404)
        return super().send_head()

    def end_headers(self):
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        super().end_headers()


if __name__ == '__main__':
    import shutil, subprocess
    if shutil.which('node'):
        raise SystemExit(subprocess.call(['node', 'scripts/serve.mjs'],cwd=BASE))
    print('Node.js 22+ is needed for optional live checks. Starting local scans only.')
    with ThreadingHTTPServer(('127.0.0.1', 8000), partial(Handler, directory=str(PUBLIC))) as server:
        print('Open http://127.0.0.1:8000/ in a modern browser.', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
