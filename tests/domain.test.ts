import { describe, it, expect } from 'vitest'
import { validDay, workingDay, weekdays, nextDay } from '../src/domain/calendar'
import { schedule } from '../src/domain/schedule'
import { emptyProject, newId, type Project } from '../src/domain/model'
import {
  checkOrder,
  moveTask,
  setTask,
  setTaskLayer,
  removeTask,
  changeEdge,
  analyze,
} from '../src/domain/graph'
import { openProject, parse, serialize, updateText } from '../src/domain/yaml'
import demo from '../src/demo.yaml?raw'
import { checklist, toggleItem } from '../src/checklists'
import { boundViewport, graphBounds, layout, stepY, route } from '../src/layout'

const today = '2027-01-04'
const a = { title: 'A', days: 3 }
const b = { title: 'B', days: 4 }
const c = { title: 'C', days: 5, after: ['a', 'b'] }
const base = { ...emptyProject(today), tasks: { a, b: { ...b, after: ['a'] } } }
const fork = { ...base, tasks: { a, b, c } }
const run = (p: Project) => schedule(p, today)
const complete = (day: string) => setTask(base, 'a', { ...a, completed: day })

describe('sequential planning', () => {
  it('A counts the first day and skips weekends', () => {
    const result = run(base)
    expect(result.dates.a.finish).toBe('2027-01-06')
    expect(result.dates.b.start).toBe('2027-01-07')
    expect(result.dates.b.finish).toBe('2027-01-12')
    expect(result.layerDates).toEqual(['2027-01-06', '2027-01-12'])
  })
  it.each([
    ['B', '2027-01-05', '2027-01-06', '2027-01-11'],
    ['C', '2027-01-08', '2027-01-11', '2027-01-14'],
  ])('%s reschedules after actual completion', (_, actual, start, finish) => {
    const plan = run(complete(actual))
    expect(plan.dates.a.finish).toBe(actual)
    expect(plan.dates.b).toMatchObject({ start, finish, blocked: false })
    expect(plan.remaining).toBe(4)
  })
  it('D enforces both prerequisites', () => {
    checkOrder(fork.tasks, ['a', 'b', 'c'])
    checkOrder(fork.tasks, ['b', 'a', 'c'])
    expect(() => checkOrder(fork.tasks, ['a', 'c', 'b'])).toThrow(/must follow B/)
  })
  it('E preserves total duration and finish', () => {
    const first = run(fork)
    const second = run({ ...fork, order: moveTask(fork.tasks, first.order, 'a', 1) })
    expect(first.dates.a.finish).not.toBe(second.dates.a.finish)
    expect(first.remaining).toBe(second.remaining)
    expect(first.finish).toBe(second.finish)
    expect(second.layerDates[0]).toBe(second.dates.a.finish)
  })
  it('F changes only projections with the calendar', () => {
    const p = complete('2027-01-08')
    const result = run({ ...p, workdays: [...weekdays] })
    expect(result.dates.a).toEqual(run(p).dates.a)
    expect(result.dates.b).toMatchObject({ start: '2027-01-09', finish: '2027-01-12' })
  })
  it('retains the project start for earlier completions', () => {
    expect(run(complete('2026-12-01')).dates.b.start).toBe(today)
  })
  it('adds reopened work after the previous finish even when it was the only completion', () => {
    const p = complete(today)
    expect(run(p).dates.b.start).toBe('2027-01-05')
    const reopened = setTask(p, 'a', a)
    expect(schedule(reopened, '2027-12-01').dates.a.start).toBe('2027-01-05')
    expect(run(reopened).finish).toBe('2027-01-13')
    expect(run(reopened).remaining).toBe(run(p).remaining + 3)
  })
  it('pushes the demo out six working days and preserves that shift in YAML', () => {
    const { project, plan } = openProject(demo, today)
    const lp = { ...project.tasks.lp }
    delete lp.completed
    const reopened = setTask(project, 'lp', lp)
    const restored = openProject(updateText(demo, reopened), '2028-01-01')
    expect(restored.project.start).toBe('2026-12-19')
    expect(restored.project.tasks.lp.completed).toBeUndefined()
    expect(restored.plan.remaining).toBe(plan.remaining + 6)
    expect(restored.plan.dates.lp.start).toBe(plan.dates.algebra.start)
    expect(restored.plan.dates.algebra.finish).toBe('2027-01-07')
    expect(restored.plan.finish).toBe('2027-07-06')
    expect(restored.plan.layerDates.at(-1)).toBe('2027-07-06')
  })
  it('accumulates multiple reopenings without moving the start backward', () => {
    const p = setTask(setTask(fork, 'a', { ...a, completed: today }), 'b', {
      ...b,
      completed: '2027-01-08',
    })
    const earlier = setTask(p, 'a', a)
    expect(earlier.start).toBe(today)
    const latest = setTask(p, 'b', b)
    const both = setTask(latest, 'a', a)
    expect(setTask(earlier, 'b', b)).toEqual(both)
    expect(run(both).dates.a.start).toBe('2027-01-11')
    expect(run(both).remaining).toBe(run(p).remaining + a.days + b.days)
    expect(run(both).finish).toBe('2027-01-26')
  })
  it('keeps a later planned start and uses explicit remaining work when reopening', () => {
    const p = { ...complete('2027-01-08'), start: '2027-01-13' }
    const reopened = setTask(p, 'a', { ...a, remaining: 1 })
    expect(reopened.start).toBe(p.start)
    expect(run(reopened).remaining).toBe(run(p).remaining + 1)
    expect(run(reopened).finish).toBe('2027-01-19')
  })
  it('uses the latest actual date even when out of order', () => {
    const p = setTask(setTask(fork, 'a', { ...a, completed: '2027-01-09' }), 'b', {
      ...b,
      completed: today,
    })
    expect(run(p).dates.c.start).toBe('2027-01-11')
    const done = run(setTask(p, 'c', { ...c, completed: '2027-01-10' }))
    expect(done).toMatchObject({ remaining: 0, finish: '2027-01-10', queue: [] })
  })
  it('replans explicitly, uses remaining, only overdue depends on today', () => {
    const p = { ...setTask(base, 'a', { ...a, remaining: 1 }), start: '2027-01-09' }
    expect(run(p).dates.a.finish).toBe('2027-01-11')
    expect(schedule(p, '2027-01-12').dates.a.overdue).toBe(true)
    expect(schedule(p, '2027-01-12').finish).toBe(run(p).finish)
    expect(run(p).remaining).toBe(5)
  })
  it('supports empty projects', () =>
    expect(run(emptyProject(today))).toMatchObject({ finish: '', remaining: 0, layers: [] }))
})
describe('calendar', () => {
  it.each(['2027-02-29', '2027-2-01', '2027-04-31', '2027-13-01', 'garbage'])('rejects %s', (s) =>
    expect(validDay(s)).toBe(false),
  )
  it('handles leap days, DST transitions, and year boundaries', () => {
    expect(nextDay('2028-02-28')).toBe('2028-02-29')
    expect(nextDay('2027-03-14')).toBe('2027-03-15')
    expect(nextDay('2027-11-07')).toBe('2027-11-08')
    expect(workingDay('2027-12-31', ['mon'])).toBe('2028-01-03')
    expect(workingDay(today, ['wed'], 4)).toBe('2027-01-27')
    expect(() => workingDay(today, [])).toThrow()
    expect(() => workingDay(today, ['mon'], 0)).toThrow()
  })
})
describe('graph editing', () => {
  it('starts independent chains at explicit layers and propagates through joins', () => {
    const tasks = {
      a,
      b: { ...b, layer: 3 },
      c,
      d: { ...a, after: ['c'] },
    }
    const project = { ...base, tasks }
    const plan = run(project)
    expect(plan.layers).toEqual([['a'], [], ['b'], ['c'], ['d']])
    expect(plan.layerDates[1]).toBe('')
    expect(plan.order).toEqual(['a', 'b', 'c', 'd'])
    expect(layout(tasks, plan).positions.b.y).toBe(2 * stepY)
    expect(layout(tasks, plan).positions.c.y).toBe(3 * stepY)
    expect(plan.finish).toBe(run({ ...project, tasks: { ...tasks, b } }).finish)
  })
  it('recomputes layers when a root gains or loses a prerequisite', () => {
    const project = { ...fork, tasks: { ...fork.tasks, a: { ...a, layer: 7 }, b: { ...b, layer: 5 } } }
    const joined = changeEdge(project, 'a', 'b', true)
    expect(run(joined).rank).toEqual({ a: 6, b: 7, c: 8 })
    expect(joined.tasks.b.layer).toBe(5)
    expect(run(changeEdge(joined, 'a', 'b', false)).layers).toEqual(run(project).layers)
    expect(parse(updateText(serialize(fork), project), today).project).toEqual(project)
  })
  it('moves a dependent task and its successors, respecting their own minimum layers', () => {
    const p = {
      ...base,
      tasks: { ...base.tasks, c: { ...a, after: ['b'] }, d: { ...a, after: ['c'], layer: 7 } },
      order: ['a', 'b', 'c', 'd'],
    }
    const moved = setTaskLayer(p, 'b', 5)
    expect(run(moved).rank).toEqual({ a: 0, b: 4, c: 5, d: 6 })
    expect(run(moved).finish).toBe(run(p).finish)
    expect(run(moved).order).toEqual(p.order)
    const lower = setTaskLayer(moved, 'b', 8)
    expect(run(lower).rank).toEqual({ a: 0, b: 7, c: 8, d: 9 })
    const restored = setTaskLayer(lower, 'b')
    expect(restored).toEqual(p)
    expect(parse(updateText(serialize(p), moved), today).project).toEqual(moved)
    expect(run(setTaskLayer(moved, 'b', 1)).rank).toEqual(run(p).rank)
  })
  it('allows the first occupied layer to be below Layer 1', () => {
    const project = { ...emptyProject(today), tasks: { a: { ...a, layer: 3 } } }
    const plan = run(project)
    expect(plan.layers).toEqual([[], [], ['a']])
    expect(plan.dates.a.start).toBe(today)
    expect(layout(project.tasks, plan).positions.a.y).toBe(2 * stepY)
  })
  it('has longest-path layers in declaration order, including disconnected roots', () => {
    const tasks = {
      c: { ...c, after: ['a'] },
      a,
      b: { ...b, after: ['a'] },
      d: { ...c, after: ['c', 'b', 'a'] },
      e: a,
    }
    expect(analyze(tasks).layers).toEqual([['a', 'e'], ['c', 'b'], ['d']])
  })
  it('allows crossing layers but never dependencies or completed rows', () => {
    const p = setTask(base, 'c', { ...a, title: 'C' })
    expect(moveTask(p.tasks, run(p).order, 'b', 1)).toEqual(['a', 'b', 'c'])
    expect(() => moveTask(p.tasks, run(p).order, 'b', 0)).toThrow()
    expect(() => moveTask(complete(today).tasks, ['a', 'b'], 'b', 0)).toThrow()
  })
  it('repairs manual orders, appends new tasks, reconnects without duplicates', () => {
    const p = changeEdge({ ...fork, order: ['b', 'a', 'c'] }, 'a', 'b', true)
    expect(p.order).toEqual(['a', 'b', 'c'])
    expect(setTask(p, 'd', a).order).toEqual(['a', 'b', 'c', 'd'])
    expect(removeTask(p, 'b', true).tasks.c.after).toEqual(['a'])
    const chain = setTask(p, 'c', { ...c, after: ['b'] })
    expect(removeTask(chain, 'b', false).tasks.c.after).toBeUndefined()
    expect(removeTask(chain, 'b', true).tasks.c.after).toEqual(['a'])
    expect(changeEdge(chain, 'b', 'c', false).tasks.c.after).toBeUndefined()
  })
  it('rejects duplicate, circular, missing and self edges', () => {
    for (const id of ['a', 'b', 'absent']) expect(() => changeEdge(base, id, 'b', true)).toThrow()
    expect(() => changeEdge(base, 'b', 'a', true)).toThrow(/cycle/)
  })
  it('protects completed successors and permits reopening leaves', () => {
    const done = { ...b, after: ['a'], completed: today }
    expect(() => setTask(base, 'b', done)).toThrow(/Complete A/)
    const p = setTask(complete(today), 'b', done)
    expect(() => setTask(p, 'a', a)).toThrow()
    expect(() => setTask(p, 'a', { ...a, completed: '2027-01-06' })).toThrow()
    expect(run(setTask(p, 'b', base.tasks.b)).queue).toEqual(['b'])
  })
  it('generates unique Unicode IDs', () => {
    expect(newId('Теория графов', { 'теория-графов': a })).toBe('теория-графов-2')
    expect(newId('123', {})).toBe('task-123')
  })
})
describe('documents', () => {
  const text = serialize(base)
  const read = (s: string) => parse(s, today).project
  it('keeps only the planned start and actual finishes, even after reloading much later', () => {
    const saved = updateText(text, complete('2027-01-05'))
    expect(saved.match(/\d{4}-\d{2}-\d{2}/g)).toEqual([today, '2027-01-05'])
    expect(openProject(saved, '2028-04-04').plan.finish).toBe('2027-01-11')
    expect(() => read(saved + 'finish: 2027-01-11\n')).toThrow()
  })
  it('migrates the previous replanning date only when opening a project', () => {
    const old = '# Notes\n' + text + 'replan: 2027-01-11\n'
    const opened = openProject(old, today)
    expect(opened.text).toContain('# Notes')
    expect(opened.text).not.toContain('replan:')
    expect(opened.project.start).toBe('2027-01-11')
    expect(opened.plan.dates.a.start).toBe('2027-01-11')
    expect(read(opened.text)).toEqual(opened.project)
    expect(() => read(old)).toThrow()
  })
  it('round trips the demo with comments, links and changes', () => {
    const project = read(demo)
    expect(read(serialize(project))).toEqual(project)
    const p = {
      ...project,
      order: run(project).order,
      start: today,
      workdays: ['wed'] as Project['workdays'],
    }
    const edited = updateText(demo, p)
    expect(edited).toContain('# A self-study')
    expect(read(edited)).toEqual(p)
    expect(edited).not.toContain('layerDates')
  })
  it('preserves quotes and inline comments and removes empty fields', () => {
    const s = text.replace('title: A', "title: 'A' # topic")
    const edited = updateText(s, setTask(base, 'a', { ...a, title: 'Графы' }))
    expect(edited).toContain("'Графы' # topic")
    expect(read(updateText(edited, emptyProject(today)))).toEqual(emptyProject(today))
  })
  it.each([
    '[',
    'tasks: {}\ntasks: {}',
    text.replace('days: 3', 'days: -1'),
    text.replace('days: 3', 'days: 1.5'),
    text.replace(today, '2027-02-30'),
    text.replace(/workdays:.*/, 'workdays: []'),
    text + 'order: [a, a]',
    text + 'order: [b, a]',
    text + 'order: [b]',
    text + 'order: [a, x]',
    text + 'unused: true',
    text.replace('title: A', 'links: ["javascript:alert(1)"]\n    title: A'),
  ])('rejects invalid YAML or data %#', (s) => expect(() => read(s)).toThrow())
})

