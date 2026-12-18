import {useLayoutEffect,useState} from "react";
import {checkedSvg} from "../../image-boundary";
import { svgImageSource } from "../../lib/svg-image-source";

// Preserve the component module's existing public export.
export { svgImageSource };

/** Keep generated SVG in an image document, outside the app's CSS and ID scope.
 * This is a display boundary, not a sanitizer for the original SVG download. */
export function SvgImage({
	svg,
	className,
	width,
	chart=false,
}: {
	svg: string;
	className?: string;
	width?: number;
	chart?: boolean;
}) {
 const [url,setURL]=useState<string|null>(null)
 useLayoutEffect(()=>{
  let src:string
  try{
   const xml=checkedSvg(chart?svg:svgImageSource(svg),chart)
   src=URL.createObjectURL(new Blob([xml],{type:'image/svg+xml'}))
  }catch{setURL(null);return}
  setURL(src)
  return ()=>URL.revokeObjectURL(src)
 },[svg,chart])
 if(!url)return <span role="img" aria-label="图示不可用">图示不可用</span>
 return <img src={url} alt="图示" className={className} width={width} draggable={false}
   onError={()=>setURL(null)} onContextMenu={e=>e.preventDefault()} />
}
