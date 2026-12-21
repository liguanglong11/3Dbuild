import bpy,sys
a=sys.argv[sys.argv.index('--')+1:]
out=a[0]; fscale=float(a[1]); pend=float(a[2]); gall_spot=float(a[3]); linear=float(a[4]); world=float(a[5])
base={'A09.fill.gallery':160.0,'A09.fill.tea':240.0,'A09.fill.entry':35.0}
for ob in bpy.data.objects:
    if ob.type=='LIGHT':
        if ob.name in base: ob.data.energy=base[ob.name]*fscale
        elif 'A09.pendant.' in ob.name and ob.data.type=='POINT': ob.data.energy=pend
        elif 'A09.track.' in ob.name and ob.data.type=='SPOT': ob.data.energy=gall_spot
        elif 'A09.linear.' in ob.name and ob.data.type=='AREA': ob.data.energy=linear
if bpy.context.scene.world and bpy.context.scene.world.use_nodes:
    bg=bpy.context.scene.world.node_tree.nodes.get('Background')
    if bg: bg.inputs['Strength'].default_value=world
bpy.ops.wm.save_as_mainfile(filepath=out)
print('TUNED',out,fscale,pend,gall_spot,linear,world)
