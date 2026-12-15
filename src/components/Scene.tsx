// Illustreret landskab der skifter med årstid og tid på dagen.
import type { DayPart, Season } from '../lib/dates'

const SKY: Record<DayPart, [string, string]> = {
  nat: ['#1d2547', '#3b4a7a'],
  morgen: ['#f6c9a8', '#fbe7cf'],
  formiddag: ['#9fd0ee', '#dff1fb'],
  eftermiddag: ['#8cc4e8', '#e6f3fa'],
  aften: ['#e7967a', '#f7d2a6'],
}

const GROUND: Record<Season, [string, string]> = {
  vinter: ['#f4f7fb', '#dfe7f0'],
  forår: ['#a7d58a', '#86c06c'],
  sommer: ['#8cc56a', '#6aab4f'],
  efterår: ['#d9b26a', '#c4934b'],
}

function Tree({ x, season }: { x: number; season: Season }) {
  const crown = { vinter: null, forår: '#9ed48a', sommer: '#4f9a45', efterår: '#e08a3c' }[season]
  return (
    <g transform={`translate(${x} 0)`}>
      <rect x={-6} y={150} width={12} height={60} rx={4} fill="#7a5a3f" />
      {season === 'vinter' ? (
        <g stroke="#7a5a3f" strokeWidth={5} strokeLinecap="round">
          <line x1={0} y1={165} x2={-26} y2={130} />
          <line x1={0} y1={160} x2={24} y2={124} />
          <line x1={0} y1={150} x2={0} y2={112} />
          <line x1={-26} y1={130} x2={-34} y2={132} stroke="#fff" />
          <line x1={24} y1={124} x2={32} y2={124} stroke="#fff" />
        </g>
      ) : (
        <g>
          <circle cx={0} cy={135} r={36} fill={crown!} />
          <circle cx={-22} cy={150} r={24} fill={crown!} />
          <circle cx={24} cy={148} r={26} fill={crown!} />
          {season === 'forår' && [[-14, 128], [12, 120], [20, 150], [-26, 152], [2, 146]].map(([a, b], i) => (
            <circle key={i} cx={a} cy={b} r={5} fill="#f6b6c8" />
          ))}
          {season === 'sommer' && [[-12, 132], [16, 142], [0, 116]].map(([a, b], i) => (
            <circle key={i} cx={a} cy={b} r={5} fill="#e0473e" />
          ))}
        </g>
      )}
    </g>
  )
}

function House({ x, night }: { x: number; night: boolean }) {
  const win = night ? '#ffd76a' : '#cfe8f6'
  return (
    <g transform={`translate(${x} 0)`}>
      <rect x={0} y={140} width={110} height={70} rx={4} fill="#c8553d" />
      <path d="M-10 145 L55 95 L120 145 Z" fill="#5b4a42" />
      <rect x={78} y={100} width={14} height={28} fill="#5b4a42" />
      <rect x={45} y={170} width={22} height={40} rx={3} fill="#6a4630" />
      <rect x={12} y={158} width={22} height={20} rx={2} fill={win} stroke="#fff" strokeWidth={3} />
      <rect x={78} y={158} width={22} height={20} rx={2} fill={win} stroke="#fff" strokeWidth={3} />
    </g>
  )
}

