import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { CreateJobResponse } from '@arcadeforge/contracts';
import { ApiError, post, problem } from './api.js';
import type { Game, User } from './api.js';
import { createJobPath, readSession, writeSession } from './create-session.js';
import { Icon } from './icons.js';

export function Remix({ game, user }: { game: Game; user?: User | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    if (
      user?.canCreate !== false &&
      user &&
      dialog.current &&
      new URLSearchParams(window.location.search).get('remix') === '1'
    ) {
      dialog.current.showModal();
    }
    return () => pending.current?.abort();
  }, [user?.id, user?.canCreate]);
  if (!game.allowRemix || !game.publishedVersionId || user === undefined) return null;
  if (!user)
    return (
      <Link className="button primary" to={'/auth?next=' + encodeURIComponent(game.playUrl + '?remix=1')}>
        <Icon name="remix" />
        登录后制作我的版本
      </Link>
    );
  if (user.canCreate === false)
    return <p className="remix-access">此作品开放改编，使用创作者账号即可制作自己的版本。</p>;
  const key = ['arcadeforge', 'remix', user.id, game.id, game.publishedVersionId].join(':');
  async function submit() {
    if (pending.current) return;
    const clientRequestId = readSession<string>(key) || crypto.randomUUID();
    writeSession(key, clientRequestId);
    setError('');
    setBusy(true);
    const request = new AbortController();
    pending.current = request;
    try {
      const result = await post<CreateJobResponse>(
        '/jobs',
        {
          clientRequestId,
          message: '',
          assets: [],
          studio: {
            mode: 'remix',
            sourceId: game.id,
            sourceVersionId: game.publishedVersionId,
          },
        },
        AbortSignal.any([request.signal, AbortSignal.timeout(16000)]),
      );
      if (request.signal.aborted) return;
      writeSession(key, null);
      dialog.current?.close();
      navigate(createJobPath(result.gameId, result.jobId));
    } catch (error) {
      if (!request.signal.aborted)
        setError(error instanceof ApiError ? problem(error) : '请求尚未确认，请重试以找回本次草稿。');
    } finally {
      pending.current = null;
      if (!request.signal.aborted) setBusy(false);
    }
  }
  return (
    <>
      <button className="button primary" onClick={() => dialog.current?.showModal()} aria-haspopup="dialog">
        <Icon name="remix" />
        制作我的版本
      </button>
      <dialog
        className="publication remix-dialog"
        ref={dialog}
        aria-labelledby="remix-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <header>
          <h2 id="remix-title">制作我的版本</h2>
          <Icon name="remix" size={24} />
        </header>
        <p>将《{game.title}》的公开玩法和贴图复制到你的工位。可以先试玩、调整，再选择是否发布。</p>
        <p>原作归 {game.author} 所有。你的版本会标注来源，原作保持原样。</p>
        {error && (
          <p role="alert" className="error-inline">
            {error}
          </p>
        )}
        <footer>
          <button className="button subtle" disabled={busy} onClick={() => dialog.current?.close()}>
            取消
          </button>
          <button className="button primary" disabled={busy} onClick={() => void submit()}>
            {busy ? '正在创建…' : '创建独立草稿'}
          </button>
        </footer>
      </dialog>
    </>
  );
}

