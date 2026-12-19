import {Matrix4, Vector3} from 'three'
import {villagePose} from './village-motion.mjs'

export const seatTilt=.164
export const seatLevel=.446
// The seat slopes toward the viewer. Sit far enough forward for the
// inside heel to clear the rounded front slat even at a quarter turn.
export const seatDepth=.221
export const coatThickness=.184
export const coatDepth=.04

// Start at rest for a high release. If the hand is already down at the
// plank, first clear the edge, then fall the last few inches to the seat.
export function seatArc(start,finish,height){
  const g=5.4*height
  const peak=Math.max(start,finish+.082*height)
  const seconds=Math.sqrt(2*(peak-start)/g)+Math.sqrt(2*(peak-finish)/g)
  return {seconds,arc:.5*g*seconds*seconds}
}

const slope=Math.tan(seatTilt), rise=1/Math.cos(seatTilt)
const pt=new Vector3(), moved=new Vector3(), sum=new Vector3()
const local=new Matrix4()

// A short rest in the grass has no plank under the thighs. Ease down
// onto the heels and leave the hips low until the resident gets up.
export function sitOnGrass(rig,t){
  villagePose(rig,'grassSit',t)
  let gap=Infinity
  for(let j=0;j<2;j++){
    local.identity()
    for(const joint of [rig.legs[j],rig.calves[j],rig.feet[j]]){
      joint.updateMatrix()
      local.multiply(joint.matrix)
    }
    // The turned-up lining can sit behind the heel when the boot tips up.
    for(const mesh of rig.feet[j].children){
      const p=mesh.geometry.attributes.position
      for(let i=0;i<p.count;i++){
        gap=Math.min(gap,pt.fromBufferAttribute(p,i).applyMatrix4(local).y)
      }
    }
  }
  rig.body.position.y=-gap*rig.height
  rig.alignSpine()
  rig.holdFlower?.()
}

// Work in the unit space of the bench, before the hill compresses depth.
// At a given z, a tilted plane's surface is level / cos(tilt) - z * tan(tilt).
// A knee beyond the front edge cannot lift the resident off the board.
export function seatedHeight(rig,compression=0,size=1,holder=null){
  const shell=rig.pants||rig.waist
  const {position,legWeight,ankleWeight}=shell.geometry.attributes
  const {base,body}=rig
  body.updateMatrix()
  shell.updateMatrix()
  local.multiplyMatrices(body.matrix,shell.matrix)
  if(holder){
    holder.updateMatrix()
    base.updateMatrix()
    local.premultiply(base.matrix).premultiply(holder.matrix)
  }
  let joints
  if(legWeight){
    for(const leg of rig.legs)leg.updateMatrix()
    for(const calf of rig.calves)calf.updateMatrix()
    if(ankleWeight)for(const foot of rig.feet)foot.updateMatrix()
    joints=rig.pantJoints()
  }
  let height=-Infinity
  const top=seatLevel+coatThickness*compression*rise+coatDepth*slope
  for(let i=0;i<position.count;i++){
    pt.fromBufferAttribute(position,i)
    if(joints){
      let torso=1
      sum.set(0,0,0)
      for(let j=0;j<joints.length;j++){
        const weight=j<4?legWeight.getComponent(i,j):ankleWeight.getComponent(i,j-4)
        if(!weight)continue
        torso-=weight
        sum.addScaledVector(moved.copy(pt).applyMatrix4(joints[j]),weight)
      }
      pt.multiplyScalar(torso).add(sum)
    }
    pt.applyMatrix4(local).multiplyScalar(size)
    const z=pt.z+seatDepth
    if(z<-.24||z>.37)continue
    const onFold=compression>0&&z>-.16&&z<.275&&Math.abs(pt.x)<.358
    const level=(onFold?top:seatLevel*rise)-z*slope
    height=Math.max(height,level-pt.y)
  }
  return height
}
