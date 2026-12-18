'use strict';
const http=require('node:http');
const {Readable}=require('node:stream');
const id='[A-Za-z0-9_-]{1,128}',valid=new RegExp('^'+id+'$');
const read=new RegExp('^/api/(?:chats(?:/'+id+'(?:/stream|/images/'+id+'|/side-chats/'+id+')?)?|graph|events)$');
function need(value){if(!value)throw Object.assign(Error('Unsupported local request'),{code:'unsupported'});}
function exact(o,keys){
  need(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.split(' ').includes(k)));
}
function chatBody(data) {
  exact(data,'chatId input expectedMessagesSha256');
  const {input,chatId,expectedMessagesSha256:h}=data;
  need(typeof chatId==='string'&&valid.test(chatId)&&typeof h==='string'&&/^[a-f0-9]{64}$/.test(h));
  const allowed={text:'type text images',answer:'type toolCallId occurrence answer',thinking:'type problemCallId occurrence text images',next:'type'};
  need(typeof input?.type==='string'&&Object.hasOwn(allowed,input.type));
  exact(input,allowed[input.type]);
  if(input.type==='text'||input.type==='thinking')need(typeof input.text==='string'&&input.text.length<=16000);
  if(input.type==='answer'||input.type==='thinking'){
    exact(input.occurrence,'messageId contentIndex toolCallId toolName');
    need(input.occurrence.toolCallId===(input.toolCallId??input.problemCallId));
    need(['ask_user_question','probe','recall','quiz','explain','problem'].includes(input.occurrence.toolName));
  }
  if(input.type==='answer'){
    exact(input.answer,'kind tool questionType questionText options optionOrder dontKnow answers other text thinking note readingThinking images confidence correct correctIndices committed explanation dismissed answeredAt');
    if(input.answer.images)exact(input.answer.images,'answer thinking readingThinking');
  }
  let bytes=0,count=0;
  for(const arr of [input.images,...Object.values(input.answer?.images||{})]){
    if(arr===undefined)continue;
    need(Array.isArray(arr));
    for(const image of arr){
      exact(image,'type mimeType data');
      need(image.type==='image'&&['image/jpeg','image/png','image/webp'].includes(image.mimeType));
      need(typeof image.data==='string'&&image.data.length>0&&Buffer.from(image.data,'base64').toString('base64')===image.data);
      bytes+=Buffer.byteLength(image.data,'base64');count++;
    }
  }
  need(count<=4&&bytes<=5*1024*1024);
  // An older server cannot accidentally admit the body as a normal unrestricted turn.
  return {phoneLearningV1:data};
}
const extensions=require('../features/index.cjs')
function prepare(route,method,raw){
  if (raw==null && method==='GET' && extensions.permit(route,method,undefined))return
  if ((method==='POST'||method==='PUT'||method==='PATCH')&&typeof raw==='string'&&Buffer.byteLength(raw)<=1024*1024){
    const val=JSON.parse(raw,(field,v)=>{need(!['__proto__','prototype','constructor'].includes(field));return v})
    if(extensions.permit(route,method,val))return JSON.stringify(val)
  }
  need(typeof route==='string'&&!/[^A-Za-z0-9/_-]/.test(route));
  if(method==='GET'){need(read.test(route)&&raw==null);return;}
  need(method==='POST'&&typeof raw==='string'&&Buffer.byteLength(raw)<8*1024*1024);
  const obj=JSON.parse(raw,(k,v)=>{need(!['__proto__','prototype','constructor'].includes(k));return v;});
  if(route==='/api/chat')return JSON.stringify(chatBody(obj));
  if(route==='/api/chats'){
    exact(obj,'kind title');
    need(['teaching','practice'].includes(obj.kind)&&typeof obj.title==='string'&&obj.title.length<=500);
  }else{
    exact(obj,'operation input');
    if(route==='/api/plugins/learning-path/call'&&obj.operation==='paths.get'){
      exact(obj.input,'id');need(typeof obj.input.id==='string'&&valid.test(obj.input.id));
    }else{
      need((route==='/api/plugins/learning-path/call'&&obj.operation==='paths.list')||
        (route==='/api/plugins/learnharness-mastery/call'&&obj.operation==='graph-report'));
      exact(obj.input,'');
      need(!Object.keys(obj.input).length);
    }
  }
  return JSON.stringify(obj);
}
exports.createRequest=({origin,secret,isCurrent})=>{
  const url=new URL(origin);
  need(url.origin===origin&&url.hostname==='127.0.0.1'&&url.protocol==='http:'&&url.port&&/^[a-f0-9]{64}$/.test(secret));
  return async(route,init={})=>{
    const method=init.method||'GET',body=prepare(route,method,init.body);
    need(isCurrent());
    const headers={origin,'x-learnharness-desktop':secret};
    if(body)Object.assign(headers,{'content-type':'application/json','content-length':Buffer.byteLength(body)});
    return new Promise((resolve,reject)=>{
      const request=http.request({hostname:'127.0.0.1',port:Number(url.port),agent:false,method,path:route,headers,signal:init.signal},res=>{
        const status=res.statusCode;
        if(!isCurrent()||status<200||(status>=300&&status<400)){res.destroy();reject(Error('Local request refused'));return;}
        resolve(new Response(status===204||status===205?null:Readable.toWeb(res),{status,headers:{'content-type':res.headers['content-type']||'application/octet-stream'}}));
      });
      request.once('error',()=>reject(Object.assign(Error('Local service unavailable'),{code:'unavailable'})));
      request.end(body);
    });
  };
};
