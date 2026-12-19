import { useState } from 'react'
import Markdown, { defaultUrlTransform } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { ExternalLink, Pencil, X, Trash2, CalendarDays, Clock3, ListChecks } from 'lucide-react'
import { checklist, numberItems, toggleItem } from '../checklists'
import { setTask } from '../domain/graph'
import { Checkbox, IconButton, date, duration, tint, type Shared } from './common'

type Props = Shared & { id: string; remove: () => void }
export function Details({ id, project, plan, change, select, toggle, edit, remove }: Props) {
  const [source, write] = useState(false)
  const task = project.tasks[id],
    items = checklist(task),
    entry = plan.dates[id]
  const progress = items.filter((i) => i.checked).length
  return (
    <aside className="details" aria-label="Task details" style={tint(task.color)}>
      <header>
        <span className="dot" />
        Task details
        <div className="grow" />
        <button onClick={() => edit(id)}>
          <Pencil />
          Edit task
        </button>
        <IconButton title="Delete task" onClick={remove}>
          <Trash2 />
        </IconButton>
        <IconButton title="Close details" onClick={() => select(null)}>
          <X />
        </IconButton>
      </header>
      <div className="detail-content">
        <h2>
          <Checkbox task={task} onClick={() => toggle(id)} />
          {task.title}
        </h2>
        <div className="facts">
          <span>
            <Clock3 />
            {duration(task)} {duration(task) === 1 ? 'day' : 'days'}
          </span>
          <span>
            <CalendarDays />
            {date(entry.finish)}
          </span>
          {!!items.length && (
            <span>
              <ListChecks />
              {progress}/{items.length}
            </span>
          )}
        </div>
        {!!task.after?.length && (
          <div className="parents">
            After{' '}
            {task.after.map((i) => (
              <button key={i} onClick={() => select({ id: i })}>
                {project.tasks[i].title}
              </button>
            ))}
          </div>
        )}
        <div className="description-title">
          <b>Description</b>
          <div className="switch">
            <button aria-pressed={!source} onClick={() => write(false)}>
              Preview
            </button>
            <button aria-pressed={source} onClick={() => write(true)}>
              Markdown
            </button>
          </div>
        </div>
        {source ? (
          <textarea
            className="markdown-input"
            autoFocus
            aria-label="Markdown description"
            placeholder="Write Markdown here…"
            value={task.description ?? ''}
            onChange={(e) => change((p) => setTask(p, id, { ...task, description: e.target.value }))}
          />
        ) : (
          <article className="markdown">
            {!task.description && (
              <button className="secondary" onClick={() => write(true)}>
                Add description
              </button>
            )}
            <Markdown
              remarkPlugins={[remarkGfm]}
              rehypePlugins={[numberItems]}
              skipHtml
              urlTransform={(url) => (/^(obsidian|file):/i.test(url) ? url : defaultUrlTransform(url))}
              components={{
                input: ({ value, checked }) => (
                  <input
                    type="checkbox"
                    aria-label={'Checklist item ' + (Number(value) + 1)}
                    checked={!!checked}
                    onChange={() => change((p) => setTask(p, id, toggleItem(task, Number(value))))}
                  />
                ),
                a: ({ children, href }) => (
                  <a href={href} target="_blank" rel="noreferrer">
                    {children}
                  </a>
                ),
                img: ({ alt }) => <em>{alt}</em>,
              }}
            >
              {task.description}
            </Markdown>
          </article>
        )}
        {!!task.links?.length && (
          <div className="links">
            <b>Links</b>
            {task.links.map((link, index) => (
              <a key={index} target="_blank" rel="noreferrer" href={link}>
                <ExternalLink />
                {link}
              </a>
            ))}
          </div>
        )}
      </div>
    </aside>
  )
}
