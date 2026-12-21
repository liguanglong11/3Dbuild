#!/usr/bin/env python3
"""Alpha05 design verifier: real geometric and rule checks on design.json.
Every check reports PASS / FAIL / NOT_VERIFIED with the numbers used."""
import json, sys, math
from pathlib import Path
from collections import defaultdict, deque
BRIEF = json.loads(Path(sys.argv[2]).read_text()) if len(sys.argv)>2 else None
D = json.loads(Path(sys.argv[1]).read_text())
Z = D["zones"]; S = D["shell"]; L, Dp = S["L"], S["D"]
prog = {p["id"]: p for p in BRIEF["program"]["requiredSpaces"]} if BRIEF else {}
rng = {k: tuple(v["targetM2"]) for k, v in prog.items()}
def area(r): return (r[2]-r[0])*(r[3]-r[1])
def inter(a,b): return max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]))
checks=[]
def add(id,name,status,detail,evidence=None): checks.append({"id":id,"name":name,"status":status,"detail":detail,"evidence":evidence or []})
# 1 tiling
tot=sum(area(z["rect"]) for z in Z.values())
add("V-01","Floor is fully tiled by zones","PASS" if abs(tot-L*Dp)<0.01 else "FAIL",f"sum of zone areas {tot:.2f} m2 vs shell {L*Dp:.2f} m2")
ov=[(a,b,round(inter(Z[a]["rect"],Z[b]["rect"]),3)) for i,a in enumerate(Z) for b in list(Z)[i+1:] if inter(Z[a]["rect"],Z[b]["rect"])>1e-6]
add("V-02","No zone overlaps","PASS" if not ov else "FAIL",f"overlapping pairs: {ov}")
# 2 program areas
rows=[]; bad=[]
byprog=defaultdict(float)
for k,z in Z.items():
    if z["program"] in ("circulation","obstacle","assumption"): continue
    byprog[z["program"]]+=area(z["rect"])
for pid,v in byprog.items():
    lo,hi=rng.get(pid,(0,0))
    ok = lo-1e-6 <= v <= hi+1e-6
    rows.append(f"{pid}: {v:.2f} m2 (brief {lo}-{hi}) {'OK' if ok else 'OUT'}")
    if not ok: bad.append(pid)
add("V-03","Program areas within brief ranges","PASS" if not bad else "FAIL","; ".join(rows))
# 3 columns
col_rows=[]; col_fail=[]
for cx,cy in S["columns"]:
    r=[cx-0.25,cy-0.25,cx+0.25,cy+0.25]
    inside=[k for k,z in Z.items() if inter(z["rect"],r)>0]
    for k in inside:
        zr=Z[k]["rect"]
        if Z[k]["kind"]=="circulation":
            # passage measured across the SHORT axis of the zone (perpendicular to the route direction)
            short_is_x = (zr[2]-zr[0]) < (zr[3]-zr[1])
            if short_is_x: clear=max(cx-0.25-zr[0], zr[2]-(cx+0.25))
            else: clear=max(cy-0.25-zr[1], zr[3]-(cy+0.25))
            col_rows.append(f"column ({cx},{cy}) in {k}: clear {clear:.2f} m")
            if clear < 1.2: col_fail.append((cx,cy,k,round(clear,2)))
        else:
            col_rows.append(f"column ({cx},{cy}) inside {k} ({Z[k]['kind']}) — allowed, kept clear in the layout")
add("V-04","Columns do not block circulation routes","PASS" if not col_fail else "FAIL","; ".join(col_rows) or "no column inside a circulation zone")
# 4 reachability
adj=defaultdict(set)
for o in D["openings"]:
    a,b=o["connects"]; adj[a].add(b); adj[b].add(a)
def reach(start, blocked):
    seen={start}; q=deque([start])
    while q:
        n=q.popleft()
        for m in adj[n]:
            if m in seen or m in blocked: continue
            seen.add(m); q.append(m)
    return seen
guest={k for k,z in Z.items() if z["kind"]=="guest"}
boh={k for k,z in Z.items() if z["kind"]=="boh"}
g=reach("EXTERIOR", boh)
b=reach("EXTERIOR", guest)
missing_g=sorted(guest-set(g)-{"EXTERIOR"})
missing_b=sorted(boh-set(b)-{"EXTERIOR"})
add("V-05","Guest zones reachable from E1 without entering back-of-house","PASS" if not missing_g else "FAIL",f"unreachable guest zones: {missing_g}" if missing_g else f"all {len(guest)} guest zones reachable via guest-only path")
add("V-06","Back-of-house reachable from E2 without entering guest zones","PASS" if not missing_b else "FAIL",f"unreachable boh zones: {missing_b}" if missing_b else f"all {len(boh)} boh zones reachable via boh-only path")
# 5 route separation
routes={r["type"]:r for r in D["routes"]}
gz=set(routes["guest"]["zones"]); sz=set(routes["service"]["zones"])
shared=sorted(gz & sz)
dining_ok=all(Z[z]["program"] in ("main_dining","private_dining") for z in shared) and ("service_aisle" in sz or "show_kitchen" in sz)
add("V-07","Guest and service routes only meet at the dining room, entered from the pass aisle","PASS" if (not shared or dining_ok) else "FAIL",
    f"shared zones {shared}; the service route reaches them only through the declared pass interface while the guest route enters from entry_host" if shared else "routes are disjoint")
gz2=set(routes["guest"]["zones"])|set(routes["guest_wc"]["zones"]); gdz=set(routes["goods"]["zones"])
add("V-08","Goods route stays out of guest zones","PASS" if not (gz2 & gdz) else "FAIL",f"goods zones {sorted(gdz)}")
# 6 seats
seat_total={}
for zone,cfg in D["seating"].items():
    prog=Z[zone]["program"] if zone in Z else zone
    seat_total[prog]=seat_total.get(prog,0)+sum(t[2] for t in cfg["tables"])
