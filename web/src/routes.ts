export const featureTitles = {
  flash: '闪卡',
  heatmap: '学习热力图',
  timer: '学习计时',
  usage: '用量统计',
  agents: '后台智能体',
  folders: '文件夹',
  manage: '电脑插件与模型'
}

const routes = new Set(['home','teach','practice','graph','mastery','paths','settings',...Object.keys(featureTitles)])

export function currentRoute() {
  const hash = location.hash.slice(1)
  return routes.has(hash) || /^chat\/[\w-]{1,128}$/.test(hash) ? hash : 'home'
}
