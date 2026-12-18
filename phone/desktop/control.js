'use strict';
const $=id=>document.getElementById(id);
let state={},busy=false,lastQR='',lastDevices='';
const errors={origin:'学习网址已变更。为保护原有授权，未开启入口。',signin:'请先在电脑登录 Tailscale。',occupied:'8443 已被占用，未更改任何服务。',timeout:'未确认入口就绪，请检查网络和 Funnel 权限。',expired:'邀请已失效，请重新生成二维码。',lost:'连接已中断，请重新开启。',unavailable:'无法启用，请检查 Tailscale 客户端及权限。',failed:'操作未完成，请检查应用状态和本机权限。'};
function render(s){
  state=s;
  const on=s.phase==='on',enabled=s.enabled;
  $('status').textContent=on?'已连接入口':enabled?'连接中断':'已关闭';
  $('toggle').disabled=!s.ready;
  $('toggle').textContent=enabled?'关闭':'开启';
  $('error').textContent=errors[s.reason]||'';
  $('hint').textContent=on?'公开网址正在运行。关闭此窗口不会停用网址。点「关闭」断开所有手机，保留配对。':
    enabled?'请先关闭再重新开启连接。':'开启后通过 Tailscale Funnel 建立公开的 HTTPS 8443 网址。只有配对的浏览器能查看课程。每次启动应用时默认关闭。';
  $('address').textContent=on?s.origin:'';
  $('pair').hidden=!on;
  $('invitation').hidden=!s.invite;
  $('pending').hidden=!s.pending;
  $('invite').hidden=!!s.pending;
  $('invite').textContent=s.invite?'重新生成':'生成一次性二维码';
  $('question').textContent=s.pending?s.pending.label+' 正在申请连接':'';
  $('code').textContent=s.pending?.code||'';
  if(s.invite){
    const rows=s.invite.matrix,key=rows.join('');
    if(key!==lastQR){
      lastQR=key;
      const c=$('qr'),n=Math.floor(290/(rows.length+8));
      c.height=c.width=(rows.length+8)*n;
      const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#102321';
      rows.forEach((row,y)=>[...row].forEach((v,x)=>{if(v==='1')ctx.fillRect((4+x)*n,(4+y)*n,n,n)}));
    }
    $('expiry').textContent='用手机浏览器扫码 · '+Math.max(0,Math.ceil((s.invite.expiresAt-Date.now())/1000))+' 秒内有效';
  }else{lastQR='';$('qr').width=1}
  const key=JSON.stringify([on,s.devices]);
  if(lastDevices!==key){
    lastDevices=key;const list=$('devices');list.replaceChildren();
    if(!s.devices.length)list.textContent='暂无设备';
    for(const d of s.devices){
      const row=document.createElement('div'),info=document.createElement('span'),remove=document.createElement('button');
      row.className='row';info.textContent=d.label+' · '+d.id.slice(-6)+(d.pushEnabled?' · 已订阅通知':'');
      remove.textContent='撤销';remove.className='light';remove.onclick=()=>run('revoke',d.id);
      row.append(info,remove);list.append(row);
    }
  }
}
async function run(op,id){
  if(busy)return;
  busy=true;
  try{
    if(op==='enable')$('status').textContent='正在检查入口…';
    render(await window.phoneDesk.call(op,id));
  }catch{$('error').textContent=errors.failed}finally{busy=false}
}
$('toggle').onclick=()=>{
  if(state.enabled)return run('disable');
  if(state.ready&&!busy)$('confirm-open').showModal();
};
$('cancel-open').onclick=()=>$('confirm-open').close();
$('allow-open').onclick=()=>{
  if(!$('confirm-open').open||busy)return;
  $('confirm-open').close();
  if(state.ready&&!state.enabled)void run('enable');
};
$('invite').onclick=()=>run('invite');
for(const op of ['approve','reject'])$(op).onclick=()=>run(op,state.pending?.id);
setInterval(()=>{if(!$('confirm-open').open)void run('status')},900);
void run('status');
