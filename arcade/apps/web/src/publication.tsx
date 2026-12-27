import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { GameSpec, Workshop } from '@arcadeforge/contracts';
import { api, ApiError, post, problem } from './api.js';
import type { Game } from './api.js';
import { Icon } from './icons.js';

export interface PublicationTarget {
  game: Game;
  version: { id: string; versionNo: number; gameSpec: GameSpec | null; workshop?: Workshop | null };
  publicNumber?: number;
}

interface PublicationProps extends PublicationTarget {
  close: (publishedId?: string, refresh?: boolean) => void;
}

type Details = Pick<Game, 'title' | 'description' | 'tags' | 'allowRemix'>;
const requestLimit = 15_000;

// Keep the exact revision the user reviewed, even if the workspace refreshes
// while the confirmation dialog is open.
export function Publication({ game, version, publicNumber, close }: PublicationProps) {
  const modal = useRef<HTMLDialogElement>(null);
  const formTitle = useRef<HTMLInputElement>(null);
  const editing = version.id === game.publishedVersionId;
  const update = Boolean(game.publishedVersionId);
  const [sending, setSending] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<Details>();
  const request = useRef<AbortController | null>(null);
  const result = useRef<string | undefined>(undefined);

  useEffect(() => {
    const element = modal.current!;
    element.showModal();
    formTitle.current?.focus();
    return () => request.current?.abort();
  }, []);

  async function checkPublication(details: Details, signal: AbortSignal) {
    const current = await api<Game>(`/games/${game.id}`, { signal, cache: 'no-store' });
    if (current.status === 'published' && current.publishedVersionId === version.id && current.title === details.title
      && Boolean(current.allowRemix)===Boolean(details.allowRemix)
      && current.description === details.description && JSON.stringify(current.tags) === JSON.stringify(details.tags)) {
      result.current = version.id;
      modal.current?.close();
      return;
    }
    setPending(undefined);
    if (current.revision !== game.revision) {
      setConflict(true);
      setError('大厅版本已变更，请返回刷新后重新核对。');
    } else {
      setError('大厅尚未显示这次修改。已保留填写的内容，请核对后重新提交。');
    }
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current || conflict) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const title = String(fields.get('title')).trim();
    const description = String(fields.get('description')).trim();
    const allowRemix=fields.has('allowRemix');
    const tags = [...new Set(String(fields.get('tags')).split(/[，,]/).map(tag => tag.trim()).filter(Boolean))];
    if (!title || !description || tags.length > 8 || tags.some(tag => tag.length > 24)) {
      const field = !title ? 'title' : !description ? 'description' : 'tags';
      setError(!title ? '请输入游戏标题。' : !description ? '请用一句话介绍玩法。' : '最多 8 个标签，每个标签限 24 个字符。');
      form.querySelector<HTMLElement>(`[name="${field}"]`)?.focus();
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    const timer = window.setTimeout(() => controller.abort(), requestLimit);
    setSending(true);
    setError('');
    try {
      if (pending) {
        await checkPublication(pending, controller.signal);
        return;
      }
      const response = await post<{ publishedVersionId: string }>(`/games/${game.id}/publish`, {
        versionId: version.id, expectedRevision: game.revision, title, description, tags,
        ...(allowRemix||game.allowRemix?{allowRemix}:{}),
      }, controller.signal);
      result.current = response.publishedVersionId;
      modal.current?.close();
    } catch (failure) {
      if (pending) {
        setError('暂时无法核对大厅版本，请稍后再试。');
      } else if (failure instanceof ApiError && failure.status < 500 && failure.status !== 408) {
        setConflict(failure.status === 409);
        setError(problem(failure));
      } else {
        // An interrupted response can follow a successful commit. Read before offering another write.
        setPending({ title, description, tags,allowRemix });
        setError('暂未收到发布结果，请先核对大厅版本。填写的内容已保留。');
      }
    } finally {
      window.clearTimeout(timer);
      request.current = null;
      setSending(false);
    }
  }

  return <dialog ref={modal} className="publication" aria-labelledby="publish-heading" aria-describedby="publish-summary"
    onCancel={event => { if (sending) event.preventDefault(); }}
    onClose={() => close(result.current, conflict || Boolean(pending || result.current))}>
    <header>
      <h2 id="publish-heading">{editing ? '编辑发布信息' : `发布 v${version.versionNo} 到游戏大厅`}</h2>
      <button type="button" className="button" aria-label="关闭发布表单" disabled={sending} onClick={() => modal.current?.close()}>
        <Icon name="close" size={20} />
      </button>
    </header>
    <p id="publish-summary">{editing ? `保存后，大厅会更新 v${version.versionNo} 的介绍。`
      : publicNumber ? `大厅当前开放 v${publicNumber}。新玩家将进入 v${version.versionNo}，进行中的游戏保留原版。`
        : '发布后，所有访客都能从游戏大厅打开这款游戏。'}</p>
    {update && !editing && <p className="publish-source">沿用当前大厅的发布信息，请核对玩法和时长。</p>}
    <form id="publication-form" onSubmit={event => void publish(event)} aria-busy={sending}>
      <label>游戏标题<input ref={formTitle} name="title" autoComplete="off" required maxLength={100} readOnly={sending || Boolean(pending)}
        defaultValue={update ? game.title : version.gameSpec?.title ?? game.title} /></label>
      {version.workshop?.values.title && <small className="publish-source">此处填写大厅展示名。游戏开场显示「{version.workshop.values.title}」。</small>}
      <label>简介<textarea name="description" autoComplete="off" rows={3} required maxLength={500} readOnly={sending || Boolean(pending)}
        defaultValue={update ? game.description : version.gameSpec?.summary ?? game.description} /></label>
      <label>标签（用逗号分隔）<input name="tags" autoComplete="off" readOnly={sending || Boolean(pending)}
        defaultValue={update ? game.tags.join(', ') : version.gameSpec?.genre} /></label>
      <label className="remix-license">
        <input type="checkbox" name="allowRemix" disabled={sending||Boolean(pending)} defaultChecked={editing&&game.allowRemix} />
        <span>允许其他创作者改编 v{version.versionNo}
          <small>授权复制本版游戏代码和公开贴图。改编作品保留来源，关闭后已创建的副本仍可使用。</small>
        </span>
      </label>
      {error && <p role="alert" className="error-inline">{error}</p>}
      <footer>
        <button type="button" className="button subtle" disabled={sending} onClick={() => modal.current?.close()}>
          {conflict ? '返回并刷新版本' : '取消'}
        </button>
        <button type="submit" className="button primary" disabled={sending || conflict}>
          <Icon name={pending ? 'search' : 'publish'} />
          {pending ? (sending ? '正在核对…' : '核对大厅版本') : (sending ? '正在发布…' : '确认公开发布')}
        </button>
      </footer>
    </form>
  </dialog>;
}
