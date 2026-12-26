import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import night from './art/harbor-night.webp';
import still from './art/harbor.png';
import emblem from './art/emblem.png';
import { Icon } from './icons.js';
import './harbor.css';

export { harborGameId as harborId } from '@arcadeforge/contracts';

export function HarborTitle() {
  return <img className="harbor-title" src={emblem} alt="" width="146" height="45" draggable={false} />;
}

// The painted panorama and its lights share a 900 × 500 coordinate system.
const glints = [[329, 176], [421, 205], [496, 184], [741, 140], [729, 209], [466, 153],
  [411, 324], [612, 339], [579, 317], [465, 339], [471, 297], [245, 124], [642, 89], [397, 81]];
export function HarborNight({ paused = false }: { paused?: boolean }) {
  const [fallback, setFallback] = useState(false);
  return <div className="harbor-night" aria-hidden="true" data-paused={paused}>
    {fallback ? <img src={still} className="harbor-still" alt="" width="640" height="192" /> : <div className="harbor-panorama">
      <img src={night} alt="" width="900" height="500" draggable={false} fetchPriority="high" onError={() => setFallback(true)} />
      <i className="beacon-ray" /><i className="beacon-glow" />
      <i className="shooting-star" />
      {glints.map(([x, y], i) => <i className="night-glint" key={i}
        style={{ left: x / 9 + '%', top: y / 5 + '%', '--phase': (-i * 1.37) + 's' } as CSSProperties} />)}
    </div>}
  </div>;
}

export function useSceneryMotion() {
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [paused, setPaused] = useState(() => {
    try { return localStorage.getItem('arcadeforge:scenery') === 'still'; } catch { return false; }
  });
  useEffect(() => {
    const setting = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(setting.matches);
    setting.addEventListener('change', sync);
    return () => setting.removeEventListener('change', sync);
  }, []);
  const label = paused ? '播放背景动画' : '暂停背景动画';
  const control = !reduced && <button type="button" className="motion-switch" aria-label={label} title={label} onClick={() => {
    try { localStorage.setItem('arcadeforge:scenery', paused ? 'play' : 'still'); } catch { /* The tab keeps this preference. */ }
    setPaused(!paused);
  }}><Icon name={paused ? 'play' : 'pause'} size={16} filled /></button>;
  return { paused: paused || reduced, control };
}
