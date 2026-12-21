#!/usr/bin/env python3
"""Alpha05 drawing set generator (SVG). Sheets A-00..A-12. Concept status only."""
import json,sys,math
from pathlib import Path
D=json.loads(Path(sys.argv[1]).read_text()); OUT=Path(sys.argv[2]); OUT.mkdir(parents=True,exist_ok=True)
Z=D["zones"]; S=D["shell"]; L,DD=S["L"],S["D"]; H=S["H"]
SC=38.0; OX=150; OY=640   # px per metre, origin offset (plan drawn with y up)
INK="#22383b"; MUT="#5d7472"; PAPER="#fbfaf4"; ACC="#b5552d"; BOHC="#8a6d4f"; GUEST="#e9e2cf"
F="-apple-system,BlinkMacSystemFont,Helvetica,Arial,sans-serif"
def px(x,y): return (OX+x*SC, OY-y*SC)
def esc(s): return str(s).replace("&","&amp;").replace("<","&lt;")
def t(x,y,s,size=11,fill=INK,anchor="start",weight="400"): return f'<text x="{x:.1f}" y="{y:.1f}" font-family="{F}" font-size="{size}" fill="{fill}" text-anchor="{anchor}" font-weight="{weight}">{esc(s)}</text>'
def rect(x0,y0,x1,y1,fill="none",stroke=INK,sw=1,dash=None,op=1):
    X0,Y1=px(x0,y0); X1,Y0=px(x1,y1); a=f' stroke-dasharray="{dash}"' if dash else ""
    return f'<rect x="{X0:.1f}" y="{Y0:.1f}" width="{X1-X0:.1f}" height="{Y1-Y0:.1f}" fill="{fill}" fill-opacity="{op}" stroke="{stroke}" stroke-width="{sw}"{a}/>'
def line(x0,y0,x1,y1,stroke=INK,sw=1,dash=None):
    a=px(x0,y0); b=px(x1,y1); d=f' stroke-dasharray="{dash}"' if dash else ""
    return f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="{stroke}" stroke-width="{sw}"{d}/>'
def sheet(no,title,body,note="",scale="1:100"):
    w,h=1600,1130
    s=f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><rect width="100%" height="100%" fill="{PAPER}"/>'
    s+=f'<rect x="40" y="40" width="{w-80}" height="{h-80}" fill="none" stroke="{INK}" stroke-width="1.5"/>'
    s+=t(60,78,f"EMBER & TIDE — fine-dining restaurant and bar (SYNTHETIC STUDY PROJECT)",12,MUT)
    s+=t(60,112,f"{no}  {title}",24,INK,"start","600")
    s+=body
    s+=f'<rect x="40" y="{h-150}" width="{w-80}" height="110" fill="#f1eee2" stroke="{INK}" stroke-width="1"/>'
    s+=t(60,h-122,"STATUS: CONCEPT DESIGN — NOT FOR CONSTRUCTION — NO CODE OR LICENSED REVIEW",11,ACC,"start","700")
    s+=t(60,h-98,note or "All dimensions in metres. Areas in m2. Synthetic study project; every condition is a test assumption.",10,MUT)
    s+=t(60,h-76,"MAIBuild Professional Design Capability Alpha 05 · 2026-12-21 · rev A · drawn by DeepSeek Harness (self-generated, not checked by a licensed professional)",10,MUT)
    s+=t(w-60,h-122,f"SCALE {scale}",11,INK,"end","600")
    s+=t(w-60,h-98,f"SHEET {no}",11,INK,"end","600")
    s+=t(w-60,h-76,"A3 landscape · units: metres",10,MUT,"end")
    return s+"</svg>"
def dim(x0,y0,x1,y1,label,off=0):
    a=px(x0,y0); b=px(x1,y1); mx=(a[0]+b[0])/2; my=(a[1]+b[1])/2
    s=f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="{MUT}" stroke-width="0.8"/>'
    s+=f'<line x1="{a[0]:.1f}" y1="{a[1]-6:.1f}" x2="{a[0]:.1f}" y2="{a[1]+6:.1f}" stroke="{MUT}" stroke-width="0.8"/>'
    s+=f'<line x1="{b[0]:.1f}" y1="{b[1]-6:.1f}" x2="{b[0]:.1f}" y2="{b[1]+6:.1f}" stroke="{MUT}" stroke-width="0.8"/>'
    if abs(a[1]-b[1])<1: s+=t(mx,my-8,label,10,MUT,"middle")
    else: s+=f'<text x="{mx-8:.1f}" y="{my:.1f}" font-family="{F}" font-size="10" fill="{MUT}" text-anchor="middle" transform="rotate(-90 {mx-8:.1f} {my:.1f})">{esc(label)}</text>'
    return s
