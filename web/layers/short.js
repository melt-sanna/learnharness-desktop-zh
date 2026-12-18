// A complete standalone picture has no TeX preamble. Supply one only at the
// renderer boundary. No inserted newline, so line diagnostics still line up.
function lhTikzDocument(source){
 if(typeof source!=="string"||source.length>32768)return source;
 const raw=source.trim();
 if(!raw.startsWith("\\begin{tikzpicture}")||!raw.endsWith("\\end{tikzpicture}"))return source;
 if((raw.match(/\\(?:begin|end)\s*\{\s*(?:tikzpicture|document)\s*\}/g)||[]).length!==2)return source;
 if(/\\(?:documentclass|documentstyle|usepackage|RequirePackage|endinput|catcode|def|gdef|let|csname|verb)\b|%[^\r\n]*\\end\{tikzpicture\}/.test(raw))return source;
 const doc="\\usepackage{tikz}\\begin{document}"+source+"\\end{document}";
 return new TextEncoder().encode(doc).length<=32768?doc:source;
}
