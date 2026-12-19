import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Background,
  BaseEdge,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useStore,
  useViewport,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react'
import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clock3,
  Focus,
  Keyboard,
  ListChecks,
  LockKeyhole,
  Minus,
  Network,
  Plus,
  RotateCcw,
  Unlink,
} from 'lucide-react'
import { checklist } from '../checklists'
import { changeEdge, missing, prerequisiteLayer } from '../domain/graph'
import { MAX_START_LAYER } from '../domain/model'
import { boundViewport, graphBounds, layout, route, width, height, stepY } from '../layout'
import { Checkbox, date, duration, IconButton, tint, type Shared } from './common'
import '@xyflow/react/dist/style.css'

type LayerChange = (id: string, layer?: number) => void
type CardNode = Node<{ shared: Shared; changeLayer: LayerChange }, 'card'>
function Card({ id, data }: { id: string; data: NodeProps<CardNode>['data'] }) {
  const {
    plan,
    project: { tasks },
    toggle,
    hovered,
  } = data.shared
  const t = tasks[id],
    info = plan.dates[id],
    next = plan.queue[0] === id
  const items = checklist(t)
  const layer = plan.rank[id] + 1
  const earliest = prerequisiteLayer(t.after ?? [], plan.rank)
  const status = t.completed
    ? 'Completed'
    : info.blocked
      ? 'Waiting for ' +
        missing(id, tasks)
          .map((p) => tasks[p].title)
          .join(', ')
      : next
        ? 'Next scheduled task'
        : 'Ready to start'
  return (
    <div
      style={tint(t.color)}
      className={[
        'task-card',
        t.completed ? 'done' : info.blocked ? 'blocked' : 'ready',
        next ? 'next' : '',
        hovered === id ? 'hovered' : '',
      ].join(' ')}
      title={t.title + ' · ' + status + (info.overdue ? ' · Overdue' : '')}
    >
      <Handle type="target" position={Position.Top} title="Connect a prerequisite here" />
      <div className="card-title">
        <Checkbox task={t} onClick={() => toggle(id)} />
        <span>{t.title}</span>
      </div>
      <div className="card-meta">
        <span
          title={
            t.remaining && !t.completed
              ? t.remaining + ' days left of ' + t.days
              : 'Estimated working days'
          }
        >
          <Clock3 />
          {duration(t)}d
        </span>
        <span
          className={info.overdue ? 'overdue' : ''}
          title={info.overdue ? 'Overdue' : t.completed ? 'Actual completion' : 'Projected completion'}
        >
          <CalendarDays />
          {date(info.finish)}
        </span>
        {t.completed ? (
          <strong>Done</strong>
        ) : next ? (
          <strong>Next</strong>
        ) : info.blocked ? (
          <LockKeyhole className="lock" />
        ) : null}
      </div>
      {!!items.length && (
        <div className="progress" title="Checklist progress">
          <ListChecks />
          {items.filter((i) => i.checked).length}/{items.length}
        </div>
      )}
      <div
        className="layer-controls nopan nodrag"
        role="group"
        aria-label={t.title + ' layer controls'}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        <IconButton
          title={`Move ${t.title} up one layer`}
          disabled={layer <= earliest}
          onClick={() => data.changeLayer(id, layer - 1 === earliest ? undefined : layer - 1)}
        >
          <ChevronUp />
        </IconButton>
        <IconButton
          title={`Move ${t.title} down one layer`}
          disabled={layer >= MAX_START_LAYER}
          onClick={() => data.changeLayer(id, layer + 1)}
        >
          <ChevronDown />
        </IconButton>
        <IconButton
          title={`Reset ${t.title} to automatic layer`}
          disabled={t.layer === undefined}
          onClick={() => data.changeLayer(id)}
        >
          <RotateCcw />
        </IconButton>
      </div>
      <Handle type="source" position={Position.Bottom} title="Drag to a dependent task" />
    </div>
  )
}
function Arrow({ sourceX, sourceY, targetX, targetY, style, markerEnd, data }: EdgeProps) {
  // Handle measurements can differ by subpixels at fractional zoom.
  if (Math.abs(targetX - sourceX) < 1) targetX = sourceX
  const offset = Math.sign(targetX - sourceX) * 32
  const origin = sourceX
  if (data?.fork) sourceX += offset
  if (data?.join) targetX -= offset
  return (
    <BaseEdge
      path={route(
        { x: sourceX, y: sourceY },
        { x: targetX, y: targetY - 4 },
        origin,
        data?.blocked === true,
      )}
      style={style}
      markerEnd={markerEnd}
      interactionWidth={18}
    />
  )
}
const nodeTypes = { card: Card },
  edgeTypes = { arrow: Arrow }

