'use strict'
const http = require('node:http')
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')
const push = require('./push.cjs')

const minute = 60000
const ttl = 10 * minute
const token = () => crypto.randomBytes(32).toString('base64url')
const object = value => value && typeof value === 'object' && !Array.isArray(value)
const idOK = value => typeof value === 'string' && /^[\w-]{1,128}$/.test(value)
const extensions=require('../features/index.cjs')
const ops = new Set([...Object.keys(extensions.ops),'home','chat','create','send','paths','graph','mastery','media','status'])
const adapterErrors = new Set(['invalid','not_found','busy','stale','conflict','unsupported','unavailable','failed','unknown','closed'])
const routes = new Set(['/v1/lan','/v1/pair','/v1/wait','/v1/challenge','/v1/session','/v1/call','/v1/events',
  '/v1/push-key','/v1/push','/v1/notice','/v1/logout'])
const labels = ['Android 浏览器','iPhone / iPad 浏览器','网页浏览器']
class GatewayError extends Error {}
function fail(code='BAD_REQUEST', status=400) {
  throw Object.assign(new GatewayError(code), {code,status})
}
function errorCode(err) {
  return err instanceof GatewayError || adapterErrors.has(err?.code) ? err.code : 'INTERNAL'
}
function encoding(header){
  const accepts=new Map()
  for(const part of (header||'').toLowerCase().split(',')){
    const match=/^\s*(br|gzip)\s*(?:;\s*q=([01](?:\.\d{0,3})?))?\s*$/.exec(part)
    if(match)accepts.set(match[1],Number(match[2]??1))
  }
  const br=accepts.get('br')||0,gzip=accepts.get('gzip')||0
  return br&&br>=gzip?'br':gzip?'gzip':null
}
function compress(data,format,quality){
  return format==='br'?zlib.brotliCompressSync(data,{params:{[zlib.constants.BROTLI_PARAM_QUALITY]:quality}}):
    zlib.gzipSync(data,{level:quality})
}

