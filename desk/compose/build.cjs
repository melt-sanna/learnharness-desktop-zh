const assert=require('node:assert/strict')
const edits=[
 ['(e.metaKey||e.ctrlKey||!e.shiftKey)&&(e.preventDefault(),E())','(e.metaKey||e.ctrlKey||!e.shiftKey)&&(e.preventDefault(),!e.repeat&&E())'],
 ['type:"submit","aria-label":e&&!g?"Stop":"Send",disabled:!e&&!g','type:"submit","aria-label":e&&!g?"Stop":"Send",onClick:t=>{e&&!g&&t.detail>1&&t.preventDefault()},disabled:!e&&!g'],
 ['!e.nativeEvent.isComposing&&(0,ec.GA)(k.current,g)&&("Enter"===e.key&&(!e.shiftKey||e.metaKey||e.ctrlKey)?(e.preventDefault(),e.stopPropagation(),N())','!e.nativeEvent.isComposing&&229!==e.keyCode&&(0,ec.GA)(k.current,g)&&("Enter"===e.key&&(!e.shiftKey||e.metaKey||e.ctrlKey)?(e.preventDefault(),e.stopPropagation(),!e.repeat&&N())']
]
function transform(source){
 for(const [a,b] of edits){
  assert.equal(source.split(a).length,2,'unexpected anchor '+a)
  assert(!source.includes(b),'already applied')
  source=source.replace(a,()=>b)
 }
 return source
}

module.exports={transform}
