"""Read-only Wi-Fi preview of the public map and homepage (no cameras, keys or API)."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from ipaddress import IPv4Address
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = {
    '/', '/index.html', '/catalog.js', '/scenery.html', '/vendor/qrcode.js', '/vendor/three.min.js',
    '/shared/home.js', '/shared/river.jpg', '/shared/icons.js', '/shared/home.css', '/shared/style.css',
    '/shared/mark.svg', '/shared/credits.txt', '/spots/xiangbishan/references/landscape.jpg',
    '/spots/jiumahuashan/references/landscape.jpg', '/spots/xiangbishan/scenery/landscape.js',
    '/spots/xiangbishan/scenery/preview.webp', '/spots/xiangbishan/scenery/portrait.webp',
    '/scenery/map.css', '/scenery/terrain.js', '/scenery/foliage.js', '/scenery/render.js',
    '/scenery/overview.js', '/scenery/camera.js', '/scenery/app.js', '/scenery/overview.webp',
    '/scenery/portrait.webp'
}


class MapHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        req = urlsplit(self.path)
        if req.path == '/scenery-ready' and self.command == 'HEAD':
            self.send_response(204)
            if self.headers.get('Origin') in ('http://127.0.0.1:8173', 'http://localhost:8173'):
                self.send_header('Access-Control-Allow-Origin', self.headers['Origin'])
            self.end_headers()
            return None
        if req.path in ('/guide.html', '/screen.html'):
            # Sensitive features stay on the separate HTTPS guide.
            self.send_response(302)
            self.send_header("Location", f"https://{self.server.server_address[0]}:8443{req.path}?{req.query}")
            self.end_headers()
            return None
        if req.path not in PUBLIC:
            return self.send_error(404)
        path = (ROOT / (req.path.lstrip('/') or 'index.html')).resolve()
        if not path.is_relative_to(ROOT) or not path.is_file():
            return self.send_error(404)
        self.path = '/index.html' if req.path == '/' else req.path
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--address', required=True, type=IPv4Address)
    parser.add_argument('--port', default=8184, type=int)
    args = parser.parse_args()
    if not args.address.is_private or args.address.is_unspecified:
        parser.error("Use the computer's local Wi-Fi address")
    with ThreadingHTTPServer((str(args.address), args.port), partial(MapHandler, directory=str(ROOT))) as server:
        print(f"http://{args.address}:{args.port}/scenery.html", flush=True)
        server.serve_forever()


if __name__ == '__main__':
    main()
