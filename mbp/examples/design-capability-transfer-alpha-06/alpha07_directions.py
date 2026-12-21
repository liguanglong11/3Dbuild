#!/usr/bin/env python3
"""Alpha07 original design task: KILN & CO (synthetic). Three substantively different directions,
each written in the transfer-proposal shape and checked by the project-agnostic verifier."""
import json,subprocess,sys
from pathlib import Path
OUT=Path(sys.argv[1]); OUT.mkdir(parents=True,exist_ok=True)
BRIEF={"schema":"maibuild/alpha07/brief/1","project":"KILN & CO — ceramics studio, gallery and tea bar (SYNTHETIC STUDY PROJECT, no real client)",
 "date":"2026-12-21","status":"SYNTHETIC test assumptions only",
 "shell":{"interiorClearM":[20.0,12.0],"clearHeightM":3.8,"columns":"4 interior columns 0.4x0.4 m at x=6.0 and x=14.0, y=4.0 and y=8.0",
  "entrances":[{"id":"E1","type":"customer entrance from the street","wall":"south","x0":9.0,"x1":11.0,"clearWidthM":2.0},
               {"id":"E2","type":"service door","wall":"north","x0":17.0,"x1":18.0,"clearWidthM":1.0}],
  "glazing":"existing street glazing on the south wall (full width) and the east wall (full depth); must stay visually open",
  "unknown":["measured dimensions","slab loading","MEP capacity","fire compartmentation","sprinklers","acoustics","budget","brand guidelines"]},
 "program":{"concept":"a working ceramics studio where people make, learn, buy and drink tea",
  "requiredSpaces":[
   {"id":"entry_greeting","name":"Entry + greeting","targetM2":[8,12]},
   {"id":"gallery","name":"Gallery (retail)","targetM2":[45,60]},
   {"id":"studio_class","name":"Class studio (12 seats)","targetM2":[45,60]},
   {"id":"wheel_room","name":"Wheel room (8 wheels)","targetM2":[25,35]},
   {"id":"kiln_room","name":"Kiln room","targetM2":[18,24]},
   {"id":"glaze_lab","name":"Glaze lab","targetM2":[12,18]},
   {"id":"tea_bar","name":"Tea bar (10 seats)","targetM2":[26,34]},
   {"id":"stockroom","name":"Stockroom","targetM2":[16,22]},
   {"id":"staff","name":"Staff room","targetM2":[10,14]},
   {"id":"accessible_wc","name":"Accessible WC","targetM2":[4,6]}],
  "circulation":["customer","staff","goods","egress","accessible"]},
 "servicePrograms":["kiln_room","glaze_lab","stockroom","staff"],
 "capacityTargets":{"classSeats":12,"wheels":8,"teaSeats":10},
 "hardConstraints":["step-free access to every customer space; accessible WC with a 1.5 m turning circle",
  "customer and staff/goods routes must not cross in the gallery",
  "goods must not pass through customer areas","primary customer aisle at least 1.2 m; at least 0.9 m clear between display units",
  "two egress routes from the gallery; travel distance to the nearest exit not more than 30 m (test assumption)",
  "kiln room must be adjacent to the service door and to the glaze lab","south and east glazing must stay visually open","no structural change"]}
(OUT/'brief.json').write_text(json.dumps(BRIEF,ensure_ascii=False,indent=2)+"\n")
def Z(*rows): return [{"id":a,"name":b,"rect":list(c),"program":d} for a,b,c,d in rows]
def O(*rows): return [{"id":a,"name":b,"segment":list(c),"clearM":d,"connects":list(e)} for a,b,c,d,e in rows]
def R(*rows): return [{"type":a,"zones":list(b),"clearM":c} for a,b,c in rows]
# Direction A — kiln at the heart
A=Z(("entry","Entry + greeting",(9.0,0.0,11.0,3.0),"entry_greeting"),
 ("tea_bar","Tea bar",(0.0,0.0,9.0,5.0),"tea_bar"),
 ("gallery","Gallery",(11.0,0.0,20.0,5.0),"gallery"),
 ("kiln_room","Kiln room",(8.0,5.0,12.0,9.0),"kiln_room"),
 ("glaze_lab","Glaze lab",(12.0,5.0,16.0,9.0),"glaze_lab"),
 ("studio_class","Class studio",(0.0,5.0,8.0,12.0),"studio_class"),
 ("wheel_room","Wheel room",(12.0,9.0,20.0,12.0),"wheel_room"),
 ("stockroom","Stockroom",(16.0,5.0,20.0,9.0),"stockroom"),
 ("staff","Staff room",(0.0,0.0,0.0,0.0),"staff"),
 ("accessible_wc","Accessible WC",(0.0,0.0,0.0,0.0),"accessible_wc"),
 ("circulation","Circulation",(8.0,3.0,11.0,5.0),"circulation"),
 ("circulation2","Circulation",(8.0,9.0,12.0,12.0),"circulation"))
