#!/usr/bin/env python3
"""Generalised design verifier for the Alpha06 transfer experiment.
Works on any brief with the same structure (shell, program, hardConstraints) and any proposal
matching the transfer schema. It is deliberately project-agnostic: nothing is hard-coded to one project."""
import json,sys
from pathlib import Path
from collections import defaultdict,deque
B=json.loads(Path(sys.argv[1]).read_text()); P=json.loads(Path(sys.argv[2]).read_text()); OUT=Path(sys.argv[3])
L,DD=B["shell"]["interiorClearM"]; cols=B["shell"].get("columns","")
import re
col_pts=[]
m=re.findall(r"x=([0-9.]+) and x=([0-9.]+), y=([0-9.]+) and y=([0-9.]+)", cols)
for a,b_,c,d in m: col_pts+=[(float(a),float(c)),(float(b_),float(c)),(float(a),float(d)),(float(b_),float(d))]
Z={z["id"]:z for z in P["zones"]}
def area(r): return (r[2]-r[0])*(r[3]-r[1])
def inter(a,b): return max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]))
checks=[]
def add(i,n,s,d): checks.append({"id":i,"name":n,"status":s,"detail":d})
tot=sum(area(z["rect"]) for z in Z.values())
add("T-01","Zones lie inside the shell","PASS" if all(z["rect"][0]>=-1e-6 and z["rect"][1]>=-1e-6 and z["rect"][2]<=L+1e-6 and z["rect"][3]<=DD+1e-6 for z in Z.values()) else "FAIL",f"shell {L}x{DD}")
add("T-02","Floor fully tiled","PASS" if abs(tot-L*DD)<0.05 else "FAIL",f"sum {tot:.2f} vs {L*DD:.2f}")
ov=[(a,b) for i,a in enumerate(Z) for b in list(Z)[i+1:] if inter(Z[a]["rect"],Z[b]["rect"])>1e-6]
add("T-03","No overlapping zones","PASS" if not ov else "FAIL",f"overlaps {ov}")
prog={p["id"]:p["targetM2"] for p in B["program"]["requiredSpaces"]}
byprog=defaultdict(float)
for z in Z.values(): byprog[z["program"]]+=area(z["rect"])
rows=[];bad=[]
for pid,(lo,hi) in prog.items():
    v=byprog.get(pid,0.0); ok=lo-1e-6<=v<=hi+1e-6; rows.append(f"{pid} {v:.1f} (brief {lo}-{hi}) {'OK' if ok else 'OUT'}")
    if not ok: bad.append(pid)
add("T-04","Program areas within the brief","PASS" if not bad else "FAIL","; ".join(rows))
add("T-05","Every required space is present","PASS" if not [p for p in prog if byprog.get(p,0)<=0] else "FAIL",f"missing {[p for p in prog if byprog.get(p,0)<=0]}")
# columns on boundaries
cb=[]
for cx,cy in col_pts:
    for k,z in Z.items():
        r=z["rect"]
        if r[0]-1e-6<=cx<=r[2]+1e-6 and r[1]-1e-6<=cy<=r[3]+1e-6:
            onb = min(abs(cx-r[0]),abs(cx-r[2]),abs(cy-r[1]),abs(cy-r[3]))<0.05
            if onb: cb.append((cx,cy,k))
add("T-06","No zone boundary on a column","PASS" if not cb else "FAIL",f"boundary columns {cb}" if cb else f"{len(col_pts)} column positions checked")
# openings on shared edges
ob=[]
for o in P["openings"]:
    a,b_=o["connects"]; x0,y0,x1,y1=o["segment"]
    if a in Z and b_ in Z:
        ra,rb=Z[a]["rect"],Z[b_]["rect"]
        if abs(x0-x1)<1e-6: ok=abs(ra[2]-rb[0])<1e-6 or abs(ra[0]-rb[2])<1e-6
        else: ok=abs(ra[3]-rb[1])<1e-6 or abs(ra[1]-rb[3])<1e-6
        if not ok: ob.append(o["id"])
add("T-07","Openings sit on a shared zone edge","PASS" if not ob else "FAIL",f"bad openings {ob}" if ob else f"{len(P['openings'])} openings checked")
add("T-08","No opening narrower than 0.90 m","PASS" if all(o["clearM"]>=0.9 for o in P["openings"]) else "FAIL",f"min {min(o['clearM'] for o in P['openings']):.2f} m")
adj=defaultdict(set)
for o in P["openings"]:
    a,b_=o["connects"]; adj[a].add(b_); adj[b_].add(a)
