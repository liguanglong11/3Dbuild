#!/usr/bin/env python3
"""Alpha08 final design data for KILN & CO (synthetic study project).
Emits design.json used by the drawing generator, the Blender builder and the gates."""
import json,sys
from pathlib import Path
L,D,H=20.0,12.0,3.8
ZONES=[("tea_bar","Tea bar",(0.0,0.0,6.5,5.0),"tea_bar","guest"),
 ("circulation_front","Front circulation",(6.5,0.0,8.0,5.0),"circulation","circulation"),
 ("entry","Entry + greeting",(8.0,0.0,11.0,3.0),"entry_greeting","guest"),
 ("accessible_wc","Accessible WC",(8.0,3.0,11.0,5.0),"accessible_wc","guest"),
 ("gallery","Gallery",(11.0,0.0,20.0,5.0),"gallery","guest"),
 ("studio_class","Class studio",(0.0,5.0,8.0,12.0),"studio_class","guest"),
 ("kiln_room","Kiln room",(8.0,5.0,12.5,9.0),"kiln_room","boh"),
 ("glaze_lab","Glaze lab",(12.5,5.0,16.0,9.0),"glaze_lab","boh"),
 ("stockroom","Stockroom",(16.0,5.0,20.0,9.0),"stockroom","boh"),
 ("wheel_room","Wheel room",(8.0,9.0,16.5,12.0),"wheel_room","guest"),
 ("staff","Staff room",(16.5,9.0,20.0,12.0),"staff","boh")]
OPEN=[("O-E1","E1",(9.0,0.0,11.0,0.0),2.0,("EXTERIOR","entry"),"entrance"),
 ("O-E2","E2",(17.0,12.0,18.0,12.0),1.0,("EXTERIOR","stockroom"),"entrance"),
 ("O-01","entry-gallery",(11.0,0.0,11.0,3.0),2.0,("entry","gallery"),"open"),
 ("O-02a","entry-front",(8.0,0.0,8.0,3.0),2.0,("entry","circulation_front"),"open"),
 ("O-02b","front-tea",(6.5,0.0,6.5,5.0),1.5,("circulation_front","tea_bar"),"open"),
 ("O-03","entry-wc",(8.0,3.0,11.0,3.0),1.2,("entry","accessible_wc"),"door"),
 ("O-04","gallery-glaze",(12.5,5.0,16.0,5.0),1.2,("gallery","glaze_lab"),"door"),
 ("O-05b","kiln-glaze",(12.5,5.0,12.5,9.0),1.2,("kiln_room","glaze_lab"),"door"),
 ("O-06","studio-kiln",(8.0,5.0,8.0,9.0),1.2,("studio_class","kiln_room"),"door"),
 ("O-07","kiln-wheel",(8.0,9.0,12.5,9.0),1.2,("kiln_room","wheel_room"),"door"),
 ("O-08b","glaze-stock",(16.0,5.0,16.0,9.0),1.2,("glaze_lab","stockroom"),"door"),
 ("O-09","wheel-staff",(16.5,9.0,16.5,12.0),1.0,("wheel_room","staff"),"door"),
 ("O-11","studio-wheel",(8.0,9.0,8.0,12.0),1.2,("studio_class","wheel_room"),"open"),
 ("O-12","staff-stock",(16.5,9.0,20.0,9.0),1.2,("staff","stockroom"),"door")]
ROUTES=[("customer",["entry","gallery","circulation_front","tea_bar"],1.2),("customer2",["entry","gallery","studio_class","wheel_room"],1.2),
 ("staff",["stockroom","glaze_lab","kiln_room","staff"],1.2),("goods",["stockroom","glaze_lab","kiln_room"],1.2),
 ("egress",["gallery","entry"],2.0),("egress",["studio_class","wheel_room","kiln_room","glaze_lab","stockroom"],1.2),
 ("accessible",["entry","gallery","tea_bar","accessible_wc"],1.2)]
