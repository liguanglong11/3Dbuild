#!/usr/bin/env python3
# GLB → JSON 模板件转换器（P19 二期第一刀）
# 用法: python3 tools/glb2tpl.py <input.glb> --名称 青瓷梅瓶 --高度 0.5 [--切片 14] [--材质 ceramic] [--模式 rev|box]
# 原理: 解析 GLB（JSON+BIN 块，手工读 accessor，无第三方依赖）→ 世界坐标顶点 →
#       rev 模式（默认，瓶/罐/灯类旋转体）: 按高度分片取每片最大半径 → 堆叠圆台部件，颜色按片内材质主色；
#       box 模式（P23 升级，非旋转体）: 高度分带 × XY 网格聚类——每带内按材质色分组，
#       组内顶点投到 XY 网格（8 邻连通成簇），每簇一个包围盒 → 堆叠出轮廓（石灯笼的
#       基座/柱身/火笼/屋顶、仙鹤的颈/身/腿、边几的圆面/三腿）。网格自适应放大控盒数。
# 输出: 模板 JSON（摆件模板库条目），defSize=目标高度，部件坐标底部中心原点、自然米。
import json, struct, sys, argparse, math

def parse_glb(path):
    d = open(path, 'rb').read()
    magic, ver, _ln = struct.unpack('<4sII', d[:12])
    assert magic == b'glTF', 'not a GLB'
    off, js, binc = 12, None, None
    while off < len(d):
        clen, ctype = struct.unpack('<I4s', d[off:off+8]); off += 8
        chunk = d[off:off+clen]; off += clen
        if ctype == b'JSON': js = json.loads(chunk)
        elif ctype == b'BIN\x00': binc = chunk
    return js, binc

CT = {5120:('b',1),5121:('B',1),5122:('h',2),5123:('H',2),5125:('I',4),5126:('f',4)}
NC = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}

def read_accessor(js, binc, idx):
    a = js['accessors'][idx]
    bv = js['bufferViews'][a['bufferView']]
    fmt, sz = CT[a['componentType']]; n = NC[a['type']]
    base = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = bv.get('byteStride', sz * n)
    out = []
    for i in range(a['count']):
        o = base + i * stride
        out.append(struct.unpack('<' + fmt*n, binc[o:o+sz*n]))
    return out

def tex_rgba(js, binc, mi):
    """材质有 baseColorTexture → 解码 PNG 平均色；否则 baseColorFactor"""
    if mi is not None:
        tex = js['materials'][mi].get('pbrMetallicRoughness', {}).get('baseColorTexture')
        if tex is not None:
            try:
                from io import BytesIO
                from PIL import Image
                img = js['images'][tex['index']]
                bv = js['bufferViews'][img['bufferView']]
                raw = binc[bv.get('byteOffset',0): bv.get('byteOffset',0)+bv['byteLength']]
                im = Image.open(BytesIO(raw)).convert('RGB')
                im.thumbnail((64,64))
                px = list(im.getdata())
                n = len(px)
                return (sum(p[0] for p in px)/n/255, sum(p[1] for p in px)/n/255, sum(p[2] for p in px)/n/255, 1.0)
            except Exception:
                pass
    return mat_rgba(js, mi)

