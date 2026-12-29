import { startTransition, useCallback, useEffect, useLayoutEffect, useOptimistic, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { Link, useLocation, useNavigate, useNavigationType, useParams, useSearchParams } from 'react-router-dom';
import { api, problem } from './api.js';
import type { Game } from './api.js';
import { Icon, PixelStar } from './icons.js';
import { Gamepad } from './ui.js';
import { HarborNight, HarborTitle, harborId, useSceneryMotion } from './harbor.js';
import harbor from './art/harbor.png';
import lunar from './art/lunar.png';
import garden from './art/garden.png';
import neon from './art/neon.png';
import runner from './art/runner.png';
import messenger from './art/messenger.png';

// Only these games have custom posters. Focus or hover reveals the published screenshot.
const artwork = new Map([
  [harborId, harbor],
  ['4b7f3acf-1dda-4e45-b259-3d10b58cc0c2', runner],
  ['742b4b71-7e55-4ed8-9881-4c99d60fffef', messenger],
  ['e89decc9-3624-42c3-9274-a52876e40566', lunar],
  ['0bdff515-95ee-43b0-8e20-546ec747529a', garden],
  ['775e04de-4fd2-43ec-8394-759961af535f', neon],
]);
export const gamePoster = (id: string) => artwork.get(id);
const libraryKey = 'arcadeforge:lobby:favorites';
const returnKey = 'arcadeforge:lobby:return';
const cardId = (id: string) => `game-${id}`;

interface Visit { key: string; featured: string; card?: string; scroll: number }
interface Listing { games: Game[]; nextOffset: number | null }
// Cache at most the first public page. Revalidate it before restoring later pages.
let previous: { visit: Visit; first?: Listing } | undefined;

function plainClick(event: MouseEvent<HTMLAnchorElement>) {
  return !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

function returnVisit(key: string) {
  if (previous?.visit.key === key) return previous;
  try {
    const visit: Visit | null = JSON.parse(sessionStorage.getItem(returnKey) ?? 'null');
    if (visit?.key === key && typeof visit.featured === 'string' && Number.isFinite(visit.scroll)
      && (visit.card === undefined || typeof visit.card === 'string')) return { visit, first: undefined };
  } catch { /* A shared link or a fresh tab starts at the top. */ }
}

// Keep the native href for shared links, new tabs and modified clicks.
export function useLobbyLink() {
  const { pathname, state, hash } = useLocation();
  const navigate = useNavigate();
  const fromLobby = pathname.startsWith('/play/') && typeof state?.lobby === 'string';
  return {
    to: { pathname: fromLobby && typeof state.authorPage==='string' && /^\/author\/[0-9a-f-]+$/.test(state.authorPage)?state.authorPage:'/', search: fromLobby ? state.lobby : '' },
    replace: pathname.startsWith('/play/'),
    onClick(event: MouseEvent<HTMLAnchorElement>) {
      if (fromLobby && !hash && window.history.state?.idx > 0 && plainClick(event)) {
        event.preventDefault();
        navigate(-1);
      }
    },
  };
}

function readLibrary() {
  try {
    const entries: unknown = JSON.parse(localStorage.getItem(libraryKey) ?? '[]');
    if (Array.isArray(entries)) return new Set<string>(entries.filter(id => typeof id === 'string'));
  } catch { /* Storage may be unavailable in a private browser. */ }
  return new Set<string>();
}

function useLibrary() {
  const [ids, setIds] = useState(readLibrary);
  const [message, setMessage] = useState('');
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === libraryKey || event.key === null) setIds(readLibrary());
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(''), 2800);
    return () => window.clearTimeout(timer);
  }, [message]);

  function toggle(game: Game) {
    const adding = !ids.has(game.id);
    const next = new Set(ids);
    if (adding) next.add(game.id); else next.delete(game.id);
    try { localStorage.setItem(libraryKey, JSON.stringify([...next])); }
    catch {
      setMessage('浏览器未允许保存收藏，请检查存储设置。');
      return;
    }
    setIds(next);
    setMessage(adding ? `《${game.title}》已收藏到当前浏览器` : `已取消收藏《${game.title}》`);
  }
  return { ids, message, toggle };
}