// Only the program's immutable core renderer, loaded lazily instead of during
// pairing. No profile, runtime plugin directory or client-supplied path.
function rendererAssets(){
  const base='/assets/lesson-blocks/'
  const pins=new Map(Object.entries({"LICENSE":["e0eedba615d5cd1b986afb6c5b3a4b1ae33713e7e9dc74d19daec5e3221f9d2e",35184],"THIRD-PARTY.md":["44eefee54d845218a94b497799a48e8ca1d7f4d287b587e500f8d1adb73593cd",4985],"assets/chunks/abc_tunebook_svg-R3AE46Z2.js":["4fb7c49485deabf39b616b5f99f861bdab4644bc67fbe19e36b26cf536354580",453866],"assets/chunks/chunk-KPYJRZDP.js":["4db6de4ff00932dd562abf6c694ef49421db35165f74ab46fe436402d9fc079f",111],"assets/chunks/smiles-drawer.min-ROYBUTP2.js":["ca443212931fefc13b9b75338363b874ba6881a24949cdd6f18c7229556ff9d6",197126],"assets/fonts/bakoma/LICENCE":["5887eee5a0041c99ff06b8f03f44dcd7303c0bff8dc7084e89ee32df6458e74b",1440],"assets/fonts/bakoma/ttf/cmb10.ttf":["74ac90a9cbd7648d7e3bf751ed3ba95c23fafd047e1bd6500d66c69ac28a1197",25464],"assets/fonts/bakoma/ttf/cmbsy10.ttf":["3b2216f42a8c19655e792f03f0cf9c69290c02881f44f10122c407bb2c2b8768",29912],"assets/fonts/bakoma/ttf/cmbsy6.ttf":["067a86ea54da6f37b05dd6019cc6ec20fe9fdbff49045db64c2f1b432f1f42e4",31508],"assets/fonts/bakoma/ttf/cmbsy7.ttf":["dac62197afc484a1f5c8d2d39a69b52b922a036e36958c14dd498f2d1dbfbe66",30668],"assets/fonts/bakoma/ttf/cmbsy8.ttf":["1ae9052b426c9950dd40c11c170ca23c173d803a4c1a5a32bc2ee7ea7b53e29b",30140],"assets/fonts/bakoma/ttf/cmbsy9.ttf":["9611df325dfc358739c06fdd6c455f5ebe7276a312840c4a294788f17aedaf65",30564],"assets/fonts/bakoma/ttf/cmbx10.ttf":["20b87f768632c300de42d07bc13567a0a3502c9e6ee6ea0658c4e5462191d4db",25740],"assets/fonts/bakoma/ttf/cmbx12.ttf":["8a4bb55f714c2ec9b51795eb15555e20ed2677b9394f2a7c5e8fc24cb858bf66",25728],"assets/fonts/bakoma/ttf/cmbx5.ttf":["e4e2a2a34d8644b0eebf2eb30cc4a59a9ec76b1abe31d6bdb53830ae16e88e5b",25944],"assets/fonts/bakoma/ttf/cmbx6.ttf":["bd929beb2eaddc46fa0243db12ee6ce3f8520ef2a73ca14ee8984154af65a706",25924],"assets/fonts/bakoma/ttf/cmbx7.ttf":["1bcc57cc2dc760ce0bff01fdc4effa57c5c0e3223330d1cdeb714c669ba7f303",25852],"assets/fonts/bakoma/ttf/cmbx8.ttf":["959ce57aaca49408e997b9a4fc1e927dc377272e177c7555764cb41a03bb501c",25800],"assets/fonts/bakoma/ttf/cmbx9.ttf":["af7e23c890c69cbdb86c283e1a1ebdbd5e11ea51228eb04bf1935c3b70001fe4",25808],"assets/fonts/bakoma/ttf/cmbxsl10.ttf":["585607fd64ea895fb8015a2c1830dfe9d6d92e0d8e0579ce57e8eca817f1686e",26832],"assets/fonts/bakoma/ttf/cmbxti10.ttf":["fc06334fd14b3ad6d963b74dad0738b63995252442407286e0995ff22b7df416",32852],"assets/fonts/bakoma/ttf/cmcsc10.ttf":["21df2551356c3c1b3bdb6f0c697014a601c30449c7a96d923b29960d8caf0e63",25500],"assets/fonts/bakoma/ttf/cmcsc8.ttf":["4185ba8148804f929c088b961ca66854a084e1a58882d6fb5ed690007dc3f9ef",25676],"assets/fonts/bakoma/ttf/cmcsc9.ttf":["5b0309b64dda524d25cc2723a671cae49c02a41dcc0afd6a48583c01ba970971",25556],"assets/fonts/bakoma/ttf/cmdunh10.ttf":["47c0fc9be4058aa9d00fe8613c140c9bb5dc29384e627d28cfd5cd0ef242ce65",26968],"assets/fonts/bakoma/ttf/cmex10.ttf":["f52d779ff1782bd2650206aeb2ca2a312ff44df8cebe3560ff46b01d9639338f",20792],"assets/fonts/bakoma/ttf/cmex7.ttf":["e5abaffd387d293f8be7592ab525eebe8b24b70f3b9d93330b27507ff615da23",21280],"assets/fonts/bakoma/ttf/cmex8.ttf":["382bff0cc9ca14f197c7bed126330b0c16619309dce6013f65f21ea8520d9bcd",21172],"assets/fonts/bakoma/ttf/cmex9.ttf":["1c9343d4fa5ee79024a27229f507ef571f4b50fb62032f72dc66a997c32f1c03",20912],"assets/fonts/bakoma/ttf/cmff10.ttf":["5d62e3b3b448ecd90bf9171ca62d03d44fd96cbec5b1cfed0ffe156584ba43f0",31260],"assets/fonts/bakoma/ttf/cmfi10.ttf":["e04e13869135e0761ec0b21594f885e4b9c0ea9ed85e3541fc21359c0c7988ab",31900],"assets/fonts/bakoma/ttf/cmfib8.ttf":["7fc1bc0e70bf1cfa21fce5dba32efc6c63ff6ff400f8c5a05025bb5a2d36bd4c",27280],"assets/fonts/bakoma/ttf/cminch.ttf":["7524d8046ce744f72609375f908cd83f9cebdf5e1805a1a8fe8f56d3c08f5328",8556],"assets/fonts/bakoma/ttf/cmitt10.ttf":["7f6f429a4f5a718ead24535fb97a1ab974a8e1dc688e6712180140280eeb5bec",29488],"assets/fonts/bakoma/ttf/cmmi10.ttf":["13def3492c08f2a794663856151b5e8d6e62c35f790551d5276dd8909eb736ac",32456],"assets/fonts/bakoma/ttf/cmmi12.ttf":["8af158ce32d99011f28f472ab9fc910ce1fd5380d78cd459d09af15a3a6f0586",32164],"assets/fonts/bakoma/ttf/cmmi5.ttf":["468c2cc42ef94fe24ff4422a0eee5658e34604839f71180dca71522545ee51cd",33344],"assets/fonts/bakoma/ttf/cmmi6.ttf":["001839320490c783fe13ba5deddc2efe10d688898b572fb9138bfc48353d339a",33276],"assets/fonts/bakoma/ttf/cmmi7.ttf":["8e1b1ebb0d84703820a056d33d221c10e09434fa9f226e136e09dc4d1172766c",33340],"assets/fonts/bakoma/ttf/cmmi8.ttf":["40f633242ba1735680f010ca020d653d6d9e34ceedac398ea56ea2f776e488bf",33220],"assets/fonts/bakoma/ttf/cmmi9.ttf":["5d56d0179bec8f869487bb49667ee10cc25c83f4b72984ba8a29e697c3281ff3",32512],"assets/fonts/bakoma/ttf/cmmib10.ttf":["24e8d8ee92d590a0fde20f49be6e1c188755bc2bef1e3d2d0c26345ea748ea8d",32548],"assets/fonts/bakoma/ttf/cmmib6.ttf":["89e39ed628369086c4625f0dd198e3d76e3db7dee861df260c321c3d5b75ab8a",33300],"assets/fonts/bakoma/ttf/cmmib7.ttf":["3b5227029d21ffeb687f4a2b91a72d0d46ac3dee45522a7a66d0235a5ede6c5c",32604],"assets/fonts/bakoma/ttf/cmmib8.ttf":["e5e5b1005ffce8a6fc91351eee29f38cafbfa7b54fe7f8d42bb98c91e12015cb",32508],"assets/fonts/bakoma/ttf/cmmib9.ttf":["14d850b16c44837d31ab241eda68303854eeddc7fa6bc59a5bfbdb1c078fa107",32404],"assets/fonts/bakoma/ttf/cmr10.ttf":["389ca605d674b3bd5dd2788f346dddd7202e18d95de2358529a90059d01c2097",26160],"assets/fonts/bakoma/ttf/cmr12.ttf":["7d2b6fa50d80c941b6fad85792d13f6618f9c7b61e70bdc6ac25d61d28095624",26300],"assets/fonts/bakoma/ttf/cmr17.ttf":["c41680d09d8ea4ecc6077f021a7f8b4813f5c47db15990afc9164cb5dda074eb",27336],"assets/fonts/bakoma/ttf/cmr5.ttf":["31c284bd54ab2b6af4bdc782acc1dd60bfd7a024af0f3631ededf194e98460e4",25584],"assets/fonts/bakoma/ttf/cmr6.ttf":["e3fc05109780dfe291c50f9394b4ed990a895d9dabb7fa1caec652ef548b8f62",26612],"assets/fonts/bakoma/ttf/cmr7.ttf":["8c8c7c16e8aad954e21deb77ca08e393036481f80d35c80c00a9353bd77f2fb2",26256],"assets/fonts/bakoma/ttf/cmr8.ttf":["7f32c4c53347a1d4778b9426915fcdd674c0e8c4f321054060f3976abae3b785",26404],"assets/fonts/bakoma/ttf/cmr9.ttf":["f1b54d94bdd0d4d5b8c9a6833c8b20ac8bea59d3f1827aa48acde2d27ef3f095",26280],"assets/fonts/bakoma/ttf/cmsl10.ttf":["e29af3b8469b310e3997e8b077ce93d0d9edef3c9c17a5c0077d9c41b602d038",27812],"assets/fonts/bakoma/ttf/cmsl12.ttf":["5e65f98ea17cdabf1eb45fd90c3e304431d584cb35e37cac680826c9790ecc52",27832],"assets/fonts/bakoma/ttf/cmsl8.ttf":["c89d920c65f4ebff88edd46190538ee34a8633d972a1a9e31df42caceb723a7c",27772],"assets/fonts/bakoma/ttf/cmsl9.ttf":["f7f11d0dff65c279d6676bc4c9a8449e6a162483e7be876c97fb69934ce47d0d",27896],"assets/fonts/bakoma/ttf/cmsltt10.ttf":["95de5bed4369e54d35ff781d9b08f7c9fff2067f421b4395dd2e64998e54c0c2",28728],"assets/fonts/bakoma/ttf/cmss10.ttf":["16796575d1b16bb62ad246221df7510f395fb7433245d3e0ef610a5e5bd2e972",20164],"assets/fonts/bakoma/ttf/cmss12.ttf":["2bb1b9d61242bab6a3713a998e138065a77f5c35ba4f637eb334d9e815f0fe97",20088],"assets/fonts/bakoma/ttf/cmss17.ttf":["0378f970bc85bdea858d48db688e64843357612ad1de7e73e7e42e09d8eaf3a0",20256],"assets/fonts/bakoma/ttf/cmss8.ttf":["2d2ced83da9b0aeb01cc9947c55c07dcc34d3067c104046d68784f8138e81fca",20176],"assets/fonts/bakoma/ttf/cmss9.ttf":["d88e5031865c2cea2e3aaf073d12fc71575652c94f26abc46adde7b853c06e90",20080],"assets/fonts/bakoma/ttf/cmssbx10.ttf":["ccbd28d5e90fc1893cf8b8786251c93ae28e49bcbf3534c43bb649f97aa4c46e",25352],"assets/fonts/bakoma/ttf/cmssdc10.ttf":["cf99ba33cc22dbd0e720821b4bb08edcea0c3690e4e7d035580c0fa4fab69ef4",24864],"assets/fonts/bakoma/ttf/cmssi10.ttf":["f33c178c032e965e9d324e41d2909e95b4e670c2be669f267057f127c852d174",20988],"assets/fonts/bakoma/ttf/cmssi12.ttf":["471b0c01b503a0f90ce5e24a6ed8b8faa4be37a8869c8c7ad9fe10f3dd87be2f",20936],"assets/fonts/bakoma/ttf/cmssi17.ttf":["da41d1d80073afff7b0604a47cca59221617a595ea9199e3bbdd67dae25d71d8",21176],"assets/fonts/bakoma/ttf/cmssi8.ttf":["66214b4bdfd516d33e0a55da27dce0aa8553365fc31279dfe4589aa9eae107b0",20912],"assets/fonts/bakoma/ttf/cmssi9.ttf":["56ba697a9acdb1a8175a1629159f6bd61634498eb0ac23a9a13298c7380dcb44",21016],"assets/fonts/bakoma/ttf/cmssq8.ttf":["9a868c586a30481a89209b148aa1d9a1bf7c6e606cdd800c7f97745c66eadf4f",25704],"assets/fonts/bakoma/ttf/cmssqi8.ttf":["35892c630466b11044f52724d3af8e56d1f2d181580ba7256ae407b6ac95d105",27124],"assets/fonts/bakoma/ttf/cmsy10.ttf":["dbe9afd84b38c50a49007cb9b91fb5772f8f3a5fb087ecba9a41d3df92271f4b",29224],"assets/fonts/bakoma/ttf/cmsy5.ttf":["495e6c71537c569b783ceefa550479a690acfe84a5de50440df4399985eb6faa",30048],"assets/fonts/bakoma/ttf/cmsy6.ttf":["421f8caa57532c0b0d87bd6a37eb8ad784d1c79a67743250c4e9b9d43658fb5e",30076],"assets/fonts/bakoma/ttf/cmsy7.ttf":["5d5999189ecb9e5e7c03c2b3b4cc1824703a4b2d49971d781b1b0da66e4861f3",29628],"assets/fonts/bakoma/ttf/cmsy8.ttf":["83852cd513242bfbe5cb4d9f681b16e1fb78549ef569c27c80973e7ba213aa48",29144],"assets/fonts/bakoma/ttf/cmsy9.ttf":["60004ae46faf3d06013d09e9c82f919d4485e5d18d6b6f4b645fe3e28518ae72",29148],"assets/fonts/bakoma/ttf/cmtcsc10.ttf":["a3121c976e4ce59508c394076dffb7c89e6a9903dafd3ed52e85dfc3ba212760",28288],"assets/fonts/bakoma/ttf/cmtex10.ttf":["956f321aa59cfe96a6d8a5f03283753359a57ea25fd83b8b50b93e9f8b20087b",26772],"assets/fonts/bakoma/ttf/cmtex8.ttf":["a4f07c70e794bf01ed0e9c1b3ebfe5e989703b9c0f08beb0f10688d66a18c308",26616],"assets/fonts/bakoma/ttf/cmtex9.ttf":["af57805eb1cbe692676ba4d4dc1e3a831f5bc65ad59589f32bf13ad290d2aafb",26920],"assets/fonts/bakoma/ttf/cmti10.ttf":["9b71b93d9456e606b3eb9f0f73c2ece3013ca2954db60c8f0fc859b174867f5f",32652],"assets/fonts/bakoma/ttf/cmti12.ttf":["7c42c215d689bfbbc3ac2744265e35f0e6ed6c89997b4446fa85d0221bf7b5f3",32608],"assets/fonts/bakoma/ttf/cmti7.ttf":["3a45886cb9ddf8d7792f75636c46d5462b39cd9eb57ac613df72840a622f2846",33624],"assets/fonts/bakoma/ttf/cmti8.ttf":["828f4ac3960a0eac5c5f9cdfd1516b518e2ae03e99e9cbb7d760053b669dba86",33548],"assets/fonts/bakoma/ttf/cmti9.ttf":["6d3dc4f6384dcdc4fb9f484cdf5a79ee96a9fefe23cb6086063bb7843c967bf4",32756],"assets/fonts/bakoma/ttf/cmtt10.ttf":["574795160871376cf5840328705702287df0d4e8ec4a9c4756e43e26a78f0a6c",27700],"assets/fonts/bakoma/ttf/cmtt12.ttf":["03b20fc2123b2a3438d669a36baed6792ef451b9ef8588c9df240cf021c09dbc",27552],"assets/fonts/bakoma/ttf/cmtt8.ttf":["1c5f3f4e0b8db47938852f51d032b3003034a9d0f919cceea45b700857005ad1",27404],"assets/fonts/bakoma/ttf/cmtt9.ttf":["e73319b49e04eb9487d1d674531f81bb8d585aa580e254737233b30c861f5ab1",27716],"assets/fonts/bakoma/ttf/cmu10.ttf":["edfeeeeb903e8168cc1004a44a10e8e008b8edff35a283ba20c2617242404dd5",28784],"assets/fonts/bakoma/ttf/cmvtt10.ttf":["d68442a4f661f74b3e39c0fe1c6b3f4b0f09a3cb1eca565d44cc88640089c998",29284],"assets/fonts/bakoma/ttf/euex10.ttf":["0eecfad34810143431532e3601b1f32d3d4b4bad7ec93347ffd798bb53d3b35f",11348],"assets/fonts/bakoma/ttf/euex7.ttf":["559c577e3cbce695ef66d41faa4f314b118c0b3f14c2937e2fc49cda2cdea6a5",11348],"assets/fonts/bakoma/ttf/euex8.ttf":["e5f60b175531494f548416f61838b830f38b0708a483c8dbb2ed28268b4438f1",11376],"assets/fonts/bakoma/ttf/euex9.ttf":["cbaf72955f279e3325c3d8a6e849821f320f41ffaa073ae7c29aec0ec4d62e7b",11244],"assets/fonts/bakoma/ttf/eufb10.ttf":["20cebd5058cbc59f0c30d0636af279b223fde2dc31488efac7aa281dde50b876",23536],"assets/fonts/bakoma/ttf/eufb5.ttf":["0fe5744d99a986d16de595d9ab25c879a40383983ef40a7078d34188a11c5e89",23792],"assets/fonts/bakoma/ttf/eufb6.ttf":["0577faf2083d7f47ffca2d3e1cf15cda404ca8c0ee407d7edc51a88d40b2e406",23788],"assets/fonts/bakoma/ttf/eufb7.ttf":["f68bba0c05f95e8fa1b8c84d31cc93cba86ad1c4d961c2318f084dd9f4c3f5f9",23608],"assets/fonts/bakoma/ttf/eufb8.ttf":["3a254965a10768fc8a82f5355b1003f816accfc8b9b325128837c96f00a782fd",23648],"assets/fonts/bakoma/ttf/eufb9.ttf":["013fc19cdf59277d3db3949345743dc8a197382b73668ad8826bd93c11a0a344",23552],"assets/fonts/bakoma/ttf/eufm10.ttf":["35077982f40be4906f365f8e9059a0cff5660b4819930ad4ce7102ff70f88fa7",23460],"assets/fonts/bakoma/ttf/eufm5.ttf":["3df5b77c871bd56a9e6f4604b7b5b9b1c7624e0ea98a6cd9c5fbe1383d95bd52",23812],"assets/fonts/bakoma/ttf/eufm6.ttf":["f68dc2b004df589f8061c55bb7a85505fa707db879fff2e105fef19fef04160e",23536],"assets/fonts/bakoma/ttf/eufm7.ttf":["c4cfa3303c4c6f5f669c4cce88bf1c20c316b3ae62e1c11804cff78c66610667",23312],"assets/fonts/bakoma/ttf/eufm8.ttf":["9a72f4a4fc06718fef3b1fc84330b5dfb1f7e27551ed296299f4b5c106c5752b",23516],"assets/fonts/bakoma/ttf/eufm9.ttf":["c8553644d91e8c7afe237c287d21dd01c2c92e6dca79705a42661143758aac98",23520],"assets/fonts/bakoma/ttf/eurb10.ttf":["0d01db451fe405e5ab5533ae596911b458f5c5a6430383172bef952c030d224d",25020],"assets/fonts/bakoma/ttf/eurb5.ttf":["a2ceb0b67e6815ec8f88a373632b2802d220706c04cd2188ccbba7dc990e4e82",25432],"assets/fonts/bakoma/ttf/eurb6.ttf":["dc4142a1f3bf846de5b6d9fffd4f0403481a0c7d712521bd2578ea7ca36bfd0b",25316],"assets/fonts/bakoma/ttf/eurb7.ttf":["f89d69d4e2e8d3de6f705db60bf43045d6d82cd36e27bdca74bbcf399e0d4575",25280],"assets/fonts/bakoma/ttf/eurb8.ttf":["e0b5b649b243545852f8510cab5a07b23200fadb9c725d4133c2e15fee7cb250",25100],"assets/fonts/bakoma/ttf/eurb9.ttf":["3efca9e94058eb7d5a63b27de4478a664e188c315c71c119bf3be191a0097586",25028],"assets/fonts/bakoma/ttf/eurm10.ttf":["5461ba88a7ec0ad8c8f2ebef4cf9e1a7a1d6ea2a7e1bc13011ac882f27f92bdd",25012],"assets/fonts/bakoma/ttf/eurm5.ttf":["3d2eee256beeaf6c0167b656df2491e4914e86973bd17c0f66d78e8d1172bf33",25604],"assets/fonts/bakoma/ttf/eurm6.ttf":["cfe525ba7573a8c5ab70b3c95bbbcfbb068752db3530b264160afec794644227",25308],"assets/fonts/bakoma/ttf/eurm7.ttf":["56cd94893002273b7a7086d6073e9e83e77ec64ff943791502b58b023f463d8e",25544],"assets/fonts/bakoma/ttf/eurm8.ttf":["94159e2d3e21f8c58095f595681caad2156b551c199c73858790ab529e34d018",25392],"assets/fonts/bakoma/ttf/eurm9.ttf":["652b5df43a6d9a669135de6e7cf21aaff494463705b6da6eb398b5ab639aa461",25092],"assets/fonts/bakoma/ttf/eusb10.ttf":["b49f5176d5b8d05743be323b36892595977eeac07208ebec4cde90afbdab06c5",11844],"assets/fonts/bakoma/ttf/eusb5.ttf":["a4143ddf9671aa4dce552f9378bba73b6c7297de6136e588d37246327ba39904",12176],"assets/fonts/bakoma/ttf/eusb6.ttf":["28590a7bbc0ea71d121f5369ea78976aaa5885918213eda8a200ccebeecdb9fd",12012],"assets/fonts/bakoma/ttf/eusb7.ttf":["76a075a52f20d29db3cc3e38eb3738beab1e774a5dad5ff0c9bd4ead64e02ee6",11948],"assets/fonts/bakoma/ttf/eusb8.ttf":["f047e0ced42b2eb95189c8ec334ed351442471e6ecd0bef0598c045d4508d82b",11956],"assets/fonts/bakoma/ttf/eusb9.ttf":["0962dcf6a48b996dd11d71e286dd35bcb57127e0599add6255cc93f4319543e5",11928],"assets/fonts/bakoma/ttf/eusm10.ttf":["c532841cd202bc53aac7b0be11b6e00f088c79718d5223763b0405d0978764b5",11972],"assets/fonts/bakoma/ttf/eusm5.ttf":["c43a6c16dd87e25274e666e1b4a975089c8f9753c8001674e324c341a0a52e69",12224],"assets/fonts/bakoma/ttf/eusm6.ttf":["863548e9c7f9f690f0791a1352207361bd92ee68054d62f523ebcbecc2fe0a71",12120],"assets/fonts/bakoma/ttf/eusm7.ttf":["37e86223b8f83c14247fc5e4a86747318dc49aca432453f2ffc725af15e768fc",12016],"assets/fonts/bakoma/ttf/eusm8.ttf":["42810635697eab84c275302fcfa99bbece0b2881babf79c88e5c77551d5f8704",11948],"assets/fonts/bakoma/ttf/eusm9.ttf":["12fdc2766de28a33ce36530381ecac9830ded159dbbf7a9a67902ed0506265bd",11920],"assets/fonts/bakoma/ttf/msam10.ttf":["5f62aca34f51ba48abbb71a6187a6e68e1af5c070865dba0bac732878c16764a",28140],"assets/fonts/bakoma/ttf/msam5.ttf":["ffde249d13cac07aace8a76bf8bfb6f4125d0bbd34265f00355904c7203ea435",28608],"assets/fonts/bakoma/ttf/msam6.ttf":["b57ec2cfcb07d1e884a7eddd32b10bf609d5a33e8fb499f65d5289752708104a",28648],"assets/fonts/bakoma/ttf/msam7.ttf":["2e335b74432ae4176975889caa4babf9b9e47d8033ab7728a4ad27d94ed34032",28492],"assets/fonts/bakoma/ttf/msam8.ttf":["ef2f9798e9ca681188cee03ccef919c7da12b862c4d92879178c59474ca286c9",28032],"assets/fonts/bakoma/ttf/msam9.ttf":["cff68085ade0099fda1ddea5a4d7ab6ae75df030c21380a0ee7ce051c845f9d7",28176],"assets/fonts/bakoma/ttf/msbm10.ttf":["15941dcc39be031b27272913eaafb6c41bb1291cf45e9c60ec037adcd3293584",37604],"assets/fonts/bakoma/ttf/msbm5.ttf":["01570ec88259ad06bf1e8fb0158d2a7b6165e920a2060a2ee5ecde81eead75ec",38428],"assets/fonts/bakoma/ttf/msbm6.ttf":["474cb6d5133857321ce9b3ec090da8ba6bd422595db7892a5075d7311a5f6a67",38260],"assets/fonts/bakoma/ttf/msbm7.ttf":["18276e8c0458d44ed4ad9085553239b9dded300bb50204252be8906ff215c603",38248],"assets/fonts/bakoma/ttf/msbm8.ttf":["4ecc0b97e472e7929d84c501d679d76488d84fc6cf9ac230420d30853adcc604",37748],"assets/fonts/bakoma/ttf/msbm9.ttf":["946f2d02f31388887a39e090aa5e285fd868fbfde45b59da719f4b0c14adc044",37688],"assets/fonts/fonts.css":["51b535a7ec27cc334d95bd080202bbf768700a55ebc276846ef1fbe83889b07b",12898],"assets/tex-worker.js":["276a21af9ddd19abcac55ac069aae95f4ffafe050dc795fe2a34b3b451075073",384975],"assets/tex/core.dump.gz":["ae9f69dfe3837606240c5b9cb50f86aa0ee7463bbae4c26f2843b17eb155b91f",3252439],"assets/tex/tex.wasm.gz":["f8667f45e90039832df4f62550f10ff0c2f47781dbfdde9510f0ff3f360a61ba",121703],"assets/tex/tex_files.tar.gz":["492271c589ab2d7b64c22a09f927ea09cd5ee3fc696a46067ddea2da4693c86f",1386194],"licenses/@prinsss-dvi2html-LICENSE":["3a52300f6e67a1f1c19959aec599fd7d0ffce3f566321b90a0c08bd7254ef3f2",1082],"licenses/Apache-2.0.txt":["3ddf9be5c28fe27dad143a5dc76eea25222ad1dd68934a047064e56ed2fa40c5",11560],"licenses/GPL-3.0.txt":["230184f60bae2feaf244f10a8bac053c8ff33a183bcc365b4d8b876d2b7f4809",35823],"licenses/PyDvi-NOTICE.txt":["174e6e3a8e3210c07ad14343b091912722e235b32ddd01f02512acc705988bbd",1013],"licenses/abcjs-LICENSE":["842634cf42996c9bb69e70b94e1a7293a85ab3816df729c8ca01eed7a322ad74",1145],"licenses/bakoma-LICENCE":["5887eee5a0041c99ff06b8f03f44dcd7303c0bff8dc7084e89ee32df6458e74b",1440],"licenses/base64-js-LICENSE":["5b37224c080cdcc97c871ada971c224e9926370fe74f11b539aa1cf9f3b1aca1",1081],"licenses/buffer-LICENSE":["06bafa45fdad2579ba0e43b0c9b2c6290287c99c4203c300254a462b38a307f6",1106],"licenses/charenc-LICENSE":["74e116190bb682ea35c0632159c71801815c5554df4e01a9c9ba08662f61949f",1547],"licenses/chroma-js-LICENSE":["23eb5996a6f4bdafbdce5607cb531e5321251b71515effea12241c54ae0e0aba",2418],"licenses/crypt-LICENSE":["74e116190bb682ea35c0632159c71801815c5554df4e01a9c9ba08662f61949f",1547],"licenses/ieee754-LICENSE":["18d45466ba3253deae04667e267a91ea8de8548f18c1125264d1c9db28194cc1",1465],"licenses/is-buffer-LICENSE":["c7cc929b57080f4b9d0c6cf57669f0463fc5b39906344dfc8d3bc43426b30eac",1081],"licenses/isomorphic-tikzjax-LICENSE":["d7bd10db098a03db9e36e41f3e6f67548602d11486904fb4f1d98b3d64ab7258",19035],"licenses/md5-LICENSE":["b08b42c21289534dc6dab871be541faec551ea584349370c5081e00e5d58f0b4",1510],"licenses/pako-LICENSE":["a04665b3b2de56c66730c1f720f528175739e4104f79073614aa611da1e85539",1104],"licenses/smiles-drawer-LICENSE":["919c7fa7363867d5785a1362aeb1df8ffa62f976db7f963fd57c397c2cbadeb4",1106],"main.js":["07702cf244e2653aa73b182e75290f5373e31fa1d2b63f4e14ddf17e0099bd7c",18809]}).map(([name,pin])=>[base+name,[name,...pin]]))
  const held=new Map()
  const web=new Map(Object.entries({"assets/chunks/abc_tunebook_svg-R3AE46Z2.js":[[["this.dummySvg.setAttribute(\"style\",e.join(\"\"))","this.dummySvg.classList.add(\"lh-block-notation-probe\")"],["l.setAttribute(\"style\",\"font-size:0.7em\")","l.setAttribute(\"font-size\",\"0.7em\")"],["p.setAttribute(\"style\",\"font-size:0.7em\")","p.setAttribute(\"font-size\",\"0.7em\")"]],"ecaae831078342b944be9bc1189ff2a4a66c296b1231c2651541a32c99eadfbf"],"assets/chunks/smiles-drawer.min-ROYBUTP2.js":[[["u.setAttributeNS(null,\"style\",`transform: translateX(${r}px) translateY(${i}px)`)","u.setAttributeNS(null,\"transform\",`translate(${r} ${i})`)"],["r.setAttributeNS(null,\"style\",\"fill-rule:nonzero;\")","r.setAttributeNS(null,\"fill-rule\",\"nonzero\")"]],"26ba074a3f4e97fed5b569c18b9134b6d2c848e43c51e443dd505aabab7f5f8b"],"assets/tex-worker.js":[[["var yB=globalThis,xB,jr;yB.onmessage=","var yB=globalThis,xB,jr;\n      jr=new URL(\"./tex/\",import.meta.url).href;\n      xB=new Nt(jr);\n      Promise.all([xB.preload(),xB.loadAllTexFiles()]).then(\n        ()=>yB.postMessage({texReady:true}),\n        ()=>yB.postMessage({texReady:false})\n      );\n    yB.onmessage="]],"7e4b74c3d2b932f84cac1f9df2796e89999eacf3eae2cff0386ce13409abb468"],"main.js":[[["pump(){if(this.disposed||this.current)return;","\n      warm(){\n        if(this.starting)return;\n        let worker;\n        const settle=ready=>{\n          if(this.starting!==worker)return;\n          this.starting=void 0;\n          clearTimeout(this.timer);\n          this.timer=void 0;\n          if(worker)worker.onmessage=worker.onmessageerror=worker.onerror=null;\n          if(ready){\n            this.worker=worker;\n            this.pump();\n          }else{\n            worker?.terminate();\n            for(const job of this.queue.splice(0)){\n              job.signal.removeEventListener(\"abort\",job.abort);\n              job.reject(new Error(\"TeX assets unavailable\"));\n            }\n          }\n        };\n        try{\n          worker=this.starting=this.createWorker(this.workerUrl);\n          worker.onmessage=e=>settle(e.data?.texReady===true);\n          worker.onerror=e=>{e.preventDefault();settle(false)};\n          worker.onmessageerror=()=>settle(false);\n          this.timer=setTimeout(()=>settle(false),45000);\n        }catch{settle(false)}\n      }\n    pump(){if(this.disposed||this.current)return;if(!this.worker&&this.queue.length)return this.warm();"],["if(!this.worker){let r=this.createWorker(this.workerUrl);this.worker=r,r.onmessage=","if(!this.worker.onmessage){let r=this.worker;r.onmessage="],["this.queue.splice(l,1),r.removeEventListener","this.queue.splice(l,1),this.starting&&!this.queue.length&&this.stopWorker(),r.removeEventListener"],["stopWorker(){let e=this.worker;","stopWorker(){if(this.starting){clearTimeout(this.timer);this.starting.terminate();this.starting=void 0}let e=this.worker;"]],"7f9def5d3764e33805cbbae865bdda06902ebef549fcec2414b44457b780279b"]}))
  return (route,req,res)=>{
    const record=pins.get(route)
    if(!record)return
    const [name,digest,size]=record
    if(name==='assets/tex-worker.js'){
      if(req.headers['sec-fetch-dest'] && req.headers['sec-fetch-dest']!=='worker')return
      // Only the fixed worker compiles WebAssembly. Do not enable JS eval,
      // nested workers, frames or any extra capability on the learning page.
      res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    }
    if(held.has(route))return held.get(route)
    let file=path.resolve(__dirname,'../..')
    try{
      // Website transformations target the original, hash-pinned upstream
      // renderer, independent from the two desktop enhancements.
      const baseFiles = name==='main.js' || name==='assets/tex-worker.js'
        ? ['phone-web','web-renderer'] : ['server','standalone','core-plugins','rich-code-blocks']
      for(const part of [...baseFiles,...name.split('/')]){
        file=path.join(file,part)
        if(fs.lstatSync(file).isSymbolicLink())return
      }
      const info=fs.statSync(file)
      if(!info.isFile()||info.size!==size)return
      let data=fs.readFileSync(file)
      if(crypto.createHash('sha256').update(data).digest('hex')!==digest)return
      if(web.has(name)){
        const [pairs,expected]=web.get(name)
        let content=data.toString('utf8')
        for(const [before,after] of pairs)content=content.replace(before,()=>after)
        data=Buffer.from(content)
        if(crypto.createHash('sha256').update(data).digest('hex')!==expected)return
      }
      const type=name.endsWith('.js')?'text/javascript; charset=utf-8':
        name.endsWith('.css')?'text/css; charset=utf-8':name.endsWith('.gz')?'application/gzip':
        name.endsWith('.ttf')?'font/ttf':'text/plain; charset=utf-8'
      // .gz is an opaque compressed input consumed by TikZJax. Never attach
      // a Content-Encoding to it or let a browser transparently unpack it.
      const variants=type.startsWith('text/')&&size>=512?
        {br:compress(data,'br',4),gzip:compress(data,'gzip',5)}:null
      const entry=[type,data,variants]
      held.set(route,entry)
      return entry
    }catch{return}
  }
}

