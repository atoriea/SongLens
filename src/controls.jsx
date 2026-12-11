import { useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal, flushSync } from 'react-dom';
import { AnimateUIProvider } from '@animate-ui/react/provider';
import { Button } from '@animate-ui/react/primitives/buttons/button';
import { Select } from '@animate-ui/react/primitives/base-ui/select';
import { Toast } from '@animate-ui/react/primitives/base-ui/toast';
import { CSPProvider } from '@base-ui/react/csp-provider';
import { translate } from './i18n.cjs';

const languageNames = { en: 'English', ko: '한국어', ja: '日本語' };
const settingsErrors = new Set(['shortcut', 'duplicate', 'conflict', 'invalid']);

function SettingSelect({ name, label, options, value, onChange }) {
  return <div className="setting">
    <label id={name + '-label'} htmlFor={name + '-trigger'}>{label}</label>
    <Select.Root name={name} items={options} value={value} onValueChange={next => onChange(name, next)}>
      <Select.Trigger id={name + '-trigger'} aria-labelledby={name + '-label ' + name + '-value'} className="select-trigger">
        <Select.Value id={name + '-value'} /><Select.Icon className="select-chevron" aria-hidden="true" />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner className="select-positioner" align="end" sideOffset={5} alignItemWithTrigger={false}>
          <Select.Popup className="select-popup">
            <Select.List>{options.map(option => <Select.Item className="select-option" key={option.value} value={option.value}>
              <Select.ItemText>{option.label}</Select.ItemText>
              <Select.ItemIndicator className="option-check">✓</Select.ItemIndicator>
            </Select.Item>)}</Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  </div>;
}

function Shortcut({ name, label, title, value, active, editing, invalid, onEdit, onChange, t }) {
  const input = useRef(null);
  useLayoutEffect(() => {
    if (editing) {
      input.current.focus();
      input.current.select();
    }
  }, [editing]);
  const display = active ? active.replaceAll('+', ' · ') : t('assignShortcut');
  return <div className="setting">
    <label htmlFor={editing ? name : name + '-edit'}>{label}</label>
    {editing ? <>
      <input ref={input} id={name} name={name} value={value} onChange={e => onChange(name, e.target.value)}
        aria-invalid={invalid || undefined} aria-label={t('shortcutLabel', label)} aria-describedby={name + '-current'}
        maxLength={64} spellCheck={false} autoComplete="off" />
      <small id={name + '-current'}>{active && active !== value ? t('currentShortcut', active) : t('enterKeys')}</small>
    </> : <Button type="button" className="shortcut-edit" id={name + '-edit'} title={title} aria-label={title + ' ' + display} onClick={onEdit}>{display}</Button>}
  </div>;
}

function Toggle({ name, label, value, hint, onChange }) {
  return <label className="setting toggle"><span>{label}</span>
    <input name={name} type="checkbox" checked={value} aria-describedby={hint ? name + '-hint' : undefined}
      onChange={event => onChange(name, event.target.checked)} />
    {hint && <small id={name + '-hint'}>{hint}</small>}
  </label>;
}

function Feedback({ t }) {
  const { toasts } = Toast.useToastManager();
  return <Toast.Viewport className="feedback-viewport" aria-label={t('notifications')}>
    {toasts.map(toast => <Toast.Root toast={toast} key={toast.id} className="feedback-toast">
      <Toast.Content className="feedback-content">
        <svg className="feedback-icon" viewBox="0 0 20 20" aria-hidden="true">
          {toast.type === 'error'
            ? <><circle cx="10" cy="10" r="7.5" /><path d="M10 6.3v4.1m0 3h.01" /></>
            : <path d="m3.5 10 4.1 4.1 8.9-8.8" />}
        </svg>
        <Toast.Title className="feedback-title">{toast.title}</Toast.Title>
        {toast.type === 'error' && <Toast.Close className="feedback-close" aria-label={t('dismiss')}>×</Toast.Close>}
      </Toast.Content>
    </Toast.Root>)}
  </Toast.Viewport>;
}

