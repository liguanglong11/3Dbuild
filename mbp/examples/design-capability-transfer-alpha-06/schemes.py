#!/usr/bin/env python3
"""Research C: three substantively different EMBER & TIDE schemes for the D-01 area conflict.
Each scheme is written as a full design.json and checked by the Alpha05 verifier."""
import json,subprocess,sys
from pathlib import Path
BASE=Path('交接包/docs/PROFESSIONAL_DESIGN_CAPABILITY_ALPHA_05_2026-12-21')
BRIEF=BASE/'evidence/brief/design-brief.json'
OUT=Path(sys.argv[1]); OUT.mkdir(parents=True,exist_ok=True)
def Z(*rows): return [{"id":a,"name":b,"rect":list(c),"program":d,"kind":e} for a,b,c,d,e in rows]
def O(*rows): return [{"id":a,"name":b,"segment":list(c),"clearM":d,"connects":list(e),"type":f} for a,b,c,d,e,f in rows]
def R(*rows): return [{"type":a,"zones":list(b),"clearM":c} for a,b,c in rows]

S1_Z=Z(("shaft_existing","Existing service shaft",(0,0,1.5,1.5),"obstacle","obstacle"),
 ("boh_plant","Plant room",(0,1.5,1.5,5.3),"assumption","boh"),
 ("staff","Staff area",(1.5,0,5.6,5.3),"staff","boh"),
 ("back_kitchen","Back kitchen",(5.6,0,14.6,5.3),"back_kitchen","boh"),
 ("storage","Storage",(14.6,0,18.2,5.3),"storage","boh"),
 ("dishwash","Dish wash",(18.2,0,20.7,5.3),"dishwash","boh"),
 ("goods_in","Goods in",(20.7,0,25.6,5.3),"circulation","circulation"),
 ("waste_yard","Waste yard",(25.6,0,28,5.3),"assumption","boh"),
 ("restrooms","Guest restrooms",(0,5.3,5.0,9.75),"restrooms","guest"),
 ("service_corridor","Service corridor",(5.0,5.3,16.8,6.5),"circulation","circulation"),
 ("show_kitchen","Show kitchen / pass",(5.0,6.5,16.8,8.55),"show_kitchen","boh"),
 ("service_aisle","Service aisle",(5.0,8.55,16.8,9.75),"circulation","circulation"),
 ("main_dining_a","Main dining east",(16.8,5.3,22.0,9.75),"main_dining","guest"),
 ("private_dining","Private dining room",(22.0,5.3,28.0,9.75),"private_dining","guest"),
 ("bar","Bar",(0,9.75,9.5,12.4),"bar","guest"),
 ("waiting_lounge","Waiting lounge",(0,12.4,4.8,15.0),"waiting_lounge","guest"),
 ("entry_host","Entry + host",(4.8,12.4,9.5,15.0),"entry_host","guest"),
 ("main_dining_b","Main dining north",(9.5,9.75,28.0,15.0),"main_dining","guest"))