function assets(root) {
  const list = new Map()
  for (const [file,mime] of Object.entries({
    'index.html':'text/html', 'manifest.webmanifest':'application/manifest+json',
    'assets/app.js':'text/javascript', 'assets/graph.js':'text/javascript', 'sw.js':'text/javascript',
    'assets/ui.css':'text/css', 'assets/icon-192.png':'image/png', 'assets/icon-512.png':'image/png',
    'assets/LICENSE.txt':'text/plain', 'device.js':'text/javascript','push-sw.js':'text/javascript'
  })) {
    const own = file === 'device.js' || file === 'push-sw.js'
    let target = own ? __dirname : root
    try {
      for (const part of (file === 'device.js' ? 'client.js' : file).split('/')) {
        target = path.join(target,part)
        if (fs.lstatSync(target).isSymbolicLink()) fail()
      }
      const stat = fs.statSync(target)
      if (!stat.isFile() || stat.size > 8 * 1024 * 1024) fail()
      const data=fs.readFileSync(target)
      const variants=mime!=='image/png'&&data.length>=512?
        {br:compress(data,'br',6),gzip:compress(data,'gzip',6)}:null
      list.set('/'+file, [mime + (mime==='image/png' ? '' : '; charset=utf-8'),data,variants])
    } catch (err) {
      if (own || err.code !== 'ENOENT') throw err
    }
  }
  for(const [name,[mime,hash]] of Object.entries(require('./static.json'))){
    let file=root
    for(const part of name.split('/')){
      if(!/^[\w.\[\]@~-]+$/.test(part)||part==='.'||part==='..')fail()
      file=path.join(file,part)
      if(fs.lstatSync(file).isSymbolicLink())fail()
    }
    const data=fs.readFileSync(file)
    if(crypto.createHash('sha256').update(data).digest('hex')!==hash)fail()
    const entry=[mime+(mime.startsWith('text/')?'; charset=utf-8':''),data,
      mime.startsWith('text/')&&data.length>=512?{br:compress(data,'br',5),gzip:compress(data,'gzip',5)}:null]
    list.set('/'+name,entry)
    list.set('/'+name.replace(/\[/g,'%5B').replace(/\]/g,'%5D'),entry)
  }
  if (list.has('/index.html')) list.set('/',list.get('/index.html'))
  return list
}

