import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import { visit } from 'unist-util-visit'
import type { Root } from 'hast'
import type { Task } from './domain/model'

const parser = unified().use(remarkParse).use(remarkGfm)
const cache = new WeakMap<Task, ReturnType<typeof findItems>>()

// The GFM parser distinguishes list items from similar text in code blocks.
// Save only offsets in memory. Toggle one character without serializing Markdown.
function findItems(text: string) {
  const items: { offset: number; checked: boolean }[] = []
  visit(parser.parse(text), 'listItem', (node) => {
    const start = node.position?.start.offset
    if (node.checked == null || start === undefined) return
    const marker = text.slice(start).match(/^(?:[-*+]|\d+[.)])[ \t]+\[[ xX]\]/)
    if (marker) items.push({ offset: start + marker[0].length - 2, checked: node.checked })
  })
  return items
}
export function checklist(task: Task) {
  if (!cache.has(task)) cache.set(task, findItems(task.description ?? ''))
  return cache.get(task)!
}
export function toggleItem(task: Task, index: number) {
  const { offset, checked } = checklist(task)[index]
  const text = task.description!
  return { ...task, description: text.slice(0, offset) + (checked ? ' ' : 'x') + text.slice(offset + 1) }
}

// Number rendered checkboxes in the same document order as the parsed list items.
export function numberItems() {
  return (tree: Root) => {
    let index = 0
    visit(tree, 'element', (node) => {
      if (node.tagName === 'input' && node.properties.type === 'checkbox')
        node.properties.value = String(index++)
    })
  }
}