def walls():
    s=""; n=len(Z)
    keys=list(Z)
    for i,a in enumerate(keys):
        for b in keys[i+1:]:
            ra,rb=Z[a]["rect"],Z[b]["rect"]
            ex0=max(ra[0],rb[0]); ex1=min(ra[2],rb[2]); ey0=max(ra[1],rb[1]); ey1=min(ra[3],rb[3])
            if abs(ra[2]-rb[0])<1e-6 or abs(ra[0]-rb[2])<1e-6:
                x=ra[2] if abs(ra[2]-rb[0])<1e-6 else ra[0]
                if ey1-ey0>1e-6:
                    segs=[(ey0,ey1)]
                    for o in D["openings"]:
                        if set(o["connects"])=={a,b}:
                            ox0,oy0,ox1,oy1=o["segment"]
                            if abs(ox0-ox1)<1e-6 and abs(ox0-x)<1e-6:
                                lo,hi=sorted([oy0,oy1]); segs=[(s0,min(s1,lo)) for s0,s1 in segs if s0<lo]+[(max(s0,hi),s1) for s0,s1 in segs if s1>hi]
                    for s0,s1 in segs:
                        if s1-s0>0.05: s+=line(x,s0,x,s1,INK,3.2)
            elif abs(ra[3]-rb[1])<1e-6 or abs(ra[1]-rb[3])<1e-6:
                y=ra[3] if abs(ra[3]-rb[1])<1e-6 else ra[1]
                if ex1-ex0>1e-6:
                    segs=[(ex0,ex1)]
                    for o in D["openings"]:
                        if set(o["connects"])=={a,b}:
                            ox0,oy0,ox1,oy1=o["segment"]
                            if abs(oy0-oy1)<1e-6 and abs(oy0-y)<1e-6:
                                lo,hi=sorted([ox0,ox1]); segs=[(s0,min(s1,lo)) for s0,s1 in segs if s0<lo]+[(max(s0,hi),s1) for s0,s1 in segs if s1>hi]
                    for s0,s1 in segs:
                        if s1-s0>0.05: s+=line(s0,y,s1,y,INK,3.2)
    return s
def openings_draw():
    s=""
    for o in D["openings"]:
        x0,y0,x1,y1=o["segment"]
        if o["type"]=="door":
            s+=line(x0,y0,x1,y1,ACC,2.0,dash="6 4")
        elif o["type"]=="opening":
            s+=line(x0,y0,x1,y1,"#2f6f72",2.0,dash="10 4")
        elif o["type"]=="entrance":
            s+=line(x0,y0,x1,y1,ACC,4.0)
        a=px((x0+x1)/2,(y0+y1)/2)
        s+=t(a[0],a[1]-6,f'{o["id"]} {o["clearM"]}m',8,ACC,"middle")
    return s
def zone_fills(kind_filter=None,color=GUEST):
    s=""
    for k,z in Z.items():
        if kind_filter and z["kind"] not in kind_filter: continue
        fill = BOHC if z["kind"]=="boh" else (GUEST if z["kind"]=="guest" else "#f3f1ea")
        s+=rect(*z["rect"],fill=fill,stroke="none",op=0.55)
    return s
def zone_labels(areas=True):
    s=""
    for k,z in Z.items():
        r=z["rect"]; cx=(r[0]+r[2])/2; cy=(r[1]+r[3])/2; a=px(cx,cy)
        name=z["name"]; w=len(name)
        words=name.split(" "); lines=[]; cur=""
        for wd in words:
            if len(cur+" "+wd)<=22: cur=(cur+" "+wd).strip()
            else: lines.append(cur); cur=wd
        lines.append(cur); lines=lines[:3]
        for li,ln in enumerate(lines): s+=t(a[0],a[1]-2+li*11-(len(lines)-1)*5,ln,9,INK,"middle","600")
        if areas:
            ar=(r[2]-r[0])*(r[3]-r[1]); s+=t(a[0],a[1]+11+(len(lines)-1)*5,f"{ar:.1f} m2",9,MUT,"middle")
    return s
