export type LabelHit = { id:string; left:number; right:number; top:number; bottom:number }

// Keep node names legible at fit zoom. In a dense view, reserve screen space
// for each label so overlapping names do not obscure the graph.
export function drawPhoneLabels(ctx, nodes, visible, camera, width, height, dpr, font, color, nodeRadius) {
  const {x:tx,y:ty,k} = camera
  const occupied = new Set<number>()
  const hits:LabelHit[] = []
  const cell = 12, columns = Math.ceil(width/cell)
  ctx.save()
  ctx.setTransform(dpr,0,0,dpr,0,0)
  ctx.font = '600 13px '+font
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  for(const node of nodes){
    if(visible&&!visible.has(node.id))continue
    const x = node.x*k+tx, y = node.y*k+ty+k*nodeRadius+4
    if(x<0||x>width||y<0||y+16>height||!node.label)continue
    let label = node.label
    const limit = Math.min(width-8,136)
    if(ctx.measureText(label).width>limit){
      const chars = Array.from(label)
      let end = Math.min(chars.length,32)
      while(end>1&&ctx.measureText(chars.slice(0,end).join('')+'…').width>limit)end--
      label = chars.slice(0,end).join('')+'…'
    }
    const half = ctx.measureText(label).width/2
    const center = Math.max(half+3,Math.min(width-half-3,x))
    const from = Math.floor((center-half-3)/cell), to = Math.floor((center+half+2)/cell)
    const top = Math.floor(y/cell), bottom = Math.floor((y+15)/cell)
    const cells:number[] = []
    for(let row=top;row<=bottom;row++){
      for(let col=from;col<=to;col++)cells.push(row*columns+col)
    }
    if(cells.some(key=>occupied.has(key)))continue
    cells.forEach(key=>occupied.add(key))
    ctx.fillText(label,center,y)
    hits.push({id:node.id,left:center-half-3,right:center+half+3,top:y,bottom:y+16})
  }
  ctx.restore()
  return hits
}
