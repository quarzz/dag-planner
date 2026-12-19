import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import { weekdays, type Weekday } from '../domain/calendar'
import { MAX_START_LAYER, newId, type Project, type Task } from '../domain/model'
import { analyze, prerequisiteLayer, setTask } from '../domain/graph'
import { projectSchema } from '../domain/model'
import { message } from '../useProject'
import { IconButton, palette, tint, type Shared } from './common'

export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const dirty = useRef(false)
  function cancel() {
    if (!dirty.current || window.confirm('Discard unsaved changes?')) close()
  }
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onChange={() => {
        dirty.current = true
      }}
      onCancel={(e) => {
        e.preventDefault()
        cancel()
      }}
    >
      <header>
        <h2>{title}</h2>
        <IconButton title="Close" onClick={cancel}>
          <X />
        </IconButton>
      </header>
      {children}
    </dialog>
  )
}
function Buttons({ close, label, error }: { close: () => void; label: string; error?: string }) {
  return (
    <>
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
      <footer>
        <button type="button" className="secondary" onClick={close}>
          Cancel
        </button>
        <button className="primary">{label}</button>
      </footer>
    </>
  )
}
export function Days({ days, set }: { days: Weekday[]; set: (next: Weekday[]) => void }) {
  return (
    <div className="days">
      {weekdays.map((day, i) => {
        const on = days.includes(day)
        const full = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][i]
        return (
          <button
            type="button"
            key={day}
            aria-label={full}
            title={full}
            aria-pressed={on}
            disabled={on && days.length === 1}
            onClick={() => set(weekdays.filter((d) => (d === day ? !on : days.includes(d))))}
          >
            {day[0].toUpperCase()}
          </button>
        )
      })}
    </div>
  )
}
type Props = Pick<Shared, 'project' | 'change'> & { today: string; close: () => void }
export function Settings({ project, change, today, close }: Props) {
  const [name, rename] = useState(project.name),
    [start, setStart] = useState(project.start),
    [days, setDays] = useState(project.workdays)
  const [error, fail] = useState('')
  return (
    <Modal title="Project settings" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const next = {
            ...project,
            name: name.trim(),
            start,
            workdays: days,
          }
          if (!next.name) {
            fail('Enter a project name.')
            return
          }
          if (change(() => next)) close()
          else fail('Could not apply settings. Check the source and date range.')
        }}
      >
        <label>
          Project name
          <input autoFocus required value={name} onChange={(e) => rename(e.target.value)} />
        </label>
        <div>
          <label htmlFor="planned-start">Planned start date</label>
          <div className="inline">
            <input
              id="planned-start"
              required
              type="date"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
            <button type="button" className="secondary" onClick={() => setStart(today)}>
              Today
            </button>
          </div>
          <small>
            Work starts on the first working day on or after this date and after the latest actual
            completion.
          </small>
        </div>
        <div>
          Working days · {days.length} per week
          <Days days={days} set={setDays} />
        </div>
        <Buttons close={close} label="Save changes" error={error} />
      </form>
    </Modal>
  )
}
export function TaskEditor({
  id,
  project,
  change,
  today,
  close,
  saved,
}: Props & { id: string; saved: (id: string) => void }) {
  const original = project.tasks[id]
  const [color, paint] = useState(original?.color ?? 'blue')
  const [completed, complete] = useState(original?.completed ?? '')
  const [after, setAfter] = useState(original?.after ?? [])
  const [layer, setLayer] = useState(original?.layer?.toString() ?? '')
  const [error, fail] = useState('')
  const tasks = Object.entries(project.tasks).filter(([key]) => key !== id)
  const { rank } = analyze(project.tasks)
  const automaticLayer = prerequisiteLayer(after, rank)
  const effectiveLayer = Math.max(automaticLayer, Number(layer) || 1)
  function submit(form: HTMLFormElement) {
    const data = new FormData(form)
    const field = (key: string) => String(data.get(key) ?? '')
    const links = field('links')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
    const t: Task = { title: field('title').trim(), days: Number(field('days')), color }
    if (completed) t.completed = completed
    if (field('remaining')) t.remaining = Number(field('remaining'))
    if (field('description')) t.description = field('description')
    if (after.length) t.after = after
    if (layer !== '') t.layer = Number(layer)
    if (links.length) t.links = links
    const key = id || newId(t.title, project.tasks)
    try {
      const next = setTask(project, key, t)
      const result = projectSchema.safeParse(next)
      if (!result.success) throw Error(result.error.issues[0].message)
      if (change(() => next)) saved(key)
      else fail('Unable to save. Check the source and projected date range.')
    } catch (e) {
      fail(message(e))
    }
  }
  return (
    <Modal title={id ? 'Edit task' : 'Add task'} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit(e.currentTarget)
        }}
      >
        <label>
          Title
          <input
            autoFocus
            name="title"
            defaultValue={original?.title}
            placeholder="Task title"
            required
          />
        </label>
        <div className="pair">
          <label>
            Duration (days)
            <input name="days" type="number" min="1" defaultValue={original?.days ?? 1} required />
          </label>
          <label>
            Remaining (days)
            <input
              name="remaining"
              type="number"
              min="1"
              placeholder="Optional"
              defaultValue={original?.remaining}
            />
          </label>
        </div>
        <div>
          Color
          <div className="colors">
            {[...new Set([...Object.keys(palette), color])].map((c) => (
              <button
                type="button"
                key={c}
                title={c}
                aria-label={c}
                aria-pressed={c === color}
                style={tint(c)}
                onClick={() => paint(c)}
              >
                {c === color && <Check />}
              </button>
            ))}
          </div>
        </div>
        <label>
          Description (Markdown)
          <textarea
            name="description"
            rows={4}
            defaultValue={original?.description}
            placeholder="Notes, links, or a checklist…"
          />
        </label>
        {!!tasks.length && (
          <div>
            Prerequisites
            <div className="options">
              {tasks.map(([key, t]) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    name="after"
                    value={key}
                    checked={after.includes(key)}
                    onChange={(e) =>
                      setAfter((previous) =>
                        e.target.checked ? [...previous, key] : previous.filter((p) => p !== key),
                      )
                    }
                  />
                  {t.title}
                </label>
              ))}
            </div>
          </div>
        )}
        <div>
          <label>
            Layer (minimum)
            <input
              type="number"
              min="1"
              max={MAX_START_LAYER}
              step="1"
              placeholder={String(automaticLayer)}
              value={layer}
              onChange={(e) => setLayer(e.target.value)}
            />
          </label>
          <div className="layer-field-help">
            <small>
              Layer {effectiveLayer} · Earliest {automaticLayer}
            </small>
            <button type="button" className="text-button" disabled={!layer} onClick={() => setLayer('')}>
              Reset to automatic
            </button>
          </div>
        </div>
        <label>
          Links
          <textarea
            name="links"
            rows={2}
            placeholder="One URL per line"
            defaultValue={original?.links?.join('\n')}
          />
        </label>
        <label className="inline">
          <input
            type="checkbox"
            checked={!!completed}
            onChange={(e) => complete(e.target.checked ? today : '')}
          />
          Completed
        </label>
        {completed && (
          <label>
            Actual completion date
            <input type="date" required value={completed} onChange={(e) => complete(e.target.value)} />
          </label>
        )}
        <Buttons label={id ? 'Save changes' : 'Add task'} close={close} error={error} />
      </form>
    </Modal>
  )
}