S1_O=O(("O-E1","E1",(6.0,15.0,8.0,15.0),2.0,("EXTERIOR","entry_host"),"entrance"),
 ("O-E2","E2",(24.0,0.0,25.2,0.0),1.2,("EXTERIOR","goods_in"),"entrance"),
 ("O-01","host-dining",(9.5,12.4,9.5,15.0),2.6,("entry_host","main_dining_b"),"open"),
 ("O-02","lounge-entry",(4.8,12.4,4.8,15.0),2.6,("waiting_lounge","entry_host"),"open"),
 ("O-03","bar-entry",(4.8,12.4,9.5,12.4),4.7,("bar","entry_host"),"open"),
 ("O-04","bar-dining",(9.5,9.75,9.5,12.4),2.65,("bar","main_dining_b"),"open"),
 ("O-05","wc-bar",(0,9.75,5.0,9.75),1.6,("restrooms","bar"),"door"),
 ("O-06","diningA-diningB",(16.8,9.75,22.0,9.75),5.2,("main_dining_a","main_dining_b"),"open"),
 ("O-07","private-diningB",(22.0,9.75,28.0,9.75),2.0,("private_dining","main_dining_b"),"door"),
 ("O-08","aisle-diningB",(9.5,9.75,16.8,9.75),1.2,("service_aisle","main_dining_b"),"opening"),
 ("O-09","aisle-diningA",(16.8,8.55,16.8,9.75),1.2,("service_aisle","main_dining_a"),"opening"),
 ("O-10","pass-aisle",(5.0,8.55,16.8,8.55),11.8,("show_kitchen","service_aisle"),"open"),
 ("O-11","corridor-pass",(5.0,6.5,16.8,6.5),11.8,("service_corridor","show_kitchen"),"open"),
 ("O-12","kitchen-corridor",(5.6,5.3,14.6,5.3),1.4,("back_kitchen","service_corridor"),"door"),
 ("O-14","storage-kitchen",(14.6,0,14.6,5.3),1.2,("storage","back_kitchen"),"door"),
 ("O-15","storage-dishwash",(18.2,0,18.2,5.3),1.2,("storage","dishwash"),"door"),
 ("O-16","dishwash-goods",(20.7,0,20.7,5.3),1.2,("dishwash","goods_in"),"door"),
 ("O-17","staff-kitchen",(5.6,0,5.6,5.3),1.0,("staff","back_kitchen"),"door"),
 ("O-18","waste-goods",(25.6,0,25.6,5.3),1.2,("waste_yard","goods_in"),"door"),
 ("O-19","staff-plant",(1.5,1.5,1.5,5.3),0.9,("staff","boh_plant"),"door"))
S1_R=R(("guest",["entry_host","main_dining_b","main_dining_a","private_dining"],1.2),
 ("guest_wc",["entry_host","bar","restrooms"],1.2),
 ("service",["back_kitchen","service_corridor","show_kitchen","service_aisle","main_dining_b"],1.2),
 ("service_east",["service_aisle","main_dining_a"],1.2),
 ("goods",["goods_in","dishwash","storage","back_kitchen"],1.2),
 ("egress_1",["main_dining_b","entry_host"],2.0),
 ("egress_2",["main_dining_b","service_aisle","service_corridor","back_kitchen","storage","dishwash","goods_in"],1.2),
 ("accessible",["entry_host","main_dining_b","bar","restrooms"],1.2))
S1_SEAT={"main_dining_b":{"tables":[(11.0,11.45,4,"square"),(13.5,11.45,4,"square"),(16.0,11.45,4,"square"),(18.5,11.45,4,"square"),(11.0,13.35,2,"two"),(13.5,13.35,2,"two"),(16.0,13.35,2,"two"),(18.5,13.35,2,"two"),(21.5,11.45,4,"square"),(24.0,11.45,4,"square"),(26.3,11.45,2,"two"),(21.5,13.35,4,"square"),(24.0,13.35,4,"square"),(26.3,13.35,2,"two")]},
 "main_dining_a":{"tables":[(18.5,7.2,4,"square"),(20.5,7.2,4,"square"),(18.5,8.9,2,"two"),(20.5,8.9,2,"two")]},
 "private_dining":{"tables":[(24.2,7.45,12,"long")]},
 "bar":{"tables":[(0.9,11.45,1,"stool"),(1.65,11.45,1,"stool"),(2.4,11.45,1,"stool"),(3.15,11.45,1,"stool"),(3.9,11.45,1,"stool"),(4.65,11.45,1,"stool"),(5.4,11.45,1,"stool"),(6.15,11.45,1,"stool"),(6.9,11.45,1,"stool"),(7.65,11.45,1,"stool"),(8.4,11.45,1,"stool"),(9.15,11.45,1,"stool")]}}
# S2 chef's table: the closed private room is replaced by a 12-seat chef's table on the pass line; the freed room becomes dining
S2_Z=[z for z in S1_Z if z["id"]!="private_dining"]+[{"id":"chef_table","name":"Chef's table (12 seats) on the pass line","rect":[16.8,5.3,22.0,9.75],"program":"private_dining","kind":"guest"},
 {"id":"main_dining_e","name":"Main dining east (former private room)","rect":[22.0,5.3,28.0,9.75],"program":"main_dining","kind":"guest"}]
