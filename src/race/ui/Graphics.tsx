const paths = {
  flag: 'M4 22V3m0 1c6-5 10 4 17-1v11c-7 5-11-4-17 1M10 4v10m6-9v10M4 9c6-5 10 4 17-1',
  car: 'M3 11l3-6h12l3 6v8h-3v-2H6v2H3zM4 10h16M6 14h2m8 0h2M2 9l2 1m18-1-2 1',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  enter: 'M14 4h6v16h-6M3 12h12m-5-5 5 5-5 5',
  road: 'M8 3 3 21M16 3l5 18M12 4v2m0 4v3m0 5v3',
  person: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2c0-6 16-6 16 0v2z',
  copy: 'M9 9h11v12H9zM5 16H3V3h11v2',
  check: 'M4 12l5 5L20 6',
  exit: 'M5 5l14 14M5 19 19 5',
  sound: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q6 7 0 14',
  mute: 'M3 9h4l5-5v16l-5-5H3zM16 10l5 5m-5 0 5-5',
  controls:
    'M3 6h9m4 0h5M3 12h3m4 0h11M3 18h11m4 0h3M12 4v4h4V4zM6 10v4h4v-4zM14 16v4h4v-4z',
  pin: 'M12 22C9 18 4 14 4 9a8 8 0 1 1 16 0c0 5-5 9-8 13ZM15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  bolt: 'M14 2 4 14h7l-1 8 10-13h-7z',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 5v2',
  mine: 'M2 17l3-6h14l3 6-2 3H4zM8 11V8h8v3M12 2v2M4 4l2 2m14-2-2 2M9 15h6',
  ice: 'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 10l4-1-1-4M18 19l-1-4 4-1M3 14l4 1-1 4M18 5l-1 4 4 1',
  barrier: 'M2 6h20v9H2zM5 15v5m14-5v5M3 20h4m10 0h4M3 14l6-8m0 9 7-9m0 9 6-8',
  shield: 'M12 2 3 6v5q0 7 9 11 9-4 9-11V6zM8 12l3 3 5-6',
  bomb: 'M18 15a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM11 8l2-3 4 2-1 3m0-5 2-3m2 4h2M7 15l2-3',
  box: 'M12 2 2 7v10l10 5 10-5V7zM2 7l10 5 10-5M12 12v10M7 5l10 5',
  trophy:
    'M6 3h12v6a6 6 0 1 1-12 0zM6 5H2q0 7 5 7m11-7h4q0 7-5 7M12 15v5m-5 1h10',
  direction: 'M12 2 3 21l9-5 9 5z',
};
export function Icon({
  name,
  size = 22,
}: {
  name: keyof typeof paths;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Wordmark() {
  return (
    <svg
      className="wordmark"
      viewBox="0 0 478 66"
      role="img"
      aria-label="MONARUSH"
    >
      <g
        transform="translate(16 2) skewX(-14)"
        fill="currentColor"
        fillRule="evenodd"
      >
        <path d="M0 60V0h17l13 24L43 0h17v60H44V26L30 49 16 26v34zM73 0h36l8 8v44l-8 8H73l-8-8V8zm10 14-2 2v28l2 2h16l2-2V16l-2-2zM122 60V0h16l20 31V0h16v60h-16l-20-31v31zM177 60l19-60h26l16 60h-17l-3-11h-20l-4 11zm25-24h13l-6-23z" />
        <path
          fill="var(--violet)"
          d="M241 60V0h43l8 8v22l-9 8 12 22h-19l-10-20h-9v20zm16-34h17l2-2v-8l-2-2h-17zM297 0h16v44l2 2h16l2-2V0h16v52l-8 8h-36l-8-8zM354 60V46h34v-8l-27-5-7-7V8l8-8h42v14h-34v7l27 5 7 7v19l-8 8zM409 0h16v22h18V0h16v60h-16V37h-18v23h-16z"
        />
      </g>
    </svg>
  );
}