function stateStore(dir,origin) {
  fs.mkdirSync(dir,{recursive:true,mode:0o700})
  if (fs.lstatSync(dir).isSymbolicLink()) fail()
  const file = path.join(dir,'gateway-v1.json')
  let state
  function write(next) {
    const tmp = file + '.' + token()
    try {
      fs.writeFileSync(tmp,JSON.stringify(next),{flag:'wx',mode:0o600,flush:true})
      fs.renameSync(tmp,file)
      state = next
    } finally { fs.rmSync(tmp,{force:true}) }
  }
  if (fs.existsSync(file)) {
    const stat = fs.lstatSync(file)
    if (!stat.isFile() || stat.size > 4 * 1024 * 1024) fail()
    state = JSON.parse(fs.readFileSync(file,'utf8'))
    if (state.version !== 1 || state.origin !== origin || !push.validVapid(state.vapid) ||
      !Array.isArray(state.devices) || state.devices.length > 32 ||
      new Set(state.devices.map(d => d.id)).size !== state.devices.length ||
      state.devices.some(d => !push.bytes(d.id,32) || !push.point(d.publicKey) ||
        !labels.includes(d.label) || !Number.isSafeInteger(d.createdAt) ||
        (d.push !== null && !push.subscription(d.push)) || !Array.isArray(d.notices) ||
        d.notices.length > 64 || d.notices.some(n => !push.bytes(n.notice,32) ||
          !idOK(n.chatId) || !idOK(n.turnId) || !Number.isSafeInteger(n.until)))) fail()
  } else write({version:1,origin,vapid:push.generate(),devices:[]})
  return {
    get devices(){return state.devices},
    get vapid(){return state.vapid},
    save(devices){write({...state,devices})}
  }
}

