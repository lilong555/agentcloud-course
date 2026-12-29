import { useEffect, useMemo, useRef, useState } from 'react';
import type { JobStatus, SSEEvent } from '@arcadeforge/contracts';
import { api, problem } from './api.js';
import { CrewFilm } from './crew-film.js';
import { agentActivity, crewTimeline, verificationDetails } from './crew-state.js';
import type { CrewFrame } from './crew-state.js';
import { crewText, roleOf } from './crew-map.js';
import { Icon } from './icons.js';
import { crewPortrait } from './roles.js';

const isCheck = (event: SSEEvent) => event.kind === 'verification_passed' || event.kind === 'verification_failed';

function EvidenceImage({ src, alt, lazy }: { src: string; alt: string; lazy?: boolean }) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  return <span className="evidence-image" data-state={state}>
    <img width="960" height="600" src={src} alt={alt} loading={lazy ? 'lazy' : 'eager'}
      onLoad={() => setState('ready')} onError={() => setState('failed')} />
    {state !== 'ready' && <span>{state === 'loading' ? '正在加载截图…' : '截图暂时无法加载'}</span>}
  </span>;
}

function VerificationRounds({ checks, jobId }: { checks: SSEEvent[]; jobId: string }) {
  const [showStart, setShowStart] = useState(false);
  const rounds = checks.map(event => ({ event, ...verificationDetails(event) }));
  const canSwitch = rounds.some(({ images }) => images.some(image => image.id.endsWith('-first.png'))
    && images.some(image => image.id.endsWith('-after.png')));
  return <section className="verification" aria-label="各轮检查">
    {canSwitch && <div className="verification-frames" role="group" aria-label="截图时机">
      <button type="button" aria-pressed={!showStart} onClick={() => setShowStart(false)}>操作之后</button>
      <button type="button" aria-pressed={showStart} onClick={() => setShowStart(true)}>进入游戏时</button>
    </div>}
    <div className="verification-rounds">
      {rounds.map(({ event, steps, messages, images, attempt }, index) => {
        const number = attempt ?? index;
        const title = number ? `第 ${number} 次复验` : '首次检查';
        const passed = event.kind === 'verification_passed';
        const requested = images.find(item => item.id.endsWith(showStart ? '-first.png' : '-after.png'));
        const image = requested ?? images[0];
        const highlights = steps.filter(step => step.name.startsWith('step_')).slice(-2);
        const replay = steps.filter(step => step.name.startsWith('restart_step_')).at(-1);
        if (replay) highlights.push(replay);
        const failed = steps.find(step => !step.passed);
        const issue = !passed && (!failed || !highlights.includes(failed)) ? failed?.summary ?? messages[0] ?? event.summary : '';
        return <article key={event.seq} className="verification-round" aria-label={title} data-passed={passed}>
          <header><h4>{title}</h4><strong>{passed ? (steps.length ? `${steps.length} 项通过` : '通过') : '未通过'}</strong></header>
          {image && <a href={`/api/jobs/${jobId}/evidence/${image.id}`} target="_blank" rel="noreferrer"
            aria-label={`${title} · ${image.label}，打开原图`}>
            <EvidenceImage key={image.id} src={`/api/jobs/${jobId}/evidence/${image.id}`} alt={`${title} · ${image.label}`} />
          </a>}
          <div className="verification-outcome">
            {image && !requested && canSwitch && <p>本轮仅有「{image.label}」截图</p>}
            {highlights.map(step => <p key={step.name} data-passed={step.passed}>{crewText(step.summary)}</p>)}
            {issue && <p data-passed="false">{crewText(issue)}</p>}
          </div>
          <details>
            <summary>完整记录 · #{event.seq}</summary>
            {steps.map(step => <p key={step.name}>{step.passed ? '✓' : '×'} {crewText(step.summary)}</p>)}
            {messages.map((message, i) => <p key={i} data-passed="false">{crewText(message)}</p>)}
          </details>
        </article>;
      })}
    </div>
  </section>;
}