function Favorite({ game, library, iconOnly }: { game: Game; library: ReturnType<typeof useLibrary>; iconOnly?: boolean }) {
  const liked = library.ids.has(game.id);
  return <button type="button" className={iconOnly ? 'save-game compact' : 'save-game'} aria-pressed={liked}
    title={liked ? '取消收藏' : '收藏到当前浏览器'} aria-label={`收藏《${game.title}》`} onClick={() => library.toggle(game)}>
    <Icon name="heart" filled={liked} />{!iconOnly && <span>{liked ? '已收藏' : '收藏'}</span>}
  </button>;
}

export function Artwork({ game, large = false, reveal = true }: { game: Game; large?: boolean; reveal?:boolean }) {
  const poster = gamePoster(game.id);
  const [unavailable, setUnavailable] = useState('');
  const thumb=game.thumbnailUrl?game.thumbnailUrl+'?size='+(large?'large':'card'):null;
  const shot=thumb&&unavailable!==thumb&&unavailable!==game.coverUrl?thumb:game.coverUrl&&game.coverUrl!==unavailable?game.coverUrl:undefined;
  return <>
    {poster && <img className="poster" src={poster} alt="" width="640" height="192" fetchPriority={large ? 'high' : 'auto'} draggable="false" />}
    {shot && game.portrait&&!poster&&<img className="art-backdrop" src={shot} width="800" height="500" alt="" aria-hidden="true" loading={large?'eager':'lazy'} />}
    {shot && (!poster||reveal&&!large) && <img className={poster ? 'cover shot' : 'cover'} src={shot} alt="" data-portrait={game.portrait||undefined}
      fetchPriority={large?'high':poster?'low':'auto'} decoding="async"
      onError={() => setUnavailable(shot)} width="800" height="500" loading={large ? 'eager' : 'lazy'} />}
    {!shot && !poster && <Gamepad className="default-cover" />}
  </>;
}

interface GameProps {
  game: Game; library: ReturnType<typeof useLibrary>; from: string;
  remember: (event: MouseEvent<HTMLAnchorElement>, card?: string) => void;
}

const formatNumber = new Intl.NumberFormat('zh-CN');

function Card({ game, library, from, remember, rank }: GameProps & { rank?: number }) {
  const {authorId}=useParams();
  const [reveal,setReveal]=useState(false);
  return <article className="game-tile">
    <Link className="game-card" to={game.playUrl} id={cardId(game.id)} data-game-id={game.id} state={{ lobby: from, listing: game,authorPage:authorId?'/author/'+authorId:undefined }}
      onFocus={()=>setReveal(true)} onPointerEnter={()=>setReveal(true)}
      onClick={event => remember(event, game.id)}>
      {rank !== undefined && <span className="ranking-place" data-leading={rank <= 3 || undefined}>
        <span className="sr-only">第</span>{String(rank).padStart(2, '0')}<span className="sr-only">名</span>
      </span>}
      <div className="card-cover"><Artwork game={game} reveal={reveal} />
        {game.allowRemix && !rank && <span className="remix-tag"><Icon name="remix" size={16}/>可改编</span>}
        <span className="card-play" aria-hidden="true"><Icon name="play" size={16} filled /><span>立即试玩</span></span>
      </div>
      <div className="card-body">
        <h2 title={game.title}>{game.title}</h2>
        <div className="card-meta"><span className="card-author" title={game.author}>{game.author}</span>
          {game.tags.length > 0 && <span className="card-tags">{game.tags.slice(0, 2).join(' / ')}</span>}
        </div>
        <p>{game.description}</p>
      </div>
      {rank !== undefined && <span className="ranking-count">
        {game.weeklyPlays === undefined ? '暂无数据' : <><strong>{formatNumber.format(game.weeklyPlays)}</strong> 局</>}
      </span>}
    </Link>
    <Favorite game={game} library={library} iconOnly />
  </article>;
}

