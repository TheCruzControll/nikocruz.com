"""Blender -b Niko-little-guys.blend -P operations/wardrobe.py -- output.glb
Add interchangeable pieces to a copy of the seven-figure collection in memory.
All dimensions are local to the original, unscaled Fashion figure.
"""
import sys
from math import sin, cos, tau
from pathlib import Path
import bpy

root = bpy.data.objects.new("Wardrobe", None)
root['character'] = "Wardrobe"
bpy.context.collection.objects.link(root)
def attach(obj, label, ink):
    obj.name = label
    obj['part'] = label
    obj.parent = root
    obj.data.materials.append(bpy.data.materials[ink])
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj

def oval(label, ink, pos, radii):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, location=pos)
    obj = attach(bpy.context.object, label, ink)
    obj.scale = radii
    return obj

def lathe(label, ink, rings, x=0):
    count = 128
    points = []
    for z, rx, ry, fold in rings:
        for i in range(count):
            a = tau*i/count
            depth = fold * (cos(16*a) + .24*sin(32*a))
            points.append((x+(rx+depth)*cos(a), (ry+depth)*sin(a), z))
    polygons = []
    for j in range(len(rings)):
        low = j*count
        high = (j+1)%len(rings)*count
        for i in range(count):
            after = (i+1)%count
            polygons.append((low+i, low+after, high+after, high+i))
    data = bpy.data.meshes.new(label)
    data.from_pydata(points, [], polygons)
    data.update()
    obj = bpy.data.objects.new(label, data)
    bpy.context.collection.objects.link(obj)
    attach(obj, label, ink)

# Rounded pleated hem with a contrasting piping and a closed inner lining.
lathe("skirt", "Cherry", [(.293,.432,.364,.019),(.29,.451,.38,.019),
    (.31,.458,.384,.019),(.354,.442,.37,.018),(.535,.369,.314,.007),
    (.609,.339,.272,0),(.638,.32,.266,0),(.63,.294,.246,0),(.354,.403,.338,.014)])
lathe("skirt", "Ecru thread", [(.318,.456,.383,.019),(.322,.457,.384,.019),
    (.337,.452,.379,.019),(.338,.442,.366,.018),(.319,.447,.373,.018)])
# Keep the neck connected as the head and torso move independently.
oval('neck', 'Tea biscuit', (0, 0, 1.211), (.141, .135, .184))
for s, side in [(-1, 'L'), (1, 'R')]:
    # Bare leg under the hem, without the track shorts sewn onto the runner.
    oval('leg'+side, 'Tea biscuit', (.184*s, 0, .42), (.106, .094, .153))
    x=.19*s
    lathe('boot'+side,'Black tea',[(.113,.149,.14,0),(.265,.154,.151,0),
          (.296,.159,.155,0),(.311,.151,.147,0),(.307,.107,.11,0),(.144,.099,.09,0)], x)
    lathe('boot'+side,'Leather welt' if 'Leather welt' in bpy.data.materials else 'Toast',
          [(.267,.156,.154,0),(.288,.16,.158,0),(.292,.138,.136,0),(.268,.12,.12,0)], x)
    oval('buns','Midnight hair',(.615*s,.145,2.309),(.291,.31,.288))
    oval('buns','Midnight hair',(.648*s,.171,2.357),(.262,.29,.272))
    # Layered chin-length locks sit behind the cheeks, following the original crown.
    for i in range(6):
        a = i*.347-.46
        oval('bob','Midnight hair',(s*.601*cos(a),.58*sin(a),1.614+.04*cos(3*a)),
             (.19,.217,.499-.075*sin(a))).rotation_euler.y = -.11*s
# Replace the fighter's sculpted, permanently bent elbows with overlapping
# ball-ended upper arms and forearms. Their local origins are the two joints.
for obj in list(bpy.context.scene.objects):
    if obj.parent and obj.parent.get('character') == 'Muay Thai' and obj.name.split('.')[0]=='Elbow':
        bpy.data.objects.remove(obj, do_unlink=True)
oval('upperArm', 'Hazelnut', (0, 0, -.105), (.115, .12, .214))
oval('forearm', 'Hazelnut', (0, 0, .145), (.107, .106, .246))
for obj in bpy.context.scene.objects:
    obj.select_set('character' in obj or bool(obj.parent and 'character' in obj.parent))
bpy.ops.export_scene.gltf(filepath=str(Path(sys.argv[-1]).resolve()),export_format='GLB',
        use_selection=True,export_apply=True,export_yup=True,export_animations=False,
        export_texcoords=False,export_extras=True,export_cameras=False,export_lights=False)
