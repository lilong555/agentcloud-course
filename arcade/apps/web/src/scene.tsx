import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { limits, manifestSchema, runtimeMessageSchema } from '@arcadeforge/contracts';
import type { DialValues, PlayAccess, PlayEvent, PlayEventType, PreviewAccess } from '@arcadeforge/contracts';
import { Icon, Pilot } from './icons.js';

interface Trace { type: PlayEventType; elapsed: number; details: string }
interface Stage { url?: string; phase: 'manifest' | 'files' | 'initializing' | 'ready' | 'failed'; aspect?: string; keyboard?: boolean; pointer?: boolean; error?: string }
const stateLabel = { manifest: '读取版本信息', files: '加载游戏文件', initializing: '初始化舞台', ready: '可玩', failed: '加载失败' };
const eventLabel: Record<PlayEventType, string> = { load_started: '开始加载', ready: '首帧就绪', load_failed: '加载失败',
  runtime_error: '游戏异常', score: '分数', game_over: '结算', exit: '退出' };

type Access = PlayAccess | PreviewAccess;
type Telemetry = (type: PlayEventType, elapsed: number, payload?: PlayEvent['payload']) => void;

function controlHint(stage: Stage, ended: boolean) {
  if (stage.phase !== 'ready') return '';
  if (window.matchMedia('(pointer: coarse)').matches) {
    if (ended) return '轻触画面再来一局';
    return stage.pointer ? '轻触游戏画面操作' : '这款游戏需要键盘';
  }
  if (stage.keyboard) return ended ? '按 Enter 或点击画面再来一局' : '点击画面后使用键盘';
  return ended ? '点击画面再来一局' : '';
}

export function StageLoading() {
  return <div className="stage-status stage-loading" role="status" aria-label="正在加载舞台">
    <Pilot /><strong>正在加载游戏…</strong>
  </div>;
}

