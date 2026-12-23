"""Serve the local WebAR demo to a desktop and phones on the same network."""

import argparse
import datetime as dt
import io
import ipaddress
import json
import mimetypes
import re
import socket
import ssl
import tempfile
import threading
from contextlib import ExitStack
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

from postcard_ai import MAX_BODY, PostcardError, PostcardService, configuration

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID


ROOT = Path(__file__).resolve().parent
WEB_TYPES = {".html", ".css", ".js", ".mjs", ".json", ".wasm", ".mind", ".bin",
             ".jpg", ".jpeg", ".webp", ".png", ".svg", ".ico", ".mp4", ".webm",
             ".mp3", ".m4a", ".ogg", ".wav", ".vtt", ".glb", ".gltf", ".woff",
             ".woff2", ".txt"}


def choose_address():
    hosts = socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)
    addresses = list(dict.fromkeys(ipaddress.ip_address(host[4][0]) for host in hosts))
    available = [ip for ip in addresses if ip.is_private and not ip.is_loopback and not ip.is_link_local]
    if len(available) != 1:
        choices = ", ".join(map(str, available)) or "none"
        raise SystemExit(f"Choose your Wi-Fi address with --address IP (found: {choices})")
    return str(available[0])


def create_tls(address):
    """A fresh issuing key lives only in memory; the serving key is loaded then unlinked."""
    now = dt.datetime.now(dt.timezone.utc)
    valid_until = now + dt.timedelta(days=3)
    sign_key = ec.generate_private_key(ec.SECP256R1())
    server_key = ec.generate_private_key(ec.SECP256R1())
    issuer = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "Shanxing Local Demo " + address)])
    hostname = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, address)])

    def builder(name, key):
        return (x509.CertificateBuilder().subject_name(name).issuer_name(issuer)
                .public_key(key.public_key()).serial_number(x509.random_serial_number())
                .not_valid_before(now - dt.timedelta(hours=1)).not_valid_after(valid_until))

    ca = (builder(issuer, sign_key)
          .add_extension(x509.BasicConstraints(ca=True, path_length=0), critical=True)
          .add_extension(x509.KeyUsage(False, False, False, False, False, True, True, False, False), critical=True)
          .add_extension(x509.SubjectKeyIdentifier.from_public_key(sign_key.public_key()), critical=False)
          .sign(sign_key, hashes.SHA256()))
    names = [x509.IPAddress(ipaddress.ip_address(address)), x509.IPAddress(ipaddress.ip_address("127.0.0.1")),
             x509.DNSName("localhost")]
    cert = (builder(hostname, server_key)
            .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
            .add_extension(x509.SubjectAlternativeName(names), critical=False)
            .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]), critical=False)
            .add_extension(x509.AuthorityKeyIdentifier.from_issuer_public_key(sign_key.public_key()), critical=False)
            .add_extension(x509.KeyUsage(True, False, False, False, False, False, False, False, False), critical=True)
            .sign(sign_key, hashes.SHA256()))
    tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    tls.minimum_version = ssl.TLSVersion.TLSv1_2
    with tempfile.TemporaryDirectory(prefix="shanxing-demo-") as tmp:
        pem = Path(tmp) / "serving.pem"
        pem.write_bytes(server_key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                                 serialization.NoEncryption()) + cert.public_bytes(serialization.Encoding.PEM))
        tls.load_cert_chain(pem)
    return tls, ca


