// O'zimiz chizgan ikonkalar: o'yin menyusidagidek — kulrang siluet, tegishli qismi oq
import { useId } from 'react'

// ── Mashina siluetlari (yon tomondan, oldi o'ngda) ──────────
// body — kuzov, glass — oynalar (kesib olinadi), wheels — g'ildirak markazlari x
export const SHAPES = {
  suv: {
    body: 'M7 47 8 27Q9 21 18 19L34 7Q39 4 50 4H102Q113 4 121 9L142 21 176 26Q191 29 192 39L193 47Q193 51 188 51H12Q7 51 7 47Z',
    glass: 'M42 10 29 20H73V9H50Q45 9 42 10ZM79 9V20H131L116 12Q110 9 102 9Z',
    wheels: [43, 155],
  },
  sedan: {
    body: 'M6 46 7 31Q8 27 16 26L36 24 58 10Q64 7 76 7H98Q109 7 117 12L138 25 176 30Q191 33 193 41L193 47Q193 51 188 51H12Q6 51 6 46Z',
    glass: 'M62 13 46 24H84V12H72Q66 12 62 13ZM90 12V24H128L112 14Q107 12 99 12Z',
    wheels: [42, 156],
  },
  sport: {
    body: 'M6 44 9 31Q12 26 24 26L56 22 80 13Q90 10 102 12L136 27 178 34Q192 37 194 44V48Q194 51 189 51H12Q6 51 6 44Z',
    glass: 'M84 16 66 25H124L104 16Q94 14 84 16Z',
    wheels: [41, 157],
  },
  hatch: {
    body: 'M24 46 25 27Q26 22 32 19L46 7Q51 4 62 4H98Q109 4 116 9L136 24 163 29Q175 32 176 40V47Q176 51 171 51H29Q24 51 24 46Z',
    glass: 'M50 11 38 22H80V9H60Q53 9 50 11ZM86 9V22H126L111 12Q106 9 98 9Z',
    wheels: [53, 146],
  },
  van: {
    body: 'M22 46V9Q22 3 29 3H132Q141 3 146 9L166 27 175 32Q178 34 178 39V47Q178 51 173 51H27Q22 51 22 46Z',
    glass: 'M28 9H66V23H28ZM72 9H108V23H72ZM114 9H132Q137 9 140 12L152 24H114Z',
    wheels: [52, 146],
  },
}


export function Silhouette({ type }) {
  const s = SHAPES[type]
  return (
    <svg className="cs-shape" viewBox="0 0 200 64" aria-hidden="true">
      <path d={s.body + s.glass} fillRule="evenodd" />
      {s.wheels.map((x) => (
        <g key={x}>
          <circle cx={x} cy="50" r="14.5" className="gap" />
          <circle cx={x} cy="50" r="12" />
          <circle cx={x} cy="50" r="6.5" className="gap" />
          <circle cx={x} cy="50" r="4.5" />
        </g>
      ))}
    </svg>
  )
}

// Siluetning oq bo'ladigan bo'lagi: [x, y, eni, bo'yi]
const REGION = {
  body: [0, 0, 200, 64], paint: [0, 0, 200, 64], front: [164, 30, 40, 30], rear: [0, 24, 34, 40], skirts: [57, 41, 85, 14],
  hood: [134, 14, 60, 18], trunk: [4, 14, 34, 18], lamp: [172, 26, 22, 10], roof: [40, 0, 90, 13], grille: [184, 32, 12, 12],
}
const Balls = ({ x, y }) => [[0, 0], [9, -5], [9, 5], [18, 0], [0, 10], [18, 10]].map(([a, b], i) => <circle key={i} cx={x + a} cy={y + b} r="4.6" fill={i % 2 ? '#c9d0d2' : '#fff'} stroke="#3a4042" />)

