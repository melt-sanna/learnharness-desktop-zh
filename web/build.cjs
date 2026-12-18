const path=require('node:path'),fs=require('node:fs'),dir=path.resolve('src')
const license=fs.readFileSync('node_modules/jsqr/LICENSE','utf8')
const result=require('esbuild').buildSync({
 entryPoints:[dir+'/main.tsx'],format:'esm',platform:'browser',bundle:true,
 minify:true,metafile:true,jsx:'automatic',
 alias:{'@/src/core':dir+'/core.ts','@':dir},
 external:['/device.js?desk=1','/assets/lesson-blocks/main.js'],
 write:false,logLimit:4,
 footer:{js:'/*! jsQR '+require('jsqr/package.json').version+'\n'+license+'\n*/'}
})

require('node:child_process').execFileSync('python',['-B','assemble.py',...process.argv.slice(2)],{
 input:result.outputFiles[0].contents,stdio:['pipe','inherit','inherit']
})