class Handler(SimpleHTTPRequestHandler):
    def do_POST(self):
        self.byte_count = None
        self.close_connection = True
        try:
            if self.server.certificate_only or self.path != "/api/postcard":
                raise PostcardError("没有这个接口", 404)
            if (self.headers.get("Origin") not in self.server.origins or
                    self.headers.get_content_type() != "application/json"):
                raise PostcardError("请从本机导览页发起生成", 403)
            length = int(self.headers.get("Content-Length", 0))
            if not 0 < length <= MAX_BODY:
                raise PostcardError("照片过大，请换一张照片", 413)
            self.connection.settimeout(20)
            image, people = self.server.postcards.generate(json.loads(self.rfile.read(length)))
            kind = "image/png" if image.startswith(b"\x89PNG") else "image/jpeg" if image.startswith(b"\xff\xd8") else "image/webp"
            output = self.send_bytes(image, kind, people=people)
        except (ValueError, TimeoutError, RecursionError):
            output = self.send_bytes(b'{"error":"Invalid request"}', "application/json", 400)
        except PostcardError as exc:
            output = self.send_bytes(json.dumps({"error": str(exc)}).encode(), "application/json", exc.status)
        self.copyfile(output, self.wfile)

    def send_head(self):
        self.byte_count = None
        parsed = unquote(urlsplit(self.path).path)
        if parsed == "/preview-config.json":
            return self.send_bytes(self.server.preview_config, "application/json")
        if parsed == "/demo-ca.cer":
            return self.send_bytes(self.server.public_ca, "application/x-x509-ca-cert")
        if self.server.certificate_only:
            self.send_error(404)
            return None
        if parsed == "/api/postcard/status":
            status = {"enabled": bool(self.server.postcards.key)}
            return self.send_bytes(json.dumps(status).encode(), "application/json")
        target = (ROOT / (parsed.lstrip("/") or "index.html")).resolve()
        if not target.is_relative_to(ROOT) or target.suffix.lower() not in WEB_TYPES or not target.is_file():
            self.send_error(404)
            return None
        stream = target.open("rb")
        size = target.stat().st_size
        start, end = 0, size - 1
        byte_range = self.headers.get("Range")
        if byte_range:
            match = re.fullmatch(r"bytes=(\d*)-(\d*)", byte_range)
            if match and any(match.groups()):
                lo, hi = match.groups()
                if lo:
                    start = int(lo)
                    end = min(end, int(hi)) if hi else end
                else:
                    start = max(0, size - int(hi))
            if not match or not any(match.groups()) or start > end or start >= size:
                stream.close()
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.end_headers()
                return None
        self.send_response(206 if byte_range else 200)
        if byte_range:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Content-Type", mimetypes.guess_type(target.name)[0] or "application/octet-stream")
        self.byte_count = end - start + 1
        self.send_header("Content-Length", str(self.byte_count))
        self.end_headers()
        stream.seek(start)
        return stream

    def copyfile(self, source, outputfile):
        remaining = self.byte_count
        try:
            if remaining is None:
                return super().copyfile(source, outputfile)
            while remaining:
                data = source.read(min(65536, remaining))
                if not data:
                    break
                outputfile.write(data)
                remaining -= len(data)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def send_bytes(self, data, content_type, status=200, *, people=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        if people is not None:
            self.send_header("X-Postcard-People", str(people))
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        return io.BytesIO(data)


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--address", help="Wi-Fi IPv4 address; required if more than one interface is present")
    parser.add_argument("--http-port", default=8173, type=int)
    parser.add_argument("--https-port", default=8443, type=int)
    args = parser.parse_args()
    address = str(ipaddress.IPv4Address(args.address or choose_address()))
    if ipaddress.ip_address(address).is_unspecified or ipaddress.ip_address(address).is_loopback:
        parser.error("Choose the computer's Wi-Fi address for phone access")
    tls, ca = create_tls(address)
    fingerprint = ca.fingerprint(hashes.SHA256()).hex(":").upper()
    config = {"phoneUrl": f"https://{address}:{args.https_port}/", "screenUrl": f"http://127.0.0.1:{args.http_port}/screen.html",
              "certificateUrl": f"http://{address}:{args.http_port}/demo-ca.cer", "certificateFingerprint": fingerprint}
    mimetypes.add_type("application/javascript", ".mjs")
    mimetypes.add_type("application/javascript", ".js")
    mimetypes.add_type("application/wasm", ".wasm")
    postcards = PostcardService(configuration())
    with ExitStack() as stack:
        servers = []
        for host, port, use_tls, certificate_only in [
            ("127.0.0.1", args.http_port, False, False),
            (address, args.http_port, False, True),
            (address, args.https_port, True, False),
        ]:
            server = stack.enter_context(ThreadingHTTPServer((host, port), Handler))
            server.postcards = postcards
            server.origins = {f"https://{address}:{args.https_port}"} if use_tls else {
                f"http://127.0.0.1:{args.http_port}", f"http://localhost:{args.http_port}"}
            server.preview_config = json.dumps(config).encode("utf-8")
            server.public_ca = ca.public_bytes(serialization.Encoding.DER)
            server.certificate_only = certificate_only
            if use_tls:
                server.socket = tls.wrap_socket(server.socket, server_side=True)
            servers.append(server)
        for server in servers[:-1]:
            threading.Thread(target=server.serve_forever, daemon=True).start()
        print(json.dumps(config, indent=2), flush=True)
        try:
            servers[-1].serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            for server in servers[:-1]:
                server.shutdown()


if __name__ == "__main__":
    run()
