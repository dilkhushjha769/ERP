'use client'

import Link from 'next/link'
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'

type Row = { id: string; name: string; status: string | null }
type Config = {
  className: string
  attendanceDate: string
  students: Array<{ id: string; name: string }>
  statuses: string[]
  csrfToken: string
  ocrAvailable: boolean
  ocrMode?: 'local' | 'cloud' | 'off'
}
type Draft = { draftId: string; rows: Row[] }
type Session = { rows: Row[] }
type Feedback = { message: string; error?: boolean }

async function api<T>(path: string, options?: { token: string; body: unknown; type?: string; cloudConsent?: boolean }, signal?: AbortSignal): Promise<T> {
  const type = options?.type ?? 'application/json'
  const headers: Record<string, string> = options ? { 'Content-Type': type, 'X-Attendance-Token': options.token } : {}
  if (options?.cloudConsent) headers['X-Attendance-Cloud-Consent'] = '1'
  const response = await fetch(path, options ? {
    method: 'POST',
    headers,
    body: type === 'application/json' ? JSON.stringify(options.body) : options.body as File,
  } : { signal })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(typeof result.error === 'string' ? result.error : 'The request failed. Try again.')
  }
  return result
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'The service is unavailable. Try again.'
}

export default function Workspace() {
  const [config, setConfig] = useState<Config | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [sampleRows, setSampleRows] = useState<Row[] | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saved, setSaved] = useState<Row[] | null>(null)
  const [reviewed, setReviewed] = useState(false)
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [source, setSource] = useState('')
  const [feedback, setFeedback] = useState<Feedback>({ message: 'Loading the register…' })
  const cloud = config?.ocrMode === 'cloud'
  const filled = draft?.rows.filter(({ status }) => status).length ?? 0
  const ready = Boolean(config && !busy)
  const canSave = ready && draft && filled === draft.rows.length && filled > 0 && reviewed

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const settings = await api<Config>('/api/config', undefined, controller.signal)
        const session = await api<Session>('/api/attendance', undefined, controller.signal)
        if (controller.signal.aborted) return
        setConfig(settings)
        setSaved(session.rows)
        setFeedback({ message: '' })
      } catch (error) {
        if (!controller.signal.aborted) setFeedback({ message: errorMessage(error), error: true })
      }
    }
    void load()
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!file) {
      setPhotoUrl(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPhotoUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.currentTarget.files?.[0] ?? null
    event.currentTarget.value = ''
    setFile(null)
    setSampleRows(null)
    setDraft(null)
    setReviewed(false)
    setConsent(false)
    if (!chosen) return
    if (!['image/jpeg', 'image/png'].includes(chosen.type) || chosen.size === 0 || chosen.size > 4 * 1024 * 1024) {
      setSource('')
      setFeedback({ message: 'Choose a non-empty JPG or PNG up to 4 MB.', error: true })
      return
    }
    setFile(chosen)
    setSource(config?.ocrAvailable
      ? 'Photo selected. Choose Analyze photo to create a draft.'
      : 'Photo stays in this browser. You can enter attendance while viewing it.')
    setFeedback({ message: '' })
  }

  async function work(message: string, action: (settings: Config) => Promise<string>) {
    if (!config || busy) return
    setBusy(true)
    setFeedback({ message })
    try {
      setFeedback({ message: await action(config) })
    } catch (error) {
      setFeedback({ message: errorMessage(error), error: true })
    } finally {
      setBusy(false)
    }
  }

  function startDraft(mode: 'sample' | 'manual' | 'photo') {
    if (mode === 'photo' && (!file || !config?.ocrAvailable || (cloud && !consent))) return
    void work(mode === 'photo' ? 'Reading the register photo…' : 'Opening the class roster…', async (settings) => {
      const payload = await api<Draft>('/api/drafts', {
        token: settings.csrfToken,
        body: mode === 'photo' ? file : { [mode]: true },
        type: mode === 'photo' ? file?.type : undefined,
        cloudConsent: mode === 'photo' && cloud && consent,
      })
      setDraft(payload)
      setReviewed(false)
      if (mode === 'sample') {
        setFile(null)
        setConsent(false)
        setSampleRows(payload.rows)
        setSource('Sample mode uses preset rows.')
      }
      return 'Draft ready. Check each status before saving.'
    })
  }

  function updateRows(transform: (row: Row) => Row) {
    setDraft((previous) => previous && { ...previous, rows: previous.rows.map(transform) })
    setReviewed(false)
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSave || !draft) return
    void work('Saving attendance…', async (settings) => {
      const session = await api<Session>('/api/confirm', {
        token: settings.csrfToken,
        body: { draftId: draft.draftId, rows: draft.rows.map(({ id, status }) => ({ id, status })) },
      })
      setSaved(session.rows)
      setDraft(null)
      setReviewed(false)
      return 'Attendance saved for ' + settings.attendanceDate + '.'
    })
  }

  const sourceHint = source || (config?.ocrMode === 'local'
    ? 'Printed registers work best. Unclear marks stay blank for you to review.'
    : config?.ocrAvailable
      ? 'Use fictional paper registers in this demo.'
      : 'Photo reading is unavailable. You can preview a photo and enter marks manually.')

  return (
    <div className="attendance-workspace">
      <a className="skip" href="#main">Skip to content</a>
      <header className="topbar">
        <Link className="brand" href="/">
          <span className="brand-mark" aria-hidden> M </span>
          <span>Maple Grove <small>School workspace</small></span>
        </Link>
        <a className="header-link" href="#latest">Saved attendance</a>
        <span className="teacher">Teacher workspace</span>
      </header>
      <main id="main">
        <div className="intro">
          <p className="eyebrow">Teacher desk / Class register</p>
          <h1>Class attendance</h1>
          <p>Scan a paper register or fill in attendance yourself.</p>
        </div>
        <dl className="context">
          <div><dt>Class</dt><dd>{config?.className ?? '—'}</dd></div>
          <div><dt>Session date</dt><dd>{config?.attendanceDate ?? '—'}</dd></div>
          <div><dt>Roster</dt><dd>{config ? config.students.length + ' students' : '—'}</dd></div>
        </dl>
        <p className="notice">{cloud
          ? 'Use fictional paper registers only. Reading a photo sends it to the configured AI provider.'
          : config?.ocrMode === 'local'
            ? 'Fictional school data only. Photos are read on this computer.'
            : 'Fictional school data only. Use a sample register to try this workflow.'}</p>
        <section className="workflow" aria-label="Attendance workflow">
          <section className="panel capture" aria-labelledby="capture-title">
            <div className="section-title"><h2 id="capture-title">Register source</h2></div>
            <p className="muted">Use a clear photo with the entire paper register, class and date visible.</p>
            <div className="photo-stage">
              {photoUrl && file ? (
                // Local object URLs represent user-selected uploads.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoUrl} alt="Selected paper attendance register" />
              ) : sampleRows ? (
                <section className="sample-paper" aria-label="Fictional register">
                  <p>MAPLE GROVE SCHOOL</p>
                  <h3>Daily register</h3>
                  <p>{config?.className} · {config?.attendanceDate}</p>
                  <ul>{sampleRows.map((row) => <li key={row.id}><span>{row.name}</span><span>{row.status || 'Needs review'}</span></li>)}</ul>
                </section>
              ) : (
                <div className="photo-placeholder">
                  <label className="upload-label" htmlFor="register">Choose a register photo</label>
                  <small>JPG or PNG · up to 4 MB</small>
                </div>
              )}
            </div>
            <input id="register" type="file" accept="image/jpeg,image/png" aria-label="Choose register photo" disabled={!ready} onChange={chooseFile} />
            {cloud && <label className="ai-consent">
              <input type="checkbox" checked={consent} disabled={busy} onChange={(event) => setConsent(event.target.checked)} />
              I understand this photo will be sent to OpenAI for attendance analysis.
            </label>}
            <div className="capture-actions">
              <button className="primary" type="button" disabled={!ready || !config?.ocrAvailable || !file || (cloud && !consent)} onClick={() => startDraft('photo')}>Analyze photo</button>
              <button className="secondary" type="button" disabled={!ready} onClick={() => startDraft('manual')}>{saved?.length ? 'Edit saved attendance' : 'Enter manually'}</button>
              <button id="sample" className="secondary" type="button" disabled={!ready} onClick={() => startDraft('sample')}>Use sample register</button>
            </div>
            <p className="hint">{sourceHint}</p>
          </section>
          <section className="panel review" aria-labelledby="review-title">
            <div className="section-title"><h2 id="review-title">Review attendance</h2></div>
            <p className="muted">Compare every row with the register before confirming.</p>
            <form onSubmit={confirm}>
              {draft ? <fieldset disabled={busy}>
                <legend className="sr-only">Student attendance statuses</legend>
                <button className="secondary bulk-action" type="button" disabled={filled === draft.rows.length} onClick={() => updateRows((row) => row.status ? row : { ...row, status: 'Present' })}>Mark unfilled rows present</button>
                <div className="row row-labels" aria-hidden="true"><span>Student</span><span>Status</span></div>
                {draft.rows.map((row, index) => <div className="row" key={row.id}>
                  <label htmlFor={'student-' + index}>{row.name}</label>
                  <select id={'student-' + index} value={row.status ?? ''} required onChange={(event) => {
                    const status = event.target.value || null
                    updateRows((entry) => entry.id === row.id ? { ...entry, status } : entry)
                  }}>
                    <option value="">Needs review</option>
                    {config?.statuses.map((status) => <option key={status}>{status}</option>)}
                  </select>
                </div>)}
                <label className="ack"><input type="checkbox" checked={reviewed} required onChange={(event) => setReviewed(event.target.checked)} /> I checked each status against the register.</label>
              </fieldset> : <p className="empty">Analyze a photo or enter attendance manually to start reviewing the class.</p>}
              <div className="review-actions">
                <p className="hint" aria-live="polite">{draft ? filled + ' of ' + draft.rows.length + ' statuses selected' : ''}</p>
                <button className="primary" type="submit" disabled={!canSave}>Confirm and save</button>
              </div>
            </form>
          </section>
        </section>
        <p id="feedback" role="status" aria-live="polite" data-error={Boolean(feedback.error)}>{feedback.message}</p>
        <section id="latest" className="panel latest" aria-labelledby="latest-title">
          <div className="section-title"><h2 id="latest-title">Saved attendance</h2><p className="hint">Current session</p></div>
          {saved?.length ? <ul id="saved-rows">{saved.map((row) => <li key={row.id}><span>{row.name || config?.students.find(({ id }) => id === row.id)?.name || row.id}</span><strong>{row.status}</strong></li>)}</ul>
            : <p className="muted">{saved ? 'Attendance has not been saved for this session.' : 'Checking for saved attendance…'}</p>}
        </section>
      </main>
    </div>
  )
}