async function json(req,limit) {
  if (Number(req.headers['content-length']) > limit) fail('TOO_LARGE',413)
  const chunks = []
  let size = 0
  for await (const chunk of req.iterator({destroyOnReturn:false})) {
    size += chunk.length
    if (size > limit) fail('TOO_LARGE',413)
    chunks.push(chunk)
  }
  let body
  try { body = JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(Buffer.concat(chunks))) }
  catch { fail() }
  if (!object(body)) fail()
  return body
}
function send(res,body,status=200,readOnly=false) {
  if (res.destroyed || res.writableEnded) return
  let data = JSON.stringify(body)
  // Never mix authorization responses, credentials or event streams with compressed user data.
  if(readOnly&&data.length>=1024){
    const format=encoding(res.req.headers['accept-encoding'])
    res.setHeader('Vary','Accept-Encoding')
    if(format){
      data=compress(data,format,3)
      res.setHeader('Content-Encoding',format)
    }
  }
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
  res.end(data)
}

async function stream(res, adapter, args, controller) {
  const {signal,deviceId} = controller
  let beat
  const write = async chunk => {
    if (signal.aborted || res.destroyed || res.writableEnded) return
    clearTimeout(beat)
    if (!res.write(chunk)) {
      // Stop pulling the iterator until the receiver catches up. A stalled
      // socket must release both the iterator and the device's stream slot.
      await new Promise(resolve => {
        const stalled = setTimeout(() => res.destroy(),30000)
        function release() {
          clearTimeout(stalled)
          signal.removeEventListener('abort',release)
          res.off('drain',release)
          resolve()
        }
        signal.addEventListener('abort',release,{once:true})
        res.once('drain',release)
      })
    }
    if (signal.aborted) return
    beat = setTimeout(() => write(': keepalive\n\n'),25000)
  }
  const finish = () => {
    clearTimeout(beat)
    if (!res.destroyed) res.end()
  }
  signal.addEventListener('abort',finish,{once:true})
  try {
    res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','X-Accel-Buffering':'no',
      'Content-Encoding':'identity'})
    await write(': connected\n\n')
    if (signal.aborted) return
    const watch = args.watch === true
    for await (const ev of await adapter.events(args,{deviceId,signal})) {
      if (signal.aborted) break
      if (watch) {
        if (ev?.type !== 'changed') fail()
        const chatId = ev.data?.chatId
        const data = idOK(chatId) ? {chatId} : {}
        await write('data: '+JSON.stringify({type:'changed',data})+'\n\n')
        continue
      }
      if (!['live','record','end'].includes(ev?.type)) fail()
      if (ev.data?.chatId !== args.chatId ||
          (args.turnId && ev.data.turnId && args.turnId !== ev.data.turnId)) fail()
      const item = {type:ev.type,data:ev.data}
      if (typeof ev.id === 'string' || Number.isSafeInteger(ev.id)) item.id = ev.id
      await write('data: '+JSON.stringify(item)+'\n\n')
      if (ev.type === 'end') break
    }
  } catch (err) {
    await write('data: '+JSON.stringify({type:'gateway-error',data:{code:errorCode(err)}})+'\n\n')
  } finally { controller.abort() }
}

