# SPDX-License-Identifier: AGPL-3.0-only
"""Windows v0.8.0 study service patch, 2026-12-18. See README.md."""
import argparse
from hashlib import sha256
from pathlib import Path

HERE = Path(__file__).resolve().parent
HANDLER = 'src/server/chat-handler.ts'
AGENT = 'src/agent/teacher-agent.ts'
CHUNKS = '.next/server/chunks/'
PINS = {
    'server.js': '4c2c311c50d8ea72c59be4c391650bff73968c5ca540facc5eddfa72110b3013',
    HANDLER: 'a7b0cac2937a8fa168c6831c8bdd12a4ce6009945b6545faa07b608b48ccca33',
    AGENT: 'd60ec514c5b3b0223a82eda8d2fefe46006333a354c79a2f0ccced7d82142610',
    CHUNKS+'[root-of-the-server]__01btfge2gkfza._.js': '2bbfec9d8e036f6645572b566bc6840fa65fa9e7e1b6fbe4e84445637582eba5',
    CHUNKS+'[root-of-the-server]__0qvjjm5ry1tfo._.js': '7b30ba74de8a4f1a78ad59717b743b020c85b60ca5fb67c82ffbda488966010e',
    CHUNKS+'[root-of-the-server]__1l4tao26uufbb._.js': 'e000532fa7196422d3e90c2e7110fb1c1a1efa77df35c2aad4e019fe85f7dd78',
    CHUNKS+'ssr/[root-of-the-server]__0irmqklt4l2sf._.js': '494f6f6adc820ed9c86ccc3cb0f0db03f8c370e6d9e752f6a92426b8fe079f48',
}
UNCHANGED = {
    '.next/server/app/api/chat/route.js': '9c924e337fddf3371b6745148ef1bfbcfe71be6accf155eaaff78a38a35efb58',
    '.next/server/middleware.js': '813f1037ecb67cb11aba4f2f1cfcd68497b80715fc606d289bad43c46e4c2079',
    '.next/server/functions-config-manifest.json': '6256acbea2a61ca0357532a9f34208dd2668b451211dd35c8e87a82dfdb94fc6',
    CHUNKS+'[root-of-the-server]__09lrl7tb9ayw-._.js': 'e64a6ca2c2c4e2791246a72af72dc75863873229b53242396211308bd7c7c16c',
}
NOTE = '// Modified 2026-12-18: desktop study policy (AGPL-3.0-only).\n'
KEY = '[Symbol.for("LearnHarness.phoneStudy.v1")]'


def sub(s, old, new, count=1):
    if s.count(old) != count:
        raise ValueError('Unexpected study anchor: '+old[:72])
    return s.replace(old, new)


def compiled(s, ssr):
    # The SSR copy has automatic continuations but no request parser.
    if ssr:
        start = 'async function Y(a,b,c,k=G.f){'
        args, call, busy = 'a,b', 'a,b,c,k', '(0,C.t)(a)'
        record, input_, model = 'ab', 'b', 'af'
        first, builtin, auxiliary, background = 'aa', 'D', 'b', 'f'
        initial = 'let ab=aa,ac='
        provider = 'if((0,f.y)(af.provider)&&(await'
        plugins = '},a),!c)try{W=await (0,t.A)()'
        final = 'if(!ax())return aw();'
        append = ':(0,Q.r)(ab,b)'
        tools = 'E?[...D,...E.tools,...F?.tools??[],...G]:D'
        aux = 'return b?(0,e.piEngineForSpec)(b,!0,void 0,X(B.k[a]))'
        kick = 'if(!f||!T(f.provider))return null;'
        spawn = 'spawn:(a,b)=>void Z.runJob(a.id,b)'
    else:
        parser = 'let s="string"==typeof n.chatId?n.chatId:"";'
        s = sub(s, parser, 'if(n?.phoneLearningV1)return __lhStudy.enter(e,n.phoneLearningV1,body=>K({json:async()=>body},t,r));'+parser)
        start = 'async function $(e,t,r,c=T.f){'
        args, call, busy = 'e,t', 'e,t,r,c', '(0,D.t)(e)'
        record, input_, model = 'et', 't', 'es'
        first, builtin, auxiliary, background = 'ee', 'x', 't', 's'
        initial = 'let et=ee,er='
        provider = 'if((0,s.y)(es.provider)&&(await'
        plugins = '},e),!r)try{j=await (0,y.A)()'
        final = 'if(!ew())return eb();'
        append = ':(0,P.r)(et,t)'
        tools = 'k?[...x,...k.tools,...N?.tools??[],...T]:x'
        aux = 'return t?(0,i.piEngineForSpec)(t,!0,void 0,z(S.k[e]))'
        kick = 'if(!s||!V(s.provider))return null;'
        spawn = 'spawn:(e,t)=>void Z.runJob(e.id,t)'
    s = sub(s, start, start+'return __lhStudy.run('+args+',()=>__lhTurn('+call+'))}async function __lhTurn('+call+'){')
    s = sub(s, initial, 'if(!__lhStudy.current('+first+'))return __lhStudy.reject(409);'+initial)
    s = sub(s, provider, 'if(!__lhStudy.modelAllowed('+model+'.provider))return __lhStudy.reject(403);'+provider)
    s = sub(s, plugins, plugins.replace(')try','&&!__lhStudy.active())try'))
    s = sub(s, final, 'if(!__lhStudy.admit('+record+','+input_+')||__lhStudy.active()&&'+busy+')return __lhStudy.reject(409);'+final)
    s = sub(s, append+'}catch', append+';if(!'+busy+')__lhStudy.claim('+args+')}catch')
    s = sub(s, 'void 0==='+input_+'.tools&&'+input_+'.chatId&&'+input_+'.pluginContributions?',
            '!__lhStudy.active()&&void 0==='+input_+'.tools&&'+input_+'.chatId&&'+input_+'.pluginContributions?')
    s = sub(s, 'tools:'+tools+',', 'tools:__lhStudy.registry('+builtin+',()=>'+tools+'),')
    s = sub(s, aux, aux.replace('?', '&&__lhStudy.modelAllowed('+auxiliary+'.provider)?'))
    s = sub(s, kick, kick.replace('||','||!__lhStudy.modelAllowed('+background+'.provider)||'))
    s = sub(s, spawn, 'spawn:__lhStudy.active()?()=>{throw Error("Study only")}:('+spawn[6:]+')', 3)
    return NOTE+'const __lhStudy=globalThis.process'+KEY+';\n'+s