function Spotlight({ games, library, from, remember, index, select }: Omit<GameProps, 'game'> & {
  games: Game[]; index: number; select: (id: string) => void;
}) {
  const game = games[index];
  const isHarbor = game.id === harborId && game.title === '点亮星港';
  const comma = game.description.indexOf('，');
  const splitCaption = isHarbor && comma > 0 && comma < 17 && game.description.length - comma < 18;
  const motion = useSceneryMotion();
  const previousButton = useRef<HTMLButtonElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  function cycle(offset: number) {
    select(games[(index + offset + games.length) % games.length].id);
  }

  return <section className="hero shell" data-harbor={isHarbor} aria-label="精选游戏" aria-roledescription="轮播" onKeyDown={event => {
    if (event.altKey || event.ctrlKey || event.metaKey || games.length < 2) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const forward = event.key === 'ArrowRight';
      if (event.target instanceof Element && event.target.closest('.motion-switch')) {
        (forward ? nextButton : previousButton).current?.focus({ preventScroll: true });
      }
      cycle(forward ? 1 : -1);
    }
  }}>
    <div key={game.id} className="hero-scene">{isHarbor ? <HarborNight paused={motion.paused} /> : <Artwork large game={game} />}</div>
    <div className="hero-inner">
      <div className="hero-copy">
        <div className="feature-label"><PixelStar />精选游戏
          {game.tags.length > 0 && <span>{game.tags.slice(0, 2).join(' / ')}</span>}
        </div>
        <div aria-live="polite" aria-atomic="true" className="hero-info">
          <p className="feature-title" title={game.title}>{isHarbor ? <><span className="sr-only">{game.title}</span><HarborTitle /></> : game.title}</p>
          <p className="feature-description">{splitCaption
            ? <>{game.description.slice(0, comma + 1)}<br />{game.description.slice(comma + 1)}</>
            : game.description}</p>
        </div>
        <div className="actions">
          <Link to={game.playUrl} state={{ lobby: from, listing: game }} onClick={event => remember(event)}
            aria-label={`试玩${game.title}`} className="button primary">
            <Icon name="play" filled />立即试玩
          </Link>
          <Favorite game={game} library={library} />
        </div>
      </div>
      {(games.length > 1 || (isHarbor && motion.control)) && <div className="hero-nav">
        {isHarbor && motion.control}
        {games.length > 1 && <>
          <button ref={previousButton} className="cycle" type="button" aria-label="上一款推荐" onClick={() => cycle(-1)}><Icon name="back" /></button>
          <span className="hero-position" aria-hidden="true"><strong>{index + 1}</strong> / {games.length}</span>
          <div className="hero-pages">{games.map((item, i) =>
            <button key={item.id} type="button" title={item.title} onClick={() => select(item.id)}
              aria-label={`推荐第 ${i + 1} 款，${item.title}`} aria-current={index === i ? 'true' : undefined} />)}</div>
          <button ref={nextButton} className="cycle" type="button" aria-label="下一款推荐" onClick={() => cycle(1)}><Icon name="next" /></button>
        </>}
      </div>}
    </div>
  </section>;
}

export function Lobby() {
  const {authorId}=useParams();
  const [params]=useSearchParams();
  const popular=params.get('order')==='popular';
  return <Collection key={(authorId??'lobby')+String(popular)} popular={popular} author={authorId}/>;
}

