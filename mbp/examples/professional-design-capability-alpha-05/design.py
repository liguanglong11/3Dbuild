#!/usr/bin/env python3
"""EMBER & TIDE — Alpha05 design definition (SYNTHETIC study project).
Single source of truth for zones, openings, routes, furniture, materials, lighting.
All numbers are design assumptions unless marked as brief-given."""
import json, math
from pathlib import Path

SHELL = {"L": 28.0, "D": 15.0, "H": 4.2,
         "columns": [[7.0,5.0],[14.0,5.0],[21.0,5.0],[7.0,10.0],[14.0,10.0],[21.0,10.0]],
         "colSize": 0.5, "shaft": [0.0,0.0,1.5,1.5],
         "E1": {"wall":"north","x0":6.0,"x1":8.0,"clear":2.0},
         "E2": {"wall":"south","x0":24.0,"x1":25.2,"clear":1.2},
         "eastGlazing": {"x":28.0,"y0":0.0,"y1":15.0,"mullion":2.5}}

# id, name, rect(x0,y0,x1,y1), programId, kind
ZONES = [
 ("shaft_existing","Existing service shaft",(0.0,0.0,1.5,1.5),"obstacle","obstacle"),
 ("boh_plant","Plant / electrical room (assumption)",(0.0,1.5,1.5,5.3),"assumption","boh"),
 ("staff","Staff corridor + staff WC + lockers",(1.5,0.0,5.6,5.3),"staff","boh"),
 ("back_kitchen","Back kitchen (hot line + prep)",(5.6,0.0,14.6,5.3),"back_kitchen","boh"),
 ("storage","Cold + dry storage",(14.6,0.0,18.2,5.3),"storage","boh"),
 ("dishwash","Dish / pot wash",(18.2,0.0,20.7,5.3),"dishwash","boh"),
 ("goods_in","Goods in / receiving",(20.7,0.0,25.6,5.3),"circulation","circulation"),
 ("waste_yard","Waste + crate yard (assumption)",(25.6,0.0,28.0,5.3),"assumption","boh"),
 ("restrooms","Guest restrooms incl. accessible WC",(0.0,5.3,5.0,9.75),"restrooms","guest"),
 ("service_corridor","Service corridor",(5.0,5.3,16.8,6.5),"circulation","circulation"),
 ("show_kitchen","Open show kitchen / pass",(5.0,6.5,16.8,8.55),"show_kitchen","boh"),
 ("service_aisle","Service aisle at the pass",(5.0,8.55,16.8,9.75),"circulation","circulation"),
 ("main_dining_a","Main dining (east bay)",(16.8,5.3,22.0,9.75),"main_dining","guest"),
 ("private_dining","Private dining room",(22.0,5.3,28.0,9.75),"private_dining","guest"),
 ("bar","Bar (12 seats)",(0.0,9.75,9.5,12.4),"bar","guest"),
 ("waiting_lounge","Waiting lounge",(0.0,12.4,4.8,15.0),"waiting_lounge","guest"),
 ("entry_host","Entry + host",(4.8,12.4,9.5,15.0),"entry_host","guest"),
 ("main_dining_b","Main dining (north bay)",(9.5,9.75,28.0,15.0),"main_dining","guest"),
]
# openings: id, x0,y0,x1,y1 (centre line segment), clear width, connects (zoneA, zoneB), type
OPENINGS = [
 ("O-E1","E1 guest entrance",(6.0,15.0,8.0,15.0),2.0,("EXTERIOR","entry_host"),"entrance"),
 ("O-E2","E2 service entrance",(24.0,0.0,25.2,0.0),1.2,("EXTERIOR","goods_in"),"entrance"),
 ("O-01","host to dining",(9.5,12.4,9.5,15.0),2.6,("entry_host","main_dining_b"),"open"),
 ("O-02","lounge to entry",(4.8,12.4,4.8,15.0),2.6,("waiting_lounge","entry_host"),"open"),
 ("O-03","bar to entry",(4.8,12.4,9.5,12.4),4.7,("bar","entry_host"),"open"),
 ("O-04","bar to dining",(9.5,9.75,9.5,12.4),2.65,("bar","main_dining_b"),"open"),
 ("O-05","WC lobby to bar",(0.0,9.75,5.0,9.75),1.6,("restrooms","bar"),"door"),
 ("O-06","dining A to dining B",(16.8,9.75,22.0,9.75),5.2,("main_dining_a","main_dining_b"),"open"),
 ("O-07","private to dining B",(22.0,9.75,28.0,9.75),2.0,("private_dining","main_dining_b"),"door"),
 ("O-08","service aisle to dining B",(9.5,9.75,16.8,9.75),1.2,("service_aisle","main_dining_b"),"opening"),
 ("O-09","service aisle to dining A",(16.8,8.55,16.8,9.75),1.2,("service_aisle","main_dining_a"),"opening"),
 ("O-10","pass to service aisle",(5.0,8.55,16.8,8.55),11.8,("show_kitchen","service_aisle"),"open"),
 ("O-11","corridor to pass",(5.0,6.5,16.8,6.5),11.8,("service_corridor","show_kitchen"),"open"),
 ("O-12","kitchen to corridor",(5.6,5.3,14.6,5.3),1.4,("back_kitchen","service_corridor"),"door"),
 ("O-14","storage to kitchen",(14.6,0.0,14.6,5.3),1.2,("storage","back_kitchen"),"door"),
 ("O-15","storage to dishwash",(18.2,0.0,18.2,5.3),1.2,("storage","dishwash"),"door"),
 ("O-16","dishwash to goods",(20.7,0.0,20.7,5.3),1.2,("dishwash","goods_in"),"door"),
 ("O-17","staff to kitchen",(5.6,0.0,5.6,5.3),1.0,("staff","back_kitchen"),"door"),
 ("O-18","waste to goods",(25.6,0.0,25.6,5.3),1.2,("waste_yard","goods_in"),"door"),
 ("O-19","staff to plant room",(1.5,1.5,1.5,5.3),0.9,("staff","boh_plant"),"door"),
]
# routes: type, list of zone ids in order, declared clear width
ROUTES = [
 ("guest",["entry_host","main_dining_b","main_dining_a","private_dining"],1.2),
 ("guest_wc",["entry_host","bar","restrooms"],1.2),
 ("service",["back_kitchen","service_corridor","show_kitchen","service_aisle","main_dining_b"],1.2),
 ("service_east",["service_aisle","main_dining_a"],1.2),
 ("goods",["goods_in","dishwash","storage","back_kitchen"],1.2),
 ("egress_1",["main_dining_b","entry_host"],2.0),
 ("egress_2",["main_dining_b","service_aisle","service_corridor","back_kitchen","storage","dishwash","goods_in"],1.2),
 ("accessible",["entry_host","main_dining_b","bar","restrooms"],1.2),
]
# seat plan: zone, tables(list of (x,y,seats,kind)), chair-back clearance, aisle
SEATING = {
 "main_dining_b": {"tables":[(11.0,11.45,4,"square"),(13.5,11.45,4,"square"),(16.0,11.45,4,"square"),(18.5,11.45,4,"square"),
                            (11.0,13.35,2,"two"),(13.5,13.35,2,"two"),(16.0,13.35,2,"two"),(18.5,13.35,2,"two"),
                            (21.5,11.45,4,"square"),(24.0,11.45,4,"square"),(26.3,11.45,2,"two"),
                            (21.5,13.35,4,"square"),(24.0,13.35,4,"square"),(26.3,13.35,2,"two")],
                  "note":"4-seat tables 0.9x0.9 m, 2-seat 0.9x0.6 m; rows 1.9 m apart centre to centre"},
 "main_dining_a": {"tables":[(18.5,7.2,4,"square"),(20.5,7.2,4,"square"),(18.5,8.9,2,"two"),(20.5,8.9,2,"two")],
                  "note":"east bay, window side; service opening O-09 on the west edge"},
 "private_dining": {"tables":[(24.2,7.45,12,"long")],"note":"single 4.2x1.1 m table, 12 seats"},
 "bar": {"tables":[(0.9,11.45,1,"stool"),(1.65,11.45,1,"stool"),(2.4,11.45,1,"stool"),(3.15,11.45,1,"stool"),(3.9,11.45,1,"stool"),(4.65,11.45,1,"stool"),
                   (5.4,11.45,1,"stool"),(6.15,11.45,1,"stool"),(6.9,11.45,1,"stool"),(7.65,11.45,1,"stool"),(8.4,11.45,1,"stool"),(9.15,11.45,1,"stool")],
         "note":"counter 8.6 m x 0.6 m at 1.05 m height, 0.75 m stool pitch, back bar 0.4 m deep"},
}
MATERIALS = [
 ("floor_guest","Honed basalt stone 600x600","durable, slip-resistant, dark to ground the room","slip rating must be verified (R10+ assumed)"),
 ("floor_boh","Epoxy resin, coved","hygienic, washable","coving detail at walls"),
 ("floor_dining_inlay","Reclaimed oak boards, 120 mm","warmth under the dining tables","acclimatisation and finish schedule"),
 ("wall_guest","Lime plaster, warm white","soft bounce light, repairable","substrate condition unknown"),
 ("wall_boh","Hygienic PVC sheet","washable","joints and coving"),
 ("ceiling_guest","Acoustic plasterboard with 40 mm mineral wool","speech privacy in a 4.2 m room","acoustic performance not modelled"),
 ("ceiling_boh","Exposed services, painted","service access","MEP coordination not done"),
 ("bar_front","Charred oak slats on black MDF","tactile, hides the counter build-up","fire rating of the MDF must be confirmed"),
 ("bar_top","Honed stone 40 mm","drink service","stain resistance"),
 ("pass_front","Blackened steel + glazed tile","heat and wipe-down","heat build-up at the pass"),
 ("table_top","Solid oak 40 mm, oiled","warm, repairable","maintenance regime"),
 ("seating","Upholstered banquette + loose chairs","comfort for 2-hour dining","fire rating of the upholstery (assumed B1)"),
 ("lighting","Warm 2700K LED, CRI 90","food colour rendering","driver locations and dimming protocol"),
]
LIGHTING = [
 ("entry_host","Pendants 2x, 2700K, 300 lux at desk","pendant 300 mm, 12 W","300"),
 ("waiting_lounge","Floor lamp + wall wash","floor lamp 8 W, wall washer","150"),
 ("bar","Linear LED under counter + 6 pendants","pendant 250 mm, 9 W each","200"),
 ("main_dining_b","Pendant per table, dimmable","pendant 350 mm, 14 W each","180"),
 ("main_dining_a","Pendant per table","pendant 350 mm, 14 W","180"),
 ("private_dining","Linear pendant over the long table","linear 2.4 m, 36 W","220"),
 ("show_kitchen","Task LED 4000K at the pass","linear 1.2 m, 30 W x4","500"),
 ("back_kitchen","Task LED 4000K","linear 1.2 m, 30 W x8","500"),
 ("service_corridor","Bulkhead lights","bulkhead 12 W x4","150"),
 ("restrooms","Downlights + mirror light","downlight 10 W x6","200"),
]
FFE = [
 ("Dining table 4-seat","main_dining_b",'0.90 x 0.90 x 0.75',10),
 ("Dining table 2-seat","main_dining_b",'0.90 x 0.60 x 0.75',8),
 ("Dining chair","main_dining_b",'0.48 x 0.50 x 0.82',52),
 ("Dining table 4-seat","main_dining_a",'0.90 x 0.90 x 0.75',2),
 ("Dining table 2-seat","main_dining_a",'0.90 x 0.60 x 0.75',2),
 ("Dining chair","main_dining_a",'0.48 x 0.50 x 0.82',12),
 ("Long table 12-seat","private_dining",'4.20 x 1.10 x 0.75',1),
 ("Dining chair","private_dining",'0.48 x 0.50 x 0.82',12),
 ("Bar stool","bar",'0.40 x 0.40 x 0.75 seat',12),
 ("Bar counter","bar",'7.60 x 0.60 x 1.05',1),
 ("Lounge sofa","waiting_lounge",'2.20 x 0.90 x 0.72',1),
 ("Lounge chair","waiting_lounge",'0.80 x 0.80 x 0.72',2),
 ("Coffee table","waiting_lounge",'0.90 x 0.60 x 0.40',1),
 ("Host desk","entry_host",'1.60 x 0.60 x 1.10',1),
 ("Pass counter","show_kitchen",'11.80 x 0.90 x 0.90',1),
 ("Cooking range 6-burner","back_kitchen",'1.20 x 0.90 x 0.90',2),
 ("Combi oven","back_kitchen",'0.90 x 0.85 x 1.80',1),
 ("Prep bench","back_kitchen",'2.40 x 0.75 x 0.90',3),
 ("Dishwasher hood type","dishwash",'1.20 x 0.80 x 1.50',1),
 ("Pot wash sink","dishwash",'1.80 x 0.70 x 0.90',1),
 ("Cold room","storage",'2.40 x 2.00 x 2.20',1),
 ("Dry shelving","storage",'2.00 x 0.50 x 2.00',3),
 ("Staff locker","staff",'1.80 x 0.50 x 1.80',2),
 ("Accessible WC pan + basin","restrooms",'2.20 x 1.50 clear',1),
 ("WC cubicle","restrooms",'0.95 x 1.50',2),
]
CONCEPT = {
 "title": "Ember & Tide — one long room, one long counter",
 "statement": "A single 28 m room is organised by one continuous east-west counter: the bar at the west end, the open pass in the middle, and the private room at the east end. Guests enter at the north-west and move east along the glazing; staff move west-east along the south spine. The counter is the only place the two worlds touch.",
 "whyItFits": "The shell is a long, narrow, column-free-in-the-middle room with one guest door and one service door at opposite ends. The parti uses that length instead of fighting it, keeps the east glazing for the dining room, and puts every back-of-house function on the service door side.",
 "experienceSequence": ["arrive at the host desk under a low warm pendant","wait in the lounge with a view of the bar","move east along the glazing into the dining room","the open pass is visible across the room but never crossed","the private room closes the east end"],
}
RISKS = [
 "Program rebalancing D-01: five spaces are below the brief's minimum area because the brief's simultaneous minimums leave under 64 m2 for all circulation; needs client confirmation.",
 "East glazing is existing and unverified: solar gain, glare and heat loss are not modelled; a blind or film strategy is assumed but not designed.",
 "Kitchen exhaust, make-up air and grease trap routes are unknown; the shaft is assumed usable but not verified.",
 "Acoustic separation between the dining room and the open pass is not designed; a 4.2 m room with an open pass will be loud.",
 "All structure, fire, accessibility and MEP items are unverified and need licensed professionals.",
]