S2_Z=[z for z in S2_Z if z["id"]!="main_dining_a"]
S2_O=[o for o in S1_O if o["id"] not in ("O-07","O-09")]+[
 {"id":"O-07b","name":"chef table to dining","segment":[22.0,5.3,22.0,9.75],"clearM":1.2,"connects":["chef_table","main_dining_e"],"type":"door"},
 {"id":"O-09b","name":"aisle to chef table","segment":[16.8,8.55,16.8,9.75],"clearM":1.2,"connects":["service_aisle","chef_table"],"type":"opening"},
 {"id":"O-06b","name":"chef table to dining B","segment":[16.8,9.75,22.0,9.75],"clearM":5.2,"connects":["chef_table","main_dining_b"],"type":"open"},
 {"id":"O-06c","name":"dining E to dining B","segment":[22.0,9.75,28.0,9.75],"clearM":2.0,"connects":["main_dining_e","main_dining_b"],"type":"open"}]
S2_R=R(("guest",["entry_host","main_dining_b","main_dining_e","chef_table"],1.2),("guest_wc",["entry_host","bar","restrooms"],1.2),
 ("service",["back_kitchen","service_corridor","show_kitchen","service_aisle","main_dining_b"],1.2),
 ("service_east",["service_aisle","chef_table"],1.2),("goods",["goods_in","dishwash","storage","back_kitchen"],1.2),
 ("egress_1",["main_dining_b","entry_host"],2.0),
 ("egress_2",["main_dining_b","service_aisle","service_corridor","back_kitchen","storage","dishwash","goods_in"],1.2),
 ("accessible",["entry_host","main_dining_b","bar","restrooms"],1.2))
S2_SEAT={"main_dining_b":S1_SEAT["main_dining_b"],"main_dining_a":{"tables":[],"note":"replaced by main_dining_e in this scheme"},"main_dining_e":{"tables":[(23.6,6.6,4,"square"),(25.8,6.6,4,"square"),(24.7,8.5,4,"square")]},
 "chef_table":{"tables":[(19.4,7.45,12,"long")]},"bar":S1_SEAT["bar"]}
# S3 compact back of house: receiving and waste shrink, the pass aisle is merged into the show kitchen, dining grows
S3_Z=[z for z in S1_Z if z["id"] not in ("service_aisle","goods_in","waste_yard","show_kitchen","main_dining_a")]+[
 {"id":"goods_in","name":"Goods in (compact)","rect":[20.7,0,24.2,5.3],"program":"circulation","kind":"circulation"},
 {"id":"waste_yard","name":"Waste yard (compact)","rect":[24.2,0,28.0,5.3],"program":"assumption","kind":"boh"},
 {"id":"show_kitchen","name":"Show kitchen and service aisle","rect":[5.0,6.5,16.8,9.75],"program":"show_kitchen","kind":"boh"},
 {"id":"main_dining_a","name":"Main dining east","rect":[16.8,5.3,22.0,9.75],"program":"main_dining","kind":"guest"}]
S3_O=[o for o in S1_O if o["id"] not in ("O-08","O-09","O-10","O-18")]+[
 {"id":"O-08c","name":"pass to dining B","segment":[9.5,9.75,16.8,9.75],"clearM":1.2,"connects":["show_kitchen","main_dining_b"],"type":"opening"},
 {"id":"O-09c","name":"pass to dining A","segment":[16.8,6.5,16.8,9.75],"clearM":1.2,"connects":["show_kitchen","main_dining_a"],"type":"opening"},
 {"id":"O-18c","name":"waste to goods","segment":[24.2,0,24.2,5.3],"clearM":1.2,"connects":["waste_yard","goods_in"],"type":"door"}]