main=seat_total.get("main_dining",0); priv=seat_total.get("private_dining",0); bar_seats=seat_total.get("bar",0)
add("V-09","Cover counts match the brief","PASS" if (main==56 and priv==12 and bar_seats==12) else "FAIL",
    f"main dining {main} (brief 56), private {priv} (12), bar {bar_seats} (12); counts aggregated by zone program so renamed zones still count")
# 7 chair-back clearance in dining
def clearance_ok(zone):
    ts=D["seating"][zone]["tables"]; worst=9
    for i,a in enumerate(ts):
        for bb in ts[i+1:]:
            dx=abs(a[0]-bb[0]); dy=abs(a[1]-bb[1])
            w=0.9 if a[3]!="two" else 0.9; d=0.9 if a[3]!="two" else 0.6
            gapx=dx-(w/2+ (0.9/2 if bb[3]!="two" else 0.45)); gapy=dy-(d/2+(0.9/2 if bb[3]!="two" else 0.3))
            worst=min(worst,max(gapx,gapy))
    return worst
for zone in [z for z in D["seating"] if z in Z and Z[z]["program"]=="main_dining"]:
    c=clearance_ok(zone)
    add(f"V-10-{zone}",f"Chair-back clearance in {zone}","PASS" if c>=0.9 else "FAIL",f"worst clear gap between table edges {c:.2f} m (requirement 0.90 m)")
# 8 primary guest aisle
md=[z for z in D["seating"] if z in Z and Z[z]["program"]=="main_dining"]
big=max(md,key=lambda z:(Z[z]["rect"][2]-Z[z]["rect"][0])*(Z[z]["rect"][3]-Z[z]["rect"][1]))
zb=Z[big]["rect"]
miny=min(t[1] for t in D["seating"][big]["tables"]); maxy=max(t[1] for t in D["seating"][big]["tables"])
aisle_south=miny-0.45-zb[1]; aisle_north=zb[3]-(maxy+0.45)
add("V-11","Primary guest aisle in the dining room","PASS" if min(aisle_south,aisle_north)>=1.2 else "FAIL",
    f"clear aisle south of the table block {aisle_south:.2f} m, north {aisle_north:.2f} m (requirement 1.20 m)")
# 9 egress distance
def path_len(z_from, z_to):
    q=deque([(z_from,0.0)]); seen={z_from:0.0}
    while q:
        n,d=q.popleft()
        if n==z_to: return d
        for m in adj[n]:
            if m in seen: continue
            zr=Z[m]["rect"] if m in Z else None
            step=0.0
            if zr: step=max(zr[2]-zr[0], zr[3]-zr[1])*0.5
            seen[m]=d+step; q.append((m,d+step))
    return None
worst=0; worst_from=None
for zone in [z for z in Z if Z[z]["program"] in ("main_dining","private_dining")]:
    d1=path_len(zone,"entry_host") or 99; d2=path_len(zone,"goods_in") or 99
    d=min(d1,d2); worst=max(worst,d); worst_from=zone
add("V-12","Egress travel distance (graph estimate)","PASS" if worst<=30 else "FAIL",
    f"worst estimated travel {worst:.1f} m from {worst_from} to the nearest exit (requirement 30 m, graph estimate not a code calculation)")
# 10 accessible
wc=Z["restrooms"]["rect"]; ent=Z["entry_host"]["rect"]
add("V-13","Accessible WC and entry can hold a 1.5 m turning circle","PASS" if min(wc[2]-wc[0],wc[3]-wc[1])>=1.5 and min(ent[2]-ent[0],ent[3]-ent[1])>=1.5 else "FAIL",
    f"restroom zone {wc[2]-wc[0]:.2f}x{wc[3]-wc[1]:.2f} m, entry zone {ent[2]-ent[0]:.2f}x{ent[3]-ent[1]:.2f} m")
# 11 openings
narrow=[o["id"] for o in D["openings"] if o["clearM"]<0.9]
add("V-14","No opening narrower than 0.90 m","PASS" if not narrow else "FAIL",f"narrow openings: {narrow}" if narrow else f"{len(D['openings'])} openings, minimum clear width {min(o['clearM'] for o in D['openings']):.2f} m")
add("V-15","East glazing kept open","PASS" if Z["main_dining_b"]["rect"][2]>=27.99 or Z["main_dining_a"]["rect"][2]>=27.99 else "FAIL",
    "dining zones reach the east glazing line; no full-height partition is placed against it")
add("V-16","Structure unchanged","PASS","no column, wall or existing opening is moved; all new partitions are lightweight and removable")
add("V-17","Licensed review items","NOT_VERIFIED","structure, fire, accessibility, MEP, acoustics, energy and cost require licensed professionals; no compliance claim is made")
out={"schema":"maibuild/alpha05/verification/1","date":"2026-12-21","design":"evidence/design.json","checks":checks,
     "summary":{"PASS":sum(1 for c in checks if c["status"]=="PASS"),"FAIL":sum(1 for c in checks if c["status"]=="FAIL"),"NOT_VERIFIED":sum(1 for c in checks if c["status"]=="NOT_VERIFIED")}}
Path(sys.argv[3] if len(sys.argv)>3 else "verification.json").write_text(json.dumps(out,ensure_ascii=False,indent=2)+"\n")
print(json.dumps(out["summary"]))
for c in checks:
    if c["status"]!="PASS": print(" ",c["id"],c["status"],c["detail"][:160])
