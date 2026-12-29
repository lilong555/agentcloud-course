import { createContext, lazy, Suspense, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { PlayAccess } from '@arcadeforge/contracts';
import { api, ApiError, post, problem } from './api.js';
import type { Game, User } from './api.js';
import { CreationSteps } from './ui.js';
import { Icon, Pilot } from './icons.js';
import { Artwork, gamePoster, Lobby, useLobbyLink } from './lobby.js';
import { PosterButton,Remix } from './share.js';
import { ideas } from './ideas.js';
import harbor from './art/harbor.png';
import './style.css';
import './lobby.css';
import './workshop.css';

const CreateWorkspace=lazy(()=>import('./create.js').then(module=>({default:module.CreateWorkspace})));

interface Account { user: User | null | undefined; setUser: (user: User | null) => void }
const AccountContext = createContext<Account>({ user: undefined, setUser: () => undefined });

function Brand() {
  return <Link to="/" className="brand" aria-label="ArcadeForge 首页" translate="no"><Pilot /><span>ArcadeForge</span></Link>;
}

function useLoginPath() {
  const { pathname, search } = useLocation();
  if (pathname === '/auth') return pathname + search;
  return pathname === '/create' || pathname.startsWith('/create/')
    ? `/auth?next=${encodeURIComponent(pathname + search)}` : '/auth';
}

function Header() {
  const { user, setUser } = useContext(AccountContext);
  const lobby = useLobbyLink();
  const loginPath = useLoginPath();
  const { pathname } = useLocation();
  const inStudio = pathname === '/create' || pathname.startsWith('/create/');
  const navigate = useNavigate();
  const [error, setError] = useState('');
  async function signOut() {
    try { await post('/auth/logout'); setUser(null); navigate('/'); }
    catch (error) { setError(problem(error)); }
  }
  return <header className="site-header"><div className="nav shell"><Brand />
    <nav aria-label="主导航">
      <NavLink {...(pathname.startsWith('/play/')&&lobby.to.pathname!=='/'?{to:'/'}:lobby)} end className={({ isActive }) => isActive || pathname.startsWith('/play/') || pathname.startsWith('/author/') ? 'active' : ''}>
        <Icon name="lobby" />游戏大厅
      </NavLink>
      <NavLink to="/create"><Icon name="studio" />创作台</NavLink>
    </nav>
    <div className="nav-account">
      {!inStudio && pathname !== '/auth' && user?.canCreate !== false && <Link to={user ? '/create?new=1' : '/create'} className="button new-game">
        <Icon name="plus" />开始创作
      </Link>}
      {user ? <><Link className="account-name" to={'/author/'+user.id} title="我的公开作品">{user.displayName}</Link>
        <button className="button sign-out" onClick={() => void signOut()} title="退出" aria-label="退出">
          <Icon name="exit" /><span>退出</span>
        </button></>
        : <Link to={loginPath} className="button sign-in"><Icon name="person" />登录</Link>}
      {error && <span role="alert" className="error-inline">{error}</span>}
    </div>
  </div></header>;
}

function Failure({ message, retry }: { message: string; retry: () => void }) {
  return <div className="notice" role="alert"><p>{message}</p><button className="button subtle" onClick={retry}>重试</button></div>;
}

function Auth() {
  const { user, setUser } = useContext(AccountContext);
  const [register, setRegister] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [providers, setProviders] = useState<Array<'google' | 'github'>>([]);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const errorMessage = useRef<HTMLParagraphElement>(null);
  const [query] = useSearchParams();
  const navigate = useNavigate();
  const requested = query.get('next') ?? '/create';
  const next = requested.startsWith('/') && !requested.startsWith('//') && !requested.includes('\\') ? requested : '/create';
  useEffect(() => { if (user) navigate(next, { replace: true }); }, [user, next, navigate]);
  useEffect(() => {
    const controller = new AbortController();
    void api<{ providers: Array<'google' | 'github'> }>('/auth/providers', { signal: controller.signal }).then(value => setProviders(value.providers)).catch(() => undefined);
    return () => controller.abort();
  }, []);
  useEffect(() => { if (error) errorMessage.current?.focus(); }, [error]);

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setSubmitting(true);
    setError('');
    try { setUser((await post<{ user: User }>(`/auth/${register ? 'register' : 'login'}`, fields)).user); }
    catch (error) { setError(problem(error)); }
    finally { setSubmitting(false); }
  }

  return <main id="main-content" tabIndex={-1} className="shell auth-layout">
    <aside className="auth-intro">
      <p className="auth-title">从一句玩法，<br />到一款能玩的游戏。</p>
      <p>在创作台写规则、看分工，先试玩再发布。</p>
      <Link to="/" className="back-link"><Icon name="return" />先去大厅玩一局</Link>
    </aside>
    <section className="auth-panel" aria-labelledby="auth-title"><h1 id="auth-title">{register ? '创建账户' : '登录 ArcadeForge'}</h1>
    <p className="auth-description">{register ? '公开游戏可以直接试玩。创作和发布需要已授权的账号。' : '登录创作者账号，继续制作和试玩草稿。'}</p>
    {providers.length > 0 && <><div className="auth-providers">{providers.map(provider => <a className="button subtle" key={provider} href={`/api/auth/oauth/${provider}/start?next=${encodeURIComponent(next)}`}>使用 {provider === 'github' ? 'GitHub' : 'Google'} 登录</a>)}</div><div className="auth-divider">或使用邮箱</div></>}
    <form onSubmit={event => void authenticate(event)} aria-busy={submitting}>
      {register && <label>昵称<input name="displayName" minLength={1} maxLength={48} required autoComplete="nickname" /></label>}
      <label>邮箱<input type="email" inputMode="email" spellCheck={false} name="email" required maxLength={254} autoComplete="username" placeholder="you@example.com…" /></label>
      <div className="password-field"><label htmlFor="password">密码</label><div className="password-input"><input id="password" type={showPassword ? 'text' : 'password'} name="password" minLength={register ? 8 : undefined} maxLength={128} required autoComplete={register ? 'new-password' : 'current-password'}
        aria-describedby={register ? 'register-password-hint' : undefined} /><button type="button" className="button text-button" aria-label={showPassword ? '隐藏密码' : '显示密码'} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>{showPassword ? '隐藏' : '显示'}</button></div>
        {register && <span id="register-password-hint">至少 8 个字符</span>}</div>
      {error && <p ref={errorMessage} tabIndex={-1} className="error-inline" role="alert">{error}</p>}
      <button className="button primary" disabled={submitting}>{submitting && <span className="wait-ring" aria-hidden="true" />}{submitting ? '正在验证…' : register ? '注册' : '登录'}</button>
    </form>
    {query.get('oauth') === 'declined' && <p className="error-inline" role="status">登录授权已取消。</p>}
    <button className="button text-button auth-switch" disabled={submitting} onClick={() => { setRegister(value => !value); setShowPassword(false); setError(''); }}>{register ? '已有账户，去登录' : '没有账户，去注册'}</button>
  </section></main>;
}