S3_R=R(("guest",["entry_host","main_dining_b","main_dining_a","private_dining"],1.2),("guest_wc",["entry_host","bar","restrooms"],1.2),
 ("service",["back_kitchen","service_corridor","show_kitchen","main_dining_b"],1.2),("service_east",["show_kitchen","main_dining_a"],1.2),
 ("goods",["goods_in","dishwash","storage","back_kitchen"],1.2),("egress_1",["main_dining_b","entry_host"],2.0),
 ("egress_2",["main_dining_b","show_kitchen","service_corridor","back_kitchen","storage","dishwash","goods_in"],1.2),
 ("accessible",["entry_host","main_dining_b","bar","restrooms"],1.2))
S3_SEAT=S1_SEAT
SCHEMES={"S1_counter_spine":{"title":"Counter spine (Alpha05 baseline)","zones":S1_Z,"openings":S1_O,"routes":S1_R,"seating":S1_SEAT,
  "strategy":"Keep the closed private dining room and the separated service aisle; accept five areas below the brief minimum.",
  "trade":"No product change, but five spaces are 3-14% below the brief minimum."},
 "S2_chefs_table":{"title":"Chef's table on the pass line","zones":S2_Z,"openings":S2_O,"routes":S2_R,"seating":S2_SEAT,
  "strategy":"Replace the closed private room with a 12-seat chef's table on the pass line; the freed room becomes dining.",
  "trade":"Dining reaches the brief range, but the private dining product changes from a closed room to an open chef's table; acoustic privacy is lost. Needs an operator decision."},
 "S3_compact_boh":{"title":"Compact back of house and merged pass aisle","zones":S3_Z,"openings":S3_O,"routes":S3_R,"seating":S3_SEAT,
  "strategy":"Shrink receiving and waste, merge the service aisle into the show kitchen, and keep the closed private room.",
  "trade":"No product change, but the pass loses its own service aisle and the receiving area becomes tight for a 56-cover restaurant."}}
for key,sc in SCHEMES.items():
    d={"schema":"maibuild/alpha06/scheme/1","date":"2026-12-21","project":"EMBER & TIDE (synthetic study)","scheme":key,"title":sc["title"],
       "strategy":sc["strategy"],"trade":sc["trade"],
       "shell":{"L":28.0,"D":15.0,"H":4.2,"columns":[[7,5],[14,5],[21,5],[7,10],[14,10],[21,10]],"colSize":0.5,"shaft":[0,0,1.5,1.5],"E1":{"wall":"north","x0":6.0,"x1":8.0,"clear":2.0},"E2":{"wall":"south","x0":24.0,"x1":25.2,"clear":1.2},"eastGlazing":{"x":28.0,"y0":0,"y1":15,"mullion":2.5}},
       "concept":{"title":sc["title"],"statement":sc["strategy"],"whyItFits":sc["trade"],"experienceSequence":[]},
       "zones":{z["id"]:{"name":z["name"],"rect":z["rect"],"program":z["program"],"kind":z["kind"]} for z in sc["zones"]},
       "openings":sc["openings"],"routes":sc["routes"],"seating":sc["seating"],
       "materials":[{"element":"floor_guest","material":"basalt","rationale":"durable","risk":"slip rating unverified"}],
       "lighting":[{"zone":"dining","strategy":"pendants","fixture":"pendant","targetLux":"180"}],
       "ffe":[{"item":"table","zone":"main_dining_b","sizeM":"0.9x0.9","quantity":10}],
       "risks":["synthetic project","no licensed review","program conflict D-01"],
       "decisions":[{"id":"D-01","title":"Program rebalancing","status":"PROPOSED — needs Human confirmation","detail":sc["trade"],"alternatives":["reduce covers","enlarge shell","accept a crossing"]}]}
    p=OUT/f"{key}.json"; p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+"\n")
    r=subprocess.run([sys.executable,'mbp/examples/professional-design-capability-alpha-05/verify_design.py',str(p),str(BRIEF),str(OUT/f"{key}-verification.json")],capture_output=True,text=True)
    print(key, r.stdout.strip()[:120], r.stderr.strip()[:200])