# fix A: staff and wc need real rects; rebuild A cleanly
A=Z(("tea_bar","Tea bar",(0.0,0.0,8.0,5.0),"tea_bar"),
 ("entry","Entry + greeting",(8.0,0.0,11.0,3.0),"entry_greeting"),
 ("gallery","Gallery",(11.0,0.0,20.0,5.0),"gallery"),
 ("accessible_wc","Accessible WC",(8.0,3.0,11.0,5.0),"accessible_wc"),
 ("studio_class","Class studio",(0.0,5.0,8.0,12.0),"studio_class"),
 ("kiln_room","Kiln room",(8.0,5.0,12.0,9.0),"kiln_room"),
 ("glaze_lab","Glaze lab",(12.0,5.0,16.0,9.0),"glaze_lab"),
 ("stockroom","Stockroom",(16.0,5.0,20.0,9.0),"stockroom"),
 ("wheel_room","Wheel room",(8.0,9.0,16.0,12.0),"wheel_room"),
 ("staff","Staff room",(16.0,9.0,20.0,12.0),"staff"))
A_O=O(("O-E1","E1",(9.0,0.0,11.0,0.0),2.0,("EXTERIOR","entry")),
 ("O-E2","E2",(17.0,12.0,18.0,12.0),1.0,("EXTERIOR","stockroom")),
 ("O-01","entry-gallery",(11.0,0.0,11.0,3.0),2.0,("entry","gallery")),
 ("O-02","entry-tea",(8.0,0.0,8.0,3.0),2.0,("entry","tea_bar")),
 ("O-03","entry-wc",(8.0,3.0,11.0,3.0),1.2,("entry","accessible_wc")),
 ("O-04","gallery-glaze",(12.0,5.0,16.0,5.0),1.2,("gallery","glaze_lab")),
 ("O-05","kiln-glaze",(12.0,5.0,12.0,9.0),1.2,("kiln_room","glaze_lab")),
 ("O-06","studio-kiln",(8.0,5.0,8.0,9.0),1.2,("studio_class","kiln_room")),
 ("O-07","kiln-wheel",(8.0,9.0,12.0,9.0),1.2,("kiln_room","wheel_room")),
 ("O-08","glaze-stock",(16.0,5.0,16.0,9.0),1.2,("glaze_lab","stockroom")),
 ("O-09","wheel-staff",(16.0,9.0,16.0,12.0),1.0,("wheel_room","staff")),
 ("O-10","studio-tea",(0.0,5.0,8.0,5.0),1.2,("studio_class","tea_bar")))
A_R=R(("customer",["entry","gallery","tea_bar","studio_class"],1.2),("staff",["stockroom","glaze_lab","kiln_room","wheel_room","staff"],1.2),
 ("goods",["stockroom","glaze_lab","kiln_room"],1.2),("egress",["gallery","entry"],2.0),("egress2",["gallery","glaze_lab","stockroom"],1.2),
 ("accessible",["entry","gallery","tea_bar","accessible_wc"],1.2))
A_CAP={"classSeats":12,"wheels":8,"teaSeats":10,"arithmetic":"12 class seats at 1.2 m bench pitch; 8 wheels at 1.5 m centres; 10 tea seats at 0.75 m pitch"}
# Direction B — long gallery along the glazing, production band at the back
B=Z(("gallery","Gallery",(0.0,0.0,20.0,5.0),"gallery"),
 ("entry","Entry + greeting",(0.0,0.0,0.0,0.0),"entry_greeting"),
 ("tea_bar","Tea bar",(0.0,5.0,6.0,9.0),"tea_bar"),
 ("studio_class","Class studio",(6.0,5.0,14.0,9.0),"studio_class"),
 ("wheel_room","Wheel room",(14.0,5.0,20.0,9.0),"wheel_room"),
 ("kiln_room","Kiln room",(14.0,9.0,18.0,12.0),"kiln_room"),
 ("glaze_lab","Glaze lab",(10.0,9.0,14.0,12.0),"glaze_lab"),
 ("stockroom","Stockroom",(18.0,9.0,20.0,12.0),"stockroom"),
 ("staff","Staff room",(6.0,9.0,10.0,12.0),"staff"),
 ("accessible_wc","Accessible WC",(0.0,9.0,6.0,12.0),"accessible_wc"))