describe('milestone notes', () => {
  it('only toggles GFM items, including nested and numbered tasks', () => {
    const note = {
      ...a,
      description: '# Notes\n\n- [x] One\n  * [ ] Two\n\n1. [X] Three\n\n```\n- [ ] Not a task\n```',
    }
    expect(checklist(note).map((i) => i.checked)).toEqual([true, false, true])
    expect(toggleItem(note, 1).description).toBe(note.description.replace('* [ ]', '* [x]'))
    expect(toggleItem(toggleItem(note, 0), 0)).toEqual(note)
  })
  it('round trips checklist state without affecting the schedule', () => {
    const project = parse(demo, today).project
    const next = setTask(project, 'algebra', toggleItem(project.tasks.algebra, 2))
    const result = parse(updateText(demo, next), today)
    expect(result.plan).toEqual(run(project))
    expect(result.project).toEqual(next)
    expect(result.text).toContain('- [x] Read Chapter 3')
    expect(result.text).toContain('description: |')
  })
})
it('keeps graph geometry independent of order and dates', () => {
  const result = layout(fork.tasks, run(fork))
  expect(result).toEqual(layout(fork.tasks, run({ ...fork, order: ['b', 'a', 'c'] })))
  expect(result.positions.c.y).toBe(stepY)
  expect(result.positions.b.x).toBeGreaterThan(result.positions.a.x)
})

