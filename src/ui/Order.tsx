import { useEffect, useRef, useState } from 'react'
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ChevronDown, ChevronUp, GripVertical, ListOrdered, LockKeyhole, RotateCcw } from 'lucide-react'
import { moveTask } from '../domain/graph'
import { Checkbox, date, duration, IconButton, tint, type Shared } from './common'

type RowProps = { id: string; shared: Shared; active: string; over: string }
function Row({ id, shared, active, over }: RowProps) {
  const {
    project: { tasks },
    plan,
    select,
    selection,
    hovered,
    hover,
    edit,
    toggle,
  } = shared
  const t = tasks[id],
    info = plan.dates[id],
    index = plan.order.indexOf(id)
  const drag = useSortable({ id, disabled: !!t.completed })
  let invalid = false
  if (active && !t.completed) {
    try {
      moveTask(tasks, plan.order, active, index)
    } catch {
      invalid = true
    }
  }
  const drop = active && active !== id && over === id
  const className = [
    'order-row',
    t.completed ? 'complete' : info.blocked ? 'blocked' : 'ready',
    invalid ? 'invalid' : '',
    active === id ? 'dragging' : '',
    drop ? (index < plan.order.indexOf(active) ? 'before' : 'after') : '',
    (selection?.id === id && !selection.from) || hovered === id ? 'highlight' : '',
  ].join(' ')
  return (
    <div
      role="row"
      ref={drag.setNodeRef}
      className={className}
      data-row={id}
      style={{
        ...tint(t.color),
        transform: drag.isDragging ? CSS.Translate.toString(drag.transform) : undefined,
      }}
      onClick={() => select({ id })}
      onDoubleClick={() => edit(id)}
      onMouseEnter={() => hover(id)}
      onMouseLeave={() => hover('')}
    >
      <span role="cell">
        {!t.completed && (
          <button
            className="grip"
            {...drag.attributes}
            {...drag.listeners}
            aria-label={'Move ' + t.title}
            title="Drag to reorder, or press Space and use arrow keys"
            onClick={(e) => e.stopPropagation()}
          >
            <GripVertical />
          </button>
        )}
      </span>
      <span role="cell" className="pos">
        {index + 1}
      </span>
      <span role="cell">
        <Checkbox task={t} onClick={() => toggle(id)} />
      </span>
      <span role="cell" className="task-name">
        <i />
        <span>{t.title}</span>
        {plan.queue[0] === id && <strong>Next</strong>}
        {!t.completed && info.blocked && <LockKeyhole className="lock" aria-label="Blocked" />}
      </span>
      <span
        role="cell"
        title={t.remaining && !t.completed ? 'Remaining of ' + t.days + ' days' : 'Estimate'}
      >
        {duration(t)} {duration(t) === 1 ? 'day' : 'days'}
      </span>
      <span role="cell">{date(info.start)}</span>
      <span role="cell" className={info.overdue ? 'overdue' : ''}>
        {date(info.finish)}
        {t.completed && <small>Actual</small>}
      </span>
    </div>
  )
}
export function Order({
  showDone,
  setDone,
  ...shared
}: Shared & { showDone: boolean; setDone: (value: boolean) => void }) {
  const { plan, project, change, selection } = shared
  const [size, resize] = useState(Math.min(254, Math.max(180, window.innerHeight * 0.28)))
  const [open, expand] = useState(true)
  const [active, drag] = useState('')
  const [over, target] = useState('')
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const resizeFrame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(resizeFrame.current), [])
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!selection || !open) return
    const row = Array.from(list.current?.querySelectorAll<HTMLElement>('[data-row]') ?? []).find(
      (e) => e.dataset.row === selection.id,
    )
    if (row && list.current) {
      const area = list.current.getBoundingClientRect(),
        r = row.getBoundingClientRect()
      if (r.top < area.top + 34) list.current.scrollTop += r.top - area.top - 34
      else if (r.bottom > area.bottom) list.current.scrollTop += r.bottom - area.bottom
    }
  }, [selection, open, showDone])
  const rows = showDone || !plan.queue.length ? plan.order : plan.queue
  const max = () => Math.max(155, window.innerHeight - 310)
  function adjust(value: number) {
    resize(Math.min(max(), Math.max(155, value)))
    expand(true)
  }
  return (
    <section className="order" style={{ height: open ? size : 47 }}>
      <div
        className="resizer"
        role="separator"
        aria-label="Resize execution order"
        tabIndex={0}
        aria-valuenow={Math.round(size)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') adjust(size + 40)
          if (e.key === 'ArrowDown') adjust(size - 40)
        }}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
          const next = window.innerHeight - e.clientY
          cancelAnimationFrame(resizeFrame.current)
          resizeFrame.current = requestAnimationFrame(() => adjust(next))
        }}
      />
      <header>
        <button onClick={() => expand(!open)} aria-expanded={open}>
          <ListOrdered />
          Execution Order <span>{plan.order.length}</span>
        </button>
        <div className="grow" />
        {active ? (
          <div className="hint">Red positions violate dependencies</div>
        ) : (
          <>
            {!!plan.done.length && !!plan.queue.length && (
              <button onClick={() => setDone(!showDone)}>
                {showDone ? 'Hide' : 'Show'} completed ({plan.done.length})
              </button>
            )}
            <button
              title="Reset to default order"
              aria-label="Reset to default order"
              disabled={!project.order}
              onClick={() =>
                change((p) => {
                  const next = { ...p }
                  delete next.order
                  return next
                })
              }
            >
              <RotateCcw />
              Reset to default order
            </button>
          </>
        )}
        <IconButton
          title={open ? 'Collapse execution order' : 'Expand execution order'}
          onClick={() => expand(!open)}
        >
          {open ? <ChevronDown /> : <ChevronUp />}
        </IconButton>
      </header>
      {open && (
        <div role="table" className="table" ref={list} aria-label="Execution order">
          <div role="row" className="order-row headings">
            {['', '#', '', 'Task', 'Duration', 'Start date', 'Finish date'].map((h, i) => (
              <span key={i} role="columnheader">
                {h}
              </span>
            ))}
          </div>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={(e) => {
              drag(String(e.active.id))
              shared.hover(String(e.active.id))
            }}
            onDragOver={(e) => target(String(e.over?.id ?? ''))}
            onDragCancel={() => {
              drag('')
              target('')
              shared.hover('')
            }}
            onDragEnd={(e) => {
              drag('')
              target('')
              shared.hover('')
              if (e.over && e.active.id !== e.over.id) {
                const index = plan.order.indexOf(String(e.over.id))
                change((p) => ({
                  ...p,
                  order: moveTask(p.tasks, plan.order, String(e.active.id), index),
                }))
              }
            }}
          >
            <SortableContext items={plan.queue}>
              {rows.map((id) => (
                <Row key={id} {...{ id, shared, active, over }} />
              ))}
            </SortableContext>
          </DndContext>
          {!rows.length && <p>Add a task to start planning.</p>}
        </div>
      )}
    </section>
  )
}
