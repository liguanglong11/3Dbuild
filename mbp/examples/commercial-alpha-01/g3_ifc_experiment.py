#!/usr/bin/env python3
"""Minimal IfcOpenShell 0.8.4 IFC4 space write/readback experiment for AC-01 synthetic names.
Only demonstrates format adapter feasibility; no IFC properties/geometry quantity validation."""
import json,sys
from pathlib import Path
import ifcopenshell, ifcopenshell.api
out=Path(sys.argv[1]) if len(sys.argv)>1 else Path('g3-ifc.json'); ifcfile=out.with_suffix('.ifc')
res={'schema':'maibuild/commercial-alpha-01/g3-ifc-experiment/1','tool':'ifcopenshell '+ifcopenshell.version,'date':'2026-12-21','fixture':'AC-01 synthetic names only; not real project'}
try:
 f=ifcopenshell.api.run('project.create_file', version='IFC4')
 proj=ifcopenshell.api.run('root.create_entity', f, ifc_class='IfcProject', name='AC-01 synthetic test')
 site=ifcopenshell.api.run('root.create_entity', f, ifc_class='IfcSite', name='synthetic site')
 building=ifcopenshell.api.run('root.create_entity', f, ifc_class='IfcBuilding', name='synthetic building')
 storey=ifcopenshell.api.run('root.create_entity', f, ifc_class='IfcBuildingStorey', name='1F')
 ifcopenshell.api.run('aggregate.assign_object', f, relating_object=proj, products=[site])
 ifcopenshell.api.run('aggregate.assign_object', f, relating_object=site, products=[building])
 ifcopenshell.api.run('aggregate.assign_object', f, relating_object=building, products=[storey])
 for n in ['welcome','retail','cafe','studio','boh','circulation']:
  s=ifcopenshell.api.run('root.create_entity', f, ifc_class='IfcSpace', name='AC-01 '+n)
  ifcopenshell.api.run('aggregate.assign_object', f, relating_object=storey, products=[s])
 f.write(ifcfile)
 f2=ifcopenshell.open(str(ifcfile)); names=sorted(x.Name for x in f2.by_type('IfcSpace'))
 res.update({'ok':True,'path':ifcfile.name,'bytes':ifcfile.stat().st_size,'schema':f2.schema,'spaceCount':len(names),'spaceNames':names,'readbackSpaces':len(names)==6})
except Exception as e:
 res.update({'ok':False,'error':type(e).__name__+': '+str(e)})
out.write_text(json.dumps(res,ensure_ascii=False,indent=2)+'\n'); print(json.dumps(res,ensure_ascii=False))