function CarIcon({ shape, id }) {
  const s = SHAPES[shape]
  const clip = useId()
  const r = REGION[id]
  const wheelHi = id === 'fenders' || id === 'stance'
  return (
    <svg viewBox="-4 -12 208 84" aria-hidden="true">
      {id === 'neon' && <ellipse cx="100" cy="62" rx="98" ry="9" fill="#fff" opacity="0.9" />}
      <path d={s.body + s.glass} fillRule="evenodd" fill="#8d9698" />
      {r && (
        <>
          <clipPath id={clip}><rect x={r[0]} y={r[1]} width={r[2]} height={r[3]} /></clipPath>
          <path d={s.body + s.glass} fillRule="evenodd" fill="#fff" clipPath={`url(#${clip})`} />
        </>
      )}
      <path d={s.glass} fill={id === 'tint' ? '#fff' : '#3a4042'} />
      {s.wheels.map((x) => (
        <g key={x}>
          <circle cx={x} cy="50" r={wheelHi ? 17 : 14.5} fill={wheelHi ? '#fff' : '#3a4042'} />
          <circle cx={x} cy="50" r="12.5" fill="#23282a" />
          <circle cx={x} cy="50" r="7" fill="#b9c1c3" />
        </g>
      ))}
      {id === 'spoiler' && <path d="M2 2 34 6V11L22 10 24 24H18L15 9 2 8Z" fill="#fff" />}
      {id === 'mirrors' && <path d="M122 17H134Q138 18 138 24H126Q122 23 122 17Z" fill="#fff" stroke="#3a4042" />}
      {id === 'vinyl' && <path d="M14 41 160 33 188 34 60 45H12ZM40 47H120L118 50H40Z" fill="#fff" />}
      {id === 'lamp' && <path d="M196 28 206 22M197 33H208M196 38 206 43" stroke="#fff" strokeWidth="4" />}
      {id === 'stance' && <path d="M97 18V38M89 31 97 39 105 31M80 46H114" fill="none" stroke="#fff" strokeWidth="5" />}
      {id === 'paint' && <Balls x={8} y={50} />}
    </svg>
  )
}

const SPOKES = [0, 72, 144, 216, 288]
const Rim = ({ k = '#fff' }) => (
  <>
    <circle cx="32" cy="24" r="21" fill="none" stroke={k} strokeWidth="4" />
    {SPOKES.map((a) => <path key={a} d="M29.5 21 30.5 5H33.5L34.5 21Z" fill={k} transform={`rotate(${a} 32 24)`} />)}
    <circle cx="32" cy="24" r="5" fill={k} />
  </>
)
const G = '#8d9698'
const Seat = ({ back = G, base = G, mid = G, seam }) => (
  <>
    <path d="M22 4Q30 0 33 5L37 27H20L17 10Q17 6 22 4Z" fill={back} />
    <path d="M20 29H50Q55 30 53 36L51 41H19Q15 35 20 29Z" fill={base} />
    <path d="M23 9H30L33 25H24Z M25 31H48L47 37H24Z" fill={mid} />
    {seam && <path d="M23 8H30.5L34 25H24ZM24 31.5H49L47.5 38H23.5Z" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="3 2" />}
  </>
)
const Dash = ({ top = G, low = G, strip }) => (
  <>
    <path d="M3 18Q8 8 22 8H44Q57 8 61 18V24H3Z" fill={top} />
    <path d="M4 27H60L57 40H42L40 33H25L22 40H7Z" fill={low} />
    <rect x="26" y="12" width="13" height="9" rx="1" fill="#3a4042" />
    {strip && <rect x="3" y="23.5" width="58" height="4.5" fill="#fff" />}
  </>
)
const Wheel = ({ grip = G, top, spokes = G, hub = G, ring, stitch, marker }) => (
  <>
    <circle cx="32" cy="24" r="18" fill="none" stroke={grip} strokeWidth="6" />
    {top && <path d="M16.4 15A18 18 0 0 1 47.6 15" fill="none" stroke="#fff" strokeWidth="6" />}
    {stitch && <circle cx="32" cy="24" r="18" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="3 2.5" />}
    <path d="M16 21H48V27H36L35 40H29L28 27H16Z" fill={spokes} />
    <circle cx="32" cy="24" r="7" fill={hub} stroke={ring ? '#fff' : '#3a4042'} strokeWidth={ring ? 3 : 1} />
    {marker && <rect x="29" y="2" width="6" height="9" fill="#fff" />}
  </>
)