function Bands({ dates }: { dates: string[] }) {
  const { zoom, y } = useViewport()
  return (
    <div className="bands">
      {dates.map((d, i) => (
        <div
          key={i}
          style={{ top: y + (i * stepY - (stepY - height) / 2) * zoom, height: stepY * zoom }}
          className="band"
        >
          <div style={{ transform: 'scale(' + Math.min(1, Math.max(0.58, zoom)) + ')' }}>
            <b>Layer {i + 1}</b>
            {date(d)}
          </div>
        </div>
      ))}
    </div>
  )
}
type Props = Shared & {
  clickTask: (id: string, side: 'left' | 'right') => void
  changeLayer: LayerChange
  remove: () => void
  shortcuts: () => void
  focus?: { id: string }
}
function Canvas({ clickTask, changeLayer, remove, shortcuts, focus, ...shared }: Props) {
  const { plan, project, select, selection, edit, hover, hovered, change } = shared
  const { tasks } = project
  const area = useRef<HTMLDivElement>(null)
  const flow = useReactFlow()
  const { zoom } = useViewport()
  const { positions, span } = layout(tasks, plan)
  const cards = Object.values(positions)
  const rows = plan.layers.length
  const bounds = useMemo(() => graphBounds(span, rows), [span, rows])
  const [ready, setReady] = useState(false)
  const nodes: CardNode[] = plan.layers.flat().map((id) => ({
    id,
    type: 'card',
    position: positions[id],
    width,
    height,
    measured: { width, height },
    data: { shared, changeLayer },
    ariaLabel: tasks[id].title,
    selected: selection?.id === id && !selection.from,
  }))
  const edges = Object.entries(tasks).flatMap(([target, t]) =>
    (t.after ?? []).map((source) => {
      const selected = selection?.from === source && selection.id === target
      const active = selected || [source, target].includes(hovered)
      const color = active ? '#7960db' : '#939eb2'
      const a = positions[source]
      const b = positions[target]
      const blocked = a.x === b.x && cards.some((card) => card.x === a.x && card.y > a.y && card.y < b.y)
      return {
        source,
        target,
        id: source + '>' + target,
        type: 'arrow',
        selected,
        data: { fork: plan.children[source].length > 1, join: (t.after?.length ?? 0) > 1, blocked },
        style: { stroke: color, strokeWidth: active ? 2 : 1.55 },
        markerEnd: { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
      }
    }),
  )
  function move(view: { x: number; y: number; zoom: number }, duration = 0) {
    if (!area.current) return
    const { clientWidth, clientHeight } = area.current
    const target = boundViewport(view, bounds, clientWidth, clientHeight)
    const current = flow.getViewport()
    if (target.x !== current.x || target.y !== current.y || target.zoom !== current.zoom)
      flow.setViewport(target, { duration })
  }
  function arrange(fit = false, animate = true, keepRow = false) {
    if (!area.current) return
    const { clientWidth: w, clientHeight: h } = area.current
    const [[left, top], [right, bottom]] = bounds
    let scale = Math.max(
      fit ? 0.15 : 0.72,
      fit ? Math.min(1, w / (right - left), h / (bottom - top)) : Math.min(1, (w - 180) / span),
    )
    // At laptop sizes leave the last visible layer clear of the zoom controls.
    if (!fit && w < 1340) {
      const visible = Math.min(plan.layers.length, Math.floor((h / scale + 32) / stepY))
      if (visible >= 2) scale = Math.min(scale, Math.max(scale * 0.9, (h - 57) / (visible * stepY - 32)))
    }
    const current = flow.getViewport()
    let x = -left * scale
    let y = -top * scale
    if (keepRow) {
      if (current.y < 0) y = (current.y * scale) / current.zoom
      const position = selection && positions[selection.id]
      if (position && position.x * scale + x + width * scale > w)
        x = w - 20 - (position.x + width) * scale
    }
    move({ x, y, zoom: scale }, animate ? 230 : 0)
  }
  // React Flow already measures its renderer. Use those dimensions instead
  // of observing its parent during the same resize cycle.
  const canvasWidth = useStore((state) => state.width)
  const canvasHeight = useStore((state) => state.height)
  const previous = useRef({ span: 0, width: 0, left: 0, pinned: false })
  useLayoutEffect(() => {
    if (!ready || !canvasWidth || !canvasHeight) return
    const last = previous.current
    const left = area.current!.getBoundingClientRect().left
    const pinned = !!area.current!.closest('[data-dock]')
    if (span === last.span && pinned !== last.pinned) {
      // Keep the clicked point fixed as the details panel takes space on either side.
      const current = flow.getViewport()
      const view = { ...current, x: current.x + last.left - left }
      if (pinned) flow.setViewport(view)
      else move(view)
    } else if (span !== last.span || canvasWidth !== last.width) {
      arrange(false, false, span === last.span)
    } else {
      move(flow.getViewport())
    }
    previous.current = { span, width: canvasWidth, left, pinned }
  }, [ready, span, rows, canvasWidth, canvasHeight])
  useLayoutEffect(() => {
    if (!ready || !focus || !positions[focus.id] || !area.current) return
    const p = positions[focus.id],
      { clientHeight: h, clientWidth: w } = area.current
    const v = flow.getViewport()
    const top = v.y + p.y * v.zoom,
      left = v.x + p.x * v.zoom
    if (top < 0 || top + height * v.zoom > h - 34 || left < 88 || left + width * v.zoom > w)
      move(
        { x: w / 2 - (p.x + width / 2) * v.zoom, y: h / 2 - (p.y + height / 2) * v.zoom, zoom: v.zoom },
        220,
      )
  }, [focus, ready])
  return (
    <div
      className="graph"
      ref={area}
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement).classList.contains('react-flow__pane')) edit('')
      }}
    >
      <Bands dates={plan.layerDates} />
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onInit={() => setReady(true)}
        minZoom={0.15}
        maxZoom={2.2}
        translateExtent={bounds}
        nodesDraggable={false}
        deleteKeyCode={null}
        zoomOnDoubleClick={false}
        panOnScroll
        zoomOnScroll={false}
        onPaneClick={() => select(null)}
        onNodeClick={(event, n) => {
          const rect = area.current!.getBoundingClientRect()
          clickTask(n.id, event.clientX > rect.left + rect.width / 2 ? 'left' : 'right')
        }}
        onNodeDoubleClick={(_, n) => edit(n.id)}
        onEdgeClick={(_, e) => select({ id: e.target, from: e.source })}
        onNodeMouseEnter={(_, n) => hover(n.id)}
        onNodeMouseLeave={() => hover('')}
        onConnect={(e) => {
          if (change((p) => changeEdge(p, e.source, e.target, true))) select(null)
        }}
        attributionPosition="bottom-right"
      >
        <Background color="#dce0e9" gap={20} size={1} />
      </ReactFlow>
      {!nodes.length && (
        <div className="empty">
          <Network />
          <h3>No tasks yet</h3>
          <button className="primary" onClick={() => edit('')}>
            <Plus />
            Add first task
          </button>
        </div>
      )}
      <div className="canvas-controls floating">
        <IconButton title="Zoom out" onClick={() => flow.zoomOut({ duration: 150 })}>
          <Minus />
        </IconButton>
        <button title="Reset zoom" onClick={() => flow.zoomTo(1, { duration: 180 })}>
          {Math.round(zoom * 100)}%
        </button>
        <IconButton title="Zoom in" onClick={() => flow.zoomIn({ duration: 150 })}>
          <Plus />
        </IconButton>
        <i />
        <IconButton title="Fit to viewport (F)" onClick={() => arrange(true)} data-fit>
          <Focus />
        </IconButton>
        <IconButton title="Automatic layout" onClick={() => arrange()}>
          <Network />
        </IconButton>
      </div>
      {selection?.from && (
        <div className="actions floating">
          <button onClick={remove}>
            <Unlink />
            Remove dependency
          </button>
        </div>
      )}
      <IconButton title="Keyboard shortcuts (?)" className="help floating" onClick={shortcuts}>
        <Keyboard />
      </IconButton>
    </div>
  )
}
export function Graph(props: Props) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  )
}