def shell_draw():
    s=rect(0,0,L,DD,fill="none",stroke=INK,sw=4)
    for cx,cy in S["columns"]:
        s+=rect(cx-0.25,cy-0.25,cx+0.25,cy+0.25,fill="#3d4f4c",stroke="none")
    s+=rect(*S["shaft"],fill="#7c8b88",stroke=INK,sw=1)
    s+=line(L,0,L,DD,"#3f7f86",3)
    for i in range(7):
        y=0+i*2.5; s+=line(L,y,L,y+0.1,"#3f7f86",3)
    return s
def furniture_draw():
    s=""
    for zone,cfg in D["seating"].items():
        for (x,y,seats,kind) in cfg["tables"]:
            if kind=="square": s+=rect(x-0.45,y-0.45,x+0.45,y+0.45,fill="#d7b98c",stroke="#6b4f2f",sw=1)
            elif kind=="two": s+=rect(x-0.45,y-0.3,x+0.45,y+0.3,fill="#d7b98c",stroke="#6b4f2f",sw=1)
            elif kind=="long": s+=rect(x-2.1,y-0.55,x+2.1,y+0.55,fill="#d7b98c",stroke="#6b4f2f",sw=1)
            elif kind=="stool":
                a=px(x,y); s+=f'<circle cx="{a[0]:.1f}" cy="{a[1]:.1f}" r="{0.2*SC:.1f}" fill="#c9a26a" stroke="#6b4f2f"/>'
    # counters
    s+=rect(0.6,9.95,9.2,10.55,fill="#b98f63",stroke="#5d4226",sw=1)   # back bar
    s+=rect(0.6,10.55,9.2,11.15,fill="#8e7359",stroke="#5d4226",sw=1)  # counter
    s+=rect(5.0,6.6,16.8,7.5,fill="#9c8f84",stroke="#4a4038",sw=1)     # pass counter
    s+=rect(5.0,7.5,16.8,8.5,fill="#b3a79b",stroke="#4a4038",sw=1)     # plating
    s+=rect(5.9,4.9,14.2,5.25,fill="#b98f63",stroke="#5d4226",sw=1)    # hot line
    return s
def north():
    return f'<g transform="translate(1470,170)"><polygon points="0,-30 9,8 0,2 -9,8" fill="{INK}"/>'+t(0,26,"N",11,INK,"middle")+"</g>"
def plan_base(kind_filter=None):
    s=zone_fills(kind_filter)+shell_draw()+walls()+openings_draw()
    return s
# ---------- sheets ----------
sheets={}
sheets["A-00"]=sheet("A-00","Sheet index and drawing register",
  t(60,170,"SHEET INDEX",14,INK,"start","600")+
  "".join(t(60,200+i*26,f"{k}   {v}",12,INK) for i,(k,v) in enumerate([
   ("A-00","Sheet index and drawing register"),("A-01","Existing shell and site constraints"),("A-02","General arrangement plan"),
   ("A-03","Furniture and equipment layout"),("A-04","Reflected ceiling plan"),("A-05","Lighting layout and circuits"),
   ("A-06","Floor finishes"),("A-07","Internal elevations"),("A-08","Sections"),("A-09","Material schedule"),
   ("A-10","Furniture, fixtures and equipment schedule"),("A-11","Key junction details"),("A-12","Revision record and design assumptions")]))+
  t(60,560,"DESIGN STATUS",14,INK,"start","600")+
  t(60,590,"Concept design for a synthetic study project. Not a real client, not a measured site, not for construction.",12,MUT)+
  t(60,616,"No licensed structural, fire, accessibility, acoustic, MEP or cost review has been carried out.",12,ACC)+
  t(60,660,"DRAWING CONVENTIONS",14,INK,"start","600")+
  t(60,690,"Dimensions in metres, areas in m2, levels in metres above finished floor. All partitions are lightweight and removable.",12,MUT)+
  t(60,716,"Walls: solid line. Doors: orange dashed. Service openings: teal dashed. Entrances: orange heavy line.",12,MUT)+
  t(60,742,"Columns 0.5x0.5 m are existing and are not moved. East glazing is existing and stays visually open.",12,MUT),
  "This set is generated from evidence/design.json and verified by evidence/verification.json.")
