'use strict'
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const sha=data=>require('node:crypto').createHash('sha256').update(data).digest('hex')
const [root,web,dest]=process.argv.slice(2).map(p=>path.resolve(p))
assert(dest,'Usage: node build.cjs <official-root> <web-root> <output-directory>')
const nm=path.join(web,'node_modules')
const esbuild=require(path.join(nm,'esbuild'))
assert.equal(esbuild.version,'0.28.2')
const files=require('./sources.json')
for(const [file,digest] of Object.entries(files)){
 const source=fs.readFileSync(path.join(root,file),'utf8').replaceAll('\r\n','\n')
 assert.equal(sha(source),digest,file)
}
const result=esbuild.buildSync({
 absWorkingDir:root,
 stdin:{contents:fs.readFileSync(path.join(__dirname,'entry.ts'),'utf8'),resolveDir:root,sourcefile:'entry.ts',loader:'ts'},
 bundle:true,platform:'node',format:'cjs',target:'node22',write:false,metafile:true,
 nodePaths:[nm],
 alias:Object.fromEntries(['typebox','typebox/value','typebox/compile','typebox/format','typebox/system'].map(k=>[k,require.resolve(k,{paths:[web]})])),
 minifyWhitespace:true,
 banner:{js:'// LearnHarness v0.8.0 · AGPL-3.0-only · paired adapter modified 2026-12-18'}
})
assert.deepEqual(Object.keys(result.metafile.inputs).filter(k=>k.startsWith('src/core/')).sort(),Object.keys(files))
assert.deepEqual(Object.values(result.metafile.outputs)[0].imports,[])
const bytes=result.outputFiles[0].contents
assert.equal(sha(bytes),require('./release.json').sha256,'unexpected output')
const target=path.join(dest,'core.cjs')
fs.mkdirSync(dest,{recursive:true})
fs.writeFileSync(target,bytes)
console.log('PASS',Object.keys(files).length,'official sources, self-contained core.cjs',sha(bytes))