function Collection({author,popular}:{author?:string;popular:boolean}) {
  const location = useLocation();
  const navigation = useNavigationType();
  const [resume] = useState(() => navigation === 'POP' ? returnVisit(location.key) : undefined);
  const first = useRef(resume?.first);
  const [games, setGames] = useState<Game[] | undefined>(resume?.first?.games);
  const [featured, setFeatured] = useState(resume?.visit.featured);
  const spotlight = games?.slice(0, 6) ?? [];
  const index = Math.max(0, spotlight.findIndex(game => game.id === featured));
  const [restore, setRestore] = useState(resume?.visit);
  const returnId = restore?.card;
  const [error, setError] = useState('');
  const [next, setNext] = useState<number | null>(resume?.first?.nextOffset ?? null);
  const [loading, setLoading] = useState(false);
  const [failedOffset, setFailedOffset] = useState(0);
  const request = useRef<AbortController | null>(null);
  const library = useLibrary();
  const [urlParams, setParams] = useSearchParams();
  // Keep the search field and sort URLs in the same render while the router commits the new URL.
  const [params, showFilters] = useOptimistic(urlParams);
  const search = useRef<HTMLInputElement>(null);
  const savedOnly = params.get('saved') === '1';
  const q = params.get('q') ?? '';
  const term = q.trim().toLocaleLowerCase();
  const featuredId = spotlight[index]?.id;
  const view = useRef<Omit<Visit, 'scroll'> | undefined>(undefined);
  useLayoutEffect(() => {
    view.current = featuredId ? { key: location.key, featured: featuredId } : undefined;
  }, [location.key, featuredId]);
  // Snapshot the actual departure, including navigation to the studio or sign-in.
  // A return to this entry must not resurrect an earlier play selection.
  useLayoutEffect(() => () => {
    if (!view.current) return;
    // Browser Forward leaves the focused card without a new link click.
    const card = view.current.card ?? document.activeElement?.getAttribute('data-game-id') ?? undefined;
    const visit = { ...view.current, card, scroll: window.scrollY };
    previous = { visit, first: first.current };
    try { sessionStorage.setItem(returnKey, JSON.stringify(visit)); } catch { /* Memory still works in this tab. */ }
  }, []);
  function remember(event: MouseEvent<HTMLAnchorElement>, card?: string) {
    if (plainClick(event) && view.current) view.current.card = card;
  }
  const load = useCallback(async (offset: number) => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError('');
    try {
      const response = await api<Listing>(`/games?offset=${offset}`+(author?'&author='+encodeURIComponent(author):'')+(popular?'&order=popular':''), { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!offset) first.current = response;
      setGames(previous => offset ? Array.from(new Map([...(previous ?? []), ...response.games].map(game => [game.id, game])).values()) : response.games);
      setNext(response.nextOffset != null && response.nextOffset > offset ? response.nextOffset : null);
    } catch (error) { if (!controller.signal.aborted) { setError(problem(error)); setFailedOffset(offset); } }
    finally { if (request.current === controller) { request.current = null; setLoading(false); } }
  }, [author,popular]);
  useEffect(() => { void load(0); return () => { request.current?.abort(); request.current = null; }; }, [load]);

  const collection = savedOnly ? games?.filter(game => library.ids.has(game.id)) : games;
  const results = term ? collection?.filter(game =>
    [game.title, game.author, ...game.tags].some(value => value.toLocaleLowerCase().includes(term))) : collection;
  const filtered = Boolean(term) || savedOnly;
  const findMore = savedOnly ? (collection?.length ?? 0) < library.ids.size : Boolean(term);
  const missingSpotlight = restore && spotlight.length < 6 && !spotlight.some(game => game.id === restore.featured);
  const needMore = next !== null && (findMore || missingSpotlight || (returnId && !games?.some(game => game.id === returnId)));
  useEffect(() => {
    if (!needMore || error || loading || next === null) return;
    const timer = window.setTimeout(() => void load(next), 150);
    return () => window.clearTimeout(timer);
  }, [needMore, next, error, loading, load]);
  useLayoutEffect(() => {
    if (!restore || !games) return;
    const target = returnId ? document.getElementById(cardId(returnId)) : document.querySelector<HTMLElement>('.hero .primary');
    if (needMore && (!target || missingSpotlight)) return;
    window.scrollTo(0, restore.scroll);
    if (target) {
      target.focus({ preventScroll: true });
      const rect = target.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= innerHeight) target.scrollIntoView({ block: 'nearest' });
    }
    setRestore(undefined);
    try { sessionStorage.removeItem(returnKey); } catch { /* Optional. */ }
  }, [restore, returnId, games, needMore, missingSpotlight]);

  function filter(value: string, saved: boolean) {
    setRestore(undefined);
    const update = new URLSearchParams(params);
    if (value) update.set('q', value); else update.delete('q');
    if (saved) update.set('saved', '1'); else update.delete('saved');
    startTransition(() => {
      showFilters(update);
      setParams(update, { replace: true });
    });
  }

  const sortLink = useRef<HTMLAnchorElement>(null);
  useLayoutEffect(() => {
    if (navigation === 'PUSH' && location.state?.sorting) sortLink.current?.focus({ preventScroll: true });
  }, [navigation, location.state]);

  const by=games?.[0]?.author;
  const latest = new URLSearchParams(params);
  latest.delete('order');
  const trending = new URLSearchParams(latest);
  trending.set('order', 'popular');
  // Preserve the server's original positions when a search or favorites filter hides rows.
  const positions = popular ? new Map(games?.map((game, i) => [game.id, i + 1])) : undefined;
  return <main id="main-content" tabIndex={-1} className="lobby">
    {author?<header className="author-heading shell">
      <Link className="back-link" to="/"><Icon name="return" size={16}/>返回大厅</Link>
      <div className="author-identity"><span aria-hidden="true">{Array.from(by??'✦')[0]}</span>
        <div><h1>{by||'创作者'}</h1><p>公开作品{games&&!next?' · '+games.length+' 款':''}</p></div></div>
    </header>: games?.length ? <Spotlight games={spotlight} library={library} from={location.search} remember={remember} index={index} select={setFeatured} />
      : !games && !error && <div className="hero shell skeleton" aria-hidden="true" />}
    <section className="gallery shell" aria-labelledby="gallery-title">
      <div className="section-heading">
        <div className="gallery-nav">
          {author ? <h2 id="gallery-title">作品集</h2> : <h1 id="gallery-title" tabIndex={-1}>游戏大厅</h1>}
          <nav className="order-switch" aria-label="游戏排序">
            <Link ref={!popular ? sortLink : undefined} state={{ sorting: true }}
              to={{pathname:location.pathname,search:latest.toString()}} aria-current={!popular ? 'page' : undefined}>最新发布</Link>
            <Link ref={popular ? sortLink : undefined} state={{ sorting: true }}
              to={{pathname:location.pathname,search:trending.toString()}} aria-current={popular ? 'page' : undefined}>
              <Icon name="trending" size={16}/>七日热玩
            </Link>
          </nav>
        </div>
        <div className="library-filter">
          <div className="search-box">
            <Icon name="search" />
            <input type="search" name="q" placeholder="搜游戏、作者、标签…" aria-label="搜索游戏、作者或标签"
              ref={search} autoComplete="off" value={q} maxLength={100} onChange={event => filter(event.target.value, savedOnly)} />
            {q && <button aria-label="清空搜索" onClick={() => { filter('', savedOnly); search.current?.focus(); }}><Icon name="close" /></button>}
          </div>
          <button type="button" className="filter-saved" onClick={() => filter(q, !savedOnly)} aria-pressed={savedOnly}>
            <Icon name="heart" filled={savedOnly} />我的收藏
          </button>
        </div>
      </div>
      {popular && <p className="ranking-note">按近七天内获得分数或完成结算的试玩局数排序{filtered && '，保留筛选前的名次'}。</p>}
      {error && <div className="notice" role="alert"><p>{error}</p><button className="button subtle" onClick={() => void load(failedOffset)}>重试</button></div>}
      {!games && !error && <div className="games" role="status" aria-label="正在加载游戏">{[1,2,3,4].map(key => <div key={key} className="skeleton" />)}</div>}
      {games?.length === 0 && <div className="gallery-empty"><Gamepad /><h2>{author?'这里还没有公开作品':'大厅等候第一款作品'}</h2>
        {author?<Link to="/" className="button subtle">去大厅逛逛</Link>:<Link to="/create" className="button primary">创作第一款游戏</Link>}</div>}
      {games && games.length > 0 && !results?.length && !error && !needMore &&
        <div className="gallery-empty">
          <Icon name={term ? 'search' : 'heart'} size={32} />
          <h2>{term ? '没有找到匹配的游戏' : '还没有收藏游戏'}</h2>
          <p>{term ? '试试其他名称或标签，或查看全部作品。' : '点击封面上的爱心，就能在这个浏览器里找到喜欢的游戏。'}</p>
          <button className="button subtle" onClick={() => { filter('', false); search.current?.focus(); }}>查看全部游戏</button>
        </div>}
      {results && results.length > 0 && <div className={popular ? 'games ranking' : 'games'}>{results.map(game =>
        <Card key={game.id} game={game} library={library} from={location.search} remember={remember} rank={positions?.get(game.id)} />)}</div>}
      {next !== null && !filtered && !needMore && !error && <button className="button subtle more" disabled={loading} onClick={() => void load(next)}>{loading ? '正在加载…' : '查看更多'}</button>}
      {needMore && !error && <p className="search-busy" role="status">正在查找更多作品…</p>}
      <p className="sr-only" role="status">{results && `已展示 ${results.length} 款游戏`}</p>
    </section>
    <div role="status" className="feedback">{library.message}</div>
  </main>;
}
