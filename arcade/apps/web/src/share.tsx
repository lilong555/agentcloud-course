import { useEffect, useRef, useState } from 'react';
import { Icon } from './icons.js';

export function ShareLink({ link, label = '复制游戏链接' }: { link: string; label?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (state === 'manual') field.current?.select();
    if (state !== 'copied') return;
    const timer = window.setTimeout(() => setState('idle'), 2200);
    return () => window.clearTimeout(timer);
  }, [state]);
  async function copy() {
    try { await navigator.clipboard.writeText(link); setState('copied'); }
    catch { setState('manual'); }
  }
  return <>
    <button className="button subtle" onClick={() => void copy()} type="button" aria-live="polite">
      <Icon name={state === 'copied' ? 'check' : 'link'} />{state === 'copied' ? '链接已复制' : label}
    </button>
    {state === 'manual' && <label className="share-manual">选择并复制{label.slice(2)}
      <input ref={field} value={link} name="playUrl" onClick={event => event.currentTarget.select()} readOnly /></label>}
  </>;
}
