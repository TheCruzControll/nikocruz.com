"""Bake Mixamo animation onto the local joint axes used by the collectible figures.

blender -b --factory-startup --python-exit-code 1 -P operations/motion.py -- \
  Xbot.glb:run=run Wave.fbx=wave -o src/guys/motions.json
"""
import argparse
import json
import math
from pathlib import Path
import re
import sys
import bpy
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument('inputs', nargs='+', metavar='path[:action][=name]')
parser.add_argument('-o','--output', required=True, type=Path)
parser.add_argument('--fps', type=int, default=24)
parser.add_argument('--start', type=float, default=0)
parser.add_argument('--length', type=float)
parser.add_argument('--append', action='store_true')
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])

def bake(spec):
    src, _, key = spec.partition('=')
    file, _, action = src.partition(':')
    path = Path(file).resolve()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if path.suffix.lower() == '.fbx':
        bpy.ops.import_scene.fbx(filepath=str(path), use_anim=True)
    else:
        bpy.ops.import_scene.gltf(filepath=str(path))
    scene = bpy.context.scene
    rig = next(o for o in scene.objects if o.type == 'ARMATURE')
    bones = {re.sub('^mixamorig[0-9_]*', '', b.name.split(':')[-1]):b for b in rig.pose.bones}
    def point(name):
        return rig.matrix_world @ bones[name].head
    rig.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    up = Vector((0,0,1))
    side = point('LeftUpLeg') - point('RightUpLeg')
    side.z = 0
    side.normalize()
    front = side.cross(up)
    scale = (point('Head') - point('Hips')).length
    head_rot = (rig.matrix_world @ bones['Head'].matrix).to_quaternion().inverted()
    rig.data.pose_position = 'POSE'
    data = rig.animation_data_create()
    data.use_nla = False
    clip = bpy.data.actions[action] if action else next(iter(bpy.data.actions))
    data.action = clip
    data.action_slot = next((s for s in clip.slots if s.identifier == 'OB'+rig.name),clip.slots[0])
    fps = scene.render.fps / scene.render.fps_base
    first, last = clip.frame_range
    first += fps * args.start
    duration = min((last-first)/fps, args.length or math.inf)
    if duration <= 0 or duration > 120 or not 1 <= args.fps <= 60:
        raise ValueError('Invalid clip bounds or sample rate')
    count = max(2, round(duration * args.fps))
    rows = []
    def local(v):
        return Vector((side.dot(v),up.dot(v),front.dot(v)))
    def between(a,b):
        return local(point(b)-point(a)).normalized()
    angle = math.atan2
    def swing(d):
        return angle(-d.z,-d.y)
    for i in range(count+1):
        at = first + fps * duration * i / count
        scene.frame_set(int(at),subframe=at%1)
        hip = local(point('Hips'))/scale
        torso = between('Hips','Neck')
        across = between('RightArm','LeftArm')
        gaze = local(((rig.matrix_world @ bones['Head'].matrix).to_quaternion() @ head_rot) @ front)
        row = [hip.x,hip.y,angle(-across.z,across.x),angle(torso.z,torso.y),
               angle(-torso.x,torso.y),angle(gaze.x,gaze.z),-math.asin(max(-1,min(1,gaze.y)))]
        for s in ('Right','Left'):
            arm = between(s+'Arm',s+'ForeArm')
            fore = between(s+'ForeArm',s+'Hand')
            thigh = between(s+'UpLeg',s+'Leg')
            shin = between(s+'Leg',s+'Foot')
            toe = between(s+'Foot',s+'ToeBase')
            # A direction cosine keeps overhead reaches continuous when the
            # source crosses the +/- pi boundary at the top of a wave.
            row.extend([swing(arm),math.asin(max(-1,min(1,arm.x))),arm.angle(fore),
                        swing(thigh),math.asin(max(-1,min(1,thigh.x))),
                        thigh.angle(shin),angle(-toe.y,toe.z)-.6])
        rows.append(row)
    for k in (0,1):
        # Remove travel, keep the lateral shift and vertical compression.
        delta = (rows[-1][k]-rows[0][k])/count if k==0 else 0
        mean = sum(r[k]-i*delta for i,r in enumerate(rows))/len(rows)
        for i,r in enumerate(rows):
            r[k] -= mean + i*delta
    values = [round(v*1000) for row in rows for v in row]
    name = key or action or path.stem
    print('Motion',name,round(duration,3),'s,',count,'intervals',len(rows[0]),'channels')
    return name, dict(seconds=round(duration,5), samples=values)

library = json.loads(args.output.read_text()) if args.append else {}
for spec in args.inputs:
    key, data = bake(spec)
    library[key] = data
args.output.write_text(json.dumps(library,separators=(',',':'))+'\n')