it('routes long edges straight across empty layers and around intervening cards', () => {
  const start = { x: 124, y: 88 }
  const finish = { x: 124, y: 452 }
  expect(route(start, finish)).toBe('M 124 88 L 124 452')
  expect(route(start, finish, start.x, true)).toContain('Q')
  expect(route(start, { ...finish, x: 418 })).toContain('Q')
})

it('preserves the demo columns when Algebra starts in Layer 3', () => {
  const { project, plan } = openProject(demo, today)
  const before = layout(project.tasks, plan)
  const shifted = setTask(project, 'algebra', { ...project.tasks.algebra, layer: 3 })
  const after = layout(shifted.tasks, run(shifted))
  expect(after.span).toBe(before.span)
  for (const id of Object.keys(project.tasks)) {
    expect(after.positions[id].x).toBe(before.positions[id].x)
  }
  expect(after.positions.algebra.y - before.positions.algebra.y).toBe(2 * stepY)
  expect(after.positions.rings.y - before.positions.rings.y).toBe(2 * stepY)
  expect(after.positions.extremal).toEqual(before.positions.extremal)
})

it('reserves root columns and moves colliding tasks into free columns', () => {
  const tasks = {
    a,
    b: { ...b, layer: 2 },
    c: { ...a, after: ['a'] },
    d: { ...a, after: ['a'] },
  }
  const project = { ...base, tasks }
  const before = layout(tasks, run({ ...project, tasks: { ...tasks, b } }))
  const after = layout(tasks, run(project))
  expect(after.positions.b.x).toBe(before.positions.b.x)
  expect(after.positions.c.x).toBe(before.positions.c.x)
  expect(new Set(['b', 'c', 'd'].map((id) => after.positions[id].x)).size).toBe(3)
})

