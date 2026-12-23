import { useState, useEffect, type ReactNode } from 'react'
import { ArrowLeft, CheckCircle2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api, message } from '../api'
import { model } from '../../../../packages/shared/partners'
import { shares } from '../../../../packages/shared/rules'
import type { Viewer } from '../../../../packages/shared'
import './partners.css'

export type Props = { viewer: Viewer; refresh: () => Promise<void> }
export const date = (value: string, zone?: string) =>
  new Date(value).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: zone,
  })
export const titleCase = (text: string) =>
  text
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/^./, (s) => s.toUpperCase())
export function useRemote<T>(path: string) {
  const [item, setItem] = useState<{ path: string; value: T }>()
  const [error, setError] = useState('')
  const [version, reload] = useState(0)
  useEffect(() => {
    let live = true
    setError('')
    void api<T>(path)
      .then((value) => {
        if (live) setItem({ path, value })
      })
      .catch((e) => {
        if (live) {
          setItem(undefined)
          setError(message(e))
        }
      })
    return () => {
      live = false
    }
  }, [path, version])
  const retry = () => reload((v) => v + 1)
  return {
    data: item?.path === path ? item.value : undefined,
    retry,
    loading: error ? (
      <p className="error" role="alert">
        {error}
        <button className="text-btn" onClick={retry}>
          Retry
        </button>
      </p>
    ) : (
      <p>Loading…</p>
    ),
  }
}

export function DirectoryLink() {
  return (
    <Link className="text-btn" to="/partners">
      <ArrowLeft size={17} />
      Back to directory
    </Link>
  )
}
export function Field({
  id,
  label,
  initial = '',
  max = 80,
  required = false,
  long = false,
  help,
}: {
  id: string
  label: string
  initial?: string
  max?: number
  required?: boolean
  long?: boolean
  help?: string
}) {
  const attrs = { name: id, defaultValue: initial, maxLength: max, required }
  return (
    <label className="field">
      <span>{label}</span>
      {long ? <textarea rows={3} {...attrs} /> : <input {...attrs} />}
      {help && <small>{help}</small>}
    </label>
  )
}
export function Feedback({ error, notice }: { error?: string; notice?: string }) {
  return error ? (
    <p role="alert" className="error">
      {error}
    </p>
  ) : notice ? (
    <p role="status" className="success">
      <CheckCircle2 size={18} />
      {notice}
    </p>
  ) : null
}
export function Confirm({
  title,
  action,
  close,
  children,
}: {
  title: string
  action: () => Promise<void>
  close: () => void
  children?: ReactNode
}) {
  const [err, setErr] = useState(''),
    [waiting, setWaiting] = useState(false)
  return (
    <div className="confirm team-stack" role="group" aria-label="Confirm change">
      <strong>{title}</strong>
      {children}
      <Feedback error={err} />
      <div className="team-actions">
        <button className="secondary" disabled={waiting} onClick={close}>
          Cancel
        </button>
        <button
          className="primary"
          disabled={waiting}
          onClick={async () => {
            setWaiting(true)
            try {
              await action()
              close()
            } catch (e) {
              setErr(message(e))
            } finally {
              setWaiting(false)
            }
          }}
        >
          Confirm
        </button>
      </div>
    </div>
  )
}
export function useUnsaved(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    function leave(e: MouseEvent) {
      if (
        e.ctrlKey ||
        e.shiftKey ||
        e.metaKey ||
        !(e.target instanceof Element) ||
        !e.target.closest('a[href]:not([href^="#"]),button.logout')
      )
        return
      if (!window.confirm('Discard unsaved changes and leave this page?')) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    document.addEventListener('click', leave, true)
    window.addEventListener('beforeunload', warn)
    return () => {
      document.removeEventListener('click', leave, true)
      window.removeEventListener('beforeunload', warn)
    }
  }, [dirty])
}

export function Explanation() {
  return (
    <div className="model-copy team-stack">
      <p>
        Revty is a proof of concept. All financial distributions are simulated. Financial transparency
        means everyone should be able to understand the numbers behind their share.
      </p>
      <p>First subtract operating expenses from revenue. Only positive profit is shared.</p>
      <ul>
        {[
          [shares.owner, 'Ownership'],
          [shares.reserve, 'Growth and emergency reserve'],
          [shares.workers, 'Working partners'],
        ].map(([value, label]) => (
          <li key={label}>
            <b>{value}%</b>
            {label}
          </li>
        ))}
      </ul>
      <p>
        Every accepted working hour has equal weight. Each person receives their share of the worker pool
        based on their fraction of total accepted working time. Managers have no premium. An owner who
        works earns a labor share separately from ownership.
      </p>
      <div className="team-tip">
        <b>A simple month</b>
        <p>
          Sales of $1,500 minus $500 in costs leave $1,000. Ownership receives ${shares.owner * 10},
          reserve ${shares.reserve * 10} and workers ${shares.workers * 10}. A partner with 10 of 100
          hours receives ${shares.workers} for work.
        </p>
      </div>
      <p>
        There is no guaranteed minimum or artificial earnings ceiling. Compensation can be zero. Workers
        never share operating losses.
      </p>
      <small>
        Model {model.modelVersion} · Explanation {model.explanationVersion}
      </small>
    </div>
  )
}
export const reviewText = 'I have reviewed and understand the simulated compensation model.'
export const infoText =
  'This records your review for information only. It creates no employment agreement, waiver of rights or legal authorization.'