sheets["A-01"]=sheet("A-01","Existing shell and site constraints",
  shell_draw()+t(60,170,"EXISTING SHELL",14,INK,"start","600")+
  "".join(t(60,200+i*24,f"{k}: {v}",11,INK) for i,(k,v) in enumerate([
   ("Interior clear","28.00 x 15.00 m, 4.20 m clear height"),
   ("Structure","RC frame, 6 interior columns 0.5x0.5 at x=7/14/21, y=5/10"),
   ("E1","Main guest entrance, north wall x=6.0-8.0, clear 2.0 m"),
   ("E2","Service entrance, south wall x=24.0-25.2, clear 1.2 m"),
   ("East facade","Existing glazing 15.0 x 4.2 m, mullions at 2.5 m"),
   ("Shaft","1.5 x 1.5 m vertical shaft in the south-west corner"),
   ("Unknown","measured dimensions, slab loading, MEP capacity, fire compartmentation, sprinklers, acoustics, budget")]))+
  north()+dim(0,-0.6,L,-0.6,"28.00")+dim(-0.6,0,-0.6,DD,"15.00"),
  "All shell data is a synthetic test assumption taken from the brief; nothing here is measured.")
sheets["A-02"]=sheet("A-02","General arrangement plan",plan_base()+zone_labels()+north()+
  dim(0,-0.6,L,-0.6,"28.00")+dim(-0.6,0,-0.6,DD,"15.00")+
  "".join(dim(r[0],r[3]+0.35,r[2],r[3]+0.35,f"{r[2]-r[0]:.2f}") for r in [Z[k]["rect"] for k in ("bar","entry_host","main_dining_b")]) ,
  "Zones are design proposals; areas are net of partitions. Program deviations are listed on A-12.")
sheets["A-03"]=sheet("A-03","Furniture and equipment layout",plan_base()+furniture_draw()+zone_labels(areas=False)+north(),
  "Furniture is shown to scale. Clearances are checked in evidence/verification.json (V-10, V-11).")
# RCP
def rcp():
    s=zone_fills()+shell_draw()
    for zone,cfg in D["seating"].items():
        for (x,y,seats,kind) in cfg["tables"]:
            a=px(x,y); s+=f'<circle cx="{a[0]:.1f}" cy="{a[1]:.1f}" r="7" fill="none" stroke="{ACC}" stroke-width="1.5"/>'+t(a[0]+10,a[1]+4,"P",8,ACC)
    for x in [6.5,8.5,10.5,12.5,14.5,16.0]:
        s+=rect(x-0.6,6.9,x+0.6,7.1,fill=ACC,stroke="none")
    for x in [6.5,9.0,11.5,14.0]:
        s+=rect(x-0.6,2.6,x+0.6,2.8,fill=ACC,stroke="none")
    for x in [6.0,9.0,12.0,15.0]:
        s+=rect(x-0.2,5.8,x+0.2,6.0,fill=ACC,stroke="none")
    for x in [1.0,2.5,4.0]:
        s+=f'<circle cx="{px(x,7.5)[0]:.1f}" cy="{px(x,7.5)[1]:.1f}" r="6" fill="none" stroke="{ACC}" stroke-width="1.5"/>'
    s+=rect(0.6,9.95,9.2,10.55,fill="none",stroke=ACC,sw=1,dash="4 3")
    return s
sheets["A-04"]=sheet("A-04","Reflected ceiling plan",rcp()+zone_labels(areas=False)+north()+
  t(60,170,"CEILING STRATEGY",13,INK,"start","600")+
  t(60,196,"Guest areas: acoustic plasterboard at 3.20 m with a 40 mm mineral wool backing (assumed).",11,MUT)+
  t(60,218,"Back of house: exposed services painted, no suspended ceiling.",11,MUT)+
  t(60,240,"P = pendant over a table. Linear fittings in kitchen, pass and corridor. Downlights in the restrooms.",11,MUT),
  "Ceiling heights and acoustic performance are assumptions; no acoustic model has been run.")
def lighting():
    s=rcp()
    for zone,cfg in D["seating"].items():
        for i,(x,y,seats,kind) in enumerate(cfg["tables"]):
            a=px(x,y); s+=t(a[0]+10,a[1]+14,f"L-{zone[:2]}{i+1}",7,MUT)
    return s
