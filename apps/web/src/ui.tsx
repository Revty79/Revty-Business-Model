import { useState, type FormEvent, type ReactNode } from 'react'
import { Eye, EyeOff, FlaskConical, Moon, Sun } from 'lucide-react'
import { message } from './api'

export function Brand() {
  return (
    <div className="brand flex items-center gap-3">
      <img src="/revty.svg" width="42" height="42" alt="" />
      <div>
        Revty<span>Business Model</span>
      </div>
    </div>
  )
}
export function Simulation() {
  return (
    <span className="simulation">
      <FlaskConical size={16} />
      Simulation mode
    </span>
  )
}
export function Theme() {
  const [dark, setDark] = useState(document.documentElement.classList.contains('dark'))
  const Icon = dark ? Sun : Moon
  return (
    <button
      className="icon-button"
      aria-label={'Switch to ' + (dark ? 'light' : 'dark') + ' mode'}
      onClick={() => {
        document.documentElement.classList.toggle('dark', !dark)
        localStorage.setItem('appearance', dark ? 'light' : 'dark')
        setDark(!dark)
      }}
    >
      <Icon size={21} />
    </button>
  )
}
export function Avatar({ name }: { name: string }) {
  const words = name.split(/\s+/)
  return (
    <span aria-hidden className="avatar">
      {(words[0][0] + (words.length > 1 ? words.at(-1)![0] : '')).toUpperCase()}
    </span>
  )
}
export function Input({
  label,
  id,
  initial,
  type = 'text',
  auto,
  hint,
}: {
  label: string
  id: string
  initial?: string
  type?: string
  auto?: string
  hint?: string
}) {
  const [reveal, show] = useState(false)
  const hidden = type === 'password'
  const Icon = reveal ? EyeOff : Eye
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="relative">
        <input
          id={id}
          name={id}
          defaultValue={initial}
          type={reveal ? 'text' : type}
          autoComplete={auto ?? 'off'}
          required
          minLength={auto === 'new-password' ? 12 : 1}
          maxLength={id === 'invitation' ? 1024 : type === 'email' ? 254 : hidden ? 128 : 80}
          aria-describedby={hint ? id + '-help' : undefined}
          className={hidden ? 'secret' : ''}
        />
        {hidden && (
          <button
            className="icon-button"
            type="button"
            aria-label={(reveal ? 'Hide ' : 'Show ') + label.toLowerCase()}
            onClick={() => show(!reveal)}
          >
            <Icon size={19} />
          </button>
        )}
      </div>
      {hint && <small id={id + '-help'}>{hint}</small>}
    </div>
  )
}
export function NewPassword() {
  return (
    <>
      <Input
        id="password"
        label="New password"
        type="password"
        auto="new-password"
        hint="Use at least 12 characters."
      />
      <Input id="confirm" label="Confirm password" type="password" auto="new-password" />
    </>
  )
}
export function Form({
  children,
  action,
  label,
  success,
  reset = false,
}: {
  children: ReactNode
  action: (fields: Record<string, string>) => Promise<void>
  label: string
  success?: string
  reset?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const form = e.currentTarget
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>
    setBusy(true)
    setError('')
    setSaved(false)
    try {
      if ('confirm' in data) {
        if (data.password !== data.confirm) throw Error('The passwords do not match.')
        delete data.confirm
      }
      await action(data)
      if (reset) form.reset()
      setSaved(true)
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      onSubmit={submit}
      onChange={() => {
        setSaved(false)
        setError('')
      }}
    >
      {children}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {saved && success && (
        <p className="success" role="status">
          {success}
        </p>
      )}
      <button className="primary" disabled={busy}>
        {busy ? 'Please wait…' : label}
      </button>
    </form>
  )
}
