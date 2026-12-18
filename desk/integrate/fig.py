from pathlib import Path
from hashlib import sha256
p=Path(__file__).resolve().parent
def apply(code):
    assert sha256(code).hexdigest()=='02d15dafd6105e2054658bf9b82027d31b21dab5eba08d268d78115fef22bd2c'
    start=b'function figureTools(root,svg,pre){'
    stop=b'function recoverFigure('
    assert code.count(start)==code.count(stop)==1
    a,b=code.index(start),code.index(stop)
    code=code[:a]+(p/'figure.js').read_bytes().strip()+b'\n'+code[b:]
    assert sha256(code).hexdigest()=='07c7c2f53d1f5bbc46f6f5aa7741294a38a743151994044c1e9e151c9a6a7ddb'
    anchor=b'p=await this.tex.render(r.source,i.signal)'
    assert code.count(anchor)==1 and b'lhTikzDocument' not in code
    return code.replace(anchor,b'p=await this.tex.render(lhTikzDocument(r.source),i.signal)')+b'\n'+(p/'short.js').read_bytes()
