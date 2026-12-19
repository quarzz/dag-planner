import { useEffect, useRef, useState } from 'react'
import { localDay } from './domain/calendar'
import { openProject, parse, updateText } from './domain/yaml'
import { schedule } from './domain/schedule'
import type { Project } from './domain/model'
import { localStore, type Snapshot } from './storage'
import demo from './demo.yaml?raw'

export const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
function boot(today: string) {
  let saved: Snapshot | null = null
  try {
    saved = localStore.load()
    const text = saved?.text ?? demo
    const value = openProject(text, today)
    return { value, draft: saved?.draft, warning: '', migrated: value.text !== text }
  } catch (e) {
    return {
      value: parse(demo, today),
      draft: saved?.draft ?? saved?.text,
      warning: 'Could not restore project. ' + message(e),
    }
  }
}
function syntaxError(text: string | undefined, today: string) {
  if (text === undefined) return ''
  try {
    parse(text, today)
    return ''
  } catch (e) {
    return message(e)
  }
}
export function useProject() {
  const [today, setToday] = useState(() => localDay(new Date()))
  const [initial] = useState(() => boot(today))
  const [value, setValue] = useState(initial.value)
  const [draft, setDraft] = useState(initial.draft)
  const [error, setError] = useState(() => syntaxError(initial.draft, today))
  const [warning, warn] = useState(initial.warning)
  const [notice, notify] = useState('')
  const undo = useRef<string[]>([]),
    redo = useRef<string[]>([])
  const lastTyped = useRef(0)
  useEffect(() => {
    if (initial.migrated) save({ text: initial.value.text, draft: initial.draft })
  }, [initial])
  useEffect(() => {
    const refresh = () => setToday(localDay(new Date()))
    const timer = setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  useEffect(() => {
    setValue((old) => ({ ...old, plan: schedule(old.project, today) }))
  }, [today])
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => notify(''), 5500)
    return () => clearTimeout(id)
  }, [notice])
  useEffect(() => {
    if (!warning && draft === undefined) return
    function before(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', before)
    return () => window.removeEventListener('beforeunload', before)
  }, [warning, draft])
  function save(snapshot: Snapshot) {
    try {
      localStore.save(snapshot)
      warn('')
    } catch {
      warn('Local save failed. Export your work before closing.')
    }
  }
  function apply(text: string, kind: 'visual' | 'source' | 'history' | 'replace') {
    const next = parse(text, today)
    const now = Date.now()
    if (kind !== 'history' && value.text !== text) {
      if (kind !== 'source' || now - lastTyped.current > 750)
        undo.current = [...undo.current.slice(-99), value.text]
      redo.current = []
    }
    lastTyped.current = kind === 'source' ? now : 0
    setValue(next)
    setDraft(undefined)
    setError('')
    notify('')
    save({ text })
  }
  function source(text: string) {
    try {
      apply(text, 'source')
    } catch (e) {
      setError(message(e))
      setDraft(text)
      save({ text: value.text, draft: text })
    }
  }
  function change(fn: (p: Project) => Project) {
    try {
      if (draft !== undefined)
        throw Error('Fix or discard the invalid source draft before editing the graph.')
      const project = fn(value.project)
      apply(updateText(value.text, project), 'visual')
      if (
        project.start !== value.project.start &&
        value.plan.done.some((id) => project.tasks[id] && !project.tasks[id].completed)
      ) {
        notify(`Task reopened. Planned start updated to ${project.start}.`)
      }
      return true
    } catch (e) {
      notify(message(e))
      return false
    }
  }
  function travel(back: boolean) {
    if (draft !== undefined) {
      notify('Use Undo in the source editor or discard the invalid draft.')
      return
    }
    const from = back ? undo : redo,
      to = back ? redo : undo
    const text = from.current.pop()
    if (text === undefined) return
    to.current.push(value.text)
    apply(text, 'history')
  }
  return {
    ...value,
    today,
    source,
    draft,
    error,
    warning,
    notice,
    notify,
    change,
    travel,
    canUndo: !!undo.current.length,
    canRedo: !!redo.current.length,
    replace: (text: string) => apply(text, 'replace'),
    discard: () => apply(value.text, 'history'),
  }
}