const ICONS = {
  lights: (<><circle cx="25" cy="24" r="19" fill={G} /><circle cx="25" cy="24" r="15" fill="none" stroke="#fff" strokeWidth="3.4" /><circle cx="25" cy="24" r="7.5" fill="#fff" /><path d="M49 13 59 9M51 24H62M49 35 59 39" stroke="#fff" strokeWidth="4" strokeLinecap="round" /></>),
  // kuchaytirish
  power: (<><path d="M20 4H44V20H20Z" fill="#fff" /><path d="M20 9H44M20 14H44" stroke="#3a4042" strokeWidth="2" /><path d="M28 20H36L39 33H25Z" fill={G} /><circle cx="32" cy="38" r="8" fill="#fff" /><circle cx="32" cy="38" r="3.5" fill="#3a4042" /></>),
  chip: (<><path d="M22 4V44M32 4V44M42 4V44M12 14H52M12 24H52M12 34H52" stroke={G} strokeWidth="3" /><rect x="17" y="9" width="30" height="30" rx="3" fill="#fff" /><rect x="24" y="16" width="16" height="16" rx="1.5" fill="#3a4042" /></>),
  turbo: (<><path d="M30 4H56V15H44A18 18 0 1 1 30 4Z" fill="#fff" /><circle cx="29" cy="25" r="10" fill="#3a4042" />{[0, 60, 120, 180, 240, 300].map((a) => <path key={a} d="M29 25Q32 20 29 16" fill="none" stroke="#fff" strokeWidth="2.6" transform={`rotate(${a} 29 25)`} />)}</>),
  gearbox: (<><path d="M16 12V36M32 12V36M48 12V24M16 24H48" fill="none" stroke={G} strokeWidth="4" strokeLinecap="round" />{[[16, 10], [32, 10], [48, 10], [16, 38], [32, 38]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="5.5" fill="#fff" />)}</>),
  gears: (<><path d="M6 43H60" stroke={G} strokeWidth="3" /><path d="M8 40V8Q14 8 18 24M20 40V18Q28 18 32 31M34 40V26Q46 27 56 36V40" fill="none" stroke="#fff" strokeWidth="4" strokeLinejoin="round" /></>),
  weight: (<><circle cx="32" cy="11" r="6" fill="none" stroke="#fff" strokeWidth="4" /><path d="M18 17H46L54 44H10Z" fill="#fff" /><path d="M32 23V37M26 31.5 32 37.5 38 31.5" fill="none" stroke="#3a4042" strokeWidth="3.4" /></>),
  nitro: (<><path d="M22 16Q22 9 32 9T42 16V45H22Z" fill="#fff" /><path d="M28 2H36V9H28Z" fill={G} /><path d="M36 4H48" stroke={G} strokeWidth="3" /><path d="M22 23H42V36H22Z" fill="#3a4042" /><path d="M27 33V26L32 33V26M36 26V33" fill="none" stroke="#fff" strokeWidth="2" /></>),
  // asosiy menyu
  race: (<><path d="M11 3V46" stroke={G} strokeWidth="4" strokeLinecap="round" />{[0, 1, 2, 3, 4].flatMap((i) => [0, 1, 2].map((j) => <rect key={`${i}${j}`} x={14 + i * 8} y={5 + j * 8} width="8" height="8" fill={(i + j) % 2 ? '#3a4042' : '#fff'} />))}</>),
  wrench: (<path d="M53 8A11 11 0 0 0 38.5 19.5L17 35A6 6 0 1 0 24 43L43 25.5A11 11 0 0 0 57 13L50 17 45.5 12.5Z" fill="#fff" stroke="#3a4042" strokeWidth="1" />),
  online: (<><circle cx="32" cy="24" r="21" fill="#fff" /><path d="M11 24H53M32 3V45M32 3Q15 24 32 45M32 3Q49 24 32 45M15 13H49M15 35H49" fill="none" stroke="#3a4042" strokeWidth="2.2" /><circle cx="13" cy="12" r="7" fill={G} stroke="#fff" strokeWidth="2" /><circle cx="52" cy="36" r="7" fill={G} stroke="#fff" strokeWidth="2" /></>),
  friends: (<><circle cx="44" cy="15" r="7" fill={G} /><path d="M32 42Q32 25 44 25T56 42Z" fill={G} /><circle cx="24" cy="14" r="9" fill="#fff" /><path d="M8 45Q8 26 24 26T40 45Z" fill="#fff" /></>),
  settings: (<>{[0, 45, 90, 135].map((a) => <rect key={a} x="27.5" y="2" width="9" height="44" rx="2" fill="#fff" transform={`rotate(${a} 32 24)`} />)}<circle cx="32" cy="24" r="16" fill="#fff" /><circle cx="32" cy="24" r="7" fill="#3a4042" /></>),
  quit: (<><path d="M14 3H38V45H14Z" fill={G} /><path d="M18 7 32 11V45H18Z" fill="#3a4042" /><path d="M36 20H48V13L60 24 48 35V28H36Z" fill="#fff" /></>),
  rim: <Rim />,
  rimsize: (<><Rim k={G} /><path d="M12 45H52M17 41 12 45 17 48M47 41 52 45 47 48" fill="none" stroke="#fff" strokeWidth="2.5" /></>),
  rimpaint: (<><Rim /><Balls x={2} y={34} /></>),
  tire: (<><circle cx="32" cy="24" r="17.5" fill="none" stroke="#fff" strokeWidth="9" /><circle cx="32" cy="24" r="22" fill="none" stroke="#3a4042" strokeWidth="2" strokeDasharray="3 3" /><circle cx="32" cy="24" r="8" fill={G} /></>),
  carbon: (<><rect x="12" y="6" width="40" height="36" rx="3" fill={G} />{[0, 1, 2, 3, 4, 5].flatMap((i) => [0, 1, 2, 3].map((j) => <rect key={`${i}${j}`} x={14 + i * 6} y={8 + j * 8 + (i % 2) * 4} width="5" height="4" fill="#fff" />))}</>),
  exhaust: (<><path d="M4 16H30V34H4Z" fill={G} /><path d="M30 13H52V37H30Z" fill="#fff" /><ellipse cx="52" cy="25" rx="7" ry="12" fill="#fff" stroke="#3a4042" /><ellipse cx="52" cy="25" rx="4" ry="8" fill="#3a4042" /></>),
  plate: (<><rect x="4" y="13" width="56" height="22" rx="3" fill="#fff" /><path d="M15 13V35M10 20V28M21 20V29M27 20H32V29H27ZM37 20H42V29H37ZM47 20H52V29H47Z" fill="none" stroke="#3a4042" strokeWidth="2.4" /></>),
  style: (<><Seat /><path d="M48 2 51 9 58 10 53 15 54 22 48 19 42 22 43 15 38 10 45 9Z" fill="#fff" /></>),
  seats: <Seat back="#fff" base="#fff" mid="#c9d0d2" />,
  inserts: <Seat mid="#fff" />,
  piping: <Seat seam />,
  dash: <Dash top="#fff" />,
  lower: <Dash low="#fff" />,
  trim: <Dash strip />,
  doors: (<><path d="M8 20 24 4H54V44H12Q7 34 8 20Z" fill={G} /><path d="M14 19 26 8H49V19Z" fill="#3a4042" /><path d="M13 24H50V40H15Q12 32 13 24Z" fill="#fff" /><path d="M34 29H46" stroke="#3a4042" strokeWidth="3" /></>),
  console: (<><path d="M18 46 22 14Q23 8 32 8T42 14L46 46Z" fill="#fff" /><path d="M32 30V18" stroke="#3a4042" strokeWidth="3" /><circle cx="32" cy="16" r="4.5" fill="#3a4042" /><rect x="26" y="34" width="12" height="7" rx="3" fill="#3a4042" /></>),
  headliner: (<><path d="M4 42 10 16Q14 6 24 6H40Q50 6 54 16L60 42H54L49 20H15L10 42Z" fill={G} /><path d="M12 14Q16 6 24 6H40Q48 6 52 14L49 20H15Z" fill="#fff" /></>),
  floor: (<><path d="M14 6H50L56 42H8Z" fill="#fff" /><path d="M20 13H44M18 21H46M17 29H47M15 36H49" stroke={G} strokeWidth="2.5" /></>),
  ambient: (<><Dash /><path d="M3 25.5H61" stroke="#fff" strokeWidth="3" /><path d="M10 32V40M20 34V44M32 35V46M44 34V44M54 32V40" stroke="#fff" strokeWidth="2" opacity="0.7" /></>),
  audio: (<><rect x="6" y="5" width="52" height="38" rx="3" fill={G} />{[19, 45].map((x) => <g key={x}><circle cx={x} cy="24" r="11" fill="#fff" /><circle cx={x} cy="24" r="7.5" fill="#3a4042" /><circle cx={x} cy="24" r="3" fill="#fff" /></g>)}</>),
  steering: <Wheel grip="#fff" spokes="#fff" hub="#fff" />,
  steering_top: <Wheel top />,
  stitch: <Wheel stitch />,
  marker: <Wheel marker />,
  spokes: <Wheel spokes="#fff" />,
  ring: <Wheel ring />,
  paddle: (<><Wheel /><path d="M8 12Q2 24 8 34L14 28V17ZM56 12Q62 24 56 34L50 28V17Z" fill="#fff" /></>),
}

