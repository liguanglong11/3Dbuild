import http.server, socketserver
from urllib.parse import urlparse, unquote

# 截图/信标接收服务（回归管线专用）：POST /tmp/<name>
#   名字以 .raw 结尾 → 原样落盘（gl.readPixels 原始字节）
#   其余（dataURL、文本信标）→ 统一加 .b64 后缀
# 注意：脚本放在 workspace（regression/shot_server.py），勿放 /tmp（macOS 会清理 /tmp 导致静默失败）

class H(http.server.BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', '*')
    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()
    def do_POST(self):
        name = unquote(urlparse(self.path).path.strip('/')) or 'shot'
        n = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(n)
        suffix = '' if name.endswith('.raw') else '.b64'
        with open('/tmp/' + name + suffix, 'wb') as f:
            f.write(body)
        self.send_response(200); self._cors(); self.end_headers()
        self.wfile.write(b'ok')
    def log_message(self, *a): pass

socketserver.TCPServer(('localhost', 8938), H).serve_forever()
