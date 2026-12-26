import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { harborGameId, uuid } from '@arcadeforge/contracts';
import type { HarborSummary, PlayAccess } from '@arcadeforge/contracts';
import { api, post, problem } from './api.js';
import { HarborNight, HarborTitle, useSceneryMotion } from './harbor.js';
import { Icon, Pilot, PixelStar } from './icons.js';
import { Fireworks } from './fireworks.js';
import { ShareLink } from './share.js';
import { Scene } from './scene.js';
import { MakingOf } from './making.js';
import './show.css';

function useRoom(room: string, active: boolean) {
  const [summary, setSummary] = useState<HarborSummary>();
  const [retrying, setRetrying] = useState(false);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    let timer: number | undefined;
    let failures = 0;
    let busy = false;
    async function read() {
      window.clearTimeout(timer);
      if (busy || document.hidden || controller.signal.aborted) return;
      busy = true;
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(6000)]);
        const current = await api<HarborSummary>('/shows/' + room, { signal, cache: 'no-store' });
        if (signal.aborted) return;
        if (![current.rounds, current.wins, current.lights].every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error();
        setSummary(previous => previous && previous.lights === current.lights && previous.wins === current.wins
          && previous.rounds === current.rounds ? previous : current);
        failures = 0;
        setRetrying(false);
      } catch {
        if (controller.signal.aborted) return;
        failures++;
        setRetrying(true);
      } finally {
        busy = false;
        if (!controller.signal.aborted && !document.hidden) {
          timer = window.setTimeout(read, failures ? Math.min(10_000, 1300 * 2 ** failures) : 1200);
        }
      }
    }
    void read();
    document.addEventListener('visibilitychange', read);
    window.addEventListener('online', read);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', read);
      window.removeEventListener('online', read);
    };
  }, [room, active]);
  return { summary, retrying };
}

function LightShow({ lights, paused }: { lights: number | undefined; paused: boolean }) {
  const seen = useRef(lights);
  const [burst, setBurst] = useState<{ at: number; large: boolean }>();
  useEffect(() => {
    const before = seen.current;
    seen.current = lights;
    if (paused) { setBurst(undefined); return; }
    if (before === undefined || lights === undefined || lights <= before) return;
    const large = Math.floor(lights / 5) > Math.floor(before / 5);
    const at = performance.now();
    setBurst(last => last?.large && at - last.at < 3500 ? last : { at, large });
  }, [lights, paused]);
  useEffect(() => {
    if (!burst) return;
    const clear = window.setTimeout(() => setBurst(undefined), burst.large ? 4100 : 2300);
    return () => window.clearTimeout(clear);
  }, [burst]);
  return !paused && burst ? <Fireworks key={burst.at} large={burst.large} /> : null;
}

function Modal({ label, close, children }: { label: string; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog className="show-modal" ref={dialog} aria-label={label} onClose={close}>
    <header><h2>{label}</h2><button className="button subtle" onClick={() => dialog.current?.close()} aria-label="关闭">
      <Icon name="close" /></button></header>
    {children}
  </dialog>;
}

function HouseGame({ room }: { room: string }) {
  const [access, setAccess] = useState<PlayAccess>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    void post<PlayAccess>('/games/' + harborGameId + '/play-sessions', { showId: room },
      AbortSignal.any([controller.signal, AbortSignal.timeout(12000)])).then(session => {
      if (!controller.signal.aborted) setAccess(session);
    }).catch(e => {
      if (!controller.signal.aborted) setError(e.name === 'TimeoutError' ? '连接超时，请重试' : problem(e));
    });
    return () => controller.abort();
  }, [room, attempt]);
  if (error) return <div className="notice" role="alert"><p>{error}</p>
    <button className="button primary" onClick={() => setAttempt(n => n + 1)}>重新加入</button></div>;
  return access ? <Scene key={access.playSessionId} access={access} gameId={harborGameId} />
    : <p role="status" className="notice">正在加入本场游戏…</p>;
}

