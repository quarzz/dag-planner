import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  CalendarRange,
  Check,
  ChevronDown,
  Clock3,
  CodeXml,
  Columns2,
  Download,
  FilePlus2,
  Flag,
  FolderOpen,
  Keyboard,
  Network,
  Plus,
  Redo2,
  Settings2,
  Undo2,
  X,
  BookOpen,
} from 'lucide-react'
import { useProject, message } from './useProject'
import { emptyProject } from './domain/model'
import { changeEdge, removeTask, setTask, setTaskLayer } from './domain/graph'
import { serialize, openProject } from './domain/yaml'
import { localDay } from './domain/calendar'
import { Graph } from './ui/Graph'
import { Order } from './ui/Order'
import { Details } from './ui/Details'
import { Days, Settings, TaskEditor, DeleteTask, Shortcuts } from './ui/Dialogs'
import { IconButton, date, type Selection, type Shared } from './ui/common'
import demo from './demo.yaml?raw'

const Source = lazy(() => import('./ui/Source'))
const modes = { Graph: Network, Split: Columns2, Source: CodeXml }
type Mode = keyof typeof modes
type Dialog = 'settings' | 'shortcuts' | 'delete' | 'task' | null

export default function App() {
  const state = useProject()
  const { plan, project, change, notify, error, today } = state
  const [mode, view] = useState<Mode>(error ? 'Source' : 'Graph')
  const [menu, showMenu] = useState(false)
  const [modal, open] = useState<Dialog>(null)
  const [editing, editor] = useState('')
  const [hovered, hover] = useState('')
  const [showDone, setDone] = useState(true)
  const [docked, dock] = useState(false)
  const [cardDock, setCardDock] = useState<'left' | 'right' | null>(null)
  const [picked, pick] = useState<Selection>(null)
  const [focus, pan] = useState<{ id: string }>()
  const file = useRef<HTMLInputElement>(null)
  const selection =
    picked &&
    project.tasks[picked.id] &&
    (!picked.from || project.tasks[picked.id].after?.includes(picked.from))
      ? picked
      : null
  const selected = selection && !selection.from ? selection.id : ''
  // Keep the first click target stationary during the double-click interval.
  useEffect(() => {
    if (!selected) {
      dock(false)
      setCardDock(null)
      return
    }
    if (modal || docked) return
    const handle = setTimeout(() => dock(true), 260)
    return () => clearTimeout(handle)
  }, [selected, modal, docked])
  function close() {
    open(null)
  }
  function reset() {
    pick(null)
    hover('')
    pan(undefined)
    showMenu(false)
    close()
  }
  function edit(id: string) {
    if (error) {
      notify('Resolve the invalid YAML draft first.')
      return
    }
    editor(id)
    open('task')
  }
  function select(s: Selection) {
    pick(s)
    if (s && project.tasks[s.id].completed) setDone(true)
  }
  function clickTask(id: string, side?: 'left' | 'right') {
    if (docked && selected === id) {
      select(null)
      return
    }
    if (!docked) setCardDock(side ?? null)
    select({ id })
    if (!side) pan({ id })
  }
  function toggle(id: string) {
    change((p) => {
      const task = { ...p.tasks[id] }
      if (task.completed) delete task.completed
      else task.completed = localDay(new Date())
      return setTask(p, id, task)
    })
  }
  function changeLayer(id: string, layer?: number) {
    if (change((p) => setTaskLayer(p, id, layer))) pan({ id })
  }
  function remove() {
    if (!selection) return
    const { id, from } = selection
    if (from) {
      if (change((p) => changeEdge(p, from, id, false))) reset()
    } else open('delete')
  }
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([state.draft ?? state.text], { type: 'application/yaml;charset=utf-8' }),
    )
    a.download = project.name + (error ? '-draft' : '') + '.yaml'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  function replace(text: string) {
    try {
      const next = openProject(text, today)
      if (
        !window.confirm(
          'Replace the current project with “' +
            next.project.name +
            '”? Export first to keep a copy. Any pending draft will be lost.',
        )
      )
        return
      state.replace(next.text)
      reset()
      view('Graph')
    } catch (e) {
      notify('Cannot import YAML. ' + message(e))
    }
  }
  function travel(back: boolean) {
    state.travel(back)
    hover('')
  }
  const shared: Shared = { plan, project, selection, select, hovered, hover, edit, toggle, change }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (modal) return
      const k = e.key.toLowerCase(),
        mod = e.ctrlKey || e.metaKey
      const target = e.target as HTMLElement
      if (mod && k === 's') {
        e.preventDefault()
        download()
        return
      }
      if (mod && k === 'o') {
        e.preventDefault()
        file.current?.click()
        return
      }
      if (k === 'escape') {
        reset()
        return
      }
      if (target.closest('input,textarea,select,[contenteditable=true]')) return
      if (mod && (k === 'z' || k === 'y')) {
        e.preventDefault()
        travel(k === 'z' && !e.shiftKey)
        return
      }
      if (mod || e.altKey || target.closest('.grip')) return
      if (k === 'n') {
        e.preventDefault()
        edit('')
      }
      if (k === '?') open('shortcuts')
      if (k === 'f') document.querySelector<HTMLButtonElement>('[data-fit]')?.click()
      if (k === 'enter' && selected && !target.closest('button')) edit(selected)
      if ((k === 'delete' || k === 'backspace') && selection) {
        e.preventDefault()
        remove()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const menuItem = (action: () => void) => () => {
    showMenu(false)
    action()
  }
  const source = (
    <Suspense fallback={<section className="source" />}>
      <Source
        text={state.draft ?? state.text}
        onChange={state.source}
        error={error}
        download={download}
        discard={() => {
          if (confirm('Discard invalid changes and restore the last valid YAML?')) state.discard()
        }}
      />
    </Suspense>
  )
  return (
    <main>
      <div className="toolbar">
        <div className="identity">
          <img width={30} height={30} alt="" src="./mark.svg" />
          <b>DAG Planner</b>
          <i />
          <button
            className="project-name"
            aria-expanded={menu}
            title="Project menu"
            onClick={() => showMenu(!menu)}
          >
            <span>{project.name}</span>
            <ChevronDown />
          </button>
        </div>
        <nav className="switch" aria-label="View">
          {(Object.keys(modes) as Mode[]).map((name) => {
            const Icon = modes[name]
            return (
              <button
                key={name}
                aria-pressed={mode === name}
                onClick={() => {
                  view(name)
                  reset()
                }}
              >
                <Icon />
                {name}
              </button>
            )
          })}
        </nav>
        <div className="tools">
          <span className="saved" title="Saved locally in this browser">
            {!state.warning && (
              <>
                <Check />
                {error ? 'Draft saved' : 'Saved'}
              </>
            )}
          </span>
          <IconButton
            title="Undo (⌘Z)"
            disabled={!state.canUndo || !!error}
            onClick={() => travel(true)}
          >
            <Undo2 />
          </IconButton>
          <IconButton
            title="Redo (⇧⌘Z)"
            disabled={!state.canRedo || !!error}
            onClick={() => travel(false)}
          >
            <Redo2 />
          </IconButton>
          <i />
          <IconButton title="Project settings" onClick={() => open('settings')}>
            <Settings2 />
          </IconButton>
          <button className="primary" onClick={() => edit('')}>
            <Plus />
            Add task
          </button>
        </div>
        {menu && (
          <>
            <div className="dismiss" onClick={() => showMenu(false)} />
            <div className="menu">
              <button onClick={menuItem(() => open('settings'))}>
                <Settings2 />
                Project settings
              </button>
              <button onClick={menuItem(() => replace(serialize(emptyProject(today))))}>
                <FilePlus2 />
                New project
              </button>
              <button onClick={menuItem(() => file.current?.click())}>
                <FolderOpen />
                Import YAML
              </button>
              <button onClick={menuItem(download)}>
                <Download />
                {error ? 'Export draft' : 'Export YAML'}
              </button>
              <button onClick={menuItem(() => replace(demo))}>
                <BookOpen />
                Load example
              </button>
              <button onClick={menuItem(() => open('shortcuts'))}>
                <Keyboard />
                Keyboard shortcuts
              </button>
            </div>
          </>
        )}
        <input
          type="file"
          accept=".yaml,.yml,text/yaml,application/yaml"
          hidden
          ref={file}
          onChange={async (e) => {
            const selected = e.target.files?.[0]
            e.target.value = ''
            if (selected)
              try {
                replace(await selected.text())
              } catch (e) {
                notify(message(e))
              }
          }}
        />
      </div>
      <div className="summary">
        <span>
          <svg className="ring" viewBox="0 0 20 20">
            <circle cx="10" cy="10" r="8" />
            <circle
              cx="10"
              cy="10"
              r="8"
              pathLength="100"
              strokeDasharray={(100 * plan.done.length) / (plan.order.length || 1) + ' 100'}
            />
          </svg>
          <b>
            {plan.done.length} / {plan.order.length}
          </b>{' '}
          completed
        </span>
        <i />
        <span>
          <Clock3 />
          <b>{plan.remaining}</b> working days left
        </span>
        <i />
        <span>
          <Flag />
          Finish <b>{date(plan.finish)}</b>
        </span>
        <div className="grow" />
        <button title="Working calendar and planned start" onClick={() => open('settings')}>
          <CalendarRange />
          {project.workdays.length} days/week
        </button>
        <Days days={project.workdays} set={(workdays) => change((p) => ({ ...p, workdays }))} />
      </div>
      {state.warning && <div className="warning">{state.warning}</div>}
      {error && mode === 'Graph' && (
        <button className="warning" onClick={() => view('Source')}>
          Invalid YAML draft · Open Source to resolve
        </button>
      )}
      {mode === 'Source' ? (
        source
      ) : (
        <div className="desk" data-dock={selected && docked ? cardDock : undefined}>
          <div className="planner">
            <div className={'workspace ' + mode}>
              {mode === 'Split' && source}
              <Graph
                {...shared}
                clickTask={clickTask}
                changeLayer={changeLayer}
                focus={focus}
                remove={remove}
                shortcuts={() => open('shortcuts')}
              />
            </div>
            <Order
              {...shared}
              showDone={showDone}
              setDone={setDone}
              select={(s) => {
                if (s) clickTask(s.id)
              }}
            />
          </div>
          {selected && docked && <Details {...shared} key={selected} id={selected} remove={remove} />}
        </div>
      )}
      {modal === 'task' && (
        <TaskEditor
          {...{ id: editing, project, change, today, close }}
          saved={(id) => {
            close()
            dock(true)
            select({ id })
            if (mode === 'Source') view('Graph')
            pan({ id })
          }}
        />
      )}
      {modal === 'settings' && <Settings {...{ project, change, today, close }} />}
      {modal === 'delete' && selected && (
        <DeleteTask
          project={project}
          id={selected}
          close={close}
          remove={(reconnect) => {
            if (change((p) => removeTask(p, selected, reconnect))) reset()
          }}
        />
      )}
      {modal === 'shortcuts' && <Shortcuts close={close} />}
      {state.notice && !modal && (
        <div role="alert" className="notice">
          {state.notice}
          <IconButton title="Dismiss" onClick={() => notify('')}>
            <X />
          </IconButton>
        </div>
      )}
    </main>
  )
}
