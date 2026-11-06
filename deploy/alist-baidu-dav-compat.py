#!/usr/bin/env python3
"""WebDAV compat for Alist + Baidu.

RaiDrive CreateFile() always PUTs a 0-byte file first, then PROPFIND/HEAD,
then writes content. Baidu rejects empty files, so the copy never starts.

This proxy:
- answers 0-byte Baidu PUTs immediately (in-memory)
- answers PROPFIND/HEAD/GET/LOCK for those paths locally
- forwards the real (non-empty) PUT to Alist
"""
from __future__ import annotations

import email.utils
import http.client
import logging
import sys
import threading
import time
import xml.sax.saxutils
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlsplit

UPSTREAM_HOST = "127.0.0.1"
UPSTREAM_PORT = 15244
LISTEN_HOST = "127.0.0.1"
LISTEN_PORT = 15245
BAIDU_BASIC_PREFIX = "eWFuZ2d1b2JhaWR1"  # base64("yangguobaidu")
HOP_BY_HOP = {
    "connection",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "te",
    "trailers",
    "transfer-encoding",
    "upgrade",
}
NO_BODY_METHODS = {"GET", "HEAD", "DELETE", "OPTIONS", "MKCOL", "COPY", "MOVE", "UNLOCK"}

log = logging.getLogger("alist-baidu-dav")
_cache_lock = threading.Lock()
_cache = {}  # normalized path -> {mtime, size}


def norm_path(path: str) -> str:
    raw = urlsplit(path).path
    decoded = unquote(raw)
    if len(decoded) > 1:
        decoded = decoded.rstrip("/")
    return decoded or "/"


def is_baidu_request(headers, path: str) -> bool:
    auth = headers.get("Authorization") or headers.get("authorization") or ""
    parts = auth.split(None, 1)
    if len(parts) == 2 and parts[0].lower() == "basic" and parts[1].startswith(BAIDU_BASIC_PREFIX):
        return True
    decoded = norm_path(path)
    return decoded.startswith("/dav/baidu") or decoded.startswith("/p/baidu")


def copy_headers(src, skip=()):
    out = {}
    for key, value in src.items():
        lk = key.lower()
        if lk in HOP_BY_HOP or lk in skip:
            continue
        out[key] = value
    return out


def cache_get(path: str):
    with _cache_lock:
        return _cache.get(norm_path(path))


def cache_put(path: str, size: int = 0):
    with _cache_lock:
        _cache[norm_path(path)] = {"mtime": time.time(), "size": size}


def cache_pop(path: str):
    with _cache_lock:
        _cache.pop(norm_path(path), None)