def reach(start,blocked):
    seen={start};q=deque([start])
    while q:
        n=q.popleft()
        for m2 in adj[n]:
            if m2 in seen or m2 in blocked: continue
            seen.add(m2);q.append(m2)
    return seen
SVC=set(B.get("servicePrograms",["stockroom","staff"]))
cust={k for k,z in Z.items() if z["program"] not in SVC and z["program"] not in ("circulation","assumption")}
boh={k for k,z in Z.items() if z["program"] in SVC}
E1=[e for e in B["shell"]["entrances"] if e["type"].startswith("customer")][0]; E2=[e for e in B["shell"]["entrances"] if not e["type"].startswith("customer")][0]
def zone_at(x,y):
    for k,z in Z.items():
        r=z["rect"]
        if r[0]-1e-6<=x<=r[2]+1e-6 and r[1]-1e-6<=y<=r[3]+1e-6: return k
    return None
e1x=(E1["x0"]+E1["x1"])/2; e1y=0.05 if E1["wall"]=="south" else DD-0.05
e2x=(E2["x0"]+E2["x1"])/2; e2y=0.05 if E2["wall"]=="south" else DD-0.05
s1=zone_at(e1x,e1y); s2=zone_at(e2x,e2y)
starts_cust={s1} if s1 else {"EXTERIOR"}; starts_boh={s2} if s2 else {"EXTERIOR"}
def reach_multi(starts,blocked):
    seen=set(starts); q=deque(starts)
    while q:
        n=q.popleft()
        for m2 in adj[n]:
            if m2 in seen or m2 in blocked: continue
            seen.add(m2); q.append(m2)
    return seen
g=reach_multi(starts_cust,boh); b2=reach_multi(starts_boh,cust)
mg=[k for k in cust if k not in g]; mb=[k for k in boh if k not in b2]
add("T-09","Customer zones reachable without passing staff/goods zones","PASS" if not mg else "FAIL",f"entrance zone {s1}; unreachable {mg}" if mg else f"entrance zone {s1}; {len(cust)} customer zones reachable")
add("T-10","Staff/goods zones reachable without passing customer zones","PASS" if not mb else "FAIL",f"service door zone {s2}; unreachable {mb}" if mb else f"service door zone {s2}; {len(boh)} back-of-house zones reachable")
cap=P.get("capacity",{}); want=B.get("capacityTargets",{})
okc=all(cap.get(k)==v for k,v in want.items())
add("T-11","Capacity matches the brief","PASS" if okc else "FAIL",f"declared {cap} vs required {want}")
awc=[z for z in Z.values() if z["program"]=="accessible_wc"]
ok=bool(awc) and min(awc[0]["rect"][2]-awc[0]["rect"][0],awc[0]["rect"][3]-awc[0]["rect"][1])>=1.5
add("T-12","Accessible WC can hold a 1.5 m turning circle","PASS" if ok else "FAIL","checked from the accessible_wc zone dimensions")
eg=[r for r in P["routes"] if r["type"]=="egress"]
add("T-13","Two egress routes declared","PASS" if len(eg)>=2 else "FAIL",f"{len(eg)} egress routes")
add("T-14","Five route families declared","PASS" if len({r['type'] for r in P['routes']})>=5 else "FAIL",f"{sorted({r['type'] for r in P['routes']})}")
add("T-15","Risks and reasoning recorded","PASS" if len(P.get("risks",[]))>=3 and len(P.get("reasoningLog",[]))>=4 else "FAIL",f"{len(P.get('risks',[]))} risks, {len(P.get('reasoningLog',[]))} reasoning entries")
add("T-16","Licensed review items","NOT_VERIFIED","structure, fire, accessibility, MEP, acoustics, energy and cost are not checked by this tool")
out={"schema":"maibuild/alpha06/transfer-verification/1","date":"2026-12-21","brief":B["project"],"checks":checks,
     "summary":{"PASS":sum(1 for c in checks if c["status"]=="PASS"),"FAIL":sum(1 for c in checks if c["status"]=="FAIL"),"NOT_VERIFIED":sum(1 for c in checks if c["status"]=="NOT_VERIFIED")}}
OUT.write_text(json.dumps(out,ensure_ascii=False,indent=2)+"\n")
print(json.dumps(out["summary"]))
for c in checks:
    if c["status"]!="PASS": print("  ",c["id"],c["status"],c["detail"][:120])
