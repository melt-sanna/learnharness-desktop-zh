'use strict'
exports.fixture=function({records,chats,now,text,assert,page,read}){
 const nodes=Array.from({length:14},(_,i)=>({id:'p'+i,title:'步骤 '+(i+1)}))
 const tree={nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))}
 const call=(id,name,args)=>({role:'assistant',id,timestamp:now,stopReason:'toolUse',content:[{type:'toolCall',id,name,arguments:args}]})
 const plan=[call('plan','plan_init',tree),{role:'toolResult',id:'tree',timestamp:now,toolName:'plan_init',toolCallId:'plan',details:{ok:true,tree},content:[text('ok')],isError:false}]
 const ask=id=>call(id,'explain',{nodeId:'p8',question:'为什么要看力臂？',correctAnswer:'力矩取决于力和力臂。'})
 const post=[],reads=[]
 let response=503,invalid=false
 async function mock(route,path){
  if(path==='/api/chat'){
   const body=route.request().postDataJSON()
   post.push(body.input)
   if(!response)await route.abort('failed')
   else await route.fulfill({status:response,body:'unavailable'})
   return true
  }
  if(path==='/api/chats/lesson-1'){
   reads.push(post.length)
   if(invalid){await route.fulfill({json:{id:'lesson-1',messages:[]}});return true}
  }
  return false
 }
 async function run(url){
  const test=id=>page.getByTestId(id)
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  // Exercise the shipped retry loop with a simulated 409 followed by idle.
  const chunk=read('.next/static/chunks/0ewo7m1odvfsj.js').toString()
  const begin=chunk.indexOf('async postInputEvent('),end=chunk.indexOf('applyWireEvent(X){',begin)
  assert(begin>0&&end>begin)
  const client=Function('ea','return ({'+chunk.slice(begin,end)+'})')(async()=>false)
  client.waitMaxMs=3
  client.pollMs=1
  for(const input of [{type:'text',images:[{}]},{type:'answer'},{type:'thinking'},
                       {type:'plugin-question-answer'},{type:'plugin-problem-submission'},{type:'text'}]){
   let attempts=0
   client.fetch=async()=>({status:++attempts===1?409:200})
   await client.postInputEvent(input)
   assert.equal(attempts,input.type==='text'&&!input.images?2:1)
  }
  console.log('PASS image, answer, practice and plugin retry exclusions, plain text busy retry')
  await page.clock.install()
  await page.goto(url)
  await test('lesson-inspector-toggle').waitFor()
  const board=test('daily-board')
  const editor=test('composer').getByRole('textbox')
  const keyboard=(el,extra)=>el.dispatchEvent('keydown',{key:'Enter',code:'Enter',bubbles:true,cancelable:true,...extra})
  await editor.fill('原稿')
  await editor.focus()
  await editor.dispatchEvent('keydown',{key:'K',ctrlKey:true,shiftKey:true,bubbles:true,cancelable:true})
  await page.keyboard.press('Control+Shift+K')
  assert(!await board.isVisible())
  await keyboard(editor,{repeat:true})
  await keyboard(editor,{isComposing:true,keyCode:229})
  await editor.press('Shift+Enter')
  await page.waitForTimeout(140)
  assert.equal(post.length,0)
  await editor.fill('测量力臂')
  await editor.press('Enter')
  await page.getByText('unavailable',{exact:false}).first().waitFor()
  assert.equal(post.length,1)
  assert.equal(post[0].text,'测量力臂')
  assert.equal(await editor.innerText(),'测量力臂')
  console.log('PASS composer IME, repeat, Shift+Enter and failed draft')
  await page.locator('header').first().click({position:{x:2,y:2}})
  await page.locator('body').dispatchEvent('keydown',{key:'K',ctrlKey:true,shiftKey:true,repeat:true,bubbles:true})
  await page.locator('body').dispatchEvent('keydown',{key:'K',ctrlKey:true,shiftKey:true,isComposing:true,keyCode:229,bubbles:true})
  assert(!await board.isVisible())
  await page.keyboard.press('Control+Shift+K')
  await page.getByPlaceholder('按课程名快找').waitFor()
  await click('关闭')
  await test('today-chat').click()
  await test('focus-tab').click()
  const focus=test('focus-panel')
  await click('给我提示')
  await focus.getByText(/我原来以为/).waitFor()
  await click('已完成回忆')
  await focus.getByText('今天完成 1 次回忆').waitFor()
  await click('清除进度')
  await focus.getByText('今天完成 0 次回忆').waitFor()
  await click('已完成回忆')
  await click('稍后回忆')
  await page.clock.fastForward(86400000)
  await test('today-chat').click()
  await test('focus-tab').click()
  await focus.getByText('今天完成 0 次回忆').waitFor()
  await click('关闭')
  console.log('PASS shortcut, recall and midnight reset')

  records[0]=[...plan,ask('q')]
  await page.reload()
  await test('lesson-inspector-toggle').waitFor()
  await test('plan-chip').click()
  const transform=()=>test('plan-popup').evaluate(el=>el.querySelector('[style*="scale("]')?.style.transform)
  await test('plan-popup-current').waitFor()
  const fit=await transform()
  await test('plan-popup-current').click()
  const zoom=await transform()
  assert.notEqual(fit,zoom)
  await page.waitForTimeout(300)
  const offset=await test('plan-popup').evaluate(root=>{
   const graph=root.querySelector('[style*="scale("]')
   const rect=graph.parentElement.getBoundingClientRect()
   const node=Array.from(graph.querySelectorAll('text')).find(t=>t.textContent==='步骤 9').getBoundingClientRect()
   return Math.round(Math.hypot(node.x+node.width/2-rect.x-rect.width/2,node.y+node.height/2-rect.y-rect.height/2))
  })
  assert(offset<10,'current step offset '+offset)
  await test('plan-popup-fit').click()
  assert.equal(await transform(),fit)
  await test('plan-popup-close').click()
  console.log('PASS plan target and fit',fit,zoom)

  const answer=test('answer-field').getByRole('textbox')
  await answer.fill('力矩等于力乘以力臂')
  await keyboard(answer,{repeat:true})
  await keyboard(answer,{isComposing:true,keyCode:229})
  await page.waitForTimeout(140)
  assert.equal(post.length,1)
  response=409
  await answer.press('Enter')
  await page.getByText(/作答状态待确认/).first().waitFor()
  await page.waitForTimeout(700)
  assert.equal(post.length,2)
  assert.equal(post[1].type,'answer')
  assert.equal(await answer.innerText(),'力矩等于力乘以力臂')
  response=0
  await answer.press('Enter')
  await page.getByText(/网络中断，作答状态待确认/).first().waitFor()
  assert.equal(post.length,3)
  assert(reads.includes(2))
  assert.equal(await answer.innerText(),'力矩等于力乘以力臂')
  console.log('PASS transport failure and draft retention')
  invalid=true
  await answer.press('Enter')
  await page.getByText(/无法确认上次作答/).first().waitFor()
  assert.equal(post.length,3)
  assert.equal(await answer.innerText(),'力矩等于力乘以力臂')
  invalid=false
  records[0]=[...plan,ask('replacement')]
  await answer.press('Enter')
  await page.waitForTimeout(500)
  assert.equal(post.length,3)
  assert.equal(await answer.innerText(),'')
  console.log('PASS answer guard, HTTP 409, invalid receipt and question switch')

  const exercise=id=>[call(id,'problem',{statement:'怎样测量力臂？',mode:'recall',modelSolution:'从支点作垂线'}),{role:'toolResult',id:'result',timestamp:now,toolName:'problem',toolCallId:id,isError:false,content:[text('ok')]}]
  chats[0].kind='practice'
  records[0]=exercise('practice1')
  await page.reload()
  await test('lesson-inspector-toggle').waitFor()
  const thinking=test('practice-thinking-field').getByRole('textbox')
  await thinking.fill('从支点作垂线')
  await keyboard(thinking,{repeat:true})
  assert.equal(post.length,3)
  response=409
  await thinking.press('Enter')
  await page.getByText(/作答状态待确认/).first().waitFor()
  await page.waitForTimeout(600)
  assert.equal(post.length,4)
  assert.equal(post.at(-1).type,'thinking')
  assert.equal(await thinking.innerText(),'从支点作垂线')
  records[0]=exercise('practice2')
  await thinking.press('Enter')
  await page.waitForTimeout(700)
  assert(reads.includes(4))
  assert.equal(post.length,4)
  console.log('PASS practice thinking 409 and stale target rejection')
 }
 return {mock,run}
}