function ShareGame() {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const field = useRef<HTMLInputElement>(null);
  const link = window.location.origin + window.location.pathname;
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
      <Icon name={state === 'copied' ? 'check' : 'link'} />{state === 'copied' ? '链接已复制' : '复制游戏链接'}
    </button>
    {state === 'manual' && <label className="share-manual">选择并复制游戏链接
      <input ref={field} value={link} name="playUrl" autoComplete="off" spellCheck={false} onClick={event => event.currentTarget.select()} readOnly /></label>}
  </>;
}

function Play() {
  const { id = '' } = useParams();
  const { state } = useLocation();
  const lobby = useLobbyLink();
  const { user } = useContext(AccountContext);
  const [game, setGame] = useState<Game>();
  const [access, setAccess] = useState<PlayAccess>();
  const [Scene,setScene]=useState<typeof import('./scene.js').Scene>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    setAccess(undefined);
    setGame(undefined);
    void Promise.all([api<Game>(`/games/${id}`, { signal: controller.signal }),
      post<PlayAccess>(`/games/${id}/play-sessions`, undefined, controller.signal),import('./scene.js')]).then(([info, session,player]) => {
      if (!controller.signal.aborted) { setScene(()=>player.Scene); setGame(info); setAccess(session); }
    }).catch(error => { if (!controller.signal.aborted) setError(problem(error)); });
    return () => controller.abort();
  }, [id, retry]);
  const back = <Link {...lobby} className="button play-back"><Icon name="return" />{state?.authorPage?'返回作者页':'返回大厅'}</Link>;
  const listing: Game | undefined = game ?? (!error && state?.listing?.id === id ? state.listing : undefined);
  const poster = gamePoster(id);
  return <main id="main-content" tabIndex={-1} className="shell play-page"
    style={poster ? { '--game-poster': `url("${poster}")` } as CSSProperties : undefined}>
    <header className="play-heading">
      {back}
      <div className="play-intro">
        <h1 title={listing?.title}>{listing?.title || (error ? '游戏暂时无法打开' : '正在打开游戏…')}</h1>
        {listing && <span title={listing.author}>{listing.authorId?<Link className="play-author" to={'/author/'+listing.authorId}>{listing.author} <Icon name="expand" size={16}/></Link>:listing.author}</span>}
      </div>
    </header>
    {error ? <Failure message={error} retry={() => setRetry(value => value + 1)} /> : <>
      {access && game && Scene ? <Scene key={access.playSessionId} access={access} gameId={game.id} fullscreenBack={back} />
        : <StagePlaceholder/>}
      {listing ? <aside className="play-info" aria-label="游戏信息">
        <div className="play-guide" role="region" aria-label="游戏简介和操作说明" tabIndex={0}>
          <div className="play-art"><Artwork game={listing} large /></div>
          <div className="play-description"><h2>游戏简介</h2><p>{listing.description}</p>
            {listing.source&&<p className="source-credit">改编自 <Link className="source-creator" to={'/play/'+listing.source.gameId}>《{listing.source.title}》 · {listing.source.author} ↗</Link></p>}
            {listing.tags.length > 0 && <div className="tags">{listing.tags.map(tag => <span key={tag}>{tag}</span>)}</div>}
          </div>
          {access?.controlsHint && <div className="play-controls"><h2>操作说明</h2><p>{access.controlsHint}</p></div>}
        </div>
        <div className="play-links">
          {game&&access?.versionId===game.publishedVersionId&&<Remix key={game.publishedVersionId} game={game} user={user}/>}
          <div className="share-actions"><ShareGame key={id} />{game&&<PosterButton key={id} game={game}/>}</div>
          {user && game?.isOwner && <Link className="button primary" to={`/create/${id}`}><Icon name="studio" />打开游戏工位</Link>}
        </div>
      </aside> : <div className="play-info skeleton" aria-hidden="true"><div className="play-art" /></div>}
    </>}
  </main>;
}

