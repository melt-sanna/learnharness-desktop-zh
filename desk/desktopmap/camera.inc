lhNavigate(id){
 const w=this.canvas.clientWidth,h=this.canvas.clientHeight;
 if(this.dragId||w<=80||h<=80||!this.data?.nodes.length)return false;
 const node=id==null?null:this.nodeById.get(id);
 if(id!=null&&(!node||this.visible&&!this.visible.has(id)))return false;
 let x,y,k;
 if(node){
  x=node.x;y=node.y;k=Math.min(40,Math.max(this.transform.k,1));
 }else{
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const p of this.data.nodes){
   left=Math.min(left,p.x);top=Math.min(top,p.y);right=Math.max(right,p.x);bottom=Math.max(bottom,p.y)
  }
  x=(left+right)/2;y=(top+bottom)/2;
  k=Math.min(40,(w-80)/Math.max(1,right-left),(h-80)/Math.max(1,bottom-top));
 }
 if(![x,y,k].every(Number.isFinite)||k<=0)return false;
 this.zoomTarget=null;
 (0,en.A)(this.canvas).call(this.zoomBehavior.transform,ei.GS.translate(w/2-x*k,h/2-y*k).scale(k));
 if(node)this.callbacks.onSelect(id,{x:w/2,y:h/2});
 return true
}
