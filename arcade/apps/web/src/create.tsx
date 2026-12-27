import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { ChatAttachment, ChatMessage, CreateJobRequest, CreateJobResponse, GameSpec, HistoryStart, JobStage, PreviewAccess, SSEEvent } from '@arcadeforge/contracts';
import { limits } from '@arcadeforge/contracts';
import { api, ApiError, post, problem } from './api.js';
import type { Game } from './api.js';
import { Scene } from './scene.js';
import { CrewDialog } from './crew.js';
import { createJobPath, draftKey, lastProjectTask, readCreateEntry, readSession, rememberCreateEntry, writeSession } from './create-session.js';
import { CreationSteps } from './ui.js';
import { Icon, Pilot } from './icons.js';
import { Publication } from './publication.js';
import type { PublicationTarget } from './publication.js';
import { ideas } from './ideas.js';
import { RuleList,TunePanel,useTuning } from './workshop.js';
import type { Workshop,DialValues,RequirementCheck } from '@arcadeforge/contracts';

type Attachment = ChatAttachment;
interface DraftContent { message: string; attachments: Attachment[]; usage: string }
interface ComposerDraft extends DraftContent {
  history?: HistoryStart & { baseVersionId: string | null; baseVersionNo: number | null; sourceVersionNo: number | null; excerpt: string };
  beforeHistory?: DraftContent & { versionId: string };
}
const emptyDraft: ComposerDraft = { message: '', attachments: [], usage: '参考素材' };
interface Version { id: string; versionNo: number; status: 'ready' | 'building' | 'failed'; baseVersionId: string | null; gameSpec: GameSpec | null; provenanceKind: string; workshop?:Workshop|null;requirements?:RequirementCheck[]|null }
interface Job extends CreateJobResponse { stage: JobStage | null; cancelRequested: boolean; errorCode?: string | null; errorSummary?:string|null;versionNo?: number;
  baseVersionId?: string | null; baseVersionNo?: number | null; historyFrom?: HistoryStart | null; gameTitle?: string; requestExcerpt?: string; createdAt?: string }
const jobText = { pending: '等待创作', running: '创作中', succeeded: '草稿可试玩', failed: '生成失败', canceled: '已停止' };
const milestones = ['正在构思玩法', '正在制作游戏', '正在准备试玩'];
const stageHint:Record<JobStage,string>={
  ingesting:'读取本次要求和素材',planning:'确定角色、胜负规则和操作方式',building:'制作场景与游戏逻辑',
  static_check:'核对游戏文件与素材',browser_check:'在独立浏览器中操作并重新开局',visual_review:'对照开场与操作后的画面',
  repairing:'根据试玩反馈调整游戏',uploading:'保存可玩的游戏文件',finalizing:'确认版本与封面',
};
const recovery:Record<string,string>={
  job_expired:'这次创作超时了。可以保留一条核心玩法，完成后再加细节。',
  repairs_exhausted:'连续试玩未通过。建议写明玩家的第一步、如何得分和获胜条件。',
  role_budget:'请把玩法拆成两步，先确定规则，再补充画面细节。',
  verifier_unavailable:'试玩服务暂时繁忙，稍后重试会重新检查。',
  model_network_error:'模型连接中断，稍后可从原要求重试。',
  route_timeout:'按当前参数试走超时。请增加时间或减少收集目标。',
  remix_unavailable:'这个版本已关闭改编。请从原作页查看最新授权。',
};
const stageMilestone: Record<JobStage, number> = { ingesting: 0, planning: 0, building: 1, static_check: 2,
  browser_check: 2, visual_review: 2, repairing: 2, uploading: 2, finalizing: 2 };
const completed: Partial<Record<SSEEvent['kind'], Job['status']>> = {
  job_succeeded: 'succeeded', job_failed: 'failed', job_canceled: 'canceled',
};
const active = (job?: Pick<Job, 'status'>) => job?.status === 'pending' || job?.status === 'running';

async function readPages<T>(path: string, field: 'jobs' | 'messages' | 'versions', current: () => boolean) {
  const items: T[] = [];
  let offset = 0;
  do {
    const page = await api<Partial<Record<typeof field, T[]>> & { nextOffset?: number | null }>(`${path}${offset ? `${path.includes('?') ? '&' : '?'}offset=${offset}` : ''}`);
    if (!current()) return [];
    items.push(...(page[field] ?? []));
    if (page.nextOffset == null || page.nextOffset <= offset) break;
    offset = page.nextOffset;
  } while (current());
  return items;
}

async function upload(file: File, usage: string) {
  const form = new FormData();
  form.set('usage', usage);
  form.set('file', file);
  return api<Attachment>('/assets', { method: 'POST', body: form });
}

const historyTime = new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

function jobTitle(job: Job) {
  if (job.gameTitle && job.gameTitle !== '未发布的游戏') return job.gameTitle;
  const request = job.requestExcerpt?.trim();
  return request?.match(/《([^》\n]+)》/)?.[1] || request?.slice(0, 18) || '未命名游戏';
}

function creatorReply(text: string) {
  const summary = text.split(/\n修复 \d+[：:]/, 1)[0];
  return summary.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g).map((part, index) => {
    if (index % 2 === 0) return part;
    if (part.startsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>;
    return <strong key={index}>{part.slice(2, -2)}</strong>;
  });
}

