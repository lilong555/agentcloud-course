import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { harborGameId } from '@arcadeforge/contracts';
import { Icon } from './icons.js';
import { portraits } from './roles.js';
import studio from './art/workshop.webp';
import sketch from './art/harbor.png';
import original from './art/record-star.webp';
import draft from './art/record-draft.webp';
import before from './art/record-mail.webp';
import after from './art/record-repair.webp';
import './making.css';

// Published classroom evidence, ordered for a narrated playback. The author links
// still go through the normal login, ownership and preview checks.
const first = '/create/' + harborGameId + '?job=ba134552-aacb-45b1-835f-c9e079c2b844';
const second = '/create/' + harborGameId + '?job=2614c79e-dd20-42dd-a1c1-05a9b04d2ed2';
const mail = '/create/bf0f4f65-d5ea-41b5-b99c-e1533a30f7fb?job=083033e1-13a5-4036-9973-68b63a91f5dd';
const scenes = [
  {
    role: '主创', portrait: portraits.lead, color: '#ffce67', game: '点亮星港', name: '接收玩法',
    title: '给招新摊位做个游戏',
    copy: '30 秒内点亮 5 座灯塔，误点也保留分数。主创把这份玩法单交给设计和实现成员。',
    image: sketch, alt: '点亮星港的海湾插画', result: '星港首稿', note: '14 次交接', to: first,
  },
  {
    role: '设计', portrait: portraits.design, color: '#78f3d5', game: '点亮星港', name: '确定规则',
    title: '第一座灯塔，放在正中央',
    copy: '接下来每座灯塔都换个位置。浏览器点下画面中心，首局得 1 分，重开再点也得 1 分。',
    image: original, alt: '星港 30 秒版点亮中央灯塔后，进度为 1/5', result: '点击中心', note: '得 1 分', to: first,
  },
  {
    role: '实现', portrait: portraits.builder, color: '#d6a6ff', game: '点亮星港', name: '修改时长',
    title: '再给新手 15 秒',
    copy: '实现成员把新稿改为 45 秒。把新规则留在工位里试玩，大厅里的玩家继续玩 30 秒版。',
    image: draft, alt: '星港 45 秒草稿的开始画面', result: '大厅 30 秒', note: '草稿 45 秒', to: second,
  },
  {
    role: '试玩', portrait: portraits.tester, color: '#94ccff', game: '云端邮差', name: '发现问题',
    title: '邮差往右飞，得分了吗？',
    copy: '切到第二个工位。浏览器按下右方向键，预期收到至少 1 分。画面动了，分数却没有上报。',
    image: before, alt: '云端邮差首次检查，向右操作后没有收到得分', result: '按下 →', note: '尚未上报', to: mail,
  },
  {
    role: '修复', portrait: portraits.repair, color: '#ff9e83', game: '云端邮差', name: '再次验证',
    title: '修好后，同样的动作再试两局',
    copy: '修复成员根据失败记录修改游戏。浏览器再次按下右方向键，首局和重开各得 1 分，9 项检查全部通过。',
    image: after, alt: '云端邮差复验时的画面，顶部显示得 1 分', result: '首局 1 分', note: '重开 1 分', to: mail,
  },
];
const last = scenes.length - 1;