function Ticket({ link }: { link: string }) {
  return <QRCodeSVG value={link} className="show-code" size={384} level="M" marginSize={4}
    bgColor="#fffdf4" fgColor="#10142e" title="扫描二维码加入本场点灯" />;
}

function Progress({ stats, retrying }: { stats?: HarborSummary; retrying: boolean }) {
  const lights = stats?.lights ?? 0;
  const lit = lights ? (lights - 1) % 5 + 1 : 0;
  return <div className="show-total" role="status" aria-live="polite" aria-atomic="true">
    <div className="lamp-stars" aria-hidden="true">{[1, 2, 3, 4, 5].map(i =>
      <span key={i} data-lit={i <= lit}><PixelStar /></span>)}</div>
    <div className="show-count">
      <span className="show-score">全场点亮 <b>{stats ? lights.toLocaleString('zh-CN') : '—'}</b> 座灯塔</span>
      <span className="show-note">{retrying ? '正在重新连接，保留上次进度…' : !stats ? '正在连接现场…'
        : lit === 5 ? '烟花已点亮！集齐 5 盏再放一次' : '再点亮 ' + (5 - lit) + ' 座，烟花升空'}</span>
    </div>
    {stats && <span className="show-tally">近 2 小时 · {stats.rounds} 局试玩，{stats.wins} 局通关</span>}
  </div>;
}

function useFullscreen() {
  const [full, setFull] = useState(Boolean(document.fullscreenElement));
  const started = useRef(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    function sync() {
      if (!document.fullscreenElement) started.current = false;
      setFull(Boolean(document.fullscreenElement));
      setError(false);
    }
    document.addEventListener('fullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      if (started.current && document.fullscreenElement === document.documentElement) {
        void document.exitFullscreen().catch(() => undefined);
      }
    };
  }, []);
  if (!document.fullscreenEnabled) return null;
  const label = full ? '退出全屏' : '全屏演示';
  async function change() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        await document.documentElement.requestFullscreen();
        started.current = true;
      }
    } catch { setError(true); }
  }
  return <><button className="show-expand" aria-label={label} title={label} onClick={() => void change()}>
    <Icon name={full ? 'shrink' : 'fullscreen'} size={21} /><span>{label}</span>
  </button>{error && <span className="show-alert" role="alert">请使用浏览器的全屏功能</span>}</>;
}

