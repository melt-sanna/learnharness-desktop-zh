from hashlib import sha256
def sha(data):return sha256(data).hexdigest()
def check(ok,msg):
 if not ok:raise ValueError(msg)
MASTER='optional-plugin-payload/learnharness-mastery/main.js'
GRAPH=MASTER[:-7]+'assets/graph-view.js'
ZH='6cd245944e5a4a2df6f9ba14cbb8899390ad11d84ec88e22901ff823ac4bce3d'
def render(route,data,VIRTUAL):
 import base64
 keys=sorted(data.keys() & VIRTUAL.keys())
 if not keys:return route
 anchor=b'async function g(a,b){let{id:c,file:d}=await b.params;const response72=await e.jg.asset(c,d);'
 check(route.count(anchor)==1,'unknown GET')
 body=[]
 for i,k in enumerate(keys):
  pid='learnharness-mastery' if k==GRAPH else k.split('/')[-2]
  match='d.length===2&&d[0]==="assets"&&d[1]==="graph-view.js"' if k==GRAPH else 'd.length===1&&d[0]==="main.js"'
  digest_expr='digest(new Uint8Array(await response72.clone().arrayBuffer()))'
  guard=f'if({digest_expr}!=="{VIRTUAL[k]}")return response72;'
  if pid=='activity-heatmap':
   guard=f'const observed={digest_expr};\n if(observed!=="{VIRTUAL[k]}"&&observed!=="{ZH}")return response72;'
  if k in (GRAPH,MASTER):
   other=MASTER if k==GRAPH else GRAPH
   segments='["main.js"]' if k==GRAPH else '["assets","graph-view.js"]'
   guard+=f"""
 try{{
  const state=await e.jg.list();
  if(state.status!==200)return response72;
  const info=await state.json(),items=info.plugins.filter(item=>item.id===c);
  if(items.length!==1||info.conflicts.some(item=>item.id===c))return response72;
  const item=items[0];
  if(item.manifest?.id!==c||item.manifest.version!=="0.5.0"||item.manifest.main!=="main.js"||item.enabled!==true||item.status!=="active"||item.restartRequired)return response72;
  const peer=await e.jg.asset(c,{segments});
  if(peer.status!==200||digest(new Uint8Array(await peer.arrayBuffer()))!=="{VIRTUAL[other]}")return response72;
 }}catch{{return response72;}}"""
  target=sha(data[k])
  encoded=base64.b64encode(data[k]).decode()
  body.append(f"""
if(c==="{pid}"&&Array.isArray(d)&&{match}&&response72.status===200){{
 const digest=v=>require("node:crypto").createHash("sha256").update(v).digest("hex");
 {guard}
 if(!lhBuffers[{i}]){{
  const bytes=Buffer.from("{encoded}","base64");
  if(digest(bytes)!=="{target}")return response72;
  lhBuffers[{i}]=bytes;
 }}
 const headers=new Headers(response72.headers);
 for(const key of ["content-length","content-encoding","etag","last-modified","content-md5","digest"])headers.delete(key);
 headers.set("Cache-Control","no-store");
 return new Response(lhBuffers[{i}],{{status:200,statusText:response72.statusText,headers}});
}}
""")
 return route.replace(anchor,b'const lhBuffers=[];'+anchor+''.join(body).encode())
