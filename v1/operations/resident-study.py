"""Assemble editable design snapshots. Run Blender in background with --python operations/resident-study.py -- path/to/models."""
from pathlib import Path
import sys
import bpy
import math
import re
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

def check_crown(surfaces):
    crown, = [ob for ob in surfaces if " Hair" in ob.name]
    verts = [v.co for v in crown.data.vertices]
    faces = [tuple(poly.vertices) for poly in crown.data.polygons]
    tree = BVHTree.FromPolygons(verts, faces, all_triangles=True)
    for a, b in tree.overlap(tree):
        if a < b and set(faces[a]).isdisjoint(faces[b]):
            raise AssertionError((crown.name, 'crossed faces', a, b))
    print('Verified', crown.name, len(faces), 'faces without self-intersections')


def rig_model(name, imported, surfaces, root):
    """Pose in the imported rest position, keeping each component editable."""
    bpy.context.view_layer.update()
    anchors = {re.sub(r'\.\d+$', '', o.name): o.matrix_world.translation.copy()
               for o in imported if o.type == 'EMPTY'}
    lengths = {'legs': 'calves', 'calves': 'feet', 'arms': 'forearms', 'forearms': 'wrists'}
    origin = Vector((0, 0, 0))
    hip = (anchors['legs.R'] + anchors['legs.L']) * .5
    neck = anchors['hinge']
    art = bpy.data.armatures.new(name + ' controls')
    rig = bpy.data.objects.new(name + ' rig', art)
    scene.collection.objects.link(rig)
    rig.show_in_front = True
    art.display_type = 'STICK'
    rig['recipe'] = root.get('recipe', {})
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')

    def bone(label, start, end, parent=None):
        b = art.edit_bones.new(label)
        b.head, b.tail = start, end
        if parent:
            b.parent = art.edit_bones[parent]

    bone('root', origin, hip)
    bone('body', hip, hip.lerp(neck, .28), 'root')
    bone('torso', hip.lerp(neck, .28), neck, 'body')
    bone('head', neck, neck + Vector((0, 0, .83)), 'torso')
    for suffix in ['.R', '.L']:
        for key, following in lengths.items():
            parent = {'arms': 'torso', 'forearms': 'arms'+suffix,
                      'legs': 'body', 'calves': 'legs'+suffix}[key]
            bone(key+suffix, anchors[key+suffix], anchors[following+suffix], parent)
        wrist = anchors['wrists'+suffix]
        bone('wrists'+suffix, wrist, wrist.lerp(anchors['hands'+suffix], 1.85), 'forearms'+suffix)
        ankle = anchors['feet'+suffix]
        bone('feet'+suffix, ankle, ankle+Vector((0, -.14, -.034)), 'calves'+suffix)
        if 'ears'+suffix in anchors:
            ear = anchors['ears'+suffix]
            bone('ears'+suffix, ear, ear+Vector((0, 0, .32)), 'head')
    if 'tail' in anchors:
        start = anchors['tail']
        bone('tail', start, start+Vector((.37, .23, .08)), 'body')
    bpy.ops.object.mode_set(mode='OBJECT')

    # Bake GLB parent transforms after assigning weights in local coordinates.
    # Blender converts glTF +Y to +Z. Use the same smoothstep as the web rig.
    # Resolve the original graph before detaching any meshes. The keeper
    # on Tech's handheld is a child of another mesh on the same wrist.
    # Iterating the imported object set can visit the parent first.
    bindings = []
    for mesh in sorted(surfaces, key=lambda item: item.name):
        world = mesh.matrix_world.copy()
        ancestor = mesh.parent
        while ancestor:
            if ancestor.type != 'EMPTY':
                ancestor = ancestor.parent
                continue
            label = re.sub(r'\.\d+$', '', ancestor.name)
            if label == 'face' or label == 'hinge':
                label = 'head'
            if label.startswith('hands.'):
                label = 'wrists.' + label[-1]
            if label in art.bones:
                break
            ancestor = ancestor.parent
        assert ancestor, mesh.name
        bindings.append((mesh, world, label))
    probes = []
    cuffs = None
    for mesh, world, label in bindings:
        parent = mesh.vertex_groups.new(name=label)
        vertices = mesh.data.vertices
        sleeves = mesh.data.attributes.get('_ARMWEIGHT')
        weights = sleeves or mesh.data.attributes.get('_LEGWEIGHT')
        ankles = mesh.data.attributes.get('_ANKLEWEIGHT')
        if ankles:
            assert weights and not sleeves and cuffs is None
            assert ankles.domain == 'POINT' and len(ankles.data) == len(vertices)
            cuffs = mesh, [tuple(entry.vector) for entry in ankles.data]
        if weights:
            # Each imported garment is continuous across the joint. The
            # four groups follow the shader's proximal then distal order.
            assert weights.domain == 'POINT' and len(weights.data) == len(vertices)
            names = (('arms.R', 'arms.L', 'forearms.R', 'forearms.L') if sleeves
                     else ('legs.R', 'legs.L', 'calves.R', 'calves.L'))
            if ankles:
                names += ('feet.R', 'feet.L')
            layers = [mesh.vertex_groups.new(name=n) for n in names]
            tips = {}
            base = None
            for v, entry in zip(vertices, weights.data):
                # The web shader subtracts ankle influence from the
                # unweighted share of the jeans. Preserve all six channels.
                row = tuple(entry.color)
                if ankles:
                    row += cuffs[1][v.index]
                assert min(row) >= 0 and sum(row) <= 1.00001
                for i, weight in enumerate(row):
                    if weight > 0:
                        layers[i].add([v.index], weight, 'REPLACE')
                    if weight > .9999 and i >= 2:
                        tips[i] = v.index
                if sum(row) < 1:
                    parent.add([v.index], 1-sum(row), 'REPLACE')
                if not any(row):
                    base = v.index
            # Short hems stop above the knee. The exposed legs carry
            # the calf probes in that outfit.
            assert base is not None
            short_sleeve = sleeves and name in ('Yuzu', 'Mitzi')
            if not short_sleeve and name != 'Muay Thai':
                # A fully ankle-bound cuff also follows its parent knee.
                distal = 4 if ankles else 2
                assert all(distal+s in tips for s in (0, 1)), mesh.name
                probes.extend((mesh, names[2+s], tips[distal+s], base) for s in (0, 1))
            else:
                assert not tips
                assert all(max(e.color[i] for e in weights.data) > .65 for i in (0, 1))
                assert all(e.color[2] == e.color[3] == 0 for e in weights.data)
            mesh.data.attributes.remove(weights)
            if cuffs and mesh == cuffs[0]:
                mesh.data.attributes.remove(mesh.data.attributes['_ANKLEWEIGHT'])
        elif 'flex' in mesh:
            low, high = (-.387, -.117) if mesh['flex']=='elbow' else (-.323, -.097)
            joint = lengths[label.split('.')[0]] + label[-2:]
            child = mesh.vertex_groups.new(name=joint)
            by_weight = {}
            for v in vertices:
                t = min(1, max(0, (v.co.z-low)/(high-low)))
                by_weight.setdefault(round(t*t*(3-2*t), 5), []).append(v.index)
            for weight, indices in by_weight.items():
                if weight > 0:
                    parent.add(indices, weight, 'REPLACE')
                if weight < 1:
                    child.add(indices, 1-weight, 'REPLACE')
            probes.append((mesh, joint, by_weight[0][0], by_weight[1][0]))
        else:
            parent.add(list(range(len(vertices))), 1, 'REPLACE')
        mesh.parent = None
        mesh.matrix_world = Matrix.Identity(4)
        mesh.data.transform(world)
        mesh.parent = rig
        mesh.modifiers.new('Deform', 'ARMATURE').object = rig
    for empty in imported - set(surfaces):
        bpy.data.objects.remove(empty, do_unlink=True)
    assert sorted(joint for _, joint, _, _ in probes) == ['calves.L', 'calves.R', 'forearms.L', 'forearms.R']
    assert (cuffs is not None) == (name == 'Fashion')
    return rig, probes, cuffs