def xml_escape(text: str) -> str:
    return xml.sax.saxutils.escape(text, {'"': "&quot;"})


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        log.info("%s - %s", self.address_string(), fmt % args)

    def handle_one_request(self):
        try:
            super().handle_one_request()
        except ConnectionError:
            pass

    def _content_length(self):
        raw = self.headers.get("Content-Length")
        if raw in (None, ""):
            return None
        try:
            return int(raw)
        except ValueError:
            return None

    def do_ALL(self):
        length = self._content_length()
        baidu = is_baidu_request(self.headers, self.path)
        cached = cache_get(self.path) if baidu else None

        if baidu and self.command == "PUT" and length == 0:
            self.rfile.read(0)
            cache_put(self.path, 0)
            self._send_bytes(201, b"", extra=[("Content-Length", "0")])
            log.info("virtual create %s", norm_path(self.path))
            return

        if baidu and cached and self.command in ("HEAD", "GET"):
            self._send_cached_head(cached, with_body=(self.command == "GET"))
            return

        if baidu and cached and self.command == "PROPFIND":
            self._drain_body(length)
            self._send_cached_propfind(cached)
            return

        if baidu and cached and self.command == "LOCK":
            self._drain_body(length)
            self._send_cached_lock()
            return

        if baidu and cached and self.command == "UNLOCK":
            self._send_bytes(204, b"")
            return

        if baidu and self.command == "PUT" and length and length > 0:
            cache_pop(self.path)
            log.info("real PUT %s size=%s", norm_path(self.path), length)

        if baidu and self.command == "DELETE":
            cache_pop(self.path)

        if self.command in NO_BODY_METHODS or length == 0:
            body, send_len = b"", 0
        elif length and 0 < length <= 32 * 1024 * 1024:
            body, send_len = self.rfile.read(length), length
        elif length and length > 0:
            body, send_len = self.rfile, length
        else:
            body, send_len = self.rfile, None
        self._proxy(self.command, body, send_len)

    def _drain_body(self, length):
        if length and length > 0:
            remaining = length
            while remaining > 0:
                chunk = self.rfile.read(min(remaining, 64 * 1024))
                if not chunk:
                    break
                remaining -= len(chunk)

    def _send_bytes(self, status, data, extra=None, reason=""):
        self.send_response(status, reason)
        for key, value in extra or ():
            self.send_header(key, value)
        if not any(k.lower() == "content-length" for k, _ in (extra or ())):
            self.send_header("Content-Length", str(len(data or b"")))
        self.send_header("Connection", "close")
        self.end_headers()
        if data and self.command != "HEAD":
            self.wfile.write(data)
        self.close_connection = True

    def _cached_headers(self, cached):
        mtime = email.utils.formatdate(cached["mtime"], usegmt=True)
        return [
            ("Content-Length", str(cached["size"])),
            ("Content-Type", "application/octet-stream"),
            ("Last-Modified", mtime),
            ("Accept-Ranges", "bytes"),
        ]

    def _send_cached_head(self, cached, with_body=False):
        body = b"" if not with_body else b""
        self._send_bytes(200, body, extra=self._cached_headers(cached))

    def _send_cached_propfind(self, cached):
        href = urlsplit(self.path).path or self.path
        name = unquote(href.rstrip("/").rsplit("/", 1)[-1])
        mtime = email.utils.formatdate(cached["mtime"], usegmt=True)
        body = (
            '<?xml version="1.0" encoding="utf-8"?>'
            '<D:multistatus xmlns:D="DAV:">'
            "<D:response>"
            f"<D:href>{xml_escape(href)}</D:href>"
            "<D:propstat><D:prop>"
            f"<D:displayname>{xml_escape(name)}</D:displayname>"
            f"<D:getcontentlength>{cached['size']}</D:getcontentlength>"
            "<D:getcontenttype>application/octet-stream</D:getcontenttype>"
            f"<D:getlastmodified>{mtime}</D:getlastmodified>"
            "<D:resourcetype/>"
            "</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat>"
            "</D:response></D:multistatus>"
        ).encode("utf-8")
        self._send_bytes(
            207,
            body,
            extra=[
                ("Content-Type", "application/xml; charset=utf-8"),
                ("Content-Length", str(len(body))),
            ],
        )

    def _send_cached_lock(self):
        token = "opaquelocktoken:alist-baidu-compat"
        body = (
            '<?xml version="1.0" encoding="utf-8"?>'
            '<D:prop xmlns:D="DAV:"><D:lockdiscovery><D:activelock>'
            "<D:locktype><D:write/></D:locktype>"
            "<D:lockscope><D:exclusive/></D:lockscope>"
            "<D:depth>0</D:depth>"
            "<D:timeout>Second-3600</D:timeout>"
            f"<D:locktoken><D:href>{token}</D:href></D:locktoken>"
            "</D:activelock></D:lockdiscovery></D:prop>"
        ).encode("utf-8")
        self._send_bytes(
            200,
            body,
            extra=[
                ("Content-Type", "application/xml; charset=utf-8"),
                ("Lock-Token", f"<{token}>"),
                ("Content-Length", str(len(body))),
            ],
        )

    def _proxy(self, method, body, length):
        headers = copy_headers(self.headers)
        if length is not None:
            headers["Content-Length"] = str(length)
        conn = http.client.HTTPConnection(UPSTREAM_HOST, UPSTREAM_PORT, timeout=3600)
        try:
            conn.request(method, self.path, body=body, headers=headers)
            resp = conn.getresponse()
            self.send_response(resp.status, resp.reason)
            for key, value in resp.getheaders():
                if key.lower() in HOP_BY_HOP:
                    continue
                self.send_header(key, value)
            self.send_header("Connection", "close")
            self.end_headers()
            if self.command != "HEAD":
                while True:
                    chunk = resp.read(64 * 1024)
                    if not chunk:
                        break
                    self.wfile.write(chunk)
            self.close_connection = True
        except Exception:
            log.exception("proxy %s %s failed", method, norm_path(self.path))
            if not getattr(self, "wfile", None):
                return
            try:
                self.send_error(502, "upstream error")
            except Exception:
                pass
        finally:
            conn.close()

    def __getattr__(self, name):
        if name.startswith("do_"):
            return self.do_ALL
        raise AttributeError(name)


class Server(ThreadingHTTPServer):
    request_queue_size = 512
    daemon_threads = True


def main():
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(message)s",
        stream=sys.stdout,
    )
    httpd = Server((LISTEN_HOST, LISTEN_PORT), Handler)
    log.info("listening on %s:%s -> %s:%s", LISTEN_HOST, LISTEN_PORT, UPSTREAM_HOST, UPSTREAM_PORT)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
