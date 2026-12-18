import re,json,hashlib
from pathlib import Path
root=Path(__file__).parent
sha=lambda b:hashlib.sha256(b).hexdigest()
extra='\n'+'\n'.join((root/n).read_text('utf8') for n in ('mobile.css','library.css','start.css'))
version=sha(extra.encode())[:16]
def scope(m):
 return ','.join(':where(#root[data-lh-style="'+version+'"]) '+sel.strip() for sel in m[1].split(','))+'{'
extra=re.sub(r'^[ \t]*(\.[^{}\n]+)\{',scope,extra,flags=re.M)
assert not re.search(r'^\s*\.',extra,re.M)
css=(':root{--lh-sheet:v'+version+'}\n'+extra).encode()
upgrade="""{
 const container=document.getElementById("root");
 container.dataset.lhStyle="%s";
 if(getComputedStyle(document.documentElement).getPropertyValue("--lh-sheet").trim()!=="v%s"){
  const sheet=document.createElement("style");
  sheet.dataset.lhUpgrade="%s";
  sheet.textContent=%s;
  document.head.appendChild(sheet);
 }
}
"""%(version,version,version,json.dumps(extra,ensure_ascii=False))