export function DeleteTask({
  project,
  id,
  close,
  remove,
}: {
  project: Project
  id: string
  close: () => void
  remove: (reconnect: boolean) => void
}) {
  return (
    <Modal title="Delete task?" close={close}>
      <div className="dialog-body">
        <p>
          Delete <b>{project.tasks[id].title}</b> and its incoming and outgoing dependencies?
        </p>
        <button className="danger" onClick={() => remove(false)}>
          Delete and remove dependencies
        </button>
        <button className="secondary" onClick={() => remove(true)}>
          Delete and reconnect prerequisites to successors
        </button>
        <button onClick={close}>Cancel</button>
      </div>
    </Modal>
  )
}
export function Shortcuts({ close }: { close: () => void }) {
  return (
    <Modal title="Keyboard shortcuts" close={close}>
      <div className="dialog-body">
        {Object.entries({
          'Add task': 'N',
          'Edit selected task': 'Enter',
          'Remove selection': 'Delete',
          'Fit graph': 'F',
          Undo: '⌘ Z',
          Redo: '⇧ ⌘ Z',
          'Import YAML': '⌘ O',
          'Export YAML': '⌘ S',
          'Close panel': 'Esc',
          'Show shortcuts': '?',
        }).map(([label, key]) => (
          <div className="shortcut" key={key}>
            {label}
            <kbd>{key}</kbd>
          </div>
        ))}
        <small>
          Drag between card handles to connect tasks. Drag the canvas to pan and pinch to zoom.
          Double-click empty space to add a task.
        </small>
      </div>
    </Modal>
  )
}
