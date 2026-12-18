module.exports=function matrix(project,core,encode){
const views=[]
const args={question:'Pick',options:[{label:'B'},{label:'A'}],correctAnswer:'A',explanation:'reason',nodeId:'a',statement:'Task'}
for(const name of ['quiz','ask_user_question','explain','probe','recall','problem','conclude','plan_init','probe_done','send_to_user']){
 for(const stopReason of ['stop','toolUse','aborted','error','pending','length']){
  for(const extra of [{},{hidden:true},{display:false},{lhQuestions:{0:{}}}]){
   for(const result of [[],[{id:'ack',role:'toolResult',toolName:name,toolCallId:'t',content:[],details:{ok:true},isError:false}]]){
    const c={id:'lesson',kind:name==='problem'?'practice':'teach',messages:[{id:'u',role:'user',content:'Test'},{id:'m',role:'assistant',stopReason,...extra,content:[{type:'toolCall',name,id:'t',arguments:args}]},...result]}
    views.push(project(core,c))

   }
  }
 }
}
return require('node:crypto').createHash('sha256').update(encode(views)).digest('hex')
}