def check_deformation(rig, probes):
    # Move both elbows and knees. An unaffected vertex on the proximal end
    # must stay put. Every tested vertex must return to its bind position.
    for _, joint, _, _ in probes:
        bone = rig.pose.bones[joint]
        bone.rotation_mode = 'XYZ'
        bone.rotation_euler.x = .62
    for bent in (True, False):
        bpy.context.view_layer.update()
        deps = bpy.context.evaluated_depsgraph_get()
        for mesh, joint, tip, base in probes:
            world = mesh.evaluated_get(deps).data.vertices
            def delta(i):
                return (world[i].co - mesh.data.vertices[i].co).length
            assert delta(base) < 1e-5, (mesh.name, delta(base))
            assert delta(tip) > .023 if bent else delta(tip) < 1e-5, (mesh.name, delta(tip), bent)
            rig.pose.bones[joint].rotation_euler.x = 0
    print('Verified', rig.name, len(rig.data.bones), 'bones and four articulated joints')


def check_cuffs(rig, surfaces, cuffs):
    """Pitch each boot independently. Check the graded edge and the still leg."""
    jeans, weights = cuffs
    for i, joint in enumerate(('feet.R', 'feet.L')):
        footwear = [m for m in surfaces if m != jeans and joint in m.vertex_groups]
        assert footwear and any(0 < row[i] < 1 for row in weights)
        bone = rig.pose.bones[joint]
        bone.rotation_mode = 'XYZ'
        for angle in (.43, -.34, 0):
            bone.rotation_euler.x = angle
            bpy.context.view_layer.update()
            deps = bpy.context.evaluated_depsgraph_get()
            turn = bone.matrix @ bone.bone.matrix_local.inverted()
            for mesh in [jeans, *footwear]:
                bent = mesh.evaluated_get(deps).data.vertices
                for v in mesh.data.vertices:
                    w = weights[v.index][i] if mesh == jeans else 1
                    target = v.co.lerp(turn @ v.co, w) if angle else v.co
                    assert (bent[v.index].co - target).length < 1e-5, (joint, mesh.name, angle, v.index)
        print('Verified', joint, len(footwear), 'boot meshes and', len(weights), 'jeans vertices')