export function Scene({ access, gameId, fullscreenBack, tuning, renew }: { access: Access; gameId: string; fullscreenBack?: ReactNode; tuning?:DialValues;renew?:()=>void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const autoStart = useRef(false);
  const stageBlock = useRef<HTMLDivElement>(null);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [fullscreenError, setFullscreenError] = useState('');
  const fullscreen = nativeFullscreen || expanded;
  const fullscreenLabel = fullscreen ? '退出全屏' : '全屏';
  const diagnosticsId = useId();
  const [restart, setRestart] = useState(0);
  const [stage, setStage] = useState<Stage>({ phase: 'manifest' });
  const [score, setScore] = useState<number>();
  const [result, setResult] = useState<'win' | 'lose'>();
  const hint = controlHint(stage, Boolean(result));
  const [firstFrame, setFirstFrame] = useState<number>();
  const [events, setEvents] = useState<Trace[]>([]);
  const session = 'playSessionId' in access ? access : null;
  const renewal=useRef(renew);
  renewal.current=renew;
  const pendingTune=useRef({revision:0,started:0,loadId:''});
  const lastTitle=useRef<string | undefined>(undefined);
  const [applied,setApplied]=useState('');
  const signature=tuning?JSON.stringify(tuning):'{}';
  useEffect(()=>{
    if(session||stage.phase!=='ready'||!stage.url)return;
    const target=frame.current?.contentWindow;
    const id=new URLSearchParams(new URL(stage.url).hash.slice(1)).get('loadId');
    if(!target||!id||signature==='{}'&&pendingTune.current.loadId!==id)return;
    const revision=pendingTune.current.revision+1;
    pendingTune.current={revision,started:performance.now(),loadId:id};
    setApplied('正在应用调整…');
    const timer=setTimeout(()=>{
      const values: DialValues = JSON.parse(signature);
      const start = values.title === lastTitle.current;
      lastTitle.current = values.title;
      target.postMessage({type:'STUDIO_TUNE',gameId,versionId:access.versionId,loadId:id,revision,values,start},'*');
    },90);
    const slow=setTimeout(()=>setApplied(current=>current==='正在应用调整…'?'未收到预览，请重新开始':current),3500);
    return ()=>{clearTimeout(timer);clearTimeout(slow);};
  },[signature,stage.phase,stage.url,access.versionId,gameId,session]);
  const telemetry = useRef<{ sessionId: string; seq: number; pending: PlayEvent[]; busy: boolean }>({ sessionId: '', seq: 0, pending: [], busy: false });
  if (session && telemetry.current.sessionId !== session.playSessionId) {
    telemetry.current = { sessionId: session.playSessionId, seq: 0, pending: [], busy: false };
  }

  useEffect(() => {
    const onChange = () => setNativeFullscreen(document.fullscreenElement === stageBlock.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.getElementById(diagnosticsId)?.matches(':popover-open')) setExpanded(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [expanded, diagnosticsId]);

  async function toggleFullscreen() {
    const element = stageBlock.current;
    if (!element) return;
    setFullscreenError('');
    if (expanded) {
      setExpanded(false);
      return;
    }
    if (document.fullscreenElement === element) {
      try { await document.exitFullscreen(); }
      catch { setFullscreenError('请使用浏览器的全屏退出操作。'); }
      return;
    }
    if (document.fullscreenEnabled && element.requestFullscreen) {
      try {
        await element.requestFullscreen();
        return;
      } catch { /* Fall back to filling the browser viewport. */ }
    }
    if (stageBlock.current === element) setExpanded(true);
  }

  useEffect(() => {
    let disposed = false;
    let ready = false;
    let scoreTime = -Infinity;
    let failed = false;
    let completed = false;
    let restarting = false;
    const started = performance.now();
    const loadId = crypto.randomUUID();
    const controller = new AbortController();
    const finish = telemetry.current;
    const elapsed = () => Math.round(performance.now() - started);
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function flush(keepalive = false) {
      if (!session || (finish.busy && !keepalive) || !finish.pending.length) return;
      finish.busy = true;
      const batch = finish.pending.slice(0, 20);
      try {
        const response = await fetch(`/api/play-sessions/${session.playSessionId}/events`, { method: 'POST', keepalive,
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.clientToken}` }, body: JSON.stringify(batch),
          signal: AbortSignal.timeout(6000),
        });
        if (response.ok) {
          const ids = new Set(batch.map(item => item.seq));
          finish.pending = finish.pending.filter(item => !ids.has(item.seq));
        }
      } catch { /* The next flush retries the same sequence numbers. */ }
      finally { finish.busy = false; }
    }

    const track: Telemetry = (type, time, payload = {}) => {
      const details = Object.values(payload).filter(value => ['string', 'number'].includes(typeof value)).join(' · ');
      if (!disposed) setEvents(previous => [...previous.slice(-29), { type, elapsed: time, details }]);
      if (session && (finish.pending.length < 160 || type !== 'score')) {
        finish.pending.push({ seq: ++finish.seq, eventType: type, elapsedMs: time, payload });
        void flush(type === 'exit');
      }
    };

    function failure(code: string, message: string, runtime = false) {
      if (disposed || failed) return;
      failed = true;
      clearTimeout(timer);
      track(runtime ? 'runtime_error' : 'load_failed', elapsed(), { code });
      setStage(previous => ({ ...previous, url: undefined, phase: 'failed', error: message }));
    }

    const onMessage = (event: MessageEvent) => {
      if (disposed || failed || !frame.current || event.source !== frame.current.contentWindow || event.origin !== 'null') return;
      const parsed = runtimeMessageSchema.safeParse(event.data);
      if (!parsed.success) return;
      const message = parsed.data;
      if (message.loadId !== loadId || message.gameId !== gameId || message.versionId !== access.versionId) return;
      if (message.type==='TUNED' && !session && ready && pendingTune.current.loadId===loadId && pendingTune.current.revision===message.payload.revision){
        scoreTime=-Infinity;
        completed=false;
        setResult(undefined);setScore(undefined);
        setApplied('已应用 · '+Math.round(performance.now()-pendingTune.current.started)+' ms');
      }
      if (message.type === 'READY' && !ready) {
        ready = true;
        clearTimeout(timer);
        const duration = elapsed();
        setFirstFrame(duration);
        setStage(previous => ({ ...previous, phase: 'ready' }));
        track('ready', duration);
      }
      if (message.type === 'SCORE' && ready && performance.now() - scoreTime > 125) {
        scoreTime = performance.now();
        setScore(message.payload.score);
        track('score', elapsed(), message.payload);
      }
      if (message.type === 'GAME_OVER') {
        completed = true;
        setResult(message.payload.outcome);
        if (message.payload.score !== undefined) setScore(message.payload.score);
        track('game_over', elapsed(), message.payload);
      }
      if (message.type === 'RESTART' && ready && completed && !restarting) {
        restarting = true;
        autoStart.current = true;
        setRestart(value => value + 1);
      }
      if (message.type === 'ERROR') failure(message.payload.code, message.payload.message, ready);
    };

    async function load() {
      if(restart>0&&!session&&'expiresAt' in access&&Date.parse(access.expiresAt)<=Date.now()+1500&&renewal.current){
        renewal.current();
        return;
      }
      setStage({ phase: 'manifest' });
      setApplied('');
      setScore(undefined);
      setResult(undefined);
      setFirstFrame(undefined);
      setEvents([]);
      track('load_started', 0);
      let step = 'manifest';
      try {
        const address = new URL(access.manifestUrl);
        const entry = new URL(access.runtimeUrl);
        if (!['http:', 'https:'].includes(address.protocol) || entry.href !== new URL('index.html', address).href) throw new Error('游戏入口与清单地址不一致');
        const options = { credentials: 'omit' as const, mode: 'cors' as const, redirect: 'error' as const,
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]),
        };
        const response = await fetch(address, options);
        if (!response.ok) throw new Error(`版本清单加载失败（${response.status}）`);
        const contents = await response.arrayBuffer();
        if (contents.byteLength > limits.manifestBytes) throw new Error('版本清单过大');
        const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', contents));
        if ([...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('') !== access.manifestSha256) throw new Error('版本清单摘要校验失败');
        const manifest = manifestSchema.parse(JSON.parse(new TextDecoder().decode(contents)));
        if (manifest.gameId !== gameId || manifest.versionId !== access.versionId) throw new Error('版本清单与所选游戏不匹配');
        if (disposed) return;
        const aspect = `${manifest.viewport.width} / ${manifest.viewport.height}`;
        step = 'resources';
        setStage({ phase: 'files', aspect });
        const resources = ['game.js', ...manifest.assets.map(asset => asset.path)];
        await Promise.all(resources.map(async path => {
          const resource = await fetch(new URL(path, address), options);
          if (!resource.ok) throw new Error(`游戏文件加载失败（${path}）`);
          await resource.arrayBuffer();
        }));
        if (disposed) return;
        entry.hash = new URLSearchParams({ loadId, host: location.origin, ...(autoStart.current ? { autostart: '1' } : {}) }).toString();
        autoStart.current = false;
        setStage({ phase: 'initializing', aspect, url: entry.href,
          keyboard: manifest.controls.some(control => control.kind === 'keyboard'),
          pointer: manifest.controls.some(control => control.kind === 'pointer') });
        timer = setTimeout(() => failure('ready_timeout', '游戏初始化超时，请重试'), 8000);
      } catch (error) {
        if (!disposed) failure(`${step}_failed`, error instanceof Error ? error.message : '无法加载游戏');
      }
    }

    let exited = false;
    const onExit = () => {
      if (exited) return;
      exited = true;
      track('exit', elapsed());
    };
    window.addEventListener('message', onMessage);
    window.addEventListener('pagehide', onExit);
    const flushTimer = setInterval(() => { void flush(); }, 1000);
    void load();
    return () => {
      disposed = true;
      controller.abort();
      clearInterval(flushTimer);
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      window.removeEventListener('pagehide', onExit);
      onExit();
    };
  }, [access, gameId, restart, session]);

  return <div ref={stageBlock} className="stage-block" data-expanded={expanded ? '' : undefined}
    style={{ '--stage-aspect': stage.aspect ?? '8 / 5' } as CSSProperties}>
    <div className="stage-window">
      <div className="stage">
        {stage.url && <iframe key={stage.url} ref={frame} sandbox="allow-scripts" referrerPolicy="no-referrer"
          data-ready={stage.phase === 'ready' || undefined} title="游戏舞台" src={stage.url} />}
        {stage.phase === 'failed' ? <div className="stage-status" role="alert">
          <strong>{stateLabel[stage.phase]}</strong>{stage.error && <span>{stage.error}</span>}
          <button type="button" className="button primary" onClick={() => setRestart(value => value + 1)}>重试</button>
        </div> : stage.phase !== 'ready' && <StageLoading />}
      </div>
    </div>
    <div className="stage-toolbar">
      {fullscreen && fullscreenBack}
      <div className="stage-readout"><span className="stage-score" data-state={result ?? stage.phase} aria-live="polite">{result ? result === 'win' ? '挑战成功' : '挑战结束' : stateLabel[stage.phase]}{score !== undefined && ` · 分数 ${score}`}</span>
        {applied ? <span className="preview-timing" role="status">{applied}</span> : hint && <span className="stage-keyboard-hint">{hint}</span>}
        {fullscreenError && <span className="stage-keyboard-hint" role="status">{fullscreenError}</span>}</div>
      <div className="stage-actions">
        <button type="button" className="button subtle restart" aria-label="重新开始" title="重新开始" onClick={() => setRestart(value => value + 1)}><Icon name="restore" size={17} /><span>重新开始</span></button>
        <button type="button" className="button stage-info" aria-label={fullscreenLabel} title={fullscreenLabel}
          disabled={!fullscreen && stage.phase !== 'ready'} onClick={() => void toggleFullscreen()}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={fullscreen ? 'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5' : 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5'} />
          </svg>
        </button>
        <button className="button stage-info" popoverTarget={diagnosticsId} aria-label="运行诊断" title="运行诊断">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>
          </svg>
        </button>
      </div>
    </div>
    <aside id={diagnosticsId} className="diagnostics" popover="auto" aria-label="运行诊断">
      <h3>运行诊断</h3>
      <dl><dt>版本</dt><dd><code>{access.versionId}</code></dd><dt>首帧</dt><dd>{firstFrame === undefined ? '等待首帧' : `${firstFrame} ms`}</dd>
        {session && <><dt>远端清单</dt><dd><a href={session.manifestUrl} target="_blank" rel="noreferrer">查看 manifest.json</a></dd></>}
      </dl>
      <ol>{events.map((event, index) => <li key={index}><code>{event.elapsed} ms</code> {eventLabel[event.type]}{event.details && ` · ${event.details}`}</li>)}</ol>
    </aside>
  </div>;
}
