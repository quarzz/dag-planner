import { Document, isMap, isSeq, parseDocument, visit } from 'yaml'
import { projectSchema, type Project } from './model'
import { schedule } from './schedule'

function read(text: string) {
  const doc = parseDocument(text, { uniqueKeys: true })
  const error = doc.errors[0] ?? doc.warnings[0]
  if (error) throw Error(error.message)
  visit(doc, {
    Alias() {
      throw Error('Expand YAML aliases before editing this project.')
    },
  })
  return doc
}
// Older version 1 projects used replan in place of start. Only migrate on
// import or restore so a partially typed source document is never rewritten.
export function openProject(text: string, today: string) {
  const doc = read(text)
  if (doc.has('replan')) {
    if (!doc.has('start')) throw Error('Missing planned start date.')
    doc.set('start', doc.get('replan'))
    doc.delete('replan')
    text = doc.toString({ lineWidth: 100, flowCollectionPadding: false })
  }
  return validate(text, doc.toJS(), today)
}

export function parse(text: string, today: string) {
  return validate(text, read(text).toJS(), today)
}

function validate(text: string, data: unknown, today: string) {
  const result = projectSchema.safeParse(data)
  if (!result.success)
    throw Error(
      result.error.issues.map((i) => (i.path.join('.') || 'Project') + ': ' + i.message).join('\n'),
    )
  const project = result.data
  return { text, project, plan: schedule(project, today) }
}

function compactLists(doc: Document) {
  visit(doc, {
    Seq(_, node) {
      node.flow = true
    },
  })
  return doc.toString({ lineWidth: 100, flowCollectionPadding: false })
}

export function serialize(project: Project) {
  return compactLists(new Document(project))
}

// Patch changed fields in the original syntax tree so comments, key order,
// flow collections and scalar styles survive unrelated changes.
export function updateText(text: string, project: Project) {
  const doc = read(text)
  function patch(path: string[], before: unknown, after: unknown) {
    if (JSON.stringify(before) === JSON.stringify(after)) return
    const node = doc.getIn(path, true)
    if (isMap(node) && after && typeof after === 'object' && !Array.isArray(after)) {
      // An empty tasks: {} would force all future notes into quoted flow scalars.
      if (path[0] === 'tasks' && path.length === 1 && !node.items.length) node.flow = false
      const old = before as Record<string, unknown>
      for (const key of Object.keys(old)) if (!Object.hasOwn(after, key)) doc.deleteIn([...path, key])
      for (const [key, value] of Object.entries(after)) patch([...path, key], old[key], value)
    } else if (isSeq(node) && Array.isArray(after)) {
      node.items = after.map(
        (item) => node.items.find((n) => String(n) === item) ?? doc.createNode(item),
      )
    } else if (after === undefined) {
      doc.deleteIn(path)
    } else if (typeof after === 'object') {
      const value = doc.createNode(after)
      visit(value, {
        Seq(_, seq) {
          seq.flow = true
        },
      })
      if (path.length === 2 && path[0] === 'tasks') value.spaceBefore = true
      doc.setIn(path, value)
    } else doc.setIn(path, after)
  }
  patch([], doc.toJS(), project)
  return doc.toString({ lineWidth: 100, flowCollectionPadding: false })
}
