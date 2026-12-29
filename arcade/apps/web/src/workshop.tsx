import { useLayoutEffect, useRef, useState } from 'react';
import { controlsFor, dialLabel, levelTypes, openingTitle, validChanges } from '@arcadeforge/contracts';
import type { DialKey, DialValues, RequirementCheck, Workshop } from '@arcadeforge/contracts';
import { Icon } from './icons.js';
import { readSession, writeSession } from './create-session.js';

interface Draft {
  edits: DialValues;
  version: string;
  original: boolean;
  open: boolean;
}
interface Source {
  id: string;
  versionNo: number;
  workshop?: Workshop | null;
  requirements?: RequirementCheck[] | null;
}
export function useTuning(key: string, version?: Source) {
  const [draft, setDraft] = useState<Draft>();
  const enabled = version?.workshop;
  const identity = version?.id;
  const cache = key + ':controls:' + identity;
  const current = draft && identity === draft.version ? draft : undefined;
  useLayoutEffect(() => {
    if (!identity || !enabled) {
      setDraft(undefined);
      return;
    }
    const cached = readSession<DialValues>(cache);
    const edits = cached && validChanges(enabled, cached) ? cached : {};
    setDraft((d) =>
      d?.version === identity ? d : { edits, version: identity, original: false, open: Object.keys(edits).length > 0 },
    );
  }, [cache, identity, enabled]);
  const edits = current?.edits ?? {};
  const count = Object.keys(edits).length;
  function change(key: DialKey, value: number | string) {
    if (!enabled || !current) return;
    const next = { ...edits, [key]: value };
    if (enabled.values[key] === value) delete next[key];
    if (!validChanges(enabled, next)) return;
    writeSession(cache, next);
    setDraft({ ...current, original: false, edits: next });
  }
  function clear() {
    writeSession(cache, null);
    setDraft((d) => (d?.version === identity && d ? { ...d, edits: {}, original: false } : d));
  }
  function show(open: boolean) {
    setDraft((d) => (d ? { ...d, open, original: false } : d));
  }
  return {
    enabled,
    count,
    edits,
    values: current?.original ? undefined : edits,
    original: current?.original,
    open: current?.open,
    change,
    clear,
    show,
    swap: () => setDraft((d) => (d ? { ...d, original: !d.original } : d)),
  };
}

