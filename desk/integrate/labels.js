// Shared by the visible action, accessible label, tooltip and the width probe.
function LHActionName(item) {
 const name=item.action.name, key=item.pluginId+"/"+item.action.id;
 switch(key) {
  case "learnharness-mastery/open":return name==="Open Mastery"?"知识掌握度":name;
  case "learning-path/open-paths":return name==="Open Learning Paths"?"学习路径":name;
  case "learning-path/lp-open-parent-learning-path":return name==="Open Parent Learning Path"?"所属学习路径":name;
  case "learning-path/lp-attach-session-to-path":return name==="Attach Session to Path…"?"关联学习路径…":name;
  case "usage-tracker/open-usage":return name==="Open usage"?"用量":name;
  case "activity-heatmap/open":return name==="Activity heatmap"?"学习热力图":name;
  case "study-timer/open-panel":{
    if(name==="Study Timer")return "学习计时";
    if(name==="Break over")return "休息结束";
    if(name==="Break due")return "该休息了";
    if(name==="Paused")return "计时暂停";
    const time=/^(Study|Break) (\d+)m$/.exec(name);
    if(time)return (time[1]==="Study"?"学习 ":"休息 ")+time[2]+" 分钟";
  }
 }
 return name;
}
