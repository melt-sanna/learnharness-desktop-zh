function LHDeskGlyph(key){
 const tool={"flashcards/open-sidebar":"闪卡复习","activity-heatmap/sidebar-open":"每日回顾","new-session":"新建教学","new-session-practice":"练习","session-row":"会话","session-row-kbd":"会话"}[key]||key;
 const d={
 "今日学习":"M3 17h18M7 21h10M6 14a6 6 0 0112 0M12 2v3M4 6l2 2m14-2-2 2M2 12h1m18 0h1",
 "新建教学":"M12 6Q7 3 2 5v13q5-2 10 1 5-3 10-1V5q-5-2-10 1v13",
 "练习":"M4 16 16 4a2.8 2.8 0 014 4L8 20l-5 1zM14 6l4 4M14 20h7",
 "会话":"M5 4h14a2 2 0 012 2v11a2 2 0 01-2 2H9l-6 3V6a2 2 0 012-2M8 10h8M8 14h4",
 "闪卡复习":"M7 3h11M4 7h16M4 11h16q2 0 2 2v6q0 2-2 2H4q-2 0-2-2v-6q0-2 2-2Z",
 "每日回顾":"M6 5H5a2 2 0 00-2 2v12a2 2 0 002 2h14a2 2 0 002-2V7a2 2 0 00-2-2H6M8 3v4m8-4v4M3 10h18M8 15l3 2 5-4",
 "learning-path/paths-sidebar":"M7 5h10a4 4 0 010 8H7a3 3 0 000 6h10M3 5a2 2 0 104 0 2 2 0 10-4 0m14 14a2 2 0 104 0 2 2 0 10-4 0",
 "learnharness-mastery/sidebar-open":"M20 12a8 8 0 11-8-8m4 8a4 4 0 11-4-4m0 4 9-9m-1 1v4m0-4h-4",
 "usage-tracker/usage-sidebar":"M4 20V10m8 10V4m8 16v-7",
 "settings-entry":"M4 7h5m4 0h7M4 17h9m4 0h3M9 7a2 2 0 104 0 2 2 0 10-4 0m4 10a2 2 0 104 0 2 2 0 10-4 0"
 }[tool];
 return d?(0,r.jsx)("svg",{width:17,height:17,viewBox:"0 0 24 24",stroke:"currentColor",strokeWidth:1.65,fill:"none",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":true,children:(0,r.jsx)("path",{d})}):null
}