# furniture: (zone, kind, x, y, w, d, h, rot)
F=[]
def add(z,k,x,y,w,d,h,rot=0): F.append({"zone":z,"kind":k,"x":x,"y":y,"w":w,"d":d,"h":h,"rot":rot})
for i in range(2): add("studio_class","bench",2.5+i*3.4,7.2,3.0,0.75,0.9)
for i in range(6): add("studio_class","stool",1.35+i*0.55,6.5,0.36,0.36,0.5)
for i in range(6): add("studio_class","stool",1.35+i*0.55,7.9,0.36,0.36,0.5)
add("studio_class","shelf",3.0,11.6,5.6,0.4,2.0); add("studio_class","sink",0.9,5.6,1.2,0.6,0.9)
for i in range(5): add("wheel_room","wheel",9.2+i*1.5,10.3,0.6,0.8,0.6)
for i in range(3): add("wheel_room","wheel",9.2+i*1.5,11.5,0.6,0.8,0.6)
add("wheel_room","shelf",15.9,11.6,0.5,2.0,2.0) if False else None
add("kiln_room","kiln",9.0,7.6,1.2,1.0,1.8); add("kiln_room","kiln",10.8,7.6,1.2,1.0,1.8)
add("kiln_room","shelf",10.1,8.7,3.6,0.4,2.0)
add("glaze_lab","bench",14.2,7.2,2.4,0.75,0.9); add("glaze_lab","shelf",14.2,8.7,2.8,0.4,2.0)
for i in range(3): add("stockroom","rack",17.9,5.6+i*1.1,3.2,0.5,2.0)
add("staff","table",18.2,10.8,1.4,0.8,0.75); add("staff","chair",17.6,10.8,0.45,0.45,0.85); add("staff","chair",18.8,10.8,0.45,0.45,0.85)
add("staff","locker",19.8,11.1,0.4,1.6,1.9)
add("accessible_wc","wc",8.6,4.4,0.7,0.5,0.45); add("accessible_wc","basin",10.3,4.6,0.5,0.4,0.85)
add("tea_bar","counter",3.25,3.6,5.3,0.6,1.05); add("tea_bar","backbar",3.25,4.4,5.3,0.4,2.1)
for i in range(10): add("tea_bar","stool",0.95+i*0.5,3.0,0.36,0.36,0.75)
add("tea_bar","table",1.6,1.2,0.9,0.9,0.75); add("tea_bar","table",4.4,1.2,0.9,0.9,0.75)
add("tea_bar","chair",1.6,0.5,0.45,0.45,0.85); add("tea_bar","chair",4.4,0.5,0.45,0.45,0.85)
for i in range(4): add("gallery","plinth",12.0+i*1.9,1.2,0.6,0.6,0.9)
for i in range(3): add("gallery","plinth",12.6+i*2.4,3.6,0.6,0.6,1.1)
add("gallery","table",17.5,2.4,2.4,0.9,0.75)
add("gallery","shelf",15.4,4.6,8.0,0.4,2.2)
add("entry","desk",8.6,2.4,1.2,0.6,1.1)
for i,(x,y) in enumerate([(6.2,0.6),(19.4,0.6),(19.4,4.4),(0.6,4.6),(7.6,4.6)]): add("plant","plant",x,y,0.45,0.45,1.6)
LIGHTS=[("gallery","track",[(12.0+i*2.0,2.4) for i in range(4)],3000,300),
 ("studio_class","linear",[(2.5,7.2),(5.5,7.2)],4000,500),
 ("wheel_room","linear",[(10.0,10.6),(14.0,10.6)],4000,500),
 ("tea_bar","pendant",[(1.2+i*1.0,3.6) for i in range(5)],2700,200),
 ("kiln_room","bulkhead",[(10.0,7.0)],4000,200),
 ("glaze_lab","linear",[(14.2,7.2)],4000,400),
 ("entry","pendant",[(9.5,1.5)],2700,250),
 ("accessible_wc","downlight",[(9.5,4.0)],3000,200),
 ("staff","linear",[(18.2,10.8)],3000,300),
 ("stockroom","bulkhead",[(18.0,7.0)],4000,150)]
CAMS={"hero":((9.6,0.6,1.55),(16.5,4.2,1.25),22),"entry":((9.8,0.3,1.55),(13.5,3.6,1.3),24),
 "studio":((1.0,5.6,1.55),(6.5,9.5,1.1),22),"gallery":((19.4,0.8,1.5),(13.0,3.4,1.1),24),
 "tea":((6.2,1.0,1.45),(1.5,3.8,1.1),26),"detail":((12.6,1.9,1.25),(12.0,1.2,0.95),50),
 "axon":((24.0,-9.0,17.0),(10.0,6.0,0.5),30)}
