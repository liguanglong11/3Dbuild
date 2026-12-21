#!/usr/bin/env python3
"""Generate SVG diagrams: site analysis, plans, elevation/section. All are schematic concept drawings based on the alpha-02 geometry JSON; not surveyed construction docs."""
import json,sys,math
from pathlib import Path
D=Path(sys.argv[1]); OUT=Path(sys.argv[2]); OUT.mkdir(parents=True,exist_ok=True)
G=json.loads((D/'evidence/geometry.json').read_text())
L=G['existing']['overallRect'][2]; Z=G['existing']['overallRect'][3]; XT=G['existing']['upperTerraceRect'][2]; CORE=G['existing']['coreApproxRect']; FZ=G['existing']['zLevelsMAboveLowerTerrace']['mainFloorTop']; CZ=G['existing']['zLevelsMAboveLowerTerrace']['ceiling']; RZ=G['existing']['zLevelsMAboveLowerTerrace']['corniceTop']
INK='#26373b'; MUT='#617579'; PAPER='#fbfaf4'; FONT='-apple-system,BlinkMacSystemFont,Helvetica,Arial,sans-serif'
def esc(s): return s.replace('&','&amp;').replace('<','&lt;').replace('>','&gt;')
def wrap(s,n=38): return [s[i:i+n] for i in range(0,len(s),n)]
def head(w,h,title,kicker,note=''):
 return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><rect width="100%" height="100%" fill="{PAPER}"/><text x="56" y="52" font-family="{FONT}" font-size="12" letter-spacing="2.4" fill="#708387">{esc(kicker)}</text><text x="56" y="92" font-family="{FONT}" font-weight="700" font-size="30" fill="{INK}">{esc(title)}</text><line x1="56" y1="112" x2="{w-56}" y2="112" stroke="#c9d5d0"/>'+(f'<text x="{w-56}" y="70" text-anchor="end" font-family="{FONT}" font-size="13" fill="#60767a">{esc(note)}</text>' if note else '')
