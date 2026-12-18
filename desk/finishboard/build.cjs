const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const sha=s=>require('node:crypto').createHash('sha256').update(s).digest('hex')
const part=f=>fs.readFileSync(path.join(__dirname,f),'utf8').replaceAll('\r\n','\n').trim()
function replace(s,a,b){
 assert.equal(s.split(a).length,2,'ambiguous or missing anchor '+a.slice(0,60))
 return s.replace(a,()=>b)
}
function transform(s){
 assert.equal(sha(s),'b3d1a0832c81aca7c67f3b3303a0766ba854176b58812a25fb6acf57d196739c','expected boardcheck desktop')
 const sub=(a,b)=>s=replace(s,a,b)
 const range=(start,end,val)=>sub(s.slice(s.indexOf(start),s.indexOf(end,s.indexOf(start))),val+'\n\t')
 sub('首周记录，以此为起点','首周记录')
 sub('上周暂无记录，这周重新开始','上周暂无记录')
 sub('与上周持平，再多一次就能超越','与上周持平')
 sub('number(lastWeek - thisWeek + 1) + " 次即可超过上周的 " + number(lastWeek)','"比上周少 " + number(lastWeek - thisWeek) + " 次"')
 sub('next ? number(next - answers) + " 次即可达到 " + number(next) : "已完成全部里程碑"','next ? "下一里程碑 " + number(next) + " 题" : "累计作答"')
 range('const persona =','const fullDays =','')
 sub('label: "学习节奏", value: persona, detail: "最活跃的时间约为 " + pad(peakHour) + ":00，最活跃的日子是" + fullDays[peakDay]','label: "最活跃时段", value: pad(peakHour) + ":00", detail: "最活跃日 " + fullDays[peakDay]')
 range('// Streak record.','// Honest signals.','')
 sub('主动承认的知识盲点','回答「不会」')
 sub('unknown + "次“我不知道”"','unknown + " 次"')
 sub('每次都能帮助老师找到教学起点','不计入答错次数')
 sub('streak.current === 0 ? "今天学习即可开始连续记录" : streak.doneToday ? "今日已完成" : "今天学习即可保持连续记录"','streak.doneToday ? "含今天" : "截至昨天"')
 range('el("style",null,','function resetYears()', 'el("style",null,'+JSON.stringify(part('desk.css'))+',root);')
 range('const swatches =','const swatchButtons =',part('palette.inc'))
 range('function courses(panel,day)','function attach(days',part('detail.inc'))
 range('const head=el("div","db-head",null,board);','const panel=el("div",show?',part('week.inc'))
 sub('按本机自然日统计，可能与 FSRS 学习日不同。连续天数与下方统计仅计课程。','本机零点换日，与 FSRS 学习日可能不同。连续天数仅计课程。')
 sub('只显示所选课程类型，切回「全部」可查看闪卡。','选择「全部」可查看闪卡。')
 sub('课程活动 · 色块越深，操作越多','课程活动')
 sub('get(selected)?.failed?"闪卡暂不可用"','get(selected)?.failed?"仅显示课程"')
 sub('●  有闪卡复习','●  闪卡复习')
 sub('b.addEventListener("click", () => { color = c.key;', 'b.addEventListener("click", () => { palette.open=false; summary.focus(); color = c.key;')
 sub('const todayBtn = el("button", "hm-btn", "今天", nav);','const todayBtn = el("button", "hm-btn fb-today", "今天", nav);')
 sub('const left = Math.min(Math.max(box.left + box.width / 2 - rootBox.left, 90), rootBox.width - 90);','const half=tooltip.offsetWidth/2+3;\n\t\t\tconst left = Math.min(Math.max(box.left + box.width / 2 - rootBox.left, half), rootBox.width - half);')
 return s
}

module.exports={transform}
