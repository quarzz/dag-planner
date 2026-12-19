import { useEffect, useRef } from 'react'
import { EditorView, basicSetup } from 'codemirror'
import { EditorState, Transaction } from '@codemirror/state'
import { yaml } from '@codemirror/lang-yaml'
import { AlertCircle, Check, Download } from 'lucide-react'
import { IconButton } from './common'

interface Props {
  text: string
  onChange: (text: string) => void
  error: string
  discard: () => void
  download: () => void
}
export default function Source({ text, onChange, error, discard, download }: Props) {
  const area = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const callback = useRef(onChange)
  callback.current = onChange
  useEffect(() => {
    const editor = new EditorView({
      parent: area.current!,
      state: EditorState.create({
        doc: text,
        extensions: [
          basicSetup,
          yaml(),
          EditorState.tabSize.of(2),
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({ 'aria-label': 'YAML source' }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !update.transactions.some((t) => t.annotation(Transaction.remote)))
              callback.current(update.state.doc.toString())
          }),
        ],
      }),
    })
    view.current = editor
    return () => editor.destroy()
  }, [])
  useEffect(() => {
    const editor = view.current!
    if (editor.state.doc.toString() !== text)
      editor.dispatch({
        changes: { from: 0, to: editor.state.doc.length, insert: text },
        annotations: [Transaction.remote.of(true), Transaction.addToHistory.of(false)],
      })
  }, [text])
  return (
    <section className="source">
      <header>
        Project YAML
        <div className="grow" />
        {error ? (
          <span className="error">
            <AlertCircle />
            Invalid draft
          </span>
        ) : (
          <span>
            <Check />
            Valid YAML
          </span>
        )}
        <IconButton title="Download source" onClick={download}>
          <Download />
        </IconButton>
      </header>
      <div className="editor" ref={area} />
      {error && (
        <div className="error-box">
          <div role="alert">{error}</div>
          <button onClick={discard}>Discard draft</button>
        </div>
      )}
    </section>
  )
}