def rects():
    return {z[0]: {"name": z[1], "rect": list(z[2]), "program": z[3], "kind": z[4]} for z in ZONES}

def area(r): return (r[2]-r[0])*(r[3]-r[1])

def build():
    z = rects()
    return {"schema":"maibuild/alpha05/design/1","date":"2026-12-21","project":"EMBER & TIDE (synthetic study)","shell":SHELL,
            "concept":CONCEPT,"zones":z,"openings":[{"id":o[0],"name":o[1],"segment":list(o[2]),"clearM":o[3],"connects":list(o[4]),"type":o[5]} for o in OPENINGS],
            "routes":[{"type":r[0],"zones":r[1],"clearM":r[2]} for r in ROUTES],"seating":SEATING,
            "materials":[{"element":m[0],"material":m[1],"rationale":m[2],"risk":m[3]} for m in MATERIALS],
            "lighting":[{"zone":l[0],"strategy":l[1],"fixture":l[2],"targetLux":l[3]} for l in LIGHTING],
            "ffe":[{"item":f[0],"zone":f[1],"sizeM":f[2],"quantity":f[3]} for f in FFE],
            "risks":RISKS,
            "decisions":[{"id":"D-01","title":"Program rebalancing","status":"PROPOSED — needs Human confirmation",
                          "detail":"Brief minimums (guest 244 + BOH 110 + shaft 2.25 = 356.25 m2) leave 63.75 m2 for all circulation. A compliant network (1.2 m guest spine, 1.2 m service corridor, 1.2 m pass aisle, WC lobby, two egress routes) needs about 55-60 m2 in this shell, so the brief cannot be met without zero slack. This design keeps dining at the brief minimum of the seat density (2.21 m2/seat) and accepts five spaces 4-14% below the brief minimum.","alternatives":["reduce main dining covers from 56 to 48 and keep every area at the brief minimum","enlarge the shell","accept a shared guest/service crossing at the pass (rejected: breaks a hard constraint)"]}]}

if __name__ == "__main__":
    import sys
    out = Path(sys.argv[1]) if len(sys.argv)>1 else Path("design.json")
    out.write_text(json.dumps(build(), ensure_ascii=False, indent=2)+"\n")
    print("wrote", out, "zones", len(ZONES))
