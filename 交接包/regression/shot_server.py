import http.server, os, socketserver
from urllib.parse import urlparse, unquote

# 截图/信标接收服务（回归管线专用）：POST <产物目录>/<name>
#   名字以 .raw 结尾 → 原样落盘（gl.readPixels 原始字节）
#   其余（dataURL、文本信标）→ 统一加 .b64 后缀
# 产物目录 = 环境变量 REG_ARTIFACTS，缺省 regression/tmp
#   ——不用共享 /tmp：多会话/多进程并发时会互相 rm 掉对方的产物（实测踩过），
#     基线比对因此静默空转或串数据。
ART = os.environ.get('REG_ARTIFACTS') or os.path.join(
    os.path.dirname(os.path.abspath(__file__)), 'tmp')
os.makedirs(ART, exist_ok=True)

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
        with open(os.path.join(ART, name + suffix), 'wb') as f:
            f.write(body)
        self.send_response(200); self._cors(); self.end_headers()
        self.wfile.write(b'ok')
    def log_message(self, *a): pass

print('shot_server 产物目录:', ART, flush=True)
class _Srv(socketserver.TCPServer):
    allow_reuse_address = True   # 被 kill 后立刻重启会撞 TIME_WAIT，不开复用就得等 60s


_Srv(('localhost', 8938), H).serve_forever()