sheets["A-05"]=sheet("A-05","Lighting layout and circuits",lighting()+zone_labels(areas=False)+north()+
  t(60,170,"LIGHTING SCHEDULE",13,INK,"start","600")+
  "".join(t(60,196+i*20,f"{l['zone']:<16} {l['fixture']:<32} target {l['targetLux']} lux",10,INK) for i,l in enumerate(D["lighting"][:9]))+
  t(60,400,"All sources 2700K CRI 90 in guest areas, 4000K in the kitchen. Dimming protocol and driver positions are not designed.",10,ACC),
  "Lux targets are design intent, not a calculated result; no photometric calculation has been performed.")
def finishes():
    s=zone_fills()+shell_draw()+walls()
    pal={"guest":"#e6dfcc","boh":"#cfd6d2","circulation":"#efece2","obstacle":"#8f9a97","assumption":"#dcd6c8"}
    for k,z in Z.items():
        r=z["rect"]; f=pal.get(z["kind"],"#eee")
        s+=rect(r[0]+0.05,r[1]+0.05,r[2]-0.05,r[3]-0.05,fill=f,stroke="none",op=0.9)
        a=px((r[0]+r[2])/2,(r[1]+r[3])/2); s+=t(a[0],a[1]+3,z["name"][:22],9,INK,"middle")
    return s
sheets["A-06"]=sheet("A-06","Floor finishes",finishes()+north()+
  t(60,170,"FINISH KEY",13,INK,"start","600")+
  "".join(t(60,196+i*20,f"{m['element']:<18} {m['material']:<42} {m['risk'][:46]}",10,INK) for i,m in enumerate(D["materials"][:7])),
  "Slip ratings, fire ratings and acoustic performance are assumptions to be confirmed by the supplier and the authority.")
# elevations
def elev_bar():
    s=f'<rect x="150" y="250" width="1100" height="420" fill="{PAPER}" stroke="{INK}"/>'
    s+=f'<line x1="150" y1="640" x2="1250" y2="640" stroke="{INK}" stroke-width="2"/>'
    s+=f'<rect x="200" y="430" width="900" height="110" fill="#8e7359" stroke="#5d4226"/>'   # counter front
    s+=f'<rect x="200" y="415" width="900" height="16" fill="#d9d4c7" stroke="#5d4226"/>'    # top
    s+=f'<rect x="200" y="300" width="900" height="115" fill="#b98f63" stroke="#5d4226" opacity="0.55"/>'
    for i in range(40): s+=f'<line x1="{215+i*22}" y1="430" x2="{215+i*22}" y2="540" stroke="#4a3626" stroke-width="1"/>'
    for i in range(6):
        x=260+i*150; s+=f'<line x1="{x}" y1="250" x2="{x}" y2="300" stroke="{INK}"/><circle cx="{x}" cy="310" r="14" fill="#efe7d6" stroke="{INK}"/>'
    for i in range(12):
        x=230+i*75; s+=f'<rect x="{x-12}" y="600" width="24" height="40" fill="#c9a26a" stroke="#6b4f2f"/><rect x="{x-3}" y="560" width="6" height="40" fill="#6b4f2f"/>'
    s+=t(150,690,"BAR ELEVATION looking north from the dining side — counter 1.05 m, back bar to 2.20 m, pendant at 1.95 m above counter",11,INK)
    s+=dim(0,0,0,0,"") if False else ""
    return s
sheets["A-07"]=sheet("A-07","Internal elevations",elev_bar()+
  f'<rect x="150" y="720" width="1100" height="300" fill="{PAPER}" stroke="{INK}"/>'+
  f'<line x1="150" y1="990" x2="1250" y2="990" stroke="{INK}" stroke-width="2"/>'+
  "".join(f'<rect x="{200+i*140}" y="900" width="90" height="90" fill="#d7b98c" stroke="#6b4f2f"/><rect x="{190+i*140}" y="880" width="110" height="20" fill="#c9a26a" stroke="#6b4f2f"/>' for i in range(7))+
  "".join(f'<line x1="{245+i*140}" y1="720" x2="{245+i*140}" y2="790" stroke="{INK}"/><circle cx="{245+i*140}" cy="800" r="13" fill="#efe7d6" stroke="{INK}"/>' for i in range(7))+
  f'<line x1="150" y1="760" x2="1250" y2="760" stroke="{MUT}" stroke-dasharray="6 4"/>'+t(150,740,"DINING ELEVATION looking north — ceiling 3.20 m, pendant 1.60 m above table",10,MUT)+
  t(150,1030,"Glazing mullions at 2.5 m are existing and are not shown on this elevation.",10,MUT),
  "Elevations are diagrammatic; no joinery or ironmongery is specified.")