function CrewRecords({ frame, events, jobId }: { frame: CrewFrame; events: SSEEvent[]; jobId: string }) {
  const { crew, current, handoffs } = frame;
  const [focus, setFocus] = useState<string>();
  const selected = roleOf(focus);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!selected || !heading.current) return;
    heading.current.closest('dialog')?.scrollTo(0, 0);
    heading.current.focus({ preventScroll: true });
  }, [selected]);
  const checks = events.filter(isCheck);
  const inspecting = selected === 'verifier' && checks.length > 0;
  const history = selected && crew[selected] ? events.flatMap(event => {
    if (inspecting && isCheck(event)) return [];
    const activity = agentActivity(event, selected, crew);
    return activity ? [{ ...activity, seq: event.seq }] : [];
  }) : [];
  const latest = [...handoffs].reverse();
  const frames = latest.find(item => item.evidence?.length)?.evidence ?? [];
  const repairs = events.filter(item => item.kind === 'repair_started').length;
  const lastCheck = checks.at(-1);
  const passed = lastCheck?.kind === 'verification_passed';
  const count = Array.isArray(lastCheck?.payload?.checks) ? lastCheck.payload.checks.length : 0;
  return <section className="crew-records" aria-label="分工记录" data-member={selected}>
    <div className="crew-roster">
      <h3>本轮成员</h3>
      {Object.entries(crew).filter(([id]) => id !== 'creator').map(([id, person]) =>
        <button key={id} type="button" data-role={person.capability ?? id} aria-pressed={id === selected} onClick={() => setFocus(id === selected ? undefined : id)}>
          <span className="crew-portrait" aria-hidden="true"
            style={{ backgroundImage: `url("${crewPortrait(id, person.capability, person.name)}")` }} />
          <strong>{person.name}</strong><span data-working={id === current.working}>{current.states[id] ?? '已接单'}</span>
        </button>)}
      {!inspecting && frames.length > 0 && <div className="crew-images">{frames.map(item => <figure key={item.id}>
        <EvidenceImage src={`/api/jobs/${jobId}/evidence/${item.id}`} alt={item.label} lazy /><figcaption>{item.label}</figcaption>
      </figure>)}</div>}
    </div>
    <div key={selected ?? 'all'} className="crew-trail">
      <div className="crew-summary"><h3 ref={heading} tabIndex={-1}>{selected ? crew[selected]?.name : '成果交接'}</h3>
        {selected && <button className="button text-button" onClick={() => setFocus(undefined)}>查看全部</button>}
      </div>
      {!selected && lastCheck && crew.verifier && <button type="button" className="check-summary" data-passed={passed}
        onClick={() => setFocus('verifier')}>
        <strong>{passed ? `试玩通过${count ? ` · ${count} 项检查` : ''}` : '检查发现问题'}</strong>
        <span>{repairs > 0 ? `已发起 ${repairs} 轮修复 · ` : ''}查看检查记录 <Icon name="next" size={16} /></span>
      </button>}
      {inspecting ? <VerificationRounds checks={checks} jobId={jobId} /> : selected && <p>{crew[selected]?.work}</p>}
      <ol>{selected ? history.reverse().map(item => <li key={item.seq}>
        <strong>{item.title}</strong>{item.detail && <p>{crewText(item.detail)}</p>}
      </li>) : latest.map(item => <li key={item.seq}>
        <span>{crew[item.from].name} → {crew[item.to].name}</span>
        <strong>{item.artifact}</strong><p>{item.detail}</p>
      </li>)}</ol>
      {!selected && !latest.length && <p>正在等待主创接收任务…</p>}
    </div>
  </section>;
}

export function CrewDialog({ jobId, status, close }: { jobId: string; status: JobStatus; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [film, setFilm] = useState(false);
  const [events, setEvents] = useState<SSEEvent[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const openedAt = useRef(Date.now());
  const running = status === 'pending' || status === 'running';

  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    let stream: EventSource | undefined;
    const controller = new AbortController();
    let cursor = 0;
    const add = (batch: SSEEvent[]) => {
      if (controller.signal.aborted) return;
      const incoming = batch.filter(item => item.jobId === jobId && Number.isSafeInteger(item.seq) && item.seq > cursor);
      if (!incoming.length) return;
      cursor = incoming[incoming.length - 1].seq;
      setEvents(previous => [...previous.filter(item => item.seq < incoming[0].seq), ...incoming]);
    };
    async function load() {
      setError('');
      setLoading(true);
      while (!controller.signal.aborted) {
        const result = await api<{ events: SSEEvent[] }>(`/jobs/${jobId}/events?afterSeq=${cursor}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        const previous = cursor;
        add(result.events);
        if (result.events.length < 100 || previous === cursor) break;
      }
      setLoading(false);
      if (!running || controller.signal.aborted) return;
      stream = new EventSource(`/api/jobs/${jobId}/stream?afterSeq=${cursor}`);
      stream.addEventListener('agent_event', event => {
        try {
          const item = JSON.parse(event.data) as SSEEvent;
          add([item]);
          if (item.jobId === jobId && ['job_succeeded', 'job_failed', 'job_canceled'].includes(item.kind)) stream?.close();
        } catch { /* Ignore malformed messages. */ }
      });
      stream.onopen = () => { if (!controller.signal.aborted) setError(''); };
      stream.onerror = () => { if (!controller.signal.aborted) setError('正在重新连接协作记录…'); };
    }
    void load().catch(failure => {
      if (controller.signal.aborted) return;
      setError(problem(failure));
      setLoading(false);
    });
    return () => { controller.abort(); stream?.close(); };
  }, [jobId, running, retry]);

  const timeline = useMemo(() => crewTimeline(events, status, openedAt.current), [events, status]);
  const frame = timeline.frames.at(-1)!;
  const current = frame.current;

  return <dialog ref={dialog} className="crew-dialog" aria-labelledby="crew-heading" onClose={close}>
    <header className="crew-header">
      <div><h2 id="crew-heading">创作现场</h2><p>{current.action ?? current.headline}</p></div>
      <button type="button" className="button subtle crew-switch" disabled={!film && running && !frame.handoffs.length}
        onClick={() => setFilm(!film)}>{film ? '分工记录' : '协作影片'}</button>
      <button type="button" className="button subtle" onClick={() => dialog.current?.close()}>关闭</button>
    </header>
    {loading && !events.length ? <p className="crew-empty crew-loading">正在读取协作记录…</p>
      : !film ? <CrewRecords frame={frame} events={events} jobId={jobId} />
      : <CrewFilm key={jobId} jobId={jobId} events={events} timeline={timeline} connection={error} />}
    {error && (!events.length || !film) && <p className="crew-empty crew-loading">{error}
      <button type="button" className="button text-button" onClick={() => setRetry(value => value + 1)}>重试</button></p>}
    <span className="sr-only" role="status">{current.headline}</span>
  </dialog>;
}