function validateOrigin(origin,stateDir) {
  const url = new URL(origin)
  if (url.protocol !== 'https:' || url.origin !== origin || !path.isAbsolute(stateDir)) fail()
  return url
}
function listDevices(state) {
  return state.devices.map(({id,label,createdAt,push}) => ({id,label,createdAt,pushEnabled:!!push}))
}
// Desktop serializes access with startGateway/close. Refresh each time so a
// stale offline handle never restores a previously revoked device.
function offlineDevices({stateDir,origin}) {
  validateOrigin(origin,stateDir)
  const read = () => fs.existsSync(path.join(stateDir,'gateway-v1.json')) && stateStore(stateDir,origin)
  return {
    devices() {
      const state = read()
      return state ? listDevices(state) : []
    },
    revoke(id) {
      const state = read()
      if (!state || !state.devices.some(d=>d.id === id)) return false
      state.save(state.devices.filter(d=>d.id !== id))
      return true
    }
  }
}
async function startGateway({origin,stateDir,publicDir,adapter,onPairRequest,lan}) {
  const url = validateOrigin(origin,stateDir)
  if (!path.isAbsolute(publicDir) || typeof adapter?.call !== 'function' ||
      typeof adapter.events !== 'function' || typeof onPairRequest !== 'function') fail()
  const renderer = rendererAssets()
  const files = assets(publicDir)
  const state = stateStore(stateDir,origin)
  const sessions = new Map(), challenges = new Map(), rates = new Map()
  const connections = new Set()
  let invitation, pending, closed = false, closing
  const find = id => state.devices.find(d => d.id === id)
  function update(device,patch) {
    state.save(state.devices.map(d => d === device ? {...d,...patch} : d))
  }
  function rate(name,max) {
    const now = Date.now()
    let bucket = rates.get(name)
    if (!bucket || bucket.until <= now) {
      bucket = {count:0,until:now+minute}
      rates.set(name,bucket)
    }
    if (++bucket.count > max) fail('RATE_LIMIT',429)
  }
  function sweep() {
    const now = Date.now()
    for (const map of [challenges,sessions,rates]) {
      for (const [key,value] of map) if (value.until <= now) map.delete(key)
    }
    if (pending?.expiresAt <= now) pending = null
    if (invitation?.expiresAt <= now) invitation = null
  }
  function invite() {
    if (closed || state.devices.length >= 32) fail()
    pending = null
    invitation = {secret:token(),expiresAt:Date.now()+2*minute}
    return {url:origin+'/#invite='+invitation.secret,expiresAt:invitation.expiresAt}
  }
  function approve(id) {
    sweep()
    if (closed || !pending || pending.id !== id || pending.rejected) return false
    const {publicKey,label} = pending
    state.save([...state.devices,{id,label,publicKey,createdAt:Date.now(),push:null,notices:[]}])
    pending = null
    return true
  }
  function reject(id) {
    sweep()
    if (closed || !pending || pending.id !== id || pending.rejected) return false
    pending = {id,rejected:true,expiresAt:pending.expiresAt}
    return true
  }
  function devices() {
    return listDevices(state)
  }
  function revoke(id) {
    if (closed || !find(id)) return false
    state.save(state.devices.filter(d => d.id !== id))
    lan?.drop(id)
    for (const map of [sessions,challenges]) {
      for (const [key,value] of map) if (value.id === id) map.delete(key)
    }
    for (const c of connections) if (c.deviceId === id) c.abort()
    return true
  }
  async function notify({deviceId,chatId,turnId}) {
    const device = find(deviceId)
    if (closed || !device?.push || !idOK(chatId) || !idOK(turnId)) return false
    const notices = device.notices.filter(n => n.until > Date.now())
    if (notices.some(n => n.turnId === turnId && n.chatId === chatId)) return false
    const notice = token()
    try {
      notices.push({notice,chatId,turnId,until:Date.now()+86400000})
      update(device,{notices:notices.slice(-64)})
      const result = await push.deliver(device.push,notice,state.vapid,origin)
      const current = find(deviceId)
      if (!closed && result === 'invalid' && current?.push === device.push) update(current,{push:null})
      return result === 'sent'
    } catch { return false }
  }
  function pair(body,agent) {
    if (!invitation || invitation.secret !== body.invite) fail('PAIR_EXPIRED',403)
    if (!push.point(body.publicKey)) fail()
    const id = token()
    const label = /Android/i.test(agent) ? labels[0] : /iPhone|iPad/i.test(agent) ? labels[1] : labels[2]
    const code = crypto.randomInt(1000000).toString().padStart(6,'0')
    const {expiresAt} = invitation
    invitation = null
    pending = {id,label,publicKey:body.publicKey,expiresAt}
    try {
      Promise.resolve(onPairRequest({id,code,label,expiresAt})).catch(() => reject(id))
    } catch { reject(id) }
    return {id,code,expiresAt}
  }
  function signin({id,nonce,signature}) {
    const challenge = challenges.get(nonce)
    challenges.delete(nonce)
    const d = find(id)
    if (!challenge || challenge.id !== id || !d || !push.bytes(signature,64)) fail('REVOKED',401)
    const key = Buffer.from(d.publicKey,'base64url')
    const publicKey = crypto.createPublicKey({format:'jwk',key:{kty:'EC',crv:'P-256',
      x:key.subarray(1,33).toString('base64url'),y:key.subarray(33).toString('base64url')}})
    const message = Buffer.from(['LH1',origin,id,nonce].join('\n'))
    if (!crypto.verify('sha256', message, {key:publicKey,dsaEncoding:'ieee-p1363'},
        Buffer.from(signature,'base64url'))) fail('REVOKED',401)
    const bearer = token()
    sessions.set(bearer,{id,until:Date.now()+ttl})
    return {token:bearer,ttl,...(lan&&{lan:true})}
  }
  function auth(req) {
    const match = /^Bearer ([\w-]{43})$/.exec(req.headers.authorization || '')
    const session = match && sessions.get(match[1])
    if (!session || session.until <= Date.now() || !find(session.id)) fail('SESSION_EXPIRED',401)
    return session
  }

  async function handle(req,res) {
    res.setHeader('Cache-Control','no-store, no-cache, private, no-transform, max-age=0')
    res.setHeader('Pragma','no-cache')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('Referrer-Policy','same-origin')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    res.setHeader('Cross-Origin-Opener-Policy','same-origin')
    res.setHeader('Content-Security-Policy', "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; "+
      "form-action 'none'; script-src 'self'; style-src 'self' 'sha256-De5d0cz4Sndww0KABqlVbmbTuHz1bWSUcgcYfsJkTCY=' "+
      "'sha256-pnzeLtnvr0z7+XtoMFEoXzi/WtI7x/X9HYUJKktt2U8='; style-src-attr 'unsafe-inline'; font-src 'self'; connect-src 'self'; "+
      "worker-src 'self'; manifest-src 'self'; img-src 'self' blob: data:")
    const {headers:h,url:route} = req
    const source = h['sec-fetch-site']
    if (closed || h.host !== url.host || (h.origin !== undefined && h.origin !== origin) ||
        ['host','origin','authorization','content-type'].some(k => req.headersDistinct[k]?.length>1))
      fail('FORBIDDEN',403)
    if (req.method === 'GET' || req.method === 'HEAD') {
      let key=route
      if(['/','/tools','/tools.html','/settings','/settings.html','/index.html','/chat/new?mode=practice','/chat/new?mode=teach'].includes(route)
          || /^\/chat\/[\w-]{1,128}$/.test(route)||/^\/plugins\/[\w-]+\/[\w-]+$/.test(route))key='/index.html'
      if(['/assets/app.js?desk=1','/assets/ui.css?desk=1','/device.js?desk=1'].includes(route))key=route.split('?')[0]
      const file = files.get(key) || renderer(route,req,res)
      if (!file) fail('NOT_FOUND',404)
      if (key === '/source.zip') res.setHeader('Content-Disposition','attachment; filename="LearnHarness-Community-source.zip"')
      res.setHeader('Content-Type',file[0])
      const format=file[2]&&encoding(h['accept-encoding'])
      const bytes=format?file[2][format]:file[1]
      if(file[2])res.setHeader('Vary','Accept-Encoding')
      if(format)res.setHeader('Content-Encoding',format)
      res.setHeader('Content-Length',bytes.length)
      return res.end(req.method === 'GET' ? bytes : undefined)
    }
    if (req.method !== 'POST' || !routes.has(route)) fail('NOT_FOUND',404)
    if (h.origin !== origin || (source && source !== 'same-origin') || h['content-encoding'] ||
        !/^application\/json(?:;\s*charset=utf-8)?$/i.test(h['content-type'] || ''))
      fail('FORBIDDEN',403)
    const initial = ['/v1/pair','/v1/wait','/v1/challenge','/v1/session'].includes(route)
    if (initial) rate(route,route === '/v1/pair' ? 12 : route === '/v1/wait' ? 100 : 60)
    else rate(auth(req).id,240)
    const body = await json(req,route === '/v1/call' ? 16*1024*1024 : 8192)
    if (closed || res.destroyed) return
    sweep()
    switch(route) {
      case '/v1/pair': return send(res,pair(body,h['user-agent'] || ''))
      case '/v1/wait':
        if (find(body.id)) return send(res,{approved:true})
        if (!pending || pending.id !== body.id) fail('PAIR_EXPIRED',403)
        if (pending.rejected) fail('PAIR_REJECTED',403)
        return send(res,{approved:false})
      case '/v1/challenge': {
        if (!find(body.id)) fail('REVOKED',401)
        const nonce = token()
        challenges.set(nonce,{id:body.id,until:Date.now()+minute})
        return send(res,{nonce})
      }
      case '/v1/session': return send(res,signin(body))
    }
    const {id} = auth(req)
    if(route==='/v1/lan'){
      if(!lan)fail('NOT_FOUND',404)
      rate('lan:'+id,6)
      const current=auth(req)
      const authorization=h.authorization
      const active=()=>!closed&&current.until>Date.now()&&!!find(id)&&sessions.get(authorization.slice(7))===current
      try{
        const answer=await lan.signal(body,{id,origin,port:server.address().port,authorization,active,until:current.until})
        if(!active())fail('SESSION_EXPIRED',401)
        return send(res,answer)
      }catch{fail('UNAVAILABLE',503)}
    }
    const d = find(id)
    switch(route) {
      case '/v1/logout': return send(res,{revoked:revoke(id)})
      case '/v1/push-key': return send(res,{key:state.vapid.publicKey})
      case '/v1/push': {
        rate('push:'+id,10)
        const sub = push.subscription(body)
        if (!sub || state.devices.some(x => x.id !== id && x.push?.endpoint === sub.endpoint))
          fail('PUSH_UNAVAILABLE')
        update(d,{push:sub})
        return send(res,{enabled:true})
      }
      case '/v1/notice': {
        const target = d.notices.find(n => n.notice === body.notice && n.until > Date.now())
        return send(res,target ? {chatId:target.chatId} : {})
      }
    }
    if(route==='/v1/call'&&body.op==='routeProbe'){
      if(!object(body.args)||Object.keys(body).length!==2||Object.keys(body.args).length!==1||
         typeof body.args.nonce!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(body.args.nonce))fail()
      return send(res,{pong:body.args.nonce})
    }
    const live = route === '/v1/events'
    if (live && 'watch' in body && (body.watch !== true || Object.keys(body).length !== 1)) fail()
    if (live && !body.watch && (!idOK(body.chatId) || ('turnId' in body && !idOK(body.turnId)) ||
        Object.keys(body).some(k=>k!=='chatId' && k!=='turnId'))) fail()
    if (!live && (!ops.has(body.op) || !object(body.args))) fail()
    const write = !live && (body.op === 'send' || body.op === 'create' || extensions.writes.has(body.op))
    if (write) rate('write:'+id,20)
    const count = [...connections].filter(c => c.deviceId === id && c.live === live).length
    if (count >= (live ? 4 : 16)) fail('RATE_LIMIT',429)
    const controller = Object.assign(new AbortController(),{deviceId:id,live})
    const {signal} = controller
    connections.add(controller)
    signal.addEventListener('abort',() => {
      connections.delete(controller)
      if (!live && !res.writableEnded) res.destroy()
    },{once:true})
    if (!write) res.once('close',() => controller.abort())
    try {
      if (live) return await stream(res,adapter,body,controller)
      // A closed response does not abort a write. Revocation still cancels
      // preflight. Already committed turns are owned by the desktop ledger.
      const result = await adapter.call(body.op,body.args,{deviceId:id,signal})
      if (!signal.aborted) send(res,result,200,['home','graph','chat','paths','mastery'].includes(body.op))
    } finally {
      connections.delete(controller)
    }
  }
  const server = http.createServer({maxHeaderSize:16384,headersTimeout:10000,
    requestTimeout:30000,connectionsCheckingInterval:5000},(req,res) => {
    handle(req,res).catch(err => {
      if (res.headersSent) return res.destroy()
      if (!req.complete) res.setHeader('Connection','close')
      send(res,{code:errorCode(err)},err instanceof GatewayError ? err.status : adapterErrors.has(err?.code) ? 400 : 500)
    })
  })
  server.maxConnections = 128
  server.keepAliveTimeout = 5000
  await new Promise((resolve,reject) => {
    server.once('error',reject)
    server.listen(0,'127.0.0.1',resolve)
  })
  function close() {
    if (closing) return closing
    closed = true
    pending = invitation = null
    lan?.drop()
    sessions.clear()
    challenges.clear()
    for (const controller of connections) controller.abort()
    closing = new Promise(resolve => server.close(resolve))
    server.closeAllConnections()
    return closing
  }
  return {port:server.address().port,invite,approve,reject,devices,revoke,notify,close}
}
module.exports = {startGateway,offlineDevices}