function StagePlaceholder(){
  return <div className="stage-block stage-placeholder">
    <div className="stage-window"><div className="stage"><div className="stage-status stage-loading" role="status" aria-label="正在加载舞台">
      <Pilot/><strong>正在加载游戏…</strong>
    </div></div></div>
  </div>;
}

function StudioEntrance({ loginPath, returning }: { loginPath: string; returning: boolean }) {
  const [query, setQuery] = useSearchParams();
  const selected = !returning && query.get('new') === '1' ? ideas.find(item => item.id === query.get('idea')) : undefined;
  return <main id="main-content" tabIndex={-1} className="shell create-welcome">
    <div className="welcome-copy">
      <h1>{returning ? '回到你的游戏工位' : '想做一款什么游戏？'}</h1>
      <p>{returning ? '登录后回到这次任务，继续查看对话、试玩和修改。' : '选个灵感或写下玩法，让 AI 分工制作和测试。试玩满意后，再发布给朋友。'}</p>
      {!returning && <div role="group" aria-label="选择创作灵感" className="idea-options">
        {ideas.map(item => <button className="button subtle" key={item.id} aria-pressed={item === selected}
          onClick={() => setQuery(item === selected ? {} : { new: '1', idea: item.id }, { replace: true })}>
          <span>{item.title}</span>{item === selected && <Icon name="check" size={16} />}
        </button>)}
      </div>}
      <div className="actions"><Link className="button primary" to={loginPath}><Icon name="studio" />登录创作</Link>
        <Link className="button subtle" to="/"><Icon name="play" filled />先玩一局</Link>
      </div>
    </div>
    <section className="idea-preview" aria-label="创作示例">
      <img key={selected?.id} alt="" fetchPriority="high" width="640" height="192" src={selected?.image ?? harbor} />
      <div aria-live="polite">
        <h2>{selected ? selected.title : returning ? '创作流程' : '点亮星港'}</h2>
        {returning ? <CreationSteps /> : <>
          <p>{selected?.message ?? '做一个海边点灯的游戏。点击金色光圈，在 30 秒内点亮 5 座灯塔就能获胜。'}</p>
          <span>{selected ? '登录后可继续编辑，确认玩法再发送。' : '创作和发布需要已授权的创作者账号。'}</span>
        </>}
      </div>
    </section>
  </main>;
}

