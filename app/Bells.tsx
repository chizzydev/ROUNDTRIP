export function Bells({ weight }: { weight: number }) {
  return (
    <svg className="bells" aria-hidden="true" viewBox="0 0 340 170">
      <defs>
        <pattern
          id="hatch"
          width="3"
          height="3"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(32)"
        >
          <path d="M0 0V3" stroke="#f6f4ea" strokeWidth="1.1" />
        </pattern>
        <pattern id="dot" width="4" height="4" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".85" fill="#122c27" />
        </pattern>
        <g id="bell" fill="#122c27">
          <path
            fillRule="evenodd"
            d="M-42 76Q-73 0 -21 0H21Q73 0 42 76L23 70Q48 18 18 18H-18Q-48 18 -23 70Z"
          />
          <path
            d="M-39 65Q-66 4 -19 4H20Q46 4 47 25Q41 10 19 10H-19Q-51 10 -39 65"
            fill="url(#hatch)"
          />
          <path
            d="M-33 59 Q0 51 33 59 C69 73 68 123 38 144 Q0 150 -38 144 C-68 123 -69 73 -33 59"
            stroke="#f6f4ea"
            strokeWidth="2"
          />
          <path
            d="M-32 62Q-1 54 27 62 Q-48 66 -33 138 Q-72 91 -32 62"
            fill="url(#hatch)"
          />
          <path
            d="M42 75Q62 107 33 136L26 139Q50 105 42 75"
            fill="url(#hatch)"
          />
          <circle
            cy="101"
            r="26"
            fill="none"
            stroke="#99aa92"
            strokeWidth="1.2"
          />
          <text
            textAnchor="middle"
            y="108"
            fontFamily="Barlow Condensed"
            fontWeight="700"
            fill="#d4f86b"
            fontSize={weight > 99 ? 16 : 24}
          >
            {weight}
          </text>
        </g>
      </defs>
      <circle cx="183" cy="84" r="79" fill="#d4f86b" />
      <ellipse cx="166" cy="150" rx="153" ry="11" fill="url(#dot)" />
      <use href="#bell" transform="translate(218 12) rotate(6) scale(.92)" />
      <use href="#bell" transform="translate(106 9) rotate(-5)" />
    </svg>
  );
}