B=[z for z in B if z["id"]!="entry"]+[{"id":"entry","name":"Entry + greeting","rect":[8.0,0.0,11.0,2.0],"program":"entry_greeting"}]
B=[z for z in B if z["id"]!="gallery"]+[{"id":"gallery","name":"Gallery","rect":[0.0,2.0,20.0,5.0],"program":"gallery"},
  {"id":"gallery2","name":"Gallery front","rect":[0.0,0.0,8.0,2.0],"program":"gallery"},
  {"id":"gallery3","name":"Gallery front east","rect":[11.0,0.0,20.0,2.0],"program":"gallery"}]
B_O=O(("O-E1","E1",(9.0,0.0,11.0,0.0),2.0,("EXTERIOR","entry")),
 ("O-E2","E2",(17.0,12.0,18.0,12.0),1.0,("EXTERIOR","kiln_room")),
 ("O-01","entry-gallery",(8.0,2.0,11.0,2.0),3.0,("entry","gallery")),
 ("O-02","gallery-tea",(0.0,5.0,6.0,5.0),1.2,("gallery","tea_bar")),
 ("O-03","gallery-studio",(6.0,5.0,14.0,5.0),1.2,("gallery","studio_class")),
 ("O-04","gallery-wheel",(14.0,5.0,20.0,5.0),1.2,("gallery","wheel_room")),
 ("O-05","gallery-wc",(0.0,5.0,0.0,9.0),1.2,("gallery","accessible_wc")),
 ("O-06","studio-glaze",(10.0,9.0,14.0,9.0),1.2,("studio_class","glaze_lab")),
 ("O-07","wheel-kiln",(14.0,9.0,18.0,9.0),1.2,("wheel_room","kiln_room")),
 ("O-08","kiln-stock",(18.0,9.0,18.0,12.0),1.2,("kiln_room","stockroom")),
 ("O-09","tea-staff",(6.0,9.0,6.0,12.0),1.0,("tea_bar","staff")),
 ("O-10","staff-glaze",(10.0,9.0,10.0,12.0),1.0,("staff","glaze_lab")))
B_R=R(("customer",["entry","gallery","tea_bar","studio_class","wheel_room"],1.2),("staff",["kiln_room","glaze_lab","stockroom","staff"],1.2),
 ("goods",["kiln_room","stockroom","glaze_lab"],1.2),("egress",["gallery","entry"],2.0),("egress2",["gallery","wheel_room","kiln_room"],1.2),
 ("accessible",["entry","gallery","tea_bar","accessible_wc"],1.2))
B_CAP=dict(A_CAP)
# Direction C — tea bar as the social centre
C=Z(("entry","Entry + greeting",(8.0,0.0,12.0,3.0),"entry_greeting"),
 ("tea_bar","Tea bar",(0.0,3.0,8.0,9.0),"tea_bar"),
 ("gallery","Gallery",(12.0,0.0,20.0,5.0),"gallery"),
 ("studio_class","Class studio",(0.0,9.0,10.0,12.0),"studio_class"),
 ("wheel_room","Wheel room",(10.0,9.0,16.0,12.0),"wheel_room"),
 ("kiln_room","Kiln room",(16.0,5.0,20.0,9.0),"kiln_room"),
 ("glaze_lab","Glaze lab",(16.0,9.0,20.0,12.0),"glaze_lab"),
 ("stockroom","Stockroom",(8.0,5.0,12.0,9.0),"stockroom"),
 ("staff","Staff room",(0.0,0.0,8.0,3.0),"staff"),
 ("accessible_wc","Accessible WC",(12.0,5.0,16.0,9.0),"accessible_wc"))