def sections():
    s=f'<rect x="150" y="230" width="1100" height="380" fill="{PAPER}" stroke="{INK}"/>'
    s+=f'<line x1="150" y1="560" x2="1250" y2="560" stroke="{INK}" stroke-width="2"/>'+t(150,220,"LONG SECTION A-A looking north (cut at y=12.0)",12,INK,"start","600")
    s+=f'<line x1="150" y1="280" x2="1250" y2="280" stroke="{INK}" stroke-width="2"/>'+t(1260,300,"3.20 m ceiling",10,MUT,"end")
    for i in range(7):
        x=220+i*150; s+=f'<rect x="{x-45}" y="500" width="90" height="60" fill="#d7b98c" stroke="#6b4f2f"/><line x1="{x}" y1="280" x2="{x}" y2="380" stroke="{INK}"/><circle cx="{x}" cy="390" r="12" fill="#efe7d6" stroke="{INK}"/>'
    s+=f'<rect x="1240" y="280" width="10" height="280" fill="#9cc7cf" stroke="#3f7f86"/>'+t(1150,320,"existing east glazing",10,MUT,"end")
    s+=f'<rect x="150" y="650" width="1100" height="330" fill="{PAPER}" stroke="{INK}"/>'+t(150,640,"CROSS SECTION B-B looking east (cut at x=12.0)",12,INK,"start","600")
    s+=f'<line x1="150" y1="930" x2="1250" y2="930" stroke="{INK}" stroke-width="2"/>'+f'<line x1="150" y1="700" x2="1250" y2="700" stroke="{INK}" stroke-width="2"/>'
    s+=t(160,690,"back kitchen",10,MUT)+t(430,690,"service corridor",10,MUT)+t(640,690,"pass",10,MUT)+t(800,690,"service aisle",10,MUT)+t(1000,690,"dining",10,MUT)
    for x in [220,300,380]: s+=f'<rect x="{x-30}" y="880" width="60" height="50" fill="#b98f63" stroke="#5d4226"/>'
    s+=f'<rect x="620" y="850" width="120" height="80" fill="#9c8f84" stroke="#4a4038"/>'
    s+=f'<rect x="980" y="870" width="90" height="60" fill="#d7b98c" stroke="#6b4f2f"/>'
    for x in [490,720,880]: s+=f'<line x1="{x}" y1="700" x2="{x}" y2="930" stroke="{INK}" stroke-width="3"/>'
    s+=t(150,1010,"Partition heights are indicative. Structure, services and fire stopping are not designed.",10,ACC)
    return s
sheets["A-08"]=sheet("A-08","Sections",sections(),"Section levels are indicative; no structural or services design is included.")
def table_sheet(no,title,head,rows,note):
    body=f'<rect x="60" y="160" width="{1600-120}" height="34" fill="#e9e4d4" stroke="{INK}"/>'
    xs=[60,420,760,1100]
    body+="".join(t(xs[i]+8,182,h,11,INK,"start","600") for i,h in enumerate(head))
    for r,row in enumerate(rows):
        y=214+r*26
        body+=f'<line x1="60" y1="{y-18}" x2="1540" y2="{y-18}" stroke="#d8d4c6"/>'
        for i,c in enumerate(row[:4]): body+=t(xs[i]+8,y,str(c)[:52],10,INK)
    return sheet(no,title,body,note)
sheets["A-09"]=table_sheet("A-09","Material schedule",["Element","Material","Rationale","Risk / to confirm"],
  [(m["element"],m["material"],m["rationale"][:48],m["risk"][:48]) for m in D["materials"]],
  "No material has been sampled, tested or priced. Fire and slip ratings are assumptions.")
sheets["A-10"]=table_sheet("A-10","Furniture, fixtures and equipment schedule",["Item","Zone","Size (m)","Qty"],
  [(f["item"],f["zone"],f["sizeM"],f["quantity"]) for f in D["ffe"]],
  "Quantities are design intent. No supplier, cost or lead time has been established.")
