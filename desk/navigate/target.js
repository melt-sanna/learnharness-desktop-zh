function LHPlanTarget(plan,state,layout,view,fit,scale){
 const id=state?.current;
 if(id==null||!plan?.nodes.some(node=>node.id===id)||!view.w||!view.h)return null;
 const x=layout.x.get(id),y=layout.y.get(id),w=layout.nodeW.get(id),h=layout.nodeH.get(id);
 if(![x,y,w,h,fit,scale].every(Number.isFinite)||w<=0||h<=0)return null;
 const zoom=Math.max(fit,Math.min(4,Math.max(1.25,scale,fit*1.25),(view.w-44)/w,(view.h-96)/h));
 if(zoom<=fit)return null;
 return {zoom,x:view.w/2-(x-(layout.originX??0)+23+w/2)*zoom,y:view.h/2-(y-(layout.originY??0)+23+h/2)*zoom};
}