function SettingsForm({ model, t }) {
  const [draft, setDraft] = useState(() => ({ ...model.settings, startAtLogin: model.startAtLogin === true }));
  const [editing, setEditing] = useState({});
  const [invalid, setInvalid] = useState(null);
  const [pending, setPending] = useState(false);
  const form = useRef(null);
  const toast = Toast.useToastManager();
  const toastId = 'settings-save-feedback';
  useLayoutEffect(() => {
    setDraft({ ...model.settings, startAtLogin: model.startAtLogin === true });
  }, [model.settings, model.startAtLogin]);
  function change(name, value) {
    setDraft(current => ({ ...current, [name]: value }));
    setInvalid(null);
    toast.close(toastId);
  }
  async function save(event) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    try {
      const result = await window.songLens.saveSettings(draft);
      if (result.ok) {
        setEditing({});
        setInvalid(null);
        toast.add({ id: toastId, type: 'success', title: translate(result.locale ?? model.locale, 'saved'), timeout: 2600 });
      } else {
        if (result.field) {
          flushSync(() => {
            setEditing(current => ({ ...current, [result.field]: true }));
            setInvalid(result.field);
          });
          form.current?.elements.namedItem(result.field)?.focus();
        }
        toast.add({ id: toastId, type: 'error', title: t(settingsErrors.has(result.error) ? result.error : 'saveFailed'), priority: 'high', timeout: 0 });
      }
    } catch {
      toast.add({ id: toastId, type: 'error', title: t('saveFailed'), priority: 'high', timeout: 0 });
    } finally {
      setPending(false);
    }
  }
  const select = (name, label, options) => <SettingSelect {...{name, label, options}} value={draft[name]} onChange={change} />;
  const toggle = (name, label, hint) => <Toggle {...{name, label, hint}} value={draft[name]} onChange={change} />;
  const shortcut = (name, label, title) => <Shortcut {...{name, label, title, t}} value={draft[name]} active={model.shortcuts[name]}
    editing={editing[name]} invalid={invalid === name} onChange={change} onEdit={() => setEditing(current => ({ ...current, [name]: true }))} />;
  const durationOptions = [6, 8, 10, 12].map(value => ({ value, label: t('seconds', value) }));
  const positionOptions = ['top', 'center'].map(value => ({ value, label: t(value) }));
  const appLanguages = [{ value: 'auto', label: t('auto') }, ...Object.entries(languageNames).map(([value, label]) => ({ value, label }))];
  const languageOptions = [{ value: 'auto', label: t('lyricsAuto') }, ...['ja', 'ko', 'en', 'zh'].map(value => ({ value, label: languageNames[value] || t('chinese') }))];
  return <form ref={form} id="settings-form" onSubmit={save}>
    <div className="settings-grid">
      <div className="settings-group">
        {shortcut('openShortcut', t('openPanel'), t('editOpen'))}
        {shortcut('searchShortcut', t('searchNow'), t('editSearch'))}
        {select('captureSeconds', t('duration'), durationOptions)}
        {select('position', t('position'), positionOptions)}
        {select('appLanguage', t('appLanguage'), appLanguages)}
        {model.startAtLogin != null && toggle('startAtLogin', t('login'))}
      </div>
      <div className="settings-group">
        {toggle('lyricsFallback', t('lyricsFallback'), t('lyricsHint'))}
        {select('lyricsLanguage', t('lyricsLanguage'), languageOptions)}
        {toggle('hideOnBlur', t('hideOnBlur'))}
        {toggle('searchOnOpen', t('searchOnOpen'))}
        {toggle('reduceMotion', t('reduceMotion'))}
      </div>
    </div>
    <div className="settings-footer"><Feedback t={t} />
      <Button className="primary" id="settings-save" type="submit" disabled={pending}>{t('save')}</Button>
    </div>
  </form>;
}

function TrackActions({ track, t }) {
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState('');
  async function copy() {
    try {
      if (await window.songLens.copyTrack()) {
        setCopied(true);
        setMessage('copiedDetail');
      }
    } catch { setMessage('copyFailed'); }
  }
  async function open() {
    try { await window.songLens.openTrack(); }
    catch { setMessage('openFailed'); }
  }
  return <>
    {track.songPage && <Button className="quiet" type="button" id="open-track" onClick={open}>
      {track.source === 'lyrics' ? 'Apple Music' : 'Shazam'} <span aria-hidden="true">↗</span>
    </Button>}
    <Button className="quiet" type="button" id="copy-track" onClick={copy}>{copied ? t('copied') : t('copy')}</Button>
    <span className="visually-hidden" role="status">{message && t(message)}</span>
  </>;
}

