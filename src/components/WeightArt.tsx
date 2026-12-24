// A stack of machined plates, drawn at an angle on the training card.
export function WeightArt() {
  return (
    <svg aria-hidden="true" className="weight-art" viewBox="0 0 310 276" fill="none">
      <defs>
        <linearGradient id="rim" x2="0" y2="1">
          <stop stopColor="#c4eeff" />
          <stop offset=".09" stopColor="#6aa7ff" />
          <stop offset=".34" stopColor="#214c99" />
          <stop offset=".75" stopColor="#0d1e4c" />
          <stop offset=".96" stopColor="#447de0" />
          <stop offset="1" stopColor="#101a30" />
        </linearGradient>
        <linearGradient id="face" x2=".8" y2="1">
          <stop stopColor="#72adff" />
          <stop offset=".32" stopColor="#2863c9" />
          <stop offset="1" stopColor="#0b204c" />
        </linearGradient>
        <linearGradient id="steel" x2="0" y2="1">
          <stop stopColor="#4985bd" />
          <stop offset=".22" stopColor="white" />
          <stop offset=".45" stopColor="#87abd6" />
          <stop offset=".7" stopColor="#13213c" />
          <stop offset="1" stopColor="#4a679c" />
        </linearGradient>
      </defs>
      <g transform="translate(165 133) rotate(-32)">
        <path d="M-225 -10H0v20h-225" fill="url(#steel)" />
        {[-60, -30, 0].map((x) => (
          <g key={x} transform={`translate(${x} 0)`}>
            <path
              d="M-26 -113a69 113 0 1 0 0 226H0V-113Z"
              fill="url(#rim)"
              stroke="#091b41"
              strokeWidth="2"
            />
            <ellipse rx="69" ry="113" fill="url(#face)" stroke="#7ab6ff" strokeWidth="2" />
            <g transform="scale(.61 1)">
              <circle r="99" stroke="#102963" strokeWidth="4" />
              <circle r="95" stroke="#7bafff" />
              <circle r="52" stroke="#8bbfff" strokeWidth="2" />
              <circle r="46" stroke="#112f6a" strokeWidth="7" />
              {[0, 180].map((a) => (
                <g key={a} transform={`rotate(${a})`}>
                  <path
                    d="M-42 -61A74 74 0 0 1 42 -61"
                    stroke="#0a2355"
                    strokeWidth="17"
                    strokeLinecap="round"
                  />
                  <path d="M-42 -58A74 74 0 0 1 42 -58" stroke="#5794ec" strokeWidth="2" />
                  <text
                    transform="translate(73 0) rotate(90)"
                    fill="#b5d8ff"
                    textAnchor="middle"
                    y="7"
                    fontSize="23"
                    fontWeight="800"
                  >
                    20
                  </text>
                </g>
              ))}
              <circle r="29" fill="#152240" stroke="#a9d6ff" strokeWidth="4" />
            </g>
          </g>
        ))}
        <path d="M0 -19H96v38H0a12 19 0 0 1 0 -38" fill="url(#steel)" />
        {Array.from({ length: 16 }, (_, i) => (
          <path key={i} d={`M${18 + i * 4} -19a12 19 0 0 0 0 38`} stroke="#101c37" opacity=".22" />
        ))}
        <ellipse cx="96" rx="12" ry="19" fill="#203562" stroke="#a7cdff" strokeWidth="2" />
        <ellipse cx="96" rx="8" ry="14" fill="#0b162e" />
      </g>
    </svg>
  );
}