async function poster(game: Game, canvas: HTMLCanvasElement) {
  const art = new Image();
  art.src = game.thumbnailUrl + '?size=large';
  const [{ encode }] = await Promise.all([import('uqr'), art.decode(), document.fonts.ready]);
  const ctx = canvas.getContext('2d')!;
  const { width: w, height: h } = canvas;
  ctx.fillStyle = '#101519';
  ctx.fillRect(0, 0, w, h);
  function rect(x: number, y: number, a: number, b: number, r: number, color: string) {
    ctx.beginPath();
    ctx.roundRect(x, y, a, b, r);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function text(value: string, x: number, y: number, size: number, color: string, width: number, weight = 650) {
    ctx.fillStyle = color;
    ctx.font = weight + ' ' + size + 'px "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, sans-serif';
    ctx.fillText(value, x, y, width);
  }
  for (const [x, y] of [
    [0, 1],
    [1, 0],
    [1, 1],
    [2, 1],
    [1, 2],
  ])
    rect(64 + x * 16, 68 + y * 16, 16, 16, 0, '#ffd16e');
  text('ArcadeForge', 141, 111, 50, '#f5fbff', 600);
  ctx.textAlign = 'right';
  text('在线试玩', 1016, 109, 34, '#79e4ca', 245, 500);
  ctx.textAlign = 'left';
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(64, 170, 952, 590, 34);
  ctx.clip();
  ctx.fillStyle = '#0b1023';
  ctx.fillRect(64, 170, 952, 590);
  function draw(scale: number) {
    const a = art.naturalWidth * scale,
      b = art.naturalHeight * scale;
    ctx.drawImage(art, 540 - a / 2, 465 - b / 2, a, b);
  }
  ctx.filter = 'blur(22px)';
  ctx.globalAlpha = 0.48;
  draw(Math.max(1020 / art.naturalWidth, 680 / art.naturalHeight));
  ctx.filter = 'none';
  ctx.globalAlpha = 1;
  draw(Math.min(952 / art.naturalWidth, 590 / art.naturalHeight));
  ctx.restore();
  const title = Array.from(game.title);
  text(title.length > 18 ? title.slice(0, 17).join('') + '…' : game.title, 64, 875, 82, '#ffd16e', 952, 750);
  const author = Array.from(game.author);
  text(
    '创作者  /  ' + (author.length > 20 ? author.slice(0, 19).join('') + '…' : game.author),
    64,
    949,
    40,
    '#cdd6d8',
    936,
    450,
  );
  rect(64, 1008, 952, 282, 30, '#f5f7f6');
  const code = encode(new URL('/play/' + game.id, window.location.origin).href, { ecc: 'M', border: 4 });
  const cell = Math.floor(246 / code.size),
    mid = Math.floor((cell * code.size) / 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(854 - mid, 1149 - mid, code.size * cell, code.size * cell);
  ctx.fillStyle = '#101329';
  code.data.forEach((row, y) =>
    row.forEach((ink, x) => {
      if (ink) ctx.fillRect(854 - mid + x * cell, 1149 - mid + y * cell, cell, cell);
    }),
  );
  text('扫码，来玩一局', 112, 1142, 61, '#161d20', 600);
  text(window.location.host, 112, 1213, 34, '#485762', 592, 450);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((data) => (data ? resolve(data) : reject(new Error('生成失败'))), 'image/png'),
  );
}

export function PosterButton({ game }: { game: Game }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [file, setFile] = useState('');
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open || !canvas.current) return;
    let active = true,
      url = '';
    setFile('');
    setError(false);
    void poster(game, canvas.current)
      .then((blob) => {
        if (active) {
          url = URL.createObjectURL(blob);
          setFile(url);
        }
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, game]);
  if (!game.thumbnailUrl) return null;
  return (
    <>
      <button
        className="button subtle poster-button"
        aria-label="分享海报"
        aria-haspopup="dialog"
        title="分享海报"
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <Icon name="poster" />
      </button>
      <dialog
        className="publication share-poster"
        ref={dialog}
        aria-labelledby="poster-title"
        onClose={() => setOpen(false)}
      >
        <header>
          <h2 id="poster-title">分享海报</h2>
          <button className="button" aria-label="关闭海报" onClick={() => dialog.current?.close()}>
            <Icon name="close" />
          </button>
        </header>
        {open && (
          <canvas hidden={!file} ref={canvas} width="1080" height="1350" aria-label={game.title + ' 分享海报'} />
        )}
        {error ? (
          <p role="alert">封面暂时无法加载，可先复制游戏链接。</p>
        ) : file ? (
          <a className="button primary" href={file} download={'ArcadeForge-' + game.title + '.png'}>
            保存海报
          </a>
        ) : (
          <p role="status">正在生成海报…</p>
        )}
      </dialog>
    </>
  );
}