function Evidence({ index, close }: { index: number; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const views = index >= 3 ? [3, 4] : index === 2 ? [1, 2] : [index];
  return <dialog className="show-modal show-evidence" ref={dialog} aria-labelledby="evidence-title" onClose={close}>
    <header><h2 id="evidence-title">{index >= 3 ? '云端邮差 · 同一步操作的两轮检查' : index === 2 ? '点亮星港 · 两个版本' : scenes[index].title}</h2>
      <button className="button subtle" onClick={() => dialog.current?.close()} aria-label="关闭"><Icon name="close" /></button></header>
    <div className="evidence-grid">{views.map(i => <figure key={i}>
      <img src={scenes[i].image} alt={scenes[i].alt} width="640" height="400" />
      <figcaption>{index === 2 ? (i === 1 ? '大厅 · 30 秒版' : '工位 · 45 秒草稿') :
        ['星港主题插画', '中心灯塔 · 得到 1 分', '', '首次检查 · 右移后尚未收到分数', '修复复验 · 首局、重开各 1 分'][i]}</figcaption>
    </figure>)}</div>
    <p>{scenes[index].copy}</p>
    <a className="evidence-source" href="https://github.com/lilong555/agentcloud-course/blob/main/docs/evidence/arcade.json" target="_blank" rel="noreferrer">
      查看公开检查记录 <Icon name="expand" size={15} />
    </a>
  </dialog>;
}

export function MakingOf({ paused, returnToShow }: { paused: boolean; returnToShow: () => void }) {
  const [params, setParams] = useSearchParams();
  const number = Number(params.get('step')) - 1;
  const index = Number.isInteger(number) && number >= 0 && number <= last ? number : 0;
  const scene = scenes[index];
  const [playing, setPlaying] = useState(false);
  const [detail, setDetail] = useState(false);
  const visit = useCallback((i: number) => {
    setPlaying(false);
    const next = new URLSearchParams(params);
    next.set('step', String(i + 1));
    setParams(next, { replace: true });
  }, [params, setParams]);
  useEffect(() => {
    if (detail) return;
    function step(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, dialog, [contenteditable]')) return;
      const direction = event.key === 'ArrowRight' || event.key === 'PageDown' ? 1
        : event.key === 'ArrowLeft' || event.key === 'PageUp' ? -1 : 0;
      if (!direction) return;
      event.preventDefault();
      visit(Math.min(last, Math.max(0, index + direction)));
    }
    document.addEventListener('keydown', step);
    return () => document.removeEventListener('keydown', step);
  }, [index, visit, detail]);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (index === last) setPlaying(false);
      else {
        const next = new URLSearchParams(params);
        next.set('step', String(index + 2));
        setParams(next, { replace: true });
      }
    }, 6500);
    const halt = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange', halt);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', halt); };
  }, [index, params, playing, setParams]);
  const playback = playing ? '暂停回放' : index === last ? '重新播放' : index === 0 ? '播放全程' : '继续播放';
  return <section className="making" data-paused={paused} style={{ '--crew-color': scene.color } as CSSProperties}
    aria-labelledby="making-title">
    <div className="making-heading"><h1 id="making-title">游戏是怎么做出来的？</h1>
      <p>真实任务回放 <span>Qwen4-35B-A3B</span></p></div>
    <div className="making-body">
      <div className="workshop" role="group" aria-label="选择成员，查看对应的制作环节">
        <img className="workshop-room" width="560" height="315" src={studio} alt="" fetchPriority="high" />
        {scenes.map((item, i) => <button key={item.role} type="button" className="workshop-actor"
          style={{ left: (74 + i * 103) / 5.6 + '%', '--actor-tint': item.color } as CSSProperties}
          aria-label={item.role + ' · ' + item.name} aria-pressed={i === index} onClick={() => visit(i)}>
          <img width="72" height="68" src={item.portrait} alt="" draggable="false" />
          <strong>{item.role}</strong>
        </button>)}
      </div>
      <article className="reel-entry" aria-live={playing ? 'off' : 'polite'} aria-atomic="true">
        <div className="reel-caption"><span>{scene.game}</span><span>{scene.name}</span></div>
        <h2>{scene.title}</h2>
        <p>{scene.copy}</p>
        <button className="reel-shot" onClick={() => { setPlaying(false); setDetail(true); }}
          aria-label={index >= 3 ? '对照首次检查和复验画面' : index === 2 ? '对照两个游戏版本' : '放大查看画面'}>
          <img width="640" height="400" src={scene.image} alt={scene.alt} />
          <span>{scene.result}<b>{scene.note}</b></span><Icon name="fullscreen" size={19} />
        </button>
        <Link className="reel-source" to={scene.to} target="_blank" rel="noreferrer" onClick={() => setPlaying(false)}>
          作者工位 <Icon name="expand" size={16} /></Link>
      </article>
    </div>
    <footer className="reel-controls">
      <button className="button primary" onClick={() => {
        if (index === last && !playing) visit(0);
        setPlaying(!playing);
      }}><Icon name={playing ? 'pause' : 'play'} size={18} filled />{playback}</button>
      <div className="reel-track" role="group" aria-label="制作环节">{scenes.map((part, i) =>
        <button key={part.name} aria-label={part.name} aria-current={index === i ? 'step' : undefined}
          data-viewed={i <= index} onClick={() => visit(i)}><span>{part.name}</span></button>)}</div>
      <div className="reel-skip"><button className="button subtle" disabled={index === 0} onClick={() => visit(index - 1)}
        aria-label="上一幕" aria-keyshortcuts="ArrowLeft PageUp" title="上一幕（←）"><Icon name="back" /></button>
        <button className="button subtle" title={index === last ? '回到大屏' : '下一幕（→）'}
          aria-keyshortcuts={index === last ? undefined : 'ArrowRight PageDown'} onClick={() => index === last ? returnToShow() : visit(index + 1)}>
          {index === last ? '回到大屏' : '下一幕'}<Icon name="next" size={17} />
        </button>
      </div>
    </footer>
    {detail && <Evidence index={index} close={() => setDetail(false)} />}
  </section>;
}