describe('graph navigation', () => {
  const bounds = graphBounds(1130, 6)
  it('centers a fitting axis and stops at both ends of a scrolling axis', () => {
    expect(boundViewport({ x: -9999, y: 9999, zoom: 1 }, bounds, 1440, 568)).toEqual({
      x: 205,
      y: 32,
      zoom: 1,
    })
    expect(boundViewport({ x: 9999, y: -9999, zoom: 1 }, bounds, 1440, 568)).toEqual({
      x: 205,
      y: -352,
      zoom: 1,
    })
  })
  it('accounts for zoom and recenters after a graph shrinks', () => {
    const far = boundViewport({ x: -9999, y: -9999, zoom: 2 }, bounds, 1000, 500)
    expect(far).toEqual({ x: -1332, y: -1340, zoom: 2 })
    expect(boundViewport(far, graphBounds(248, 1), 1000, 500)).toEqual({
      x: 352,
      y: 122,
      zoom: 2,
    })
  })
})

describe('visual edits', () => {
  it('creates a project from an empty task map and keeps new descriptions readable', () => {
    const empty = emptyProject(today)
    const p = setTask(empty, 'first', { ...a, description: '## Heading\n\n- [ ] Read\n- [x] Solve\n' })
    const text = updateText(serialize(empty), p)
    expect(parse(text, today).project).toEqual(p)
    expect(text).toContain('description: |')
  })
  it('restores a manual queue after an export, then resets to declaration order', () => {
    const project = { ...fork, order: ['b', 'a', 'c'] }
    const text = updateText(serialize(fork), project)
    expect(parse(text, today).plan.order).toEqual(project.order)
    expect(parse(updateText(text, fork), today).plan.order).toEqual(['a', 'b', 'c'])
  })
  it('always starts after actual work even with an earlier explicit anchor', () => {
    const p = { ...complete('2027-01-08'), start: '2027-01-03' }
    expect(run(p).dates.b.start).toBe('2027-01-11')
  })
  it('rejects duplicate YAML task keys and invalid optional fields', () => {
    expect(() => parse(serialize(fork) + '  a: {title: Duplicate, days: 1}\n', today)).toThrow(/unique/)
    for (const field of [
      { remaining: 0 },
      { completed: '2027-04-31' },
      { links: ['javascript:alert(1)'] },
    ]) {
      expect(() => parse(serialize(setTask(fork, 'a', { ...a, ...field })), today)).toThrow()
    }
  })
  it.each([0, -1, 1.5, 1001, '3'])('rejects an invalid starting layer %s', (layer) => {
    expect(() =>
      parse(serialize(base).replace('days: 3', `days: 3\n    layer: ${JSON.stringify(layer)}`), today),
    ).toThrow()
  })
})