const WorkspacePicker = memo(function WorkspacePicker({ jobs, gameId, userId }: { jobs: Job[]; gameId?: string; userId: string }) {
  const navigate = useNavigate();
  // Prefer the running job. Otherwise resume the last visited branch in the
  // current tab, provided it still belongs to this account and project.
  const projects = new Map<string, Job>();
  const remembered = new Map<string, string | undefined>();
  for (const job of jobs) {
    const current = projects.get(job.gameId);
    if (!current) remembered.set(job.gameId, lastProjectTask(userId, job.gameId));
    if (!current || (!active(current) && (active(job) || remembered.get(job.gameId) === job.jobId))) {
      projects.set(job.gameId, job);
    }
  }
  if (!projects.size) return null;
  return <label className="workspace-picker"><span>我的工位</span>
    <select name="workspace" value={gameId ?? ''} onChange={event => {
      const target = projects.get(event.target.value);
      if (target) navigate(createJobPath(target.gameId, target.jobId));
    }}>
      {!gameId && <option value="" disabled>选择游戏</option>}
      {[...projects.values()].map(job => <option key={job.gameId} value={job.gameId}>
        {jobTitle(job)} · {jobText[job.status]}
      </option>)}
    </select>
  </label>;
});

function CreateHistory({ jobs, selectedJobId, onSelect }: { jobs: Job[]; selectedJobId?: string; onSelect: () => void }) {
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const dismiss = (event: PointerEvent | FocusEvent) => {
      if (details.current?.open && !details.current.contains(event.target as Node)) details.current.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !details.current?.open) return;
      details.current.open = false;
      details.current.querySelector('summary')?.focus();
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, []);
  if (!jobs.length) return null;
  return <details className="history" ref={details}>
    <summary className="button subtle">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 12a9 9 0 1 1 2.6 6.4M3 12V6m0 6h6m3-4v5l3 2"/>
      </svg>
      任务历史
    </summary>
    <ul>{jobs.map(job => <li key={job.jobId}>
      <Link to={createJobPath(job.gameId, job.jobId)} aria-current={job.jobId === selectedJobId ? 'page' : undefined}
        onClick={() => { onSelect(); if (details.current) details.current.open = false; }}>
        <span className="history-identity">
          {job.versionNo !== undefined && <strong>v{job.versionNo}</strong>}
          <span className="history-title">{jobTitle(job)}</span>
          <span className="history-state" data-state={job.status}>{job.cancelRequested && active(job) ? '正在停止' : jobText[job.status]}</span>
        </span>
        {job.requestExcerpt && <span className="history-request">{job.requestExcerpt}</span>}
        {job.historyFrom && <span className="history-branch">{job.historyFrom.mode === 'edit' ? '改写分支' : '继续分支'} · {job.baseVersionNo ? `基于 v${job.baseVersionNo}` : '从最初开始'}</span>}
        {job.createdAt && <time dateTime={job.createdAt}>{historyTime.format(new Date(job.createdAt))}</time>}
      </Link>
    </li>)}</ul>
  </details>;
}

function JobProgress({ job, reconnecting, submitting, stop, retry }: {
  job: Job; reconnecting: boolean; submitting: boolean; stop: () => void; retry: () => void;
}) {
  const running = active(job);
  const title = running && job.cancelRequested ? '正在停止'
    : job.status === 'running' ? milestones[job.stage ? stageMilestone[job.stage] : 0] : jobText[job.status];
  const detail = job.status === 'failed' ? recovery[job.errorCode??'']||job.errorSummary||'这次未能生成可试玩的草稿。' : '';
  return <div className="job-progress" data-state={job.status}>
    <div className="job-progress-status" role="status" aria-atomic="true">
      {running && <span className="job-progress-dot" aria-hidden="true" />}
      <span className="job-progress-text" key={title}>{title}</span>
      {running && reconnecting && <span className="job-progress-detail">正在重连…</span>}
      {detail && <span className="job-progress-detail">{detail}</span>}
    </div>
    {running && <button className="button text-button" disabled={job.cancelRequested} onClick={stop}>停止</button>}
    {(job.status === 'failed' || job.status === 'canceled') && <button className="button text-button" disabled={submitting} onClick={retry}>重试</button>}
  </div>;
}

