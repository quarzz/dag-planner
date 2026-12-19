import type { Tasks } from './domain/model'
import type { Plan } from './domain/schedule'

export const width = 248,
  height = 88,
  stepX = 294,
  stepY = 152
type Point = { x: number; y: number }
type Bounds = [[number, number], [number, number]]

// Extra space for the layer dates on the left and zoom controls at the bottom.
export function graphBounds(span: number, rows: number): Bounds {
  const bottom = Math.max(0, rows - 1) * stepY + height
  return [
    [-136, -32],
    [span + 36, bottom + 72],
  ]
}

// Match React Flow's drag constraints for programmatic moves and panel resizes.
export function boundViewport(
  view: Point & { zoom: number },
  [[left, top], [right, bottom]]: Bounds,
  w: number,
  h: number,
) {
  const { zoom } = view
  function limit(offset: number, size: number, start: number, end: number) {
    const min = size - end * zoom
    const max = -start * zoom
    return min > max ? (min + max) / 2 : Math.max(min, Math.min(max, offset))
  }
  return { x: limit(view.x, w, left, right), y: limit(view.y, h, top, bottom), zoom }
}

// Establish column preferences from the graph with every root in the first
// layer. Starting layer offsets can then move chains vertically.
function preferredColumns(tasks: Tasks, layers: string[][]) {
  const count = Math.max(1, ...layers.map((l) => l.length))
  const positions: Record<string, Point> = {}
  layers.forEach((layer, row) => {
    let min = 0
    layer.forEach((id, index) => {
      const parents = tasks[id].after ?? []
      const center = parents.length
        ? parents.reduce((s, p) => s + positions[p].x, 0) / parents.length / stepX
        : index + (count - layer.length) / 2
      const slot = Math.max(min, Math.min(count - layer.length + index, Math.round(center)))
      positions[id] = { x: slot * stepX, y: row * stepY }
      min = slot + 1
    })
  })
  return { positions, count }
}

export function layout(tasks: Tasks, { layers }: Pick<Plan, 'layers'>) {
  const naturalRank: Record<string, number> = {}
  for (const id of layers.flat()) {
    naturalRank[id] = (tasks[id].after ?? []).reduce(
      (rank, parent) => Math.max(rank, naturalRank[parent] + 1),
      0,
    )
  }
  const naturalLayers: string[][] = []
  for (const id of Object.keys(tasks)) (naturalLayers[naturalRank[id]] ??= []).push(id)

  const preferred = preferredColumns(tasks, naturalLayers)
  const count = Math.max(preferred.count, ...layers.map((layer) => layer.length))
  const positions: Record<string, Point> = {}

  layers.forEach((layer, row) => {
    const occupied = new Set<number>()
    const displaced: string[] = []
    // Reserve the preferred columns first. Roots and simple chains take
    // precedence over joins when moving a chain creates a collision.
    const priority = [...layer].sort(
      (a, b) => (tasks[a].after?.length ?? 0) - (tasks[b].after?.length ?? 0),
    )
    for (const id of priority) {
      const slot = preferred.positions[id].x / stepX
      if (occupied.has(slot)) displaced.push(id)
      else {
        occupied.add(slot)
        positions[id] = { x: slot * stepX, y: row * stepY }
      }
    }
    for (const id of displaced) {
      const desired = preferred.positions[id].x / stepX
      let nearest = -1
      for (let slot = 0; slot < count; slot++) {
        if (occupied.has(slot)) continue
        if (nearest === -1 || Math.abs(slot - desired) < Math.abs(nearest - desired)) nearest = slot
      }
      occupied.add(nearest)
      positions[id] = { x: nearest * stepX, y: row * stepY }
    }
  })
  return { positions, span: (count - 1) * stepX + width }
}

// Use a gutter for long edges when a card blocks the vertical path or the
// endpoints are in different columns.
export function route(a: Point, b: Point, sourceCenter = a.x, blocked = false) {
  const points = [a]
  if (b.y - a.y > stepY && (a.x !== b.x || blocked)) {
    const gutter = sourceCenter + ((a.x > b.x ? -1 : 1) * stepX) / 2
    points.push(
      { x: a.x, y: a.y + 24 },
      { x: gutter, y: a.y + 24 },
      { x: gutter, y: b.y - 26 },
      { x: b.x, y: b.y - 26 },
    )
  } else if (a.x !== b.x) {
    const y = (a.y + b.y) / 2
    points.push({ x: a.x, y }, { x: b.x, y })
  }
  points.push(b)
  let path = 'M ' + a.x + ' ' + a.y
  function toward(p: Point, q: Point) {
    return p.x + Math.sign(q.x - p.x) * 9 + ' ' + (p.y + Math.sign(q.y - p.y) * 9)
  }
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]
    path += ' L ' + toward(p, points[i - 1]) + ' Q ' + p.x + ' ' + p.y + ' ' + toward(p, points[i + 1])
  }
  return path + ' L ' + b.x + ' ' + b.y
}