def source(s, agent):
    preamble = NOTE+'const __lhStudy = (process as any)'+KEY+';\n'
    if agent:
        s = sub(s, 'const contributions = opts.tools', 'const contributions = !__lhStudy.active() && opts.tools')
        tools = 'contributions ? [...builtinTools, ...contributions.tools, ...(questionLedger?.tools ?? []), ...problemTools] : builtinTools'
        return preamble+sub(s, tools, '__lhStudy.registry(builtinTools, () => '+tools+')')
    a = 'const chatId = typeof body.chatId'
    s = sub(s, a, '''if ((body as any)?.phoneLearningV1) return __lhStudy.enter(req, (body as any).phoneLearningV1,
        (value: unknown) => handleChatRequest({json: async () => value} as Request, buildAgent, sideContext));
    '''+a)
    signature = s[s.index('export async function handleChatInput('):s.index('\n\tawait reconcilePluginQuestionCompatibility')]
    s = sub(s, signature, signature+'''
    return __lhStudy.run(chatId, input, () => studyTurn(chatId, input, buildAgent, sideContext));
}

'''+signature.replace('export async function handleChatInput', 'async function studyTurn'))
    for anchor, guard in [
        ('let record = initialRecord;', 'if (!__lhStudy.current(initialRecord)) return __lhStudy.reject(409);'),
        ('if (isSubscriptionProvider(conversation.provider)) {', 'if (!__lhStudy.modelAllowed(conversation.provider)) return __lhStudy.reject(403);'),
        ('if (!submissionIsCurrent()) return staleSubmission();', 'if (!__lhStudy.admit(record, input) || (__lhStudy.active() && isTurnRunning(chatId))) return __lhStudy.reject(409);')
    ]:
        s = sub(s, anchor, guard+'\n\t'+anchor)
    s = sub(s, 'if (!buildAgent) {', 'if (!buildAgent && !__lhStudy.active()) {')
    s = sub(s, ': inputAppends(record, input);', ': inputAppends(record, input);\n\t\tif (!isTurnRunning(chatId)) __lhStudy.claim(chatId, input);')
    s = sub(s, 'return spec ? piEngineForSpec', 'return spec && __lhStudy.modelAllowed(spec.provider) ? piEngineForSpec')
    s = sub(s, 'if (!spec || !connectionBackgroundAllowed', 'if (!spec || !__lhStudy.modelAllowed(spec.provider) || !connectionBackgroundAllowed')
    return preamble+sub(s, 'spawn: (job, input) => void jobRunner.runJob(job.id, input),',
        'spawn: (job, input) => { if (__lhStudy.active()) throw Error("Study only"); void jobRunner.runJob(job.id, input); },', 3)


def build(root):
    root = Path(root)
    result = {}
    for name, pin in {**UNCHANGED, **PINS}.items():
        data = (root/name).read_bytes()
        if sha256(data).hexdigest() != pin:
            raise ValueError('Unsupported official file: '+name)
        if name in UNCHANGED:
            continue
        s = data.decode()
        if name == 'server.js':
            s = sub(s, "require('next')", NOTE+"require('./phone-study.cjs').register(process.env.LH_DATA_DIR);\nrequire('next')")
        elif name.startswith(CHUNKS):
            s = compiled(s, '/ssr/' in name)
        else:
            s = source(s, name == AGENT)
        result[name] = s.encode()
    result['phone-study.cjs'] = (HERE/'phone-study.cjs').read_text(encoding='utf8').encode()
    return result


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('standalone', type=Path)
    p.add_argument('new_overlay', type=Path)
    args = p.parse_args()
    files = build(args.standalone)
    args.new_overlay.mkdir()
    for name, data in files.items():
        out = args.new_overlay/name
        out.parent.mkdir(parents=True, exist_ok=True)
        with out.open('xb') as f:
            f.write(data)
        print(sha256(data).hexdigest(), name)