def node_matrix(nd):
    if 'matrix' in nd:
        m = nd['matrix']  # column-major 4x4
        return lambda p: apply(m, p)
    t = nd.get('translation', [0,0,0]); q = nd.get('rotation', [0,0,0,1]); s = nd.get('scale', [1,1,1])
    x,y,z,w = q
    R = [[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]
    def f(p):
        px,py,pz = p[0]*s[0], p[1]*s[1], p[2]*s[2]
        rx = R[0][0]*px+R[0][1]*py+R[0][2]*pz+t[0]
        ry = R[1][0]*px+R[1][1]*py+R[1][2]*pz+t[1]
        rz = R[2][0]*px+R[2][1]*py+R[2][2]*pz+t[2]
        return (rx,ry,rz)
    return f

def apply(m, p):
    x,y,z = p
    return (m[0]*x+m[4]*y+m[8]*z+m[12], m[1]*x+m[5]*y+m[9]*z+m[13], m[2]*x+m[6]*y+m[10]*z+m[14])

def gather_vertices(js, binc):
    """→ [(x,y,z,rgba)] 世界坐标顶点（按图元材质着色）"""
    out = []
    def walk(ni, parent):
        nd = js['nodes'][ni]
        f = node_matrix(nd)
        if parent: f = compose(parent, f)
        if 'mesh' in nd:
            for prim in js['meshes'][nd['mesh']]['primitives']:
                rgba = tex_rgba(js, binc, prim.get('material'))
                pos = read_accessor(js, binc, prim['attributes']['POSITION'])
                out.extend([(*f(p), rgba) for p in pos])
        for c in nd.get('children', []): walk(c, f)
    def compose(outer, inner):
        return lambda p: outer(inner(p))
    for s in js['scenes'][js.get('scene',0)]['nodes']: walk(s, None)
    return out

def rgba_hex(c):
    return '#%02x%02x%02x' % tuple(max(0,min(255,round(v*255))) for v in c[:3])

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('glb'); ap.add_argument('--名称', required=True)
    ap.add_argument('--高度', type=float, default=0.5, help='目标高度 m（defSize）')
    ap.add_argument('--切片', type=int, default=14)
    ap.add_argument('--材质', default='ceramic', help='PM 材质族键（ceramic/wood/white...）')
    ap.add_argument('--模式', choices=['rev','box'], default='rev')
    ap.add_argument('--适用', default='房间')
    a = ap.parse_args()
    js, binc = parse_glb(a.glb)
    verts = gather_vertices(js, binc)
    ys = [v[1] for v in verts]
    y0, y1 = min(ys), max(ys)
    h0 = y1 - y0
    s = a.高度 / h0
    cx = (min(v[0] for v in verts)+max(v[0] for v in verts))/2
    cz = (min(v[2] for v in verts)+max(v[2] for v in verts))/2
    pts = [((v[0]-cx)*s, (v[1]-y0)*s, (v[2]-cz)*s, v[3]) for v in verts]
    parts = []
    if a.模式 == 'rev':
        N = a.切片; H = a.高度
        for i in range(N):
            lo, hi = H*i/N, H*(i+1)/N
            sl = [p for p in pts if lo-1e-9 <= p[1] < hi+1e-9 or (i == N-1 and p[1] == hi)]
            if not sl: continue
            r = max(math.hypot(p[0], p[2]) for p in sl)
            if r < H*0.004: continue  # 实心细颈防薄片
            col = [0,0,0]; tw = 0
            for p in sl:
                wgt = 1
                for k in range(3): col[k] += p[3][k]*wgt
                tw += wgt
            c = tuple(c/tw for c in col)
            parts.append({'形':'cyl','r1':round(r,4),'r2':round(r,4),'h':round(H/N+0.002,4),
                          'x':0,'y':round((lo+hi)/2,4),'z':0,'材质':a.材质,'颜色':rgba_hex(c)})
    else:
        # ---- P23 box-v2：高度分带 × XY 网格聚类 ----
        N = a.切片; H = a.高度
        CAP = 48
        def cluster_boxes(g):
            boxes = []
            for i in range(N):
                lo, hi = H*i/N, H*(i+1)/N
                sl = [p for p in pts if lo-1e-9 <= p[1] < hi+1e-9 or (i == N-1 and p[1] == hi)]
                if not sl: continue
                bym = {}
                for p in sl:
                    bym.setdefault(rgba_hex(p[3]), []).append(p)
                for c, grp in bym.items():
                    mnx = min(p[0] for p in grp); mnz = min(p[2] for p in grp)
                    occ = {}
                    for p in grp:
                        occ.setdefault((int((p[0]-mnx)//g), int((p[2]-mnz)//g)), []).append(p)
                    seen = set()
                    for k in occ:
                        if k in seen: continue
                        stack, comp, seen = [k], [], set([k])
                        while stack:
                            cur = stack.pop(); comp.append(cur)
                            for dx in (-1,0,1):
                                for dz in (-1,0,1):
                                    nk = (cur[0]+dx, cur[1]+dz)
                                    if nk in occ and nk not in seen:
                                        seen.add(nk); stack.append(nk)
                        ps = [p for cell in comp for p in occ[cell]]
                        xs=[p[0] for p in ps]; ys2=[p[1] for p in ps]; zs=[p[2] for p in ps]
                        col=[0,0,0]
                        for p in ps:
                            for t in range(3): col[t]+=p[3][t]
                        n=len(ps)
                        c = rgba_hex(tuple(v/n for v in col))
                        w = max(xs)-min(xs); d = max(zs)-min(zs); hh = max(ys2)-min(ys2)+0.002
                        # ---- P26 box-v3：近圆柱簇改圆台拟合（细杆/圆面不再是方条）----
                        cellxs = [cc[0] for cc in comp]; cellzs = [cc[1] for cc in comp]
                        cw = max(cellxs)-min(cellxs)+1; cd = max(cellzs)-min(cellzs)+1
                        fill = len(comp)/(cw*cd)
                        ratio = min(w, d)/max(w, d) if max(w, d) > 1e-6 else 0
                        if ratio >= 0.72 and fill >= 0.5 and w >= 0.012:
                            cx2 = sum(xs)/n; cz2 = sum(zs)/n
                            ymed = sorted(ys2)[n//2]
                            lo = [p for p in ps if p[1] <= ymed]; hi = [p for p in ps if p[1] > ymed]
                            r1 = max(math.hypot(p[0]-cx2, p[2]-cz2) for p in lo) or 0.004
                            r2 = max(math.hypot(p[0]-cx2, p[2]-cz2) for p in hi) or 0.004
                            boxes.append({'形':'cyl','r1':round(max(r1,0.004),4),'r2':round(max(r2,0.004),4),
                                          'h':round(hh,4),'x':round(cx2,4),'y':round((max(ys2)+min(ys2))/2,4),'z':round(cz2,4),
                                          '材质':a.材质,'颜色':c})
                        else:
                            boxes.append({'形':'box','w':round(w,4),'h':round(hh,4),'d':round(d,4),
                                          'x':round((max(xs)+min(xs))/2,4),'y':round((max(ys2)+min(ys2))/2,4),'z':round((max(zs)+min(zs))/2,4),
                                          '材质':a.材质,'颜色':c})
            return boxes
        maxdim = max(max(p[0] for p in pts)-min(p[0] for p in pts), max(p[2] for p in pts)-min(p[2] for p in pts))
        g = max(0.06, maxdim/8)
        for _ in range(4):
            parts = cluster_boxes(g)
            if len(parts) <= CAP: break
            g *= 1.5
        # 去重（部分 Tripo GLB 含重叠副本网格）+ 去退化薄片
        uniq, seen = [], set()
        for b in parts:
            if b['形'] == 'box' and (b['w'] < 0.005 or b['d'] < 0.005 or b['h'] < 0.004): continue
            if b['形'] == 'cyl' and (b['r1'] < 0.003 or b['r2'] < 0.003 or b['h'] < 0.004): continue
            k = (b['形'],b['x'],b['y'],b['z'],b.get('w'),b.get('d'),b['h'],b.get('r1'),b.get('r2'),b['颜色'])
            if k in seen: continue
            seen.add(k); uniq.append(b)
        parts = uniq
    tpl = {'名称':a.名称,'适用':a.适用,'defSize':a.高度,
           '来源':{'通道':'AI生成→模板转换','源GLB':a.glb,'转换器':'tools/glb2tpl.py','切片':a.切片,'模式':a.模式 + ('-v3' if a.模式=='box' else '')},
           '部件':parts}
    print(json.dumps(tpl, ensure_ascii=False, indent=1))

if __name__ == '__main__':
    main()
