#!/usr/bin/env python3
"""发布目录的静态服务（带 gzip）：单文件产物 6~10MB，隧道/公网上裸传太慢。

用法：python3 tools/serve_public.py <目录> [端口]
行为：请求 x.html 时，若客户端支持 gzip 且存在 x.html.gz，则直接回预压缩内容
      （Content-Encoding: gzip），体积约 1/6；否则回原文。
      预压缩文件在发布时生成（publish.sh / publish_project.sh）。
"""
import os, sys, gzip, http.server, socketserver

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '.')
PORT = int(sys.argv[2] if len(sys.argv) > 2 else 8100)


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def do_GET(self):
        accept = self.headers.get('Accept-Encoding', '')
        path = self.translate_path(self.path)
        if 'gzip' in accept and os.path.isfile(path + '.gz') and not self.path.endswith('.gz'):
            data = open(path + '.gz', 'rb').read()
            self.send_response(200)
            self.send_header('Content-Type', self.guess_type(path))
            self.send_header('Content-Encoding', 'gzip')
            self.send_header('Content-Length', str(len(data)))
            self.send_header('Cache-Control', 'public, max-age=300')
            self.end_headers()
            if self.command != 'HEAD':
                self.wfile.write(data)
            return
        return super().do_GET()

    def log_message(self, fmt, *args):
        pass


def main():
    # 发布时若忘了预压缩，这里补一遍
    for f in os.listdir(ROOT):
        p = os.path.join(ROOT, f)
        if f.endswith('.html') and os.path.isfile(p) and not os.path.exists(p + '.gz'):
            with open(p, 'rb') as src, gzip.open(p + '.gz', 'wb', compresslevel=9) as dst:
                dst.write(src.read())
    with socketserver.ThreadingTCPServer(('127.0.0.1', PORT), Handler) as srv:
        srv.allow_reuse_address = True
        print(f'serving {ROOT} on 127.0.0.1:{PORT} (gzip)', flush=True)
        srv.serve_forever()


if __name__ == '__main__':
    main()