def details():
    s=f'<rect x="120" y="200" width="620" height="560" fill="{PAPER}" stroke="{INK}"/>'+t(140,190,"DETAIL D1 — bar counter junction (1:10)",12,INK,"start","600")
    s+=f'<rect x="200" y="380" width="380" height="40" fill="#d9d4c7" stroke="#5d4226"/>'+t(600,405,"40 mm honed stone top",10,INK)
    s+=f'<rect x="220" y="420" width="340" height="200" fill="#8e7359" stroke="#5d4226"/>'+t(580,520,"charred oak slats on 18 mm black MDF",10,INK)
    s+=f'<rect x="220" y="620" width="340" height="30" fill="#2a2a28"/>'+t(580,640,"100 mm recessed plinth",10,INK)
    s+=f'<rect x="230" y="430" width="320" height="8" fill="#f2c14e"/>'+t(580,445,"LED strip, 2700K, under the top",10,INK)
    s+=f'<line x1="200" y1="720" x2="580" y2="720" stroke="{INK}"/>'+t(140,760,"Fixing: stainless brackets to a plywood substrate; no fixing into the existing slab.",10,MUT)
    s+=f'<rect x="820" y="200" width="620" height="560" fill="{PAPER}" stroke="{INK}"/>'+t(840,190,"DETAIL D2 — pass counter junction (1:10)",12,INK,"start","600")
    s+=f'<rect x="900" y="360" width="420" height="30" fill="#9aa0a2" stroke="#4a4038"/>'+t(1340,380,"blackened steel top, 6 mm",10,INK)
    s+=f'<rect x="920" y="390" width="380" height="230" fill="#b3a79b" stroke="#4a4038"/>'+t(1340,500,"glazed tile front on cement board",10,INK)
    s+=f'<rect x="920" y="620" width="380" height="30" fill="#2a2a28"/>'+t(1340,640,"coved plinth, washable",10,INK)
    s+=f'<line x1="900" y1="720" x2="1320" y2="720" stroke="{INK}"/>'+t(840,760,"Heat build-up at the pass and the tile bedding are not designed.",10,ACC)
    return s
sheets["A-11"]=sheet("A-11","Key junction details",details(),"Details are concept-level only; no structural, thermal or fire-stopping design is included.",scale="1:10")
def rev():
    s=t(60,180,"REVISION RECORD",14,INK,"start","600")
    s+=f'<rect x="60" y="196" width="1480" height="34" fill="#e9e4d4" stroke="{INK}"/>'
    for i,h in enumerate(["Rev","Date","Description","By"]): s+=t(70+i*360,220,h,11,INK,"start","600")
    for r,row in enumerate([("A","2026-12-21","First issue for internal review","DeepSeek Harness")]):
        s+=t(70,260+r*26,row[0],11,INK)+t(430,260+r*26,row[1],11,INK)+t(790,260+r*26,row[2],11,INK)+t(1150,260+r*26,row[3],11,INK)
    s+=t(60,330,"DESIGN ASSUMPTIONS AND DEVIATIONS",14,INK,"start","600")
    y=360
    for d in D["decisions"]:
        s+=t(60,y,f"{d['id']} — {d['title']} ({d['status']})",12,ACC,"start","600"); y+=24
        for line in d["detail"].split(". "):
            s+=t(70,y,line[:150],10,INK); y+=20
        s+=t(70,y,"Alternatives considered: "+"; ".join(d["alternatives"])[:150],10,MUT); y+=34
    s+=t(60,y,"OPEN RISKS",14,INK,"start","600"); y+=26
    for r in D["risks"]:
        s+=t(70,y,"- "+r[:150],10,INK); y+=22
    s+=t(60,y+20,"ITEMS REQUIRING LICENSED PROFESSIONAL REVIEW",14,ACC,"start","600"); y+=46
    for it in ["structure and slab loading","fire compartmentation, egress and travel distances","accessibility compliance","kitchen ventilation, grease and make-up air","acoustics","energy and lighting compliance","cost and procurement"]:
        s+=t(70,y,"- "+it,11,INK); y+=22
    return s
sheets["A-12"]=sheet("A-12","Revision record and design assumptions",rev(),"This sheet records what is assumed, what deviates from the brief and what must be reviewed by others.")
for k,v in sheets.items(): (OUT/f"{k}.svg").write_text(v)
print("sheets",len(sheets))