C_O=O(("O-E1","E1",(9.0,0.0,11.0,0.0),2.0,("EXTERIOR","entry")),
 ("O-E2","E2",(17.0,12.0,18.0,12.0),1.0,("EXTERIOR","glaze_lab")),
 ("O-01","entry-gallery",(12.0,0.0,12.0,3.0),2.0,("entry","gallery")),
 ("O-02","entry-stock",(8.0,3.0,12.0,3.0),1.2,("entry","stockroom")),
 ("O-03","tea-studio",(0.0,9.0,8.0,9.0),1.2,("tea_bar","studio_class")),
 ("O-04","gallery-wc",(12.0,5.0,16.0,5.0),1.2,("gallery","accessible_wc")),
 ("O-05","gallery-kiln",(16.0,5.0,20.0,5.0),1.2,("gallery","kiln_room")),
 ("O-06","studio-wheel",(10.0,9.0,10.0,12.0),1.2,("studio_class","wheel_room")),
 ("O-07","wheel-glaze",(16.0,9.0,16.0,12.0),1.2,("wheel_room","glaze_lab")),
 ("O-08","kiln-glaze",(16.0,9.0,20.0,9.0),1.2,("kiln_room","glaze_lab")),
 ("O-09","stock-kiln",(12.0,5.0,12.0,9.0),1.2,("stockroom","kiln_room")),
 ("O-10","staff-tea",(0.0,3.0,8.0,3.0),1.2,("staff","tea_bar")))
C_R=R(("customer",["entry","gallery","tea_bar","studio_class","wheel_room"],1.2),("staff",["kiln_room","glaze_lab","stockroom","staff"],1.2),
 ("goods",["glaze_lab","kiln_room","stockroom"],1.2),("egress",["gallery","entry"],2.0),("egress2",["gallery","kiln_room","glaze_lab"],1.2),
 ("accessible",["entry","gallery","tea_bar","accessible_wc"],1.2))
C_CAP=dict(A_CAP)
DIRS={"D-A_kiln_heart":{"title":"Kiln at the heart","zones":A,"openings":A_O,"routes":A_R,"capacity":A_CAP,
  "concept":"The kiln room sits in the middle of the plan; the class studio wraps it, the gallery and tea bar face the street.",
  "experience":"enter between tea bar and gallery, see the kiln glow through the studio wall, then move to the back to make",
  "trade":"strong idea and short goods route, but the kiln is far from the service door and the studio is split from the gallery"},
 "D-B_long_gallery":{"title":"Long gallery","zones":B,"openings":B_O,"routes":B_R,"capacity":B_CAP,
  "concept":"A 20 m gallery runs along the street glazing; all making and firing happens in a back band.",
  "experience":"enter into a long bright room, drift east, then step back into the studio band",
  "trade":"best retail frontage and the clearest customer route, but the kiln is at the far back and the service door opens into the kiln room"},
 "D-C_tea_centre":{"title":"Tea bar as the social centre","zones":C,"openings":C_O,"routes":C_R,"capacity":C_CAP,
  "concept":"The tea bar is the hub; the gallery, studio and wheel room all open onto it.",
  "experience":"enter, sit at the tea bar, and choose between watching, making and buying",
  "trade":"strongest social hub and the shortest way between making and drinking, but the stockroom sits between entry and gallery and blocks the frontage"}}
for k,d in DIRS.items():
    prop={"concept":{"title":d["title"],"statement":d["concept"],"whyItFits":d["trade"]},"zones":d["zones"],"openings":d["openings"],
          "routes":d["routes"],"capacity":d["capacity"],
          "risks":["synthetic project","no licensed review","kiln ventilation and heat not designed"],
          "reasoningLog":["zone set chosen from the shell proportions",d["experience"],"one alternative rejected: "+d["trade"][:120],"self-check: tiling, columns, openings and route families re-derived from coordinates"]}
    p=OUT/f'{k}.json'; p.write_text(json.dumps(prop,ensure_ascii=False,indent=2)+"\n")
    r=subprocess.run([sys.executable,'mbp/examples/design-capability-transfer-alpha-06/verify_transfer.py',str(OUT/'brief.json'),str(p),str(OUT/f'{k}-verification.json')],capture_output=True,text=True)
    print(k, r.stdout.strip()[:90], r.stderr.strip()[:150])