const updateMessages = {
  checking: 'updateChecking', latest: 'updateLatest', downloading: 'updateDownloading',
  ready: 'updateReady', installing: 'updateInstalling', error: 'updateError', installError: 'updateInstallError',
};

function UpdateSettings({ update, busy, t }) {
  if (!update || update.phase === 'disabled') return null;
  const { phase, version, nextVersion, percent } = update;
  const ready = phase === 'ready';
  const working = ['checking', 'downloading', 'installing'].includes(phase);
  const status = updateMessages[phase];
  return <section className="setting update-setting" aria-labelledby="update-label">
    <div>
      <h2 id="update-label">{t('updates')}</h2>
      <p>{t('updateVersion', version)}</p>
    </div>
    <Button type="button" className="select-trigger" id="update-action"
      disabled={working || (ready && busy)}
      onClick={() => ready ? window.songLens.restartToUpdate() : window.songLens.checkUpdate()}>
      {t(ready ? 'updateRestart' : 'updateCheck')}
    </Button>
    {status && <small role="status">{t(status, nextVersion, percent)}</small>}
    {phase === 'installError' && <Button type="button" className="quiet update-releases" onClick={() => window.songLens.openReleases()}>
      {t('updateReleases')} <span aria-hidden="true">↗</span>
    </Button>}
  </section>;
}

function IconButton({ id, label, children, ...props }) {
  return <Button className="icon-button" type="button" id={id} aria-label={label} title={label} {...props}>{children}</Button>;
}

function slot(id, element) {
  return createPortal(element, document.getElementById(id));
}

function Controls({ surface, view, busy, match, preferences, scan, update }) {
  const settingsOpen = view === 'settings';
  const desktop = surface === 'desktop';
  const t = (key, ...values) => translate(preferences?.locale ?? 'en', key, ...values);
  return <CSPProvider disableStyleElements><AnimateUIProvider reducedMotion={preferences?.settings.reduceMotion ? 'always' : 'user'}>
    {slot('window-actions', desktop ? <>
      <IconButton id="open-overlay" label={t('openPanel')} onClick={() => window.songLens.openOverlay()}><span className="panel-icon" aria-hidden="true" /></IconButton>
      <IconButton id="show-settings" label={t('settings')} aria-pressed={settingsOpen} onClick={() => window.songLens.view(settingsOpen ? 'home' : 'settings')}><span className="settings-icon" aria-hidden="true" /></IconButton>
    </> : <IconButton id="hide-overlay" label={t('closePanel')} onClick={() => window.songLens.hide()}><span aria-hidden="true">×</span></IconButton>)}
    {slot('scan-slot', <Button id="scan" className="primary scan" type="button" data-action={busy ? 'cancel' : 'start'} onClick={scan}>
      <span className="listen-icon" aria-hidden="true"><i/><i/><i/></span>{busy ? t('cancel') : match ? t('again') : t('find')}
    </Button>)}
    {match && slot('track-actions', <TrackActions track={match} t={t} />)}
    {desktop && settingsOpen && slot('back-slot', <IconButton id="settings-back" label={t('back')} onClick={() => window.songLens.view('home')}><span aria-hidden="true">‹</span></IconButton>)}
    {desktop && settingsOpen && preferences && slot('settings-controls', <>
      <Toast.Provider limit={1} progressBar={false}><SettingsForm model={preferences} t={t} /></Toast.Provider>
      <UpdateSettings update={update} busy={busy} t={t} />
    </>)}
  </AnimateUIProvider></CSPProvider>;
}

export function mountControls(surface, scan) {
  const root = createRoot(document.getElementById('controls-root'));
  let state = { surface, scan, view: 'home', busy: false, match: null };
  function update(next) {
    state = { ...state, ...next };
    // Recognition measures the button before and after each phase to animate its new position.
    flushSync(() => root.render(<Controls {...state} />));
  }
  update({});
  return update;
}
