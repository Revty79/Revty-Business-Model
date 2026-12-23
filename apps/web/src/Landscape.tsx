// Decorative mountain panorama. All layers share the same coordinates on narrow cards.
function trees(start: number, end: number, y: number, slope: number, scale: number, shade: string) {
  return (
    <g fill={shade}>
      {Array.from({ length: Math.ceil((end - start) / 6) }, (_, i) => {
        const x = start + i * 6
        const size = scale * (0.3 + Math.sin(i * 16.71) ** 2 * 0.64)
        return (
          <use
            key={i}
            href="#spruce"
            transform={
              'translate(' +
              x +
              ' ' +
              (y + (x - start) * slope + Math.sin(i * 1.25) * 3) +
              ') scale(' +
              size +
              ')'
            }
          />
        )
      })}
    </g>
  )
}

export function Landscape() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 760 310"
      className="landscape"
      preserveAspectRatio="xMaxYMid slice"
    >
      <defs>
        <linearGradient id="sky" x2="0.23" y2="1">
          <stop stopColor="#a7c4ff" />
          <stop offset=".38" stopColor="#d2d9fd" />
          <stop offset=".72" stopColor="#ffe3ca" />
          <stop offset="1" stopColor="#fff3d6" />
        </linearGradient>
        <linearGradient id="lake" x2=".04" y2="1">
          <stop stopColor="#f2ddcf" />
          <stop offset=".42" stopColor="#a9cafa" />
          <stop offset="1" stopColor="#858fe9" />
        </linearGradient>
        <linearGradient id="ridge" x2="0.3" y2="1">
          <stop stopColor="#667be1" />
          <stop offset="1" stopColor="#a9acf1" />
        </linearGradient>
        <radialGradient id="glow">
          <stop stopColor="#fff5c5" />
          <stop offset="1" stopColor="#ffdeae" stopOpacity="0" />
        </radialGradient>
        <path
          id="spruce"
          d="M0-70 -5-51 -3-52 -8-40 -5-41 -10-29 -6-31 -13-17 -9-19 -16-6 -2-8 -2 0 2 0 2-8 16-6 9-19 13-17 6-31 10-29 5-41 8-40 3-52 5-51Z"
        />
      </defs>
      <path fill="url(#sky)" d="M0 0h760v310H0z" />
      <circle cx="424" cy="121" r="135" fill="url(#glow)" />
      <circle cx="424" cy="121" r="46" fill="#fff7d7" />
      <g fill="white" opacity=".56">
        <path d="M152 103h126l-31-4c-8-13-17-12-28-10-13-19-42-15-48 7zM556 59h149l-46-4c-8-11-16-11-27-8-13-20-38-12-43 4z" />
        <path d="m305 66 64-4 36 4zm136 52 70-6 57 6zM35 139l95-9 59 9z" />
      </g>
      <g stroke="#515aa2" fill="none" strokeWidth="2.4" strokeLinecap="round">
        <path d="M322 94q9-2 15 5 2-9 12-12M354 78q6 0 9 4 2-6 8-7M298 112q6-1 10 3 3-6 9-7" />
      </g>
      <path
        fill="#c2baee"
        d="M0 190 100 119l67 36 40-21 56 30 40-16 24 10 29-16 26 12 54-25 58 41 79-54 86 46 101-30v102H0Z"
      />
      <path fill="#999ee7" d="M80 202 184 146l38 22 51-49 22 12 19-7 26 24 14 1 65 49v26H0z" />
      <path fill="#e6e5ff" d="m231 161 42-42 22 12 19-7 26 24-26-11-12 10-16-6-13 14-1-21z" />
      <path
        fill="url(#ridge)"
        d="m274 218 75-36 34 1 67-29 25-21 20 5 56-58 13 7 24 26 12 1 40 31 24-4 29-20 67 33v82z"
      />
      <path
        fill="#697add"
        d="m551 80 13 7 24 26 12 1 40 31 24-4 29-20 67 33v60l-144-23-24-33-21-12-3-28z"
      />
      <path
        fill="#f5f3fe"
        d="m489 143 62-63 13 7 24 26 12 1 24 19-25-10-5 8-29-26 6 21-14-12-6-18-21 38 1-17-15 18-4-4z"
      />
      <path fill="#a0b0fa" d="m553 82 11 5 24 26 12 1 24 19-25-10-5 8-29-26 6 21-14-12 1-15z" />
      <path fill="#7585e2" d="M0 170 89 147l99 42 52-20 70 30 58 6 70 20H0Z" />
      <path fill="#536acb" d="m760 105-74 28-35 23-51 8-64 27-42 6-42 23h308Z" />
      {trees(524, 774, 204, -0.34, 0.35, '#536acb')}
      <path fill="url(#lake)" d="M0 218h760v92H0z" />
      <g stroke="#fff3d4" strokeWidth="2.5" opacity=".8" strokeLinecap="round">
        <path d="M368 225h94m-57 7h41m-65 7h49m13 0h16m-92 12h57m11 0h30m-77 13h65m-85 13h27m14 0h18m-54 16h64" />
      </g>
      <path fill="#4358b4" d="M0 191q134-16 219 10l126 16 45 12-273 9L0 246z" />
      {trees(146, 356, 205, 0.13, 0.42, '#4358b4')}
      <path fill="#35479e" d="m760 160-43 12-54 16-92 28-62 9-41 11 292 19z" />
      {trees(525, 770, 228, -0.27, 0.69, '#35479e')}
      <path fill="#263880" d="m760 208-94 13-51 28-44 4-39 12-91 22-43 23h362z" />
      {trees(595, 770, 266, -0.29, 1.23, '#263880')}
      <g fill="#1c2a69">
        <use href="#spruce" transform="translate(713 310) scale(2.84)" />
        <use href="#spruce" transform="translate(758 316) scale(3.85)" />
        <use href="#spruce" transform="translate(658 330) scale(2.45)" />
        <use href="#spruce" transform="translate(602 333) scale(1.68)" />
        <path d="M760 246 655 269l-27 28-81 13h213Z" />
      </g>
      <path fill="#4257bd" d="M0 214q128 19 220 52l75 14 64 30H0Z" />
      {trees(66, 297, 245, 0.24, 1.1, '#4257bd')}
    </svg>
  )
}