export const MenuIcon = ({ id, shape }) => (ICONS[id] ? <svg viewBox="0 0 64 48" aria-hidden="true">{ICONS[id]}</svg> : <CarIcon id={id} shape={shape} />)

export function Arrow({ d, label, onClick, disabled }) {
  const path = { left: 'M18 12H7M12 6.5 6.5 12 12 17.5', right: 'M6 12h11M12 6.5l5.5 5.5L12 17.5', up: 'M12 18V7M6.5 12 12 6.5 17.5 12', down: 'M12 6v11M6.5 12l5.5 5.5L17.5 12' }[d]
  return (
    <button className="cs-arrow" onClick={onClick} disabled={disabled} aria-label={label}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>
    </button>
  )
}

// O'ng chetdagi asboblar (chiziqli, 24×24)
const TOOLS = {
  rotate: 'M20 12a8 8 0 1 1-2.6-5.9M20 3v4.5h-4.5',
  lights: 'M10 5C5 5 3 8 3 12s2 7 7 7c2-4 2-10 0-14ZM14 7l7-1.5M14.5 12H21M14 17l7 1.5',
  doors: 'M4 20V10l6-6h10v16ZM4 11h16M14 14.5h3',
  mood: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z',
  photo: 'M3 8h4l2-3h6l2 3h4v11H3ZM12 10a3.5 3.5 0 1 0 .01 0Z',
  share: 'M12 15V3M7.5 7 12 3l4.5 4M5 12v8h14v-8',
  reset: 'M4 12a8 8 0 1 0 2.6-5.9M4 3v4.5h4.5',
  sfx: 'M4 9.5v5h4l5 4v-13l-5 4ZM16.5 9a4.5 4.5 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11',
  music: 'M9 18V5l11-2v13M9 18a2.7 2.7 0 1 1-5.4 0 2.7 2.7 0 0 1 5.4 0ZM20 16a2.7 2.7 0 1 1-5.4 0 2.7 2.7 0 0 1 5.4 0Z',
}
export const ToolIcon = ({ id, off }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={TOOLS[id]} />
    {off && <path d="M3 3 21 21" />}
  </svg>
)
