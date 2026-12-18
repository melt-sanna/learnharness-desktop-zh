from pathlib import Path
import json
here=Path(__file__).resolve().parent
def apply(raw):
    catalog=json.loads((here/'catalog.json').read_text('utf8'))
    names=[name for group in catalog.values() for name in group]
    compat=(here/'compat.js').read_text('utf8')
    assert compat.count('__LH_CATALOG__')==1
    compat=compat.replace('__LH_CATALOG__',json.dumps(' '.join(sorted(names))))
    content=raw.decode()
    for old,new in [
       ('function Lr(A){','function Lr(A,extra73=""){'),
       (r'"\\usepackage{amsmath}"+g.slice(n)',r'"\\usepackage{amsmath}"+extra73+g.slice(n)'),
       ('var yB=globalThis',compat+'\nvar yB=globalThis'),
       ('await je(Lr(A.source),{showConsole:!1},xB)','await compileWithSymbols73(A.source,xB)')]:
        assert content.count(old)==1,old
        content=content.replace(old,new)
    return content.encode()
