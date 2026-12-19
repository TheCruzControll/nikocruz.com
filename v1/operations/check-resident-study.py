"""Run with Blender in background on the saved Cast.blend, without the GLBs."""
import bpy
from mathutils import Vector


def validate_mesh(mesh, rig):
    deform, = [m for m in mesh.modifiers if m.type == 'ARMATURE']
    assert deform.object == rig and deform.show_viewport and deform.show_render
    assert all(group.name in rig.pose.bones for group in mesh.vertex_groups)
    assert all(abs(sum(w.weight for w in v.groups) - 1) < 1e-5
               for v in mesh.data.vertices), mesh.name


def pose(rig, bent):
    # Compound rotations exercise nesting from the hips to the cuffs
    # and from the shoulders through the wrists to the attached props.
    for bone in rig.pose.bones:
        name, _, side = bone.name.partition('.')
        s = -1 if side == 'L' else 1
        bone.rotation_mode = 'XYZ'
        angle = {'body': .09, 'torso': -.14, 'head': .16, 'arms': -.38*s,
                 'forearms': -.36, 'wrists': .20*s, 'legs': .25*s,
                 'calves': .42, 'feet': -.28*s, 'ears': .10*s, 'tail': -.22}
        bone.rotation_euler.x = angle.get(name, 0) if bent else 0
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    transforms = {b.name: b.matrix @ b.bone.matrix_local.inverted() for b in rig.pose.bones}
    worst = 0
    for mesh in rig.children:
        posed = mesh.evaluated_get(deps).data.vertices
        matrices = [transforms[g.name] for g in mesh.vertex_groups]
        moved = False
        for v in mesh.data.vertices:
            actual = posed[v.index].co
            expected = v.co
            if bent:
                expected = sum(((matrices[g.group] @ v.co)*g.weight for g in v.groups), Vector())
                moved |= (actual - v.co).length > .001
            worst = max(worst, (actual - expected).length)
        assert not bent or moved, (mesh.name, 'stayed behind during pose')
        assert worst < 1e-5, (mesh.name, worst)
    return worst


scene = bpy.context.scene
rigs = {o.name.removesuffix(' rig'): o for o in scene.objects if o.type == 'ARMATURE'}
assert set(rigs) == {'Fashion', 'Muay Thai', 'Yuzu', 'Boh Boh', 'Tech', 'Mitzi'}
assert all(o.parent in rigs.values() for o in scene.objects if o.type == 'MESH')
textures = [i for i in bpy.data.images if i.source == 'FILE']
assert textures and all(i.packed_file and min(i.size) > 0 for i in textures)
assert not bpy.data.libraries
print('Packed images', len(textures))
heights = {}
for name, rig in rigs.items():
    assert rig['recipe']['version'] == 3
    for mesh in rig.children:
        validate_mesh(mesh, rig)
    z = [(mesh.matrix_world @ v.co).z for mesh in rig.children for v in mesh.data.vertices]
    assert abs(min(z)) < 1e-5, (name, 'foot height', min(z))
    heights[name] = max(z)
    bent = pose(rig, True)
    rest = pose(rig, False)
    print(f'{name} | {len(rig.children)} meshes | {len(z)} vertices | '
          f'height {max(z):.5f} | max error at bend {bent:.2g}, at rest {rest:.2g}')
assert abs(heights['Fashion'] - heights['Muay Thai']) < .01
for name in ('Yuzu', 'Boh Boh', 'Mitzi'):
    assert heights['Tech'] < heights[name] < min(heights['Fashion'], heights['Muay Thai'])
