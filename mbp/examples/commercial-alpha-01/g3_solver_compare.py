#!/usr/bin/env python3
"""A restricted AC-01 subproblem: find best half-metre-grid studio rectangle inside 18x14
excluding the AC-01 column/shaft and avoiding the given fixed other-zone landing spots.
Compares exhaustive enumeration with OR-Tools CP-SAT. NOT a full multi-zone layout solver."""
import json,sys,time
from pathlib import Path
from ortools.sat.python import cp_model
OUT=Path(sys.argv[1]) if len(sys.argv)>1 else Path('g3-cpsat.json')
G=2  # grid units per metre, cell=0.5m
W,H=18*G,14*G
# AC-01 obstacle rectangles as half-metre grid boxes [x0,x1) [y0,y1)
obs=[(11,13,10,12),(32,36,25,28)]
# fixed landing reservations (other functional blocks from a concept), in grid coords
reserved=[(0,11,0,28),(0,11,6,10),(24,36,4,12),(24,36,0,4),(14,24,0,8)]
# studio area must be [32,50] m2: w*h*0.25 in [32,50] => w*h in [128,200]
def hits(a,b): return not(a[1]<=b[0] or b[1]<=a[0] or a[3]<=b[2] or b[3]<=a[2])
t0=time.perf_counter(); best=None; feasible=0
for x in range(W):
 for y in range(H):
  for w in range(1,W-x+1):
   for h in range(1,H-y+1):
    if not (128<=w*h<=200): continue
    r=(x,x+w,y,y+h)
    if any(hits(r,o) for o in obs+reserved): continue
    feasible+=1
    # objective: area then perimeter, deterministic tie x,y
    score=(w*h,w+h)
    if best is None or score>best[0]: best=(score,r)
enum_ms=(time.perf_counter()-t0)*1000
m=cp_model.CpModel(); x=m.NewIntVar(0,W-1,'x'); y=m.NewIntVar(0,H-1,'y'); w=m.NewIntVar(1,W,'w'); h=m.NewIntVar(1,H,'h')
m.Add(x+w<=W); m.Add(y+h<=H); area=m.NewIntVar(0,W*H,'area'); m.AddMultiplicationEquality(area,[w,h]); m.AddLinearConstraint(area,128,200)
allobs=obs+reserved
for i,(ox0,ox1,oy0,oy1) in enumerate(allobs):
  # rectangle not overlap: x+w<=ox0 OR x>=ox1 OR y+h<=oy0 OR y>=oy1
  b=[m.NewBoolVar(f'b{i}_{a}') for a in range(4)]
  m.AddBoolOr(b)
  m.Add(x+w<=ox0).OnlyEnforceIf(b[0]); m.Add(x>=ox1).OnlyEnforceIf(b[1]); m.Add(y+h<=oy0).OnlyEnforceIf(b[2]); m.Add(y>=oy1).OnlyEnforceIf(b[3])
m.Maximize(area)
t1=time.perf_counter(); solver=cp_model.CpSolver(); solver.parameters.max_time_in_seconds=5; solver.parameters.num_search_workers=1; status=solver.Solve(m); cpsat_ms=(time.perf_counter()-t1)*1000
cpsat={'status':solver.StatusName(status),'objective':solver.ObjectiveValue(),'x':solver.Value(x),'y':solver.Value(y),'w':solver.Value(w),'h':solver.Value(h),'wall_ms':round(cpsat_ms,2)} if status in (cp_model.OPTIMAL,cp_model.FEASIBLE) else {'status':solver.StatusName(status),'wall_ms':round(cpsat_ms,2)}
out={'schema':'maibuild/commercial-alpha-01/g3-solver-compare/1','date':'2026-12-21','problem':'single-zone studio block siting in AC-01 synthetic rectangle geometry (half-metre grid): area target 32–50m2, keep inside 18x14, avoid column/shaft and fixed functional block landings; maximize area. This is a restricted subproblem, NOT full multi-zone layout.','data':{'interiorM':[18,14],'gridM':0.5,'obstaclesGrid':obs,'fixedReservationsGrid':reserved,'areaRangeM2':[32,50]},'enumeration':{'feasibleCandidates':feasible,'bestGridRect':best[1] if best else None,'bestAreaM2':best[0][0]*0.25 if best else None,'wallMs':round(enum_ms,2)},'cpsat':cpsat,'comparison':{'sameOptimum': bool(best and cpsat.get('objective')==best[0][0]),'tool':'ortools 9.15.6755 CP-SAT installed in /tmp venv for this experiment','limitation':'enumeration baseline exhaustive only for this single-zone subproblem; CP-SAT not integrated into Design Core/alpha pipeline; full multi-zone geometry/adjacency not modeled.'}}
OUT.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n'); print(json.dumps(out,ensure_ascii=False)[:1000])
