import * as T from 'three'
import { Piece } from './village.mjs'
import { board, paintedPiece } from './perch.mjs'
import { shadow } from './pose.mjs'

const tint = hex => ({rgb:new T.Color(hex)})
const navy=tint('#232337'), gold=tint('#f4b850'), cream=tint('#ffefc6')
const clay=tint('#c03b29'), coral=tint('#eb6549')
const leather=tint('#a35b36')

function stand(){
  const root=new T.Group(), foot=shadow()
  foot.position.set(.033,.006,-.12)
  foot.scale.set(.76,.89,.4)
  root.add(foot)
  return root
}
function disk(p,x,y,z,r,h,ink){
  p.loft([[y,.001,.001,x,z],[y,r,r,x,z,.65],[y+h,r,r,x,z],[y+h,.001,.001,x,z]],ink,1,28)
}

// The spindle, label and streak rotate together. The pickup arm pivots
// separately so it can come to rest beside the vinyl.
export function recordPlayer(){
  const root=stand(), deck=new T.Group()
  const casework=new Piece(), record=new Piece(), arm=new Piece(), lamp=new Piece()
  for(const s of [-1,1]){
    board(casework,.302*s,-.047,0,.056,.084,.201,leather)
    board(casework,.318*s,.052,.305,.052,.076,.015,gold)
  }
  board(casework,0,.016,0,.439,.171,.321,clay)
  board(casework,0,.145,0,.448,.069,.329,coral)
  board(casework,0,.207,0,.391,.027,.293,cream)
  board(casework,0,.21,-.292,.443,.412,.055,coral)
  board(casework,0,.253,-.235,.38,.32,.008,cream)
  for(let i=-3;i<=3;i++)board(casework,.062*i,.34,-.217,.013,.113,.009,leather)
  casework.line([[-.118,.113,.316],[-.101,.058,.361],[.101,.058,.361],[.118,.113,.316]],leather,.021)
  disk(record,0,0,0,.279,.04,navy)
  disk(record,0,.041,0,.103,.008,coral)
  disk(record,0,.05,0,.028,.028,cream)
  record.ball([.149,.039,.14],[.039,.006,.033],tint('#7d7791'),10,5)
  arm.line([[0,0,0],[0,.094,0],[.009,.087,.226],[-.02,.067,.337]],navy,.026)
  arm.ball([-.022,.071,.343],[.045,.035,.056],gold)
  lamp.ball([.298,.243,.218],[.048,.049,.05],cream)
  const vinyl=paintedPiece(record), needle=paintedPiece(arm), bulb=paintedPiece(lamp)
  vinyl.position.set(-.084,.235,.011)
  needle.position.set(.286,.243,-.208)
  deck.rotation.set(.453,-.189,0,'YXZ')
  deck.position.y=.089
  deck.add(paintedPiece(casework),vinyl,needle,bulb)
  root.add(deck)
  // A pair of notes lift from the speaker in time with the same beat
  // as the optional audio. A silent record is legible from the hill.
  const note=new Piece()
  note.ball([-.023,0,0],[.065,.05,.026],navy,10,6)
  note.line([[.029,0,0],[.029,.194,0],[.094,.164,0],[.115,.116,0]],navy,.015)
  const first=paintedPiece(note)
  const notes=[first,first.clone()]
  root.add(...notes)
  let phase=0,beat=0
  function draw(playing,dt,still){
    phase=still?Number(playing):T.MathUtils.damp(phase,Number(playing),12,dt)
    if(!still)vinyl.rotation.y-=dt*3.48*phase
    beat=playing&&!still?(beat+dt/1.24)%1:0
    for(let i=0;i<notes.length;i++){
      const n=notes[i],t=(beat+i*.5)%1
      n.visible=playing&&!still
      if(!n.visible)continue
      const life=Math.sin(Math.PI*t)
      n.scale.setScalar(Math.min(1,life*1.73))
      n.position.set((i?1:-1)*(.13+.11*life),.73+.61*t,.1)
      n.rotation.z=(i?-.34:.17)+.17*life
    }
    needle.rotation.y=-phase*.59
    bulb.material.emissive.setHex(playing?0xffc659:0)
    bulb.material.color.setHex(playing?0xffa021:0x43333a)
  }
  return {root,draw}
}