folder=Path(sys.argv[sys.argv.index('--')+1]).resolve()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=4
cast = {'Fashion': (824, 820), 'Boh Boh': (1048, None), 'Tech': (None, None),
        'Muay Thai': (None, 436), 'Yuzu': (840, None), 'Mitzi': (840, None)}
spacing = 1.76
scene.render.resolution_x=276*len(cast)
scene.render.resolution_y=420
scene.render.resolution_percentage=100
scene.view_settings.view_transform='Standard'
scene.world=bpy.data.worlds.new('Soft daylight')
scene.world.use_nodes=True
bg=next(n for n in scene.world.node_tree.nodes if n.type=='BACKGROUND')
bg.inputs[0].default_value=(.86,.84,.79,1)
bg.inputs[1].default_value=1.04
cam=bpy.data.cameras.new('Orthographic')
cam.type='ORTHO'
cam.ortho_scale=spacing*len(cast)+.18
obj=bpy.data.objects.new('Review',cam)
scene.collection.objects.link(obj)
scene.camera=obj
obj.location=(0,-11,1.17)
obj.rotation_euler=(math.pi*.5,0,0)
for i, (name, (top, legs)) in enumerate(cast.items()):
    path=folder/(name+'.glb')
    before=set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    imported=set(scene.objects)-before
    roots=[o for o in imported if o.parent is None]
    surfaces=[o for o in imported if o.type=='MESH']
    assert len(roots)==1 and len(surfaces)>=10, name
    # Verify the weighted surfaces survived the glTF round trip.
    for attr, count in (('_ARMWEIGHT', top), ('_LEGWEIGHT', legs)):
        sizes = [len(o.data.polygons) for o in surfaces if o.data.attributes.get(attr)]
        assert sizes == ([] if count is None else [count]), (name, attr, sizes)
    assert all(math.isfinite(n) for ob in surfaces for pt in ob.data.vertices for n in pt.co)
    if name in ('Fashion', 'Muay Thai'):
        check_crown(surfaces)
    rig, probes, cuffs = rig_model(name, imported, surfaces, roots[0])
    check_deformation(rig, probes)
    if cuffs:
        check_cuffs(rig, surfaces, cuffs)
    rig.location.x=spacing*(i-(len(cast)-1)/2)
    rig.rotation_euler.z=-.15 if i%2 else .14
    print('Verified',name,len(surfaces),'meshes',sum(len(ob.data.vertices) for ob in surfaces),'vertices')
bpy.ops.object.select_all(action='DESELECT')
for img in bpy.data.images:
    if img.source=='FILE' and not img.packed_file:
        img.pack()
scene.render.filepath=str(folder/'roundtrip.png')
scene.render.image_settings.file_format='PNG'
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Cast.blend'),compress=True)
bpy.ops.render.render(write_still=True)