MATERIALS=[("floor_gallery","Polished concrete, sealed","hard-wearing, reflective","slip rating unverified"),
 ("floor_studio","Sealed concrete with wet-area falls","washable","drain positions unknown"),
 ("wall","Lime plaster, warm white","light bounce","substrate unknown"),
 ("wall_kiln","Fire-rated board","heat","fire rating not designed"),
 ("bench","Birch ply on steel frame","work surface","load capacity"),
 ("tea_counter","Solid oak 40 mm","warmth","maintenance"),
 ("ceramic","Glazed stoneware","product","food safety"),
 ("plant","Foliage","life","maintenance")]
def build():
    return {"schema":"maibuild/alpha08/design/1","date":"2026-12-21",
     "project":{"name":"KILN & CO — ceramics studio, gallery and tea bar (SYNTHETIC STUDY)"},
     "shell":{"L":L,"D":D,"H":H,"columns":[[6.0,4.0],[14.0,4.0],[6.0,8.0],[14.0,8.0]],"colSize":0.4,"shaft":[0,0,0,0],
      "E1":{"wall":"south","x0":9.0,"x1":11.0,"clear":2.0},"E2":{"wall":"north","x0":17.0,"x1":18.0,"clear":1.0},
      "eastGlazing":{"x":20.0,"y0":0,"y1":12,"mullion":2.5}},
     "concept":{"title":"Kiln at the heart","statement":"The kiln room sits at the centre of the plan and glows through a glazed wall; the class studio wraps it, the gallery and tea bar face the street.",
      "whyItFits":"A 20 m shell with one street front and one service door is organised by the kiln as the thermal and visual heart: customers see the firing before they see the shop.",
      "experienceSequence":["arrive between the tea bar and the gallery","see the kiln glow through the studio wall","move back to the class studio and wheel room","return to the gallery to buy"]},
     "zones":{z[0]:{"name":z[1],"rect":list(z[2]),"program":z[3],"kind":z[4]} for z in ZONES},
     "openings":[{"id":o[0],"name":o[1],"segment":list(o[2]),"clearM":o[3],"connects":list(o[4]),"type":o[5]} for o in OPEN],
     "routes":[{"type":r[0],"zones":r[1],"clearM":r[2]} for r in ROUTES],
     "furniture":F,"lights":[{"zone":l[0],"type":l[1],"points":l[2],"kelvin":l[3],"lux":l[4]} for l in LIGHTS],
     "cameras":{k:{"loc":v[0],"target":v[1],"lens":v[2]} for k,v in CAMS.items()},
     "seating":{"studio_class":{"tables":[(1.35+i*0.55,6.5,1,"stool") for i in range(6)]+[(1.35+i*0.55,7.9,1,"stool") for i in range(6)],"note":"12 class seats"},
      "wheel_room":{"tables":[(9.2+i*1.5,10.3,1,"stool") for i in range(5)]+[(9.2+i*1.5,11.5,1,"stool") for i in range(3)],"note":"8 wheels"},
      "tea_bar":{"tables":[(0.95+i*0.5,3.0,1,"stool") for i in range(10)],"note":"10 tea seats"}},
     "materials":[{"element":m[0],"material":m[1],"rationale":m[2],"risk":m[3]} for m in MATERIALS],
     "lighting":[{"zone":l[0],"strategy":f"{l[1]} {l[3]}K","fixture":l[1],"targetLux":str(l[4])} for l in LIGHTS],
     "ffe":[{"item":f["kind"],"zone":f["zone"],"sizeM":f"{f['w']:.2f} x {f['d']:.2f} x {f['h']:.2f}","quantity":1} for f in F],
     "risks":["synthetic project; no client, no survey, no budget","kiln ventilation, heat and fire separation not designed","no licensed review of any kind"],
     "decisions":[{"id":"D-08","title":"Direction A deepened","status":"DECIDED by the agent","detail":"Kiln-at-the-heart direction from Alpha07 was deepened rather than replaced: the kiln wall is glazed so the firing is visible from the studio and the gallery.","alternatives":["long gallery","tea bar centre"]}]}
if __name__=="__main__":
    out=Path(sys.argv[1]); out.write_text(json.dumps(build(),ensure_ascii=False,indent=2)+"\n")
    print("design written",out,"zones",len(ZONES),"furniture",len(F))