function Create() {
  const { user } = useContext(AccountContext);
  const loginPath = useLoginPath();
  const { gameId } = useParams();
  if (user === undefined) return <main id="main-content" tabIndex={-1} className="shell"><div className="notice" role="status">正在检查登录状态…</div></main>;
  if (!user) return <StudioEntrance loginPath={loginPath} returning={Boolean(gameId)} />;
  return <Suspense fallback={<main id="main-content" className="shell"><div className="notice" role="status">正在打开创作台…</div></main>}>
    <CreateWorkspace key={`${user.id}:${gameId ?? 'new'}`} userId={user.id} canCreate={user.canCreate !== false} />
  </Suspense>;
}

function RouteFocus() {
  const { pathname } = useLocation();
  const previous = useRef(pathname);
  useLayoutEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    document.querySelector<HTMLElement>('#main-content')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}

function App() {
  const [user, setUser] = useState<User | null>();
  const [authError, setAuthError] = useState('');
  useEffect(() => {
    let active = true;
    void api<{ user: User }>('/auth/session').then(data => { if (active) setUser(current => current === undefined ? data.user : current); }).catch(error => {
      if (!active) return;
      if (!(error instanceof ApiError && error.status === 401)) setAuthError(problem(error));
      setUser(current => current === undefined ? null : current);
    });
    return () => { active = false; };
  }, []);
  return <BrowserRouter><AccountContext.Provider value={{ user, setUser }}><a href="#main-content" className="skip-link">跳到主要内容</a><Header /><RouteFocus />
    {authError && <div className="shell error-inline" role="status">{authError}</div>}
    <Routes><Route path="/" element={<Lobby />} /><Route path="/author/:authorId" element={<Lobby />} /><Route path="/auth" element={<Auth />} />
      <Route path="/play/:id" element={<Play />} /><Route path="/create/:gameId?" element={<Create />} />
      <Route path="*" element={<main id="main-content" tabIndex={-1} className="shell"><div className="notice"><p>找不到该页面。</p><Link to="/">返回游戏大厅</Link></div></main>} /></Routes>
  </AccountContext.Provider></BrowserRouter>;
}

createRoot(document.getElementById('root')!).render(<App />);