export function RuleList({ version, previous }: { version: Source; previous?: Source }) {
  const checks = version.requirements;
  const base = previous?.workshop;
  const workshop = version.workshop;
  const differences =
    base && workshop && base.kind === workshop.kind
      ? controlsFor(workshop).filter(
          ({ key }) => base.values[key] !== undefined && base.values[key] !== workshop.values[key],
        )
      : [];
  if (!checks?.length) return null;
  return (
    <details className="rule-list">
      <summary>
        <Icon name="check" size={16} />
        玩法核对
        {differences.length > 0 && (
          <span>
            与 v{previous?.versionNo} 相比 · {differences.length} 项调整
          </span>
        )}
      </summary>
      {differences.length > 0 && base && workshop && (
        <dl className="rule-changes">
          {differences.map(({ key, label }) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd>
                {dialLabel(key, base.values[key]!)} → {dialLabel(key, workshop.values[key]!)}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <dl>
        {checks.map((c) => (
          <div key={c.label} data-status={c.state}>
            <dt>{c.label}</dt>
            <dd>
              {c.detail}
              {c.state === 'adjusted' && <small>已校正</small>}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function TitleField({
  value,
  disabled,
  change,
}: {
  value: string;
  disabled: boolean;
  change: (title: string) => void;
}) {
  const [text, setText] = useState<string>();
  const composing = useRef(false);
  function edit(raw: string) {
    setText(raw);
    const name = raw.trim();
    if (!composing.current && openingTitle.safeParse(name).success) change(name);
  }
  return (
    <input
      type="text"
      name="title"
      id="dial-title"
      autoComplete="off"
      maxLength={24}
      disabled={disabled}
      value={text ?? value}
      onChange={(e) => edit(e.target.value)}
      onCompositionStart={() => {
        composing.current = true;
      }}
      onCompositionEnd={(e) => {
        composing.current = false;
        edit(e.currentTarget.value);
      }}
      onBlur={() => {
        composing.current = false;
        setText(undefined);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur();
      }}
    />
  );
}

export function TunePanel({
  tuning,
  version,
  busy,
  saveBlocked,
  error,
  save,
  close,
}: {
  tuning: ReturnType<typeof useTuning>;
  version: Source;
  busy: boolean;
  saveBlocked: string;
  save: () => void;
  close: () => void;
  error?: string;
}) {
  const first = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    first.current?.focus({ preventScroll: true });
  }, []);
  const { enabled: workshop, edits, change, original, count } = tuning;
  if (!workshop) return null;
  const controls = controlsFor(workshop);
  return (
    <section
      id="tune-panel"
      className="tune-panel"
      aria-label="边玩边调"
      onKeyDown={(event) => {
        if (event.key === 'Escape') close();
      }}
    >
      <header className="studio-panel-header">
        <h2>
          <Icon name="tune" />
          边玩边调
          <span className="tune-total" aria-hidden="true">共 {controls.length} 项</span>
        </h2>
        <button ref={first} className="button subtle" onClick={close}>
          <Icon name="chat" size={16} />
          回到对话
        </button>
      </header>
      <div className="tune-body" role="region" aria-label={`可调参数，共 ${controls.length} 项`} tabIndex={0}>
        <div className="tune-summary">
          <strong>{levelTypes[workshop.kind]}</strong>
          <span>共 {controls.length} 项 · 基于 v{version.versionNo}</span>
        </div>
        <p>调整后立即重开本局。保存时会试玩并检查新版本。</p>
        {error && (
          <div className="error-inline" role="alert">
            {error}
          </div>
        )}
        <div className="tune-list">
          {controls.map((field) => {
            const { key, label } = field;
            const base = workshop.values[key]!;
            const value = edits[key] ?? base;
            const changed = value !== base;
            const testId = 'dial-' + key;
            return (
              <div className="tune-row" key={key} data-changed={changed || undefined}>
                <label htmlFor={testId}>
                  {label}
                  {changed && <small>原为 {dialLabel(key, base)}</small>}
                </label>
                {'text' in field ? (
                  <TitleField value={String(value)} disabled={busy} change={(name) => change(key, name)} />
                ) : 'choices' in field ? (
                  <select
                    id={testId}
                    name={key}
                    value={value}
                    disabled={busy}
                    onChange={(e) => change(key, typeof base === 'number' ? Number(e.target.value) : e.target.value)}
                  >
                    {Object.entries(field.choices).map(([value, text]) => (
                      <option
                        key={value}
                        value={value}
                        disabled={
                          !validChanges(workshop, { ...edits, [key]: typeof base === 'number' ? Number(value) : value })
                        }
                      >
                        {text}
                      </option>
                    ))}
                  </select>
                ) : (
                  <>
                    <input
                      id={testId}
                      name={key}
                      type="range"
                      min={field.min}
                      max={field.max}
                      step={field.step}
                      value={value}
                      disabled={busy}
                      aria-valuetext={dialLabel(key, value)}
                      onChange={(e) => change(key, e.target.valueAsNumber)}
                    />
                    <output htmlFor={testId}>{dialLabel(key, value)}</output>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <footer>
        <div className="tune-compare">
          <button
            type="button"
            className="button subtle"
            aria-pressed={Boolean(original)}
            onClick={tuning.swap}
            disabled={!count || busy}
          >
            <Icon name="eye" size={16} />
            {original ? '看调整效果' : '对比原稿'}
          </button>
          <button type="button" className="button text-button" disabled={!count || busy} onClick={tuning.clear}>
            <Icon name="restore" size={16} />
            恢复原稿
          </button>
        </div>
        <button
          className="button primary tune-save"
          disabled={!count || busy || original || !!saveBlocked}
          onClick={save}
        >
          <Icon name="check" />
          {saveBlocked || '保存为新版本' + (count > 0 ? ' · ' + count + ' 项' : '')}
        </button>
      </footer>
    </section>
  );
}
