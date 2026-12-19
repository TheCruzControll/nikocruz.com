// One grass-covered hill. Keep the silhouette concave down so the entire
// line between two reachable points is also on the meadow. The blades and
// patches of color supply small-scale variation without changing foot height.
export function skyline(u,portrait){
  const x=u-(portrait?.57:.63)
  return portrait?.392-.36*x*x:.464-.442*x*x
}

// Stored depths are fractions measured downhill from the skyline, including
// old owner placements. Motion uses distances in the orthographic view.
// Interpolating two depth fractions would bend a straight pass over the crest.
export const groundAt=(d,u,depth)=>d.h*d.sky(u)*(1-depth)
export const depthAt=(d,u,y)=>1-y/(d.h*d.sky(u))
export const pathDepth=(d,u,start,end,t)=>depthAt(d,u,start+(end-start)*t)
export const layerAt=depth=>-2.19+depth*1.18

// Pick one trajectory on release. Steering up or down every frame as the
// ball passes a foot or a case makes a level pass look like a bounce.
// Try a straight line first, then shallow arcs on either side. The endpoints
// stay fixed so the next player can meet the ball at the planned contact.
export function passBend(d,x0,y0,x1,y1,unit,obstacles){
  const length=Math.hypot(x1-x0,y1-y0)
  if(length<unit)return 0
  const steps=Math.ceil(length/(unit*.25))
  let best=0,least=Infinity
  for(const amount of [0,-.27,.27,-.55,.55,-.85,.85,-1.16,1.16]){
    const bend=amount*unit
    if(Math.abs(bend)>.22*length)break
    let cost=0
    for(let i=1;i<steps;i++){
      const t=i/steps,x=x0+t*(x1-x0),y=passHeight(y0,y1,t,bend)
      if(y<0||y>groundAt(d,.5+x/d.w,0)){
        cost=Infinity
        break
      }
      for(const o of obstacles){
        const across=1-Math.abs(x-o.x)/o.width
        if(across>0&&y>o.bottom&&y<o.top){
          // A partial detour should go by a walker's feet, never their face.
          cost+=across*(o.walker?y-o.bottom:Math.min(y-o.bottom,o.top-y))
        }
      }
    }
    if(cost===0)return bend
    if(cost<least){least=cost;best=bend}
  }
  return best
}
export const passHeight=(start,end,t,bend)=>start+(end-start)*t+4*t*(1-t)*bend

// Measure the outward and returning legs as one roll. At the edge the
// ball keeps a fraction of its speed, then loses the rest to the grass.
export function rollAway(hit,floor,end,speed,seconds,elapsed){
  const edge=end.edge??hit
  const out=Math.abs(edge-hit),back=Math.abs(end.x-edge)
  const travel=out+back/(end.edge==null?1:.72)
  const u=Math.min(1,Math.max(0,elapsed/seconds))
  const slope=travel>.001?Math.min(2.7,Math.max(end.edge==null?.45:.88,
    Math.abs(speed)*seconds/travel)):1
  const progress=u*(slope+(3-2*slope)*u+(slope-2)*u*u)
  const distance=progress*travel
  if(distance<out)return {x:hit+Math.sign(edge-hit)*distance,y:floor}
  const inward=out===0||back===0?progress:(distance-out)/(travel-out)
  return {x:edge+(end.x-edge)*inward,y:passHeight(floor,end.floor,inward,end.bend)}
}

// A spectator doesn't redirect the ball. Start steering *before* the
// near miss, sharing the velocity between the two arcs over a short turn.
// The two local times always sum to elapsed, including inside that turn.
export function rollPast(b, elapsed) {
  const {origin, dest, fromY, floor, approach, bend, end}=b
  const window=Math.min(.52, approach*.5, end.seconds*.53)
  const out=elapsed<=-window?0:elapsed>=window?elapsed:(elapsed+window)**2/(4*window)
  const arrival=Math.max(0,1+(elapsed-out)/approach)
  const incoming=arrival*(1.33-.33*arrival)
  const coast=Math.min(1,out/end.seconds)
  const outgoing=coast*(2-coast)
  return {
    x:origin+(dest-origin)*incoming+(end.x-dest)*outgoing,
    y:passHeight(fromY,floor,incoming,bend)+passHeight(0,end.floor-floor,outgoing,end.bend),
  }
}