function Stage({ room, making, changeScene, newRoom, fullscreen }: {
  room: string; making: boolean; changeScene: (making: boolean) => void; newRoom: () => void; fullscreen: ReactNode;
}) {
  const [dialog, setDialog] = useState<'code' | 'play' | 'restart'>();
  const motion = useSceneryMotion();
  const { summary, retrying } = useRoom(room, !making);
  const link = new URL('/join/' + room, location.origin).href;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const home = useRef<HTMLDivElement>(null);
  const close = () => setDialog(undefined);
  const to = (next: boolean) => {
    changeScene(next);
    home.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    window.scrollTo(0, 0);
    const saved = document.title;
    document.title = making ? 'AI 制作回放 · 星港之夜' : '一起点亮星港 · ArcadeForge';
    return () => { document.title = saved; };
  }, [making]);
  return <div className="show-stage" data-making={making}>
    <header className="show-top">
      <Link to="/" className="brand" aria-label="返回游戏大厅" title="返回游戏大厅"><Pilot /><span translate="no">ArcadeForge</span></Link>
      <nav aria-label="星港之夜">
        <button onClick={() => changeScene(false)} aria-pressed={!making}><Icon name="sparkles" />全场点灯</button>
        <button onClick={() => changeScene(true)} aria-pressed={making}><Icon name="film" />制作回放</button>
      </nav>
      <div className="show-options">{motion.control}{fullscreen}
        <Link to="/" aria-label="退出演示" title="退出演示"><Icon name="close" size={21} /></Link></div>
    </header>
    <div className="show-content" ref={home} tabIndex={-1}>
      {making ? <MakingOf paused={motion.paused} returnToShow={() => to(false)} /> : <>
        <div className="show-scenery">
          <HarborNight paused={motion.paused || Boolean(dialog)} />
          <LightShow lights={summary?.lights} paused={motion.paused || Boolean(dialog)} />
        </div>
        <section className="show-bill" aria-labelledby="harbor-name">
          <h1 id="harbor-name"><span className="sr-only">点亮星港</span><HarborTitle /></h1>
          <p>全场一起点灯，每集齐 5 盏就放一次烟花。</p>
          <div className="ticket-block">
            <button className="show-qr" aria-label="放大入场二维码" onClick={() => setDialog('code')}>
              <Ticket link={link} /><span><Icon name="fullscreen" size={15} />放大</span>
            </button>
            <div className="ticket-info">
              <h2>{local ? '独立演示场' : '扫码加入本场'}</h2>
              <p>{local ? '投屏扫码请使用公网版。' : '免登录，轻触画面开始。'}</p>
              <div className="ticket-actions">
                <button className="button primary" onClick={() => setDialog('play')}><Icon name="play" filled size={18} />在这里玩</button>
                <ShareLink link={link} label="复制邀请链接" />
              </div>
            </div>
          </div>
          <div className="ticket-meta">
            {local ? <a href="https://arcade.liyinlong.me/show" target="_blank" rel="noreferrer">打开公网演示 <Icon name="expand" size={16} /></a>
              : <span><Icon name="qr" size={17} />每场独立计分</span>}
            <button type="button" onClick={() => setDialog('restart')}><Icon name="restore" size={15} />另开一场</button>
          </div>
        </section>
        <footer className="show-footer">
          <Progress stats={summary} retrying={retrying} />
          <button className="button show-next" onClick={() => to(true)}>看 AI 如何做游戏 <Icon name="next" size={18} /></button>
        </footer>
      </>}
    </div>
    {dialog === 'code' && <Modal label="扫码一起点灯" close={close}>
      <div className="invite-board">
        <Ticket link={link} />
        <div className="invite-live">
          <div className="invite-sky">
            <HarborNight paused={motion.paused} />
            <LightShow lights={summary?.lights} paused={motion.paused} />
          </div>
          <Progress stats={summary} retrying={retrying} />
          <p>{local ? '当前链接仅供本机访问，请在公网版扫码。' : '扫码后轻触画面开始，再点中央的第一座灯塔。'}</p>
        </div>
      </div>
    </Modal>}
    {dialog === 'play' && <Modal label="点亮星港" close={close}>
      <HouseGame room={room} /><Progress stats={summary} retrying={retrying} />
      <LightShow lights={summary?.lights} paused={motion.paused} />
    </Modal>}
    {dialog === 'restart' && <Modal label="另开一场点灯？" close={close}>
      <p>新大屏从 0 开始，观众需要重新扫码。原场可通过浏览器返回。</p>
      <div className="actions"><button className="button subtle" onClick={close}>留在本场</button>
        <button className="button primary" onClick={newRoom}>生成新二维码</button></div>
    </Modal>}
  </div>;
}

export default function HarborShow() {
  const [params, setParams] = useSearchParams();
  const fullscreen = useFullscreen();
  const [initial] = useState(() => crypto.randomUUID());
  const requested = uuid.safeParse(params.get('room')).data;
  const room = requested ?? initial;
  const making = params.get('scene') === 'studio';
  useEffect(() => {
    if (requested) return;
    const next = new URLSearchParams(params);
    next.set('room', room);
    setParams(next, { replace: true });
  }, [params, requested, room, setParams]);
  return <Stage key={room} room={room} making={making} fullscreen={fullscreen} newRoom={() => setParams({ room: crypto.randomUUID() })}
    changeScene={next => setParams(next ? { room, scene: 'studio' } : { room }, { replace: true })} />;
}
