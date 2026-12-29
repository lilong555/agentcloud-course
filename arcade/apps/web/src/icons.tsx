const strokes = {
  trending: 'M3 17 10 10l4 4 7-8M15 6h6v6',
  history: 'M3 12a9 9 0 1 1 2.6 6.4M3 12V6m0 6h6m3-4v5l3 2',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 11v5m0-8h.01',
  fullscreen: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  shrink: 'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
  tune: 'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h2m4 0h12M7 4h4v4H7zM13 10h4v4h-4zM5 16h4v4H5z',
  remix:'M9 7h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2ZM3 16V5a2 2 0 0 1 2-2h11M14 11v6m-3-3h6',
  poster:'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm-2 13 5-5 4 4 4-6 5 6M8 7h.01',
  lobby: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  studio: 'M4 5h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM2 10h20M9 10v10',
  person: 'M16 7.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4.5 21a7.5 7 0 0 1 15 0',
  back: 'M14.5 5 7.5 12l7 7',
  return: 'M10 5 3 12l7 7M3 12h18',
  next: 'M9.5 5 16.5 12l-7 7',
  play: 'M6 4.85Q6 3 7.65 4L20 11.1q1.5.9 0 1.8L7.65 20Q6 21 6 19.15Z',
  pause: 'M6 4h3v16H6zM15 4h3v16h-3z',
  plus: 'M5 12h14M12 5v14',
  close: 'M6 6l12 12M6 18 18 6',
  search: 'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 5 5',
  heart: 'M20.8 5.9c2.1 2.7 1.2 6.1-1.1 8.4L12 21l-7.7-6.7C2 12 1.1 8.6 3.2 5.9a5.55 5.55 0 0 1 8.8.2 5.55 5.55 0 0 1 8.8-.2Z',
  check: 'm4 12 5 5L20 6',
  link: 'M8.5 9.5 6 12a5 5 0 1 0 7 7l2.5-2.5m0-2 2.5-2.5a5 5 0 1 0-7-7L8.5 7.5M9 15l6-6',
  restore: 'M3 4v6h6m-6 0a9 9 0 1 1 1 7',
  publish: 'M12 16V3M7 8l5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5',
  attach: 'm20.5 10-9.7 9.7a5.8 5.8 0 0 1-8.2-8.2l8.8-8.8a3.8 3.8 0 1 1 5.4 5.4l-8.5 8.5a1.85 1.85 0 0 1-2.6-2.6L14 5.7',
  send: 'M12 20V4M5 11l7-7 7 7',
  chat: 'M20 15a3 3 0 0 1-3 3h-7l-6 3V7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3ZM8 9h8M8 13h5',
  monitor: 'M4 4h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM9 21h6m-3-3v3',
  crew: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 6 0 0 1 14 0M4.5 6a3 3 0 1 0 0 6M1 18q0-3 3.5-3M19.5 6a3 3 0 1 1 0 6M23 18q0-3-3.5-3',
  expand: 'M7 17 18 6M8 6h10v10',
  eye: 'M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  code: 'm7 6-5 6 5 6m10-12 5 6-5 6M14 4l-4 16',
  design: 'm4 15 12-12q1-1 2 0l3 3q1 1 0 2L9 20l-6 1ZM14 5l5 5M4 15l5 5',
  repair: 'M21 6a6 6 0 0 1-7.6 7.6l-7 7a2.2 2.2 0 0 1-3-3l7-7A6 6 0 0 1 18 3l-4 4 3 3Z',
  exit: 'M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M9 12h12m-5-5 5 5-5 5',
};

export function Icon({ name, size = 18, filled = false }: { name: keyof typeof strokes; size?: number; filled?: boolean }) {
  return <svg className="icon" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" fill={filled ? 'currentColor' : 'none'}>
    <path d={strokes[name]} />
  </svg>;
}

export function Pilot() {
  return <svg aria-hidden="true" className="pilot" width="38" height="34" viewBox="0 0 38 34" shapeRendering="crispEdges">
    <path fill="#69f2ce" d="M6 2h4v4h4v3h10V6h4V2h4v5h-4v3h4v4h3v4h3v10h-6v-4h-4v5h-5v-4h-8v4h-5v-5H6v4H0V18h3v-4h3v-4h4V7H6Z" />
    <path fill="#163049" d="M8 15h22v7H8Z" /><path fill="#fcfffb" d="M11 16h4v5h-4Zm12 0h4v5h-4Z" />
    <path fill="#32c4ba" d="M0 25h6v3H0Zm32 0h6v3h-6ZM10 29h5v3h-5Zm13 0h5v3h-5Z" />
  </svg>;
}

export function PixelStar() {
  return <svg aria-hidden="true" width="24" height="24" viewBox="0 0 18 18" fill="none" shapeRendering="crispEdges">
    <path fill="#ed7845" d="M8 2h2v2h1v3h5v1h1v2h-2v2h-2v2h1v3h-3v-1H9v-1H7v1H6v1H3v-3h1v-2H2v-2H1V7h6V4h1Z" />
    <path fill="#ffdc76" d="M8 1h2v2h1v3h5v1h1v2h-2v1h-2v2h1v3h-3v-1H9v-1H7v1H6v1H3v-3h1v-2H2V9H1V6h6V3h1Z" />
    <path fill="#fff6bd" d="M8 1h2v4H8zM2 6h6v2H2z" />
  </svg>;
}