export function Scene({ season, part, tall }: { season: Season; part: DayPart; tall?: boolean }) {
  const [skyTop, skyBottom] = SKY[part]
  const [g1, g2] = GROUND[season]
  const night = part === 'nat'
  const showSun = !night
  const sunPos = { morgen: [140, 110], formiddag: [300, 60], eftermiddag: [620, 60], aften: [860, 120], nat: [0, 0] }[part]
  return (
    <svg className="scene" viewBox={tall ? '0 -420 1000 640' : '0 0 1000 220'} preserveAspectRatio={tall ? 'xMidYMax slice' : 'xMidYMid slice'} aria-hidden>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={skyTop} />
          <stop offset="1" stopColor={skyBottom} />
        </linearGradient>
      </defs>
      <rect y={tall ? -420 : 0} width="1000" height={tall ? 640 : 220} fill="url(#sky)" />
      {night && (
        <g fill="#fff">
          {[[80, 40], [200, 80], [330, 30], [450, 70], [560, 25], [690, 60], [930, 45], [880, 95], [130, 110]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 2.5 : 1.6} opacity={0.9} />
          ))}
          <circle cx={800} cy={60} r={26} fill="#f4f1de" />
          <circle cx={812} cy={52} r={24} fill={skyTop} />
        </g>
      )}
      {showSun && (
        <g>
          <circle cx={sunPos[0]} cy={sunPos[1]} r={season === 'sommer' ? 34 : 28} fill={part === 'aften' ? '#f6a04d' : '#ffd25a'} />
          {season === 'sommer' && <circle cx={sunPos[0]} cy={sunPos[1]} r={48} fill="#ffd25a" opacity={0.25} />}
        </g>
      )}
      {!night && (
        <g fill="#fff" opacity={season === 'vinter' ? 0.95 : 0.8}>
          <g className="cloud cloud-a"><ellipse cx={420} cy={70} rx={50} ry={18} /><ellipse cx={450} cy={58} rx={30} ry={18} /></g>
          <g className="cloud cloud-b"><ellipse cx={760} cy={100} rx={40} ry={14} /><ellipse cx={780} cy={90} rx={24} ry={14} /></g>
        </g>
      )}
      <path d="M0 175 Q 250 140 500 168 T 1000 160 L1000 220 L0 220 Z" fill={g2} />
      <path d="M0 195 Q 300 170 600 190 T 1000 185 L1000 220 L0 220 Z" fill={g1} />
      <Tree x={120} season={season} />
      <House x={640} night={night} />
      <Tree x={860} season={season} />
      <Tree x={300} season={season} />
      {season === 'vinter' && (
        <g>
          <g fill="#fff">
            {Array.from({ length: 34 }, (_, i) => (
              <circle key={i} className="flake" cx={(i * 97) % 1000} cy={(i * 53) % 170} r={i % 3 ? 2.2 : 3.2} style={{ animationDelay: `${(i % 9) * 0.7}s` }} />
            ))}
          </g>
          {/* snemand */}
          <g transform="translate(480 0)">
            <circle cx={0} cy={192} r={18} fill="#fff" stroke="#dfe7f0" />
            <circle cx={0} cy={164} r={13} fill="#fff" stroke="#dfe7f0" />
            <circle cx={-4} cy={161} r={1.8} fill="#333" />
            <circle cx={4} cy={161} r={1.8} fill="#333" />
            <path d="M0 165 L9 167 L0 168 Z" fill="#f08a24" />
            <rect x={-10} y={146} width={20} height={6} fill="#c8553d" />
            <rect x={-6} y={136} width={12} height={12} fill="#c8553d" />
          </g>
          <path d="M630 141 L695 92 L760 141" stroke="#fff" strokeWidth={8} fill="none" strokeLinecap="round" />
        </g>
      )}
      {season === 'forår' && (
        <g>
          {Array.from({ length: 16 }, (_, i) => (
            <g key={i} transform={`translate(${30 + i * 62} ${200 + (i % 3) * 5})`}>
              <line x1={0} y1={0} x2={0} y2={-12} stroke="#4f8a3f" strokeWidth={2} />
              <circle cx={0} cy={-14} r={5} fill={['#f6b6c8', '#ffd25a', '#fff', '#b7a3f0'][i % 4]} />
            </g>
          ))}
        </g>
      )}
      {season === 'sommer' && (
        <g>
          <g className="butterfly" transform="translate(420 150)">
            <ellipse cx={-6} cy={0} rx={7} ry={5} fill="#f4a3c0" />
            <ellipse cx={6} cy={0} rx={7} ry={5} fill="#f4a3c0" />
          </g>
          {Array.from({ length: 10 }, (_, i) => (
            <circle key={i} cx={50 + i * 95} cy={205 - (i % 2) * 6} r={4} fill={i % 2 ? '#fff' : '#ffd25a'} />
          ))}
        </g>
      )}
      {season === 'efterår' && (
        <g>
          {Array.from({ length: 18 }, (_, i) => (
            <ellipse key={i} className="leaf" cx={(i * 71) % 1000} cy={(i * 41) % 150 + 20} rx={6} ry={3.5}
              fill={['#e08a3c', '#c8553d', '#e2a93b'][i % 3]} style={{ animationDelay: `${(i % 6) * 0.9}s` }} />
          ))}
          <g transform="translate(470 196)">
            <circle cx={0} cy={0} r={10} fill="#e08a3c" />
            <rect x={-2} y={-14} width={4} height={6} fill="#5a7a3a" />
          </g>
        </g>
      )}
    </svg>
  )
}
