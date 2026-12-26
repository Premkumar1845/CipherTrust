export function Archive() {
  return <svg className="archive" viewBox="0 0 530 490" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="cobalt" x1="0" x2="1" y1="0" y2=".6">
        <stop stopColor="#91baff"/><stop offset=".45" stopColor="#4f79ff"/><stop offset="1" stopColor="#1539dc"/>
      </linearGradient>
      <linearGradient id="paper"><stop stopColor="#f3f7ff"/><stop offset="1" stopColor="white"/></linearGradient>
      <pattern id="grid" width="22" height="22" patternUnits="userSpaceOnUse">
        <circle cx="11" cy="11" r="1" fill="#92a6ca"/>
      </pattern>
      <filter id="shadow" width="180%" height="180%" x="-40%" y="-40%">
        <feGaussianBlur stdDeviation="17"/>
      </filter>
    </defs>
    <rect width="530" height="490" fill="url(#grid)" opacity=".46"/>
    <path d="M50 334 283 217 480 330 258 455Z" fill="#314594" opacity=".26" filter="url(#shadow)"/>
    <g stroke="#9aadce" strokeDasharray="3 5"><path d="M50 135v194m425-194v194M260 241v198M269 28v177"/></g>
    {[176,124,72,0].map((y,i)=><g key={y} transform={`translate(0 ${y})`}>
      <g className={i===3?"float-sheet":""}>
        <path d="M53 143v10q0 7 11 13l183 99q14 7 28 0l192-99q11-6 11-13v-10" fill={i===0?"#1430ac":"#bbcbf7"} stroke="#718de4"/>
        <path d="M64 130 249 34q15-8 30 0l188 96q22 12 0 24L276 254q-15 8-30 0L64 154q-22-12 0-24Z"
          fill={i===3||!i?"url(#cobalt)":"url(#paper)"} stroke={i===3?"#2751e9":"#93a9f3"}/>
        {i===3 && <g transform="matrix(.91 .476 -.91 .476 264 50)" stroke="#fff">
          <rect width="194" height="194" rx="13" strokeOpacity=".55"/>
          <path d="M20 29h52m-52 9h34M121 166h54m-39-9h39" strokeWidth="4" strokeLinecap="round"/>
          <circle cx="97" cy="97" r="53" strokeDasharray="1 4" strokeWidth="7"/>
          <circle cx="97" cy="97" r="41" fill="white"/>
          <path d="m77 95 14 15 27-29" stroke="#2450ea" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round"/>
        </g>}
      </g>
    </g>)}
    <path d="M26 40h18M35 31v18m454 386h18m-9-9v18" stroke="#2951dd" strokeWidth="2"/>
  </svg>;
}
