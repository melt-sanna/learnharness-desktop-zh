export function HeatmapIcon({className}) {
  return <svg aria-hidden="true" className={className} viewBox="0 0 16 16" fill="currentColor">
    {[.35,1,.6,1,.6,.35,.6,.35,1].map((opacity,i)=>
      <rect key={i} x={1+5*(i%3)} y={1+5*Math.floor(i/3)} width="4" height="4" rx="1" opacity={opacity}/>)}
  </svg>
}

export function FlashIcon({className}) {
  return <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
    <path d="M7 4h12a1 1 0 0 1 1 1v12"/><rect x="3" y="8" width="14" height="13" rx="2"/><path d="M6 12h8M6 16h5"/>
  </svg>
}

export function TimerIcon({className}) {
  return <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M9.5 2.5h5M12 2.5V6"/>
  </svg>
}

export function UsageIcon({className}) {
  return <svg aria-hidden="true" className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2.5 13.5h11M4.5 11V7.5M8 11V4M11.5 11V6"/>
  </svg>
}