it('keeps independent chains straight when their YAML declarations are interleaved', () => {
  const tasks = {
    research: a,
    practice: a,
    counting: a,
    practiceNext: { ...a, after: ['practice'] },
    lp: a,
    countingNext: { ...a, after: ['counting'] },
    researchNext: { ...a, after: ['research'] },
    lpNext: { ...a, after: ['lp'] },
    researchLast: { ...a, after: ['researchNext'] },
    practiceLast: { ...a, after: ['practiceNext'] },
    lpLast: { ...a, after: ['lpNext'] },
    countingLast: { ...a, after: ['countingNext'] },
  }
  const plan = run({ ...base, tasks })
  const { positions } = layout(tasks, plan)
  expect(plan.layers[1]).toEqual(['practiceNext', 'countingNext', 'researchNext', 'lpNext'])
  for (const id of ['research', 'practice', 'counting', 'lp']) {
    expect(positions[id + 'Next'].x).toBe(positions[id].x)
    expect(positions[id + 'Last'].x).toBe(positions[id].x)
  }
})

it('routes long edges straight across empty layers and around intervening cards', () => {
  const start = { x: 124, y: 88 }
  const finish = { x: 124, y: 452 }
  expect(route(start, finish)).toBe('M 124 88 L 124 452')
  expect(route(start, finish, start.x, true)).toContain('Q')
  expect(route(start, { ...finish, x: 418 })).toContain('Q')
})