export function CreateWorkspace({ userId, canCreate }: { userId: string; canCreate: boolean }) {
  const { gameId } = useParams();
  const [query] = useSearchParams();
  const requestedJob = query.get('job');
  const newGame = !gameId && query.get('new') === '1';
  const entering = !gameId && !newGame;
  const selectedIdea = newGame ? ideas.find(idea => idea.id === query.get('idea')) : undefined;
  const [offer, setOffer] = useState<typeof selectedIdea>();
  const composerKey = draftKey(userId, gameId);
  const versionKey = `${composerKey}:version:${requestedJob ?? ''}`;
  const [composer, setComposer] = useState(() => readSession<ComposerDraft>(composerKey) ?? emptyDraft);
  const { message, attachments, usage } = composer;
  const composerRef = useRef(composer);
  const navigate = useNavigate();
  const [game, setGame] = useState<Game>();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [selected, setSelected] = useState('');
  const [job, setJob] = useState<Job>();
  const [crewOpen, setCrewOpen] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [preview, setPreview] = useState<{ versionId: string; access: PreviewAccess }>();
  const [previewError, setPreviewError] = useState('');
  const [previewReload, setPreviewReload] = useState(0);
  const [modelEnabled, setModelEnabled] = useState<boolean>();
  const createEnabled = canCreate && modelEnabled;
  const [uploading, setUploading] = useState(false);
  const uploadBusy = useRef(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const [attachmentError, setAttachmentError] = useState('');
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [publication, setPublication] = useState<PublicationTarget>();
  const [published, setPublished] = useState('');
  const lastRequest = useRef<{ text: string; id: string } | undefined>(undefined);
  const loadGeneration = useRef(0);
  const mounted = useRef(false);
  const stagePanel = useRef<HTMLElement>(null);
  const composeInput = useRef<HTMLTextAreaElement>(null);
  const chatLog = useRef<HTMLDivElement>(null);
  const followChat = useRef(true);
  const ready = versions.find(item => item.id === selected && item.status === 'ready');
  const tuning=useTuning(composerKey,composer.history?undefined:ready);
  const tuneButton=useRef<HTMLButtonElement>(null);
  const publicVersion = versions.find(item => item.id === game?.publishedVersionId);
  const [scrolledUp, setScrolledUp] = useState(false);

  const refresh = useCallback(async (preferredVersion?: string) => {
    const generation = ++loadGeneration.current;
    try {
      if (entering) {
        const saved = readCreateEntry(userId);
        if (saved) {
          navigate(saved, { replace: true });
          return;
        }
      }
      const latest = await readPages<Job>('/jobs', 'jobs', () => generation === loadGeneration.current);
      if (generation !== loadGeneration.current) return;
      if (entering) {
        const newest = latest.find(item => active(item)) ?? latest[0];
        navigate(newest ? createJobPath(newest.gameId, newest.jobId) : '/create?new=1', { replace: true });
        return;
      }
      setJobs(latest);
      const projectJobs = latest.filter(item => item.gameId === gameId);
      let currentJob = projectJobs.find(item => item.jobId === requestedJob);
      if (gameId && requestedJob && !currentJob) {
        const requested = await api<Job>(`/jobs/${requestedJob}`).catch(error => {
          if (error instanceof ApiError && (error.status === 400 || error.status === 404)) return undefined;
          throw error;
        });
        if (generation !== loadGeneration.current) return;
        if (requested?.gameId === gameId) currentJob = requested;
      }
      currentJob ??= projectJobs[0];
      setJob(currentJob);
      if (!gameId) return;
      const current = () => generation === loadGeneration.current;
      const [info, chat, history] = await Promise.all([api<Game>(`/games/${gameId}`),
        readPages<ChatMessage>(`/games/${gameId}/chat${currentJob ? `?jobId=${currentJob.jobId}` : ''}`, 'messages', current),
        readPages<Version>(`/games/${gameId}/versions`, 'versions', current)]);
      if (generation !== loadGeneration.current) return;
      setGame(info);
      setMessages(chat);
      setVersions(history);
      for(const item of history){
        if(!item.baseVersionId||item.status==='building')continue;
        const key=composerKey+':controls:'+item.baseVersionId;
        if(readSession<string>(key+':saving')!==item.id)continue;
        if(item.status==='ready')writeSession(key,null);
        writeSession(key+':saving',null);
      }
      rememberCreateEntry(userId, gameId, currentJob?.jobId);
      if (preferredVersion) writeSession(versionKey, preferredVersion);
      setSelected(value => composerRef.current.history ? composerRef.current.history.baseVersionId ?? ''
        : [preferredVersion, value, readSession<string>(versionKey), currentJob?.versionId, currentJob?.baseVersionId]
          .find(id => history.some(item => item.id === id && item.status === 'ready'))
          ?? (currentJob && currentJob.baseVersionId !== undefined ? '' : history.find(item => item.status === 'ready')?.id ?? ''));
    } catch (error) { if (generation === loadGeneration.current) setError(problem(error)); }
  }, [entering, gameId, navigate, requestedJob, userId, versionKey,composerKey]);

  useEffect(() => {
    setGame(undefined); setMessages([]); setVersions([]); setSelected(''); setJob(undefined); setCrewOpen(false); setPublished('');
    setPublication(undefined); setError('');
    if (newGame) rememberCreateEntry(userId);
    void refresh();
    return () => { loadGeneration.current++; };
  }, [refresh, newGame, userId]);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (!selectedIdea) return;
    // The link contains a preset name only. Never replace a draft left in this tab.
    const previous = composerRef.current;
    if (previous.message.trim() || previous.attachments.length) {
      if (previous.message !== selectedIdea.message) setOffer(selectedIdea);
    } else {
      updateComposer(value => ({ ...value, message: selectedIdea.message }));
    }
    navigate('/create?new=1', { replace: true });
  }, [selectedIdea, navigate]);

  useLayoutEffect(() => { followChat.current = true; setScrolledUp(false); }, [requestedJob]);
  useLayoutEffect(() => {
    if (followChat.current && chatLog.current) chatLog.current.scrollTop = chatLog.current.scrollHeight;
  }, [messages, job?.stage, job?.status]);
  useEffect(() => {
    let current = true;
    void api<{ createEnabled: boolean }>('/config').then(data => { if (current) setModelEnabled(data.createEnabled); }).catch(error => { if (current) setError(problem(error)); });
    return () => { current = false; };
  }, []);

  const currentJobId = job?.jobId;
  const running = active(job);
  const otherActiveJob = jobs.find(item => active(item) && item.jobId !== currentJobId);
  const busy = running || Boolean(otherActiveJob);
  useEffect(() => {
    if (!otherActiveJob) return;
    const timer = setInterval(() => void refresh(), 4000);
    return () => clearInterval(timer);
  }, [otherActiveJob?.jobId, refresh]);
  useEffect(() => {
    setReconnecting(false);
    if (!currentJobId || !running) return;
    const stream = new EventSource(`/api/jobs/${currentJobId}/stream`);
    let seen = 0;
    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    stream.addEventListener('agent_event', event => {
      if (disposed) return;
      const item = JSON.parse(event.data) as SSEEvent;
      if (item.jobId !== currentJobId || !Number.isSafeInteger(item.seq) || item.seq <= seen) return;
      seen = item.seq;
      const status = completed[item.kind];
      if (status) {
        stream.close();
        clearTimeout(reconnectTimer);
        setReconnecting(false);
        setJob(previous => previous?.jobId === currentJobId ? { ...previous, status,
          errorCode: typeof item.payload?.code === 'string' ? item.payload.code : null } : previous);
        void refresh(status === 'succeeded' && typeof item.payload?.versionId === 'string' ? item.payload.versionId : undefined);
        return;
      }
      const stage = item.stage;
      if (item.kind === 'stage_started' && stage) setJob(previous => {
        if (!previous || previous.jobId !== currentJobId || !active(previous)) return previous;
        if (previous.stage && stageMilestone[stage] < stageMilestone[previous.stage]) return previous;
        return { ...previous, stage, status: 'running' };
      });
    });
    stream.onopen = () => {
      clearTimeout(reconnectTimer);
      reconnectTimer = undefined;
      if (!disposed) setReconnecting(false);
    };
    stream.onerror = () => {
      if (disposed || reconnectTimer) return;
      reconnectTimer = setTimeout(() => setReconnecting(true), 4000);
    };
    return () => { disposed = true; clearTimeout(reconnectTimer); stream.close(); };
  }, [currentJobId, running, refresh]);

  async function stopJob(jobId: string) {
    try {
      const stopped = await post<CreateJobResponse & { cancelRequested: boolean }>(`/jobs/${jobId}/cancel`);
      setJob(previous => previous?.jobId === jobId && active(previous) ? { ...previous, ...stopped } : previous);
      if (!active(stopped)) void refresh();
    } catch (error) { setError(problem(error)); }
  }

  function selectVersion(versionId: string) {
    if (composerRef.current.history) return;
    writeSession(versionKey, versionId);
    setSelected(versionId);
    setPublication(undefined);
  }

  function showDraft(versionId: string) {
    selectVersion(versionId);
    stagePanel.current?.focus({ preventScroll: true });
    stagePanel.current?.scrollIntoView({ block: 'nearest' });
  }

  const readyId = ready?.id;
  useEffect(() => {
    let current = true;
    setPreview(undefined);
    setPreviewError('');
    if (gameId && readyId) void post<PreviewAccess>(`/games/${gameId}/versions/${readyId}/preview-token`).then(access => {
      if (current) setPreview({ versionId: readyId, access });
    }).catch(error => { if (current) setPreviewError(problem(error)); });
    return () => { current = false; };
  }, [gameId, readyId, previewReload]);

  function updateComposer(update: (previous: ComposerDraft) => ComposerDraft) {
    const next = update(readSession<ComposerDraft>(composerKey) ?? composerRef.current);
    composerRef.current = next;
    writeSession(composerKey, next);
    if (mounted.current) setComposer(next);
  }

  function startHistory(item: ChatMessage, mode: HistoryStart['mode']) {
    if (submitting || uploading) return;
    if (composerRef.current.history?.messageId === item.id && composerRef.current.history.mode === mode) {
      composeInput.current?.focus();
      return;
    }
    const baseVersionId = (mode === 'edit' ? item.baseVersionId : item.versionId) ?? null;
    const base = versions.find(version => version.id === baseVersionId && version.status === 'ready');
    if (baseVersionId && !base) return;
    updateComposer(previous => ({
      message: mode === 'edit' ? item.text : '', attachments: mode === 'edit' ? item.attachments : [], usage: previous.usage,
      history: { messageId: item.id, mode, baseVersionId, baseVersionNo: base?.versionNo ?? null, sourceVersionNo: item.versionNo, excerpt: item.text.slice(0, 120) },
      beforeHistory: previous.beforeHistory ?? { message: previous.message, attachments: previous.attachments, usage: previous.usage, versionId: selected },
    }));
    setSelected(baseVersionId ?? '');
    setPublication(undefined);
    setError('');
    composeInput.current?.focus();
  }

  function cancelHistory() {
    const previous = composerRef.current.beforeHistory;
    if (!composerRef.current.history) return;
    updateComposer(current => previous ? { message: previous.message, attachments: previous.attachments, usage: previous.usage }
      : { ...emptyDraft, usage: current.usage });
    const versionId = previous?.versionId ?? '';
    writeSession(versionKey, versionId);
    setSelected(versionId);
    setError('');
  }

  async function uploadSelected(files: FileList | File[]) {
    if (uploadBusy.current || submitting || busy || !createEnabled || !files.length) return;
    setAttachmentError('');
    setUploadStatus('');
    const selectedFiles = Array.from(files);
    let images = composerRef.current.attachments.filter(attachment => attachment.kind === 'image').length;
    let documents = composerRef.current.attachments.filter(attachment => attachment.kind === 'document').length;
    for (const file of selectedFiles) {
      const document = /\.(md|txt|json)$/i.test(file.name);
      if (!document && !/\.(png|jpe?g|webp)$/i.test(file.name)) {
        setAttachmentError(`「${file.name}」格式暂未支持。请选择 PNG、JPEG、WebP 图片或 MD、TXT、JSON 文档。`); return;
      }
      if (!file.size || file.size > (document ? limits.documentBytes : limits.imageBytes)) {
        setAttachmentError(`「${file.name}」${file.size ? `超过大小限制：${document ? '文档最大 256 KiB' : '图片最大 5 MiB'}` : '内容为空'}，请选择其他文件。`); return;
      }
      if (document) documents++; else images++;
    }
    if (images > limits.imageCount || documents > limits.documentCount) {
      setAttachmentError(`每次创作最多添加 ${limits.imageCount} 张图片和 ${limits.documentCount} 份文档，请减少文件后重试。`); return;
    }
    uploadBusy.current = true;
    setUploading(true);
    try {
      for (const [index, file] of selectedFiles.entries()) {
        if (mounted.current) setUploadStatus(`正在上传 ${index + 1}/${selectedFiles.length}：${file.name}`);
        const attachment = await upload(file, /\.(md|txt|json)$/i.test(file.name) ? '玩法规则' : usage);
        updateComposer(previous => ({ ...previous, attachments: [...previous.attachments, attachment] }));
      }
      if (mounted.current) setUploadStatus(`已添加 ${selectedFiles.length} 个附件`);
    } catch (error) { if (mounted.current) { setAttachmentError(problem(error)); setUploadStatus('可重新添加剩余文件，附件列表中的素材会继续保留。'); } }
    finally { uploadBusy.current = false; if (mounted.current) setUploading(false); }
  }

  async function send(retryOfJobId?: string,changes?:DialValues) {
    if (!createEnabled || submitting || uploading || busy) return;
    if(tuning.count&&!changes&&!retryOfJobId){tuning.show(true);return;}
    setError('');
    setSubmitting(true);
    const entryBeforeSubmit = gameId ? createJobPath(gameId, requestedJob || job?.jobId) : '/create?new=1';
    const draftBeforeSubmit = JSON.stringify(composerRef.current);
    const input: Omit<CreateJobRequest, 'clientRequestId'> = changes ? {gameId,baseVersionId:readyId,message:'',assets:[],studio:{mode:'tune',changes}}
      : retryOfJobId ? { gameId, message: '', assets: [], retryOfJobId }
      : { gameId, ...(composer.history ? { historyFrom: { messageId: composer.history.messageId, mode: composer.history.mode } } : { baseVersionId: readyId }),
        message: message.trim(), assets: attachments.map(({ assetId, usage }) => ({ assetId, usage })) };
    const text = JSON.stringify(input);
    if (lastRequest.current?.text !== text) lastRequest.current = { text, id: crypto.randomUUID() };
    try {
      const data = await post<CreateJobResponse>('/jobs', { ...input, clientRequestId: lastRequest.current.id });
      lastRequest.current = undefined;
      if(changes)writeSession(composerKey+':controls:'+readyId+':saving',data.versionId);
      if (!retryOfJobId&&!changes) updateComposer(previous => JSON.stringify(previous) === draftBeforeSubmit
        ? { ...emptyDraft, usage: previous.usage } : previous);
      const entry = readCreateEntry(userId);
      if (mounted.current || entry === entryBeforeSubmit) {
        rememberCreateEntry(userId, data.gameId, data.jobId);
      }
      if (mounted.current) {
        navigate(createJobPath(data.gameId, data.jobId));
      }
    } catch (error) { setError(problem(error)); }
    finally { setSubmitting(false); }
  }

  if (entering) return <main id="main-content" tabIndex={-1} className="shell create-page">
    {error ? <div className="notice" role="alert"><p>{error}</p><button className="button subtle" onClick={() => { setError(''); void refresh(); }}>重试</button></div>
      : <div className="notice" role="status">正在打开创作台…</div>}
  </main>;

  const opening = Boolean(gameId && !game && !error);
  const showTuning=tuning.open&&!running&&Boolean(ready && tuning.enabled);
  function toggleTuning(){
    tuning.show(!showTuning);
    if(showTuning)tuneButton.current?.focus({preventScroll:true});
    else if(window.matchMedia('(max-width: 850px)').matches)requestAnimationFrame(()=>stagePanel.current?.scrollIntoView({block:'start'}));
  }
  const jobMessage = job && messages.find(item => item.role === 'user' && item.jobId === job.jobId);
  const progress = job && (job.status !== 'succeeded' || !messages.some(item => item.role === 'assistant' && item.jobId === job.jobId))
    ? <JobProgress job={job} reconnecting={reconnecting} submitting={submitting || !createEnabled || Boolean(composer.history) || Boolean(otherActiveJob)}
      stop={() => void stopJob(job.jobId)} retry={() => void send(job.jobId)} /> : null;

  return <main id="main-content" tabIndex={-1} className="shell create-page">
    <header className="create-heading">
      <div className="project-title">
        <h1>{tuning.values?.title || ready?.gameSpec?.title || (game?.status === 'published' ? game.title : gameId ? '创作台' : '新建游戏')}</h1>
        {ready && <span className="project-badge" data-public={ready === publicVersion}>
          {ready === publicVersion ? '已发布' : '草稿'} v{ready.versionNo}
        </span>}
      </div>
      <CreationSteps compact current={publication || (ready && ready.id === game?.publishedVersionId) ? 2 : ready || running ? 1 : 0} />
      <div className="workspace-actions">
        <WorkspacePicker jobs={jobs} gameId={gameId} userId={userId} />
        {gameId && <Link className="button subtle" to="/create?new=1"><Icon name="plus" size={16} />新建游戏</Link>}
      </div>
    </header>
    <nav className="studio-jump" aria-label="创作区域"><a href="#studio-conversation">编写玩法</a><a href="#studio-stage">查看草稿{ready ? ` v${ready.versionNo}` : ''}</a></nav>
    {!canCreate ? <div className="notice" role="status">
      <p>当前是玩家账号。你可以在这里写下想法，发送创作和发布游戏需要创作者权限。</p>
      <Link className="button primary" to="/">去大厅试玩</Link>
    </div> : modelEnabled === false && <div className="notice">本环境的创作模型尚未配置。已发布游戏仍可试玩。</div>}
    {error && <div className="notice error-inline" role="alert">{error}</div>}
    {crewOpen && job && <CrewDialog key={job.jobId} jobId={job.jobId} status={job.status} close={() => setCrewOpen(false)} />}
    <div className="studio" data-tuning={showTuning||undefined}>
      <section id="studio-conversation" tabIndex={-1} className="conversation" aria-label="创作对话">
        <header className="studio-panel-header">
          <h2><Icon name="chat" />主创对话</h2>
          <div className="crew-tools">
            {job && <button type="button" className="button subtle crew-open" onClick={() => setCrewOpen(true)}><Icon name="crew" size={16} />创作现场</button>}
            <CreateHistory jobs={gameId ? jobs.filter(item => item.gameId === gameId) : jobs} selectedJobId={currentJobId} onSelect={cancelHistory} />
          </div>
        </header>
        <div className="chat-scroll">
        <div ref={chatLog} className="chat-log" aria-label="聊天记录" onScroll={event => {
          const element = event.currentTarget;
          followChat.current = element.scrollHeight - element.scrollTop - element.clientHeight < 72;
          setScrolledUp(!followChat.current);
        }}>
          {opening ? <div className="chat-empty">正在读取对话…</div> : messages.length === 0 && <div className="chat-empty"><strong>{gameId ? '主创对话' : '想做什么游戏？'}</strong>
            <p>{gameId ? '在下方发送玩法或修改要求。' : '选一个灵感作为起点，或直接写下玩法。'}</p>
            {!gameId && !offer && !message.trim() && <div className="idea-starters">{ideas.map(idea =>
              <button key={idea.title} type="button" className="button subtle" onClick={() => {
                updateComposer(previous => ({ ...previous, message: idea.message }));
                composeInput.current?.focus();
              }}>
                <strong>{idea.title}</strong><span>{idea.detail}</span><Icon name="expand" size={17} />
              </button>)}</div>}
            {!gameId && !offer && !message.trim() && <button type="button" className="arena-idea" onClick={()=>{
              updateComposer(previous=>({...previous,message:'做一款 3D 第一人称射击游戏《寒霜哨站》。雪谷里迎战两波无人机，每波四架。初始装甲 120 点，每秒八发，新手难度。'}));
              composeInput.current?.focus();
            }}><span>3D</span> 雪谷射击 <Icon name="expand" size={16}/></button>}
          </div>}
          {messages.map(item => <Fragment key={item.id}><article className={`chat-message ${item.role}`} data-history-selected={composer.history?.messageId === item.id || undefined}
            aria-label={`${item.role === 'user' ? '你的要求' : '主创回复'}${item.versionNo ? ` · v${item.versionNo}` : ''}`}>
            <div className="chat-message-heading"><strong>{item.role === 'user' ? '你' : '主创'}</strong>
              {item.versionNo && <span className="chat-version">v{item.versionNo}</span>}
              {item.historyFrom && <span className="chat-branch">{item.historyFrom.mode === 'edit' ? '改写的要求' : '从历史继续'}</span>}
            </div>
            <p>{item.role === 'assistant' ? creatorReply(item.text) : item.text}</p>
            {item.role==='assistant'&&ready&&item.versionId===ready.id&&<RuleList version={ready} previous={versions.find(v=>v.id===ready.baseVersionId)}/>}
            {item.attachments.length > 0 && <ul>{item.attachments.map(attachment => <li key={attachment.assetId}><a href={`/api/assets/${attachment.assetId}/content`} target="_blank" rel="noreferrer">{attachment.originalName}</a> · {attachment.usage}</li>)}</ul>}
            <div className="chat-actions">
              {item.role === 'user' && <button type="button" className="button text-button" disabled={submitting || uploading || Boolean(item.baseVersionId && !versions.some(version => version.id === item.baseVersionId && version.status === 'ready'))}
                aria-pressed={composer.history?.messageId === item.id} onClick={() => startHistory(item, 'edit')}>编辑</button>}
              {item.role === 'assistant' && item.versionId && versions.some(version => version.id === item.versionId && version.status === 'ready') && <>
                <button type="button" className="button text-button" disabled={submitting || uploading} aria-pressed={composer.history?.messageId === item.id}
                  onClick={() => startHistory(item, 'continue')}>从这里继续</button>
                <button type="button" className="button text-button chat-preview" disabled={Boolean(composer.history)} onClick={() => showDraft(item.versionId!)}>试玩此版本 <span aria-hidden="true">↗</span></button>
              </>}
            </div>
          </article>{item.id === jobMessage?.id && progress}</Fragment>)}
          {!jobMessage && progress}
        </div>
        {scrolledUp && <button type="button" className="jump-recent button subtle" onClick={() => {
          if (chatLog.current) chatLog.current.scrollTop = chatLog.current.scrollHeight;
          followChat.current = true;
          setScrolledUp(false);
          composeInput.current?.focus({ preventScroll: true });
        }}>回到最新消息</button>}
        </div>
        <form className="composer" data-dragging={dragging || undefined} onSubmit={event => { event.preventDefault(); void send(); }}
          onDragEnter={event => { event.preventDefault(); if (event.dataTransfer.types.includes('Files') && createEnabled && !busy && !uploading && !submitting) { dragDepth.current++; setDragging(true); } }}
          onDragOver={event => event.preventDefault()} onDragLeave={() => { dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragging(false); }}
          onDrop={event => { event.preventDefault(); dragDepth.current = 0; setDragging(false); void uploadSelected(event.dataTransfer.files); }}>
          {dragging && <div className="drop-hint">松开以添加图片或规则文档</div>}
          {offer && <div className="idea-offer">
            <span>已保留原草稿，要追加「{offer.title}」吗？</span>
            <button className="button text-button" type="button" disabled={message.length + offer.message.length + 1 > 12000} onClick={() => {
              updateComposer(previous => ({ ...previous, message: [previous.message, offer.message].filter(Boolean).join('\n') }));
              setOffer(undefined);
              composeInput.current?.focus();
            }}>追加灵感</button>
            <button className="button text-button" type="button" onClick={() => setOffer(undefined)}>忽略</button>
          </div>}
          {composer.history ? <section className="composer-history" aria-label="历史创作起点">
            <div><strong>{composer.history.mode === 'edit' ? '编辑历史要求' : '从这次回复继续'}{composer.history.sourceVersionNo ? ` · v${composer.history.sourceVersionNo}` : ''}</strong></div>
            <p className="history-excerpt">{composer.history.excerpt}</p>
            <p>{composer.history.baseVersionNo ? `基于 v${composer.history.baseVersionNo}` : '从最初的创意开始'} · 提交后创建新分支，原记录保留</p>
          </section> : ready && <p className="composer-base">基于 v{ready.versionNo} · {ready.gameSpec?.title || game?.title}
            {versions.some(version => version.status === 'ready' && version.versionNo > ready.versionNo) && <button type="button" className="button text-button"
              onClick={() => selectVersion(versions.filter(version => version.status === 'ready').sort((a, b) => b.versionNo - a.versionNo)[0].id)}>使用最新草稿</button>}</p>}
          <label className="composer-field"><span className="sr-only">玩法说明</span><textarea name="message" autoComplete="off" aria-describedby="composer-hint" ref={composeInput} value={message}
            onChange={event => updateComposer(previous => ({ ...previous, message: event.target.value }))}
            onKeyDown={event => {
              if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault();
                if (createEnabled && message.trim() && !busy && !submitting && !uploading) event.currentTarget.form?.requestSubmit();
              }
            }} maxLength={12000} placeholder={ready ? '写下修改要求，例如把倒计时改为 45 秒…' : '描述玩法，例如驾驶飞船躲开陨石，收集 10 颗星星获胜…'} rows={3} required/></label>
          {otherActiveJob && <p className="composer-base">创作任务正在进行，完成后可提交。<Link to={createJobPath(otherActiveJob.gameId, otherActiveJob.jobId)}>查看进度 ↗</Link></p>}
          {attachments.length > 0 && <ul className="attachment-list" aria-label="已添加附件">{attachments.map(attachment => <li key={attachment.assetId}>
            {attachment.kind === 'image' ? <img src={`/api/assets/${attachment.assetId}/content`} alt="" width="40" height="40" /> : <span className="attachment-file" aria-hidden="true">文</span>}
            <div><a href={`/api/assets/${attachment.assetId}/content`} target="_blank" rel="noreferrer">{attachment.originalName}</a><span>{attachment.usage}</span></div>
            <button type="button" className="button text-button" disabled={submitting} aria-label={`移除 ${attachment.originalName}`} onClick={() => { setUploadStatus(''); updateComposer(previous => ({ ...previous, attachments: previous.attachments.filter(item => item.assetId !== attachment.assetId) })); }}>移除</button>
          </li>)}</ul>}
          {uploadStatus && <p className="upload-status" role="status">{uploadStatus}</p>}
          {attachmentError && <p id="attachment-error" className="error-inline" role="alert">{attachmentError}</p>}
          <div className="composer-tools"><label className="file-picker button subtle"><Icon name="attach" size={16} />{uploading ? '上传中…' : '添加附件'}
            <input type="file" name="attachments" multiple aria-invalid={Boolean(attachmentError)} aria-describedby={`attachment-hint${attachmentError ? ' attachment-error' : ''}`} disabled={!createEnabled || uploading || submitting || busy || attachments.length >= limits.imageCount + limits.documentCount}
              accept=".png,.jpeg,.jpg,.webp,.md,.txt,.json" onChange={event => { const files = Array.from(event.target.files ?? []); event.target.value = ''; void uploadSelected(files); }} />
          </label><select name="imageUsage" aria-label="图片用途" title="图片用途" value={usage} onChange={event => updateComposer(previous => ({ ...previous, usage: event.target.value }))}>
            <option>参考素材</option><option>作为游戏内贴图</option><option>风格参考</option>
          </select>
            <div className="composer-actions">
              {composer.history && <button type="button" className="button subtle" disabled={submitting || uploading} onClick={cancelHistory}>取消</button>}
              <button className="button primary" disabled={!createEnabled || !message.trim() || busy || submitting || uploading}><Icon name="send" size={16} />{submitting ? '正在发送…'
                : composer.history?.mode === 'edit' ? '保存并重新生成' : composer.history ? '继续创作' : '发送创作'}</button>
            </div></div>
          <div className="composer-hints"><p id="composer-hint">Enter 换行 · Ctrl / ⌘ + Enter 发送</p><details><summary>附件说明</summary><p id="attachment-hint">图片可用作游戏贴图或配色参考。模型读取尺寸、颜色和用途，试玩后核对截图采样与操作结果。支持拖放。最多 5 张 PNG / JPEG / WebP 图片（每张 5 MiB），3 份 MD / TXT / JSON 文档（每份 256 KiB）。</p></details></div>
        </form>
      </section>
      <section id="studio-stage" className="studio-stage" ref={stagePanel} tabIndex={-1} aria-label="草稿舞台">
        <header className="studio-panel-header"><h2><Icon name="monitor" />草稿舞台</h2>{versions.length > 0 && <label>版本 <select name="version" value={selected} disabled={Boolean(composer.history)} onChange={event => selectVersion(event.target.value)}>
          <option value="" disabled>选择可玩版本</option>{versions.map(version => <option value={version.id} key={version.id} disabled={version.status !== 'ready'}>
            {`v${version.versionNo} · ${version.id === game?.publishedVersionId ? '已发布' : version.status === 'ready' ? '草稿' : version.status === 'failed' ? '失败' : '生成中'}`}
          </option>)}
        </select></label>}
          {tuning.enabled&&<button ref={tuneButton} type="button" className="button tune-trigger" aria-expanded={Boolean(showTuning)}
            aria-controls={showTuning?'tune-panel':undefined} disabled={running||submitting} onClick={toggleTuning}>
            <Icon name="tune" size={17}/>边玩边调{tuning.count>0&&<b>{tuning.count}</b>}</button>}
        </header>
        <div className="studio-stage-body">
          {gameId && preview && preview.versionId === selected ? <Scene key={selected} gameId={gameId} access={preview.access}
            renew={()=>setPreviewReload(n=>n+1)} tuning={running?undefined:tuning.values} />
            : <div className="studio-empty" data-loading={opening || busy || Boolean(ready && !previewError)}><Pilot /><strong>{opening || ready ? '准备你的游戏舞台' : running ? '创意正在变成游戏' : '这里是你的试玩舞台'}</strong><p>{previewError || (opening ? '正在读取版本…' : ready ? '加载当前草稿…' : composer.history && !composer.history.baseVersionId ? '这次从最初的创意开始，生成后在这里试玩。' : running ? '打开创作现场，查看分工和检查进度。' : '发送玩法，主创完成制作后就能在这里试玩。')}</p>
              {previewError && <button className="button subtle" onClick={() => setPreviewReload(value => value + 1)}>重试预览</button>}</div>}
          {running && job?.stage && <div className="studio-progress">
            <ol>{['构思','制作','试玩'].map((label,i)=><li key={label} data-state={i===stageMilestone[job.stage!]?'now':i<stageMilestone[job.stage!]?'done':'next'}>{label}</li>)}</ol>
            <span>{stageHint[job.stage]}</span></div>}
          {game?.source&&<p className="studio-source">改编自 <Link to={'/play/'+game.source.gameId}>《{game.source.title}》 · {game.source.author} ↗</Link></p>}
          {tuning.count>0&&!running&&<div className="dirty-note">
            <span>{tuning.original?'正在试玩原稿':'正在试玩调整效果'} · {tuning.count} 项调整待保存</span>
            {!showTuning&&<button className="button subtle" onClick={toggleTuning}>继续调整</button>}
          </div>}
          {ready && !showTuning && !tuning.count && !running && <div className="publish-tools">
            <button className={ready === publicVersion ? 'button subtle' : 'button primary'} disabled={!canCreate || submitting || !game} aria-haspopup="dialog" onClick={() => game && setPublication({ game, version: ready, publicNumber: publicVersion?.versionNo })}>
              <Icon name="publish" size={16} />
              {ready === publicVersion ? '编辑发布信息' : '发布此版本'}
            </button>
            {ready !== publicVersion && <span className="publish-hint">{publicVersion ? `正在预览 v${ready.versionNo}，大厅仍是 v${publicVersion.versionNo}` : `发布后，玩家可以在大厅试玩 v${ready.versionNo}`}</span>}
            {publicVersion && game?.playUrl && <Link className="published-link" to={game.playUrl} target="_blank" rel="noreferrer">
              试玩大厅版 v{publicVersion.versionNo} <Icon name="expand" size={16} />
            </Link>}
          </div>}
          {published && published === ready?.id && published === publicVersion?.id &&
            <p className="published-message" role="status">发布成功。大厅当前开放 v{publicVersion.versionNo}。</p>}
          {publication && <Publication {...publication}
            close={(id, reload) => {
              setPublication(undefined);
              if (id) setPublished(id);
              if (reload) void refresh(id);
            }} />}
        </div>
      </section>
      {showTuning&&ready&&<TunePanel key={ready.id} version={ready} tuning={tuning} close={toggleTuning}
        error={job?.status==='failed'&&job.baseVersionId===ready.id ? recovery[job.errorCode??'']||job.errorSummary||undefined:undefined}
        busy={submitting} saveBlocked={!createEnabled?'创作服务未启用':busy?'任务完成后可保存':uploading?'上传完成后可保存':''}
        save={()=>void send(undefined,tuning.edits)}/>}
    </div>
  </main>;
}