def txt(x,y,s,size=13,fill=INK,weight='400',anchor='start'): return f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}">{esc(s)}</text>'
def plan(opt):
 w,h=1600,860; sx=49; x0=128; by=744; sc=lambda x,y:(x0+x*sx, by-y*sx)
 s=head(w,h,f'PLAN — '+({'existing':'Existing condition','A':'Option A · The River Reading Room','B':'Option B · The Community Design Atelier'}[opt]),'EDITH FARNSWORTH HOUSE · ADAPTIVE REUSE STUDY', 'SCHEMATIC · NOT FOR CONSTRUCTION')+'<g>'
 # outer slab
 X0,Y0=sc(0,Z); X1,Y1=sc(L,0); s+=f'<rect x="{X0}" y="{Y0}" width="{X1-X0}" height="{Y1-Y0}" fill="#efe8d7" stroke="{INK}" stroke-width="2.5"/>'
 # upper terrace hatch
 xa,ya=sc(0,Z); xb,yb=sc(XT,0); s+=f'<rect x="{xa}" y="{ya}" width="{xb-xa}" height="{yb-ya}" fill="#d8cbb1" stroke="#7d8a86"/>'
 for k in range(1,9): s+=f'<line x1="{xa+k*(xb-xa)/9:.1f}" y1="{ya}" x2="{xa+k*(xb-xa)/9:.1f}" y2="{yb}" stroke="#b8b09e" stroke-width=".6"/>'
 s+=txt((xa+xb)/2,ya+24,'UPPER TERRACE',11,'#4d5f60','600','middle')
 if opt!='existing':
  for zid,z in G['options'][opt]['zones'].items():
   x,y=sc(z['rect'][0],z['rect'][3]); ww=(z['rect'][2]-z['rect'][0])*sx; hh=(z['rect'][3]-z['rect'][1])*sx
   s+=f'<rect x="{x:.1f}" y="{y:.1f}" width="{ww:.1f}" height="{hh:.1f}" fill="{z["color"]}" stroke="#46595b" stroke-width="1"/>'
   lines=wrap(z['label'],26)
   for i,line in enumerate(lines): s+=txt(x+8,y+21+i*15,line,11,'#26373b','600')
   s+=txt(x+8,y+hh-13,f"{z['areaM2']} m²",11,'#354a4d')
  # furniture
  for f in G['options'][opt]['furniture']:
   if f['shape']=='box':
    x,y=sc(f['rect'][0],f['rect'][3]); ww=(f['rect'][2]-f['rect'][0])*sx; hh=(f['rect'][3]-f['rect'][1])*sx
    s+=f'<rect x="{x:.1f}" y="{y:.1f}" width="{ww:.1f}" height="{hh:.1f}" fill="none" stroke="#4e392d" stroke-width="1.5" stroke-dasharray="4 2"/>'
   else:
    cx,cy=sc(*f['center']); r=f['radius']*sx; s+=f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r:.1f}" fill="none" stroke="#4e392d" stroke-width="1.5" stroke-dasharray="4 2"/>'
 # existing core and columns
 cx,cy=sc(CORE[0],CORE[3]); cw=(CORE[2]-CORE[0])*sx; ch=(CORE[3]-CORE[1])*sx
 s+=f'<rect x="{cx:.1f}" y="{cy:.1f}" width="{cw:.1f}" height="{ch:.1f}" fill="#4f4b43" stroke="#27353a" stroke-width="1.5"/><text x="{cx+cw/2}" y="{cy+ch/2-3}" text-anchor="middle" font-family="{FONT}" font-size="12" fill="#fbfaf4" font-weight="600">EXISTING CORE</text><text x="{cx+cw/2}" y="{cy+ch/2+13}" text-anchor="middle" font-family="{FONT}" font-size="10" fill="#e3d7be">baths · mechanical · kitchen (approx.)</text>'
 for c in G['existing']['columns']:
  xx,yy=sc(c['x'],c['y']); s+=f'<rect x="{xx-4}" y="{yy-4}" width="8" height="8" fill="#3c4b4a"/>'
 # arrow path for A/B
 if opt!='existing':
  for zi,(zid,p) in enumerate(G['options'][opt]['pathsApproxFromEntry'].items()):
   if zid in ('entry','tea') and opt=='B' and False: continue
   if zid not in {'bookshop','tea','workshop','exhibit','archive','project'}: continue
   pts=' '.join(f'{sc(*pt)[0]:.1f},{sc(*pt)[1]:.1f}' for pt in p[::max(1,len(p)//35)])
   s+=f'<polyline points="{pts}" fill="none" stroke="#125c67" stroke-width="1.5" stroke-dasharray="2 5" opacity=".65"/>'
 s+=f'<line x1="{x0}" y1="780" x2="{x0+L*sx}" y2="780" stroke="{INK}"/><line x1="{x0}" y1="773" x2="{x0}" y2="787" stroke="{INK}"/><line x1="{x0+L*sx}" y1="773" x2="{x0+L*sx}" y2="787" stroke="{INK}"/><text x="{x0+L*sx/2}" y="804" text-anchor="middle" font-family="{FONT}" font-size="12" fill="{INK}">23.57 m overall (HABS 77′-4⅜″) — includes west upper terrace</text>'
 s+=f'<line x1="{x0-18}" y1="{by}" x2="{x0-18}" y2="{by-Z*sx}" stroke="{INK}"/><line x1="{x0-25}" y1="{by}" x2="{x0-11}" y2="{by}" stroke="{INK}"/><line x1="{x0-25}" y1="{by-Z*sx}" x2="{x0-11}" y2="{by-Z*sx}" stroke="{INK}"/><text transform="translate({x0-29},{(by+by-Z*sx)/2}) rotate(-90)" text-anchor="middle" font-family="{FONT}" font-size="12" fill="{INK}">8.74 m (28′-8″)</text>'
 # north arrow
 ax,ay=w-118,175; s+=f'<g transform="translate({ax},{ay})"><polygon points="0,-35 10,8 0,0 -10,8" fill="{INK}"/><text x="0" y="28" text-anchor="middle" font-family="{FONT}" font-size="12">N* schematic</text></g>'
 # legend
 lx=1060; ly=760
 s+=txt(56,840,'Zone fill = design hypothesis; dashed marks = furniture (not measured). Red note = professional verification required.',11,'#5d6c6d')
 if opt=='existing': s+=f'<text x="56" y="146" font-family="{FONT}" font-size="13" fill="#5d6c6d">Existing envelope reconstructed from HABS plan: 23.57 × 8.74 m overall; core/terrace/columns simplified. Actual built measurements not field-verified.</text>'
 else: s+=f'<text x="56" y="146" font-family="{FONT}" font-size="13" fill="#5d6c6d">{esc(G["options"][opt]["title"])} — program total {G["options"][opt]["checks"]["zoneSumM2"]} m²; residual circulation {G["options"][opt]["checks"]["circulationResidualM2"]} m²; all zones inside available envelope, no overlaps.</text>'
 return s+'</g></svg>'
for opt in ['existing','A','B']: (OUT/f'plan-{opt}.svg').write_text(plan(opt))
# Site analysis schematic
w,h=1600,940; s=head(w,h,'SITE ANALYSIS — River edge / road edge','EDITH FARNSWORTH HOUSE · ADAPTIVE REUSE STUDY','SCHEMATIC · NOT SURVEY')
# landscape
s+='<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#edf4f2"/><stop offset="1" stop-color="#dbe8e0"/></linearGradient></defs><rect x="56" y="140" width="1488" height="690" rx="18" fill="url(#sky)" stroke="#c1d3cd"/>'
s+='<path d="M56,690 C230,625 420,665 610,690 S1000,735 1180,694 S1420,650 1544,690 L1544,830 L56,830Z" fill="#8ab6c5"/>'
for i in range(20): s+=f'<path d="M{70+i*75},710 q28,-7 56,0" stroke="#c5e0e5" stroke-width="1.5" fill="none" opacity=".7"/>'
s+=txt(830,759,'FOX RIVER (south / 河道示意)',18,'#285b6b','600','middle')
s+='<path d="M56,275 C390,230 800,310 1544,230" stroke="#adb4a8" stroke-width="42" fill="none"/><path d="M56,275 C390,230 800,310 1544,230" stroke="#f4f1e4" stroke-width="27" fill="none"/><path d="M56,275 C390,230 800,310 1544,230" stroke="#b9ac8a" stroke-width="2" fill="dash" fill="none"/>'
s+=txt(1230,247,'FOX RIVER ROAD (north) — HABS site plan naming',13,'#59645f','600')
s+='<path d="M150,160 C190,280 150,470 120,720 L160,720 C200,500 250,310 230,160Z" fill="#c3c8bd"/>'
s+=txt(230,545,'Plano Milbrook Road',12,'#59645f','600')
# trees as circles
import random; random.seed(7)
for i in range(42):
 x=random.uniform(110,1480); y=random.uniform(300,650)
 if (x<400 and y>520) or (x>1280 and y<330): continue
 s+=f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{random.uniform(10,27):.0f}" fill="#829f7e" opacity=".48"/>'
# house on site
s+='<g transform="translate(910,578) rotate(-7)"><rect x="-105" y="-38" width="210" height="76" rx="3" fill="#f0ede1" stroke="#2c4141" stroke-width="2.5"/><rect x="-105" y="-38" width="44" height="76" fill="#c3b89e"/><rect x="-62" y="-25" width="150" height="50" fill="#a8c7d8" opacity=".7" stroke="#3e6669"/><text x="15" y="4" text-anchor="middle" font-family="-apple-system,Arial" font-size="12" fill="#1d3338" font-weight="700">EXISTING PAVILION</text></g>'
s+= '<path d="M950,740 C940,700 920,670 910,618" stroke="#286070" stroke-width="2" fill="none" stroke-dasharray="5 5"/><text x="925" y="706" font-family="-apple-system,Arial" font-size="12" fill="#235765">proposed public approach*</text>'
# callouts
notes=[('01','public road north','Fox River Road edge; no traffic survey'),('02','river edge south','Fox River; flood/erosion data NOT CHECKED'),('03','building siting','HABS site plan: pavilion near river, trees around'),('04','parking / access','NOT VERIFIED — no parking study; no traffic count'),('05','site boundary','no authoritative parcel boundary used; 60-acre is a published description, not surveyed')]
for i,(n,a,b) in enumerate(notes): s+=txt(70,180+i*78,n,20,'#8e653a','700')+txt(106,180+i*78,a,13,INK,'700')+txt(106,199+i*78,b,12,'#58696b')
# scale + north
s+=f'<g transform="translate(70,857)"><line x1="0" y1="0" x2="250" y2="0" stroke="{INK}" stroke-width="2"/><line x1="0" y1="-6" x2="0" y2="6" stroke="{INK}"/><line x1="125" y1="-6" x2="125" y2="6" stroke="{INK}"/><line x1="250" y1="-6" x2="250" y2="6" stroke="{INK}"/><text x="0" y="22" font-family="{FONT}" font-size="11">0</text><text x="125" y="22" text-anchor="middle" font-family="{FONT}" font-size="11">10m nominal*</text><text x="250" y="22" text-anchor="middle" font-family="{FONT}" font-size="11">20m</text></g>'
s+='<g transform="translate(1490,180)"><polygon points="0,-34 10,10 0,2 -10,10" fill="#26373b"/><text x="0" y="30" text-anchor="middle" font-family="-apple-system,Arial" font-size="11">N* (HABS)</text></g>'
s+='<text x="410" y="884" font-family="-apple-system,Arial" font-size="13" fill="#6a5a46">SITE DIAGRAM IS NOT A LEGAL SURVEY. Proximity, road names and river side from HABS site plan; dashed approach is our design hypothesis.</text></svg>'
(OUT/'site-analysis.svg').write_text(s)
# elevation & section
s=head(1600,760,'ELEVATION — long south side','EDITH FARNSWORTH HOUSE · ADAPTIVE REUSE STUDY','SCHEMATIC · HEIGHTS FROM HABS SECTION')
# main elevation spans 128..1470 over 23.57m
sx=49;x0=100;by=640; sc=lambda x,z:(x0+x*sx, by-z*sx)
s+=f'<line x1="80" y1="{by}" x2="1535" y2="{by}" stroke="#93a5a3" stroke-width="1.5"/><line x1="80" y1="{by-FZ*sx}" x2="1535" y2="{by-FZ*sx}" stroke="#6b7b76" stroke-width="1"/>'
x1,y1=sc(0,RZ); x2,y2=sc(L,FZ); s+=f'<rect x="{x1}" y="{y1}" width="{x2-x1}" height="{y2-y1}" fill="#dcebf1" fill-opacity=".35" stroke="#2d494b" stroke-width="1.5"/>'
s+=f'<rect x="{x1}" y="{y1}" width="{x2-x1}" height="8" fill="#f2efe5" stroke="#354949"/><rect x="{x1}" y="{y2-6}" width="{x2-x1}" height="6" fill="#b8a084"/>'
for i in range(12): xx=x0+(4.99+i*1.56)*sx; s+=f'<line x1="{xx}" y1="{y1+8}" x2="{xx}" y2="{y2-6}" stroke="#4b747a" stroke-width=".7" opacity=".55"/>'
for c in G['existing']['columns'][:4]: xx=x0+c['x']*sx; s+=f'<rect x="{xx-3}" y="{y1}" width="6" height="{y2-y1}" fill="#50635f"/>'
# annotations
s+=f'<line x1="70" y1="{by}" x2="70" y2="{by-FZ*sx}" stroke="{INK}"/><text x="64" y="{by-FZ*sx/2}" text-anchor="middle" transform="rotate(-90 64 {by-FZ*sx/2})" font-family="{FONT}" font-size="11">floor EL 0.71m</text>'
s+=f'<text x="100" y="{y1-12}" font-family="{FONT}" font-size="11" fill="{INK}">cornice EL 4.11m (13′-6″) · ceiling EL 3.58m (11′-9″) · floor EL 0.71m (2′-4″) — HABS section annotations</text>'
# proposal overlays small bottom
s+='<text x="56" y="700" font-family="-apple-system,Arial" font-size="12" fill="#5b6d6c">Option A exterior measure (concept): removable timber fins across west porch; Option B: removable amber screens at east bays. No permanent historic fabric change assumed; approvals NOT OBTAINED.</text></svg>'
(OUT/'elevation-south.svg').write_text(s)
# section A/B + existing core
s=head(1600,820,'SECTION — long axis through pavilion','EDITH FARNSWORTH HOUSE · ADAPTIVE REUSE STUDY','SCHEMATIC · NOT FOR CONSTRUCTION')
for panel,opt in enumerate(['A','B']):
 oy=185+panel*300; xx0=95+0; scale=41
 def T(x,z): return (xx0+x*scale, oy+150-z*scale)
 x,z=T(0,0); xL,zT=T(L,RZ); s+=f'<rect x="{x}" y="{zT}" width="{xL-x}" height="9" fill="#eceae0" stroke="#2a4648"/><rect x="{x}" y="{oy+150-FZ*scale}" width="{xL-x}" height="7" fill="#b29b7f"/>'
 for cx in G['existing']['columns'][:4]:
  px,py=T(cx['x'],0); s+=f'<rect x="{px-2}" y="{zT}" width="4" height="{py-zT}" fill="#5f706a"/>'
 # core
 p0,p1=T(CORE[0],CORE[3]); p2,_=T(CORE[2],CORE[1]) ; s+=f'<rect x="{p0}" y="{zT}" width="{p2-p0}" height="{oy+150-FZ*scale-zT}" fill="#534c43" opacity=".82"/>'
 for zid,z in G['options'][opt]['zones'].items():
  if z['rect'][1] < 4: # lower band only (south half) for legibility
   a,b=T(z['rect'][0],0.82); c,d=T(z['rect'][2],0.76); s+=f'<rect x="{a:.1f}" y="{b:.1f}" width="{c-a:.1f}" height="12" fill="{z["color"]}" opacity=".95"/><text x="{a+6:.1f}" y="{d+21:.1f}" font-family="{FONT}" font-size="10">{esc(zid)}</text>'
 s+=txt(95,oy+20,f'Option {opt} — {esc(G["options"][opt]["title"])}',14,INK,'700')
 s+=txt(95,oy+176,'hatched/dark core = existing; coloured strips = proposed program zones in foreground; roof/floor levels are HABS section annotations.',11,'#627473')
s+='</svg>'
(OUT/'section-long.svg').write_text(s)
print('drawings',sorted(p.name for p in OUT.glob('*.svg')))
