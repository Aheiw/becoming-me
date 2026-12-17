import { Fragment, memo, type ReactNode } from 'react'
import styles from './SimpleMarkdown.module.css'

function inlineFormat(text: string, cite?: (id: string) => ReactNode): ReactNode[] {
  const citations = (value: string) => cite ? value.split(/(【对话原文-\d+】)/gu).map((part, index) => /^【对话原文-\d+】$/u.test(part)
    ? <Fragment key={index}>{cite(part.slice(1, -1))}</Fragment> : part) : value;
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((part, i) =>
    part.startsWith('**') && part.endsWith('**')
      ? <strong key={i}>{citations(part.slice(2, -2))}</strong>
      : <Fragment key={i}>{citations(part)}</Fragment>
  )
}

function markdownNodes(children: string, cite?: (id: string) => ReactNode): ReactNode[] {
  const format = (text: string) => inlineFormat(text, cite)
  const lines = children.split('\n')
  const nodes: ReactNode[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    if (line.startsWith('### ')) {
      nodes.push(<h3 key={i} className={styles.h3}>{format(line.slice(4))}</h3>)
      i++
    } else if (line.startsWith('## ')) {
      nodes.push(<h2 key={i} className={styles.h2}>{format(line.slice(3))}</h2>)
      i++
    } else if (line.startsWith('# ')) {
      nodes.push(<h1 key={i} className={styles.h1}>{format(line.slice(2))}</h1>)
      i++
    } else if (line.startsWith('> ')) {
      nodes.push(<blockquote key={i} className={styles.blockquote}>{format(line.slice(2))}</blockquote>)
      i++
    } else if (line.startsWith('- ')) {
      const items: ReactNode[] = []
      while (i < lines.length && lines[i].startsWith('- ')) {
        items.push(<li key={i}>{format(lines[i].slice(2))}</li>)
        i++
      }
      nodes.push(<ul key={`ul-${i}`} className={styles.ul}>{items}</ul>)
    } else if (line.startsWith('|')) {
      const rows: string[][] = []
      while (i < lines.length && lines[i].startsWith('|')) {
        const row = lines[i].split('|').slice(1, -1).map(c => c.trim())
        if (!row.every(c => /^[-: ]+$/.test(c))) rows.push(row)
        i++
      }
      if (rows.length > 0) {
        nodes.push(
          <table key={`tbl-${i}`} className={styles.table}>
            <thead>
              <tr>{rows[0].map((c, j) => <th key={j}>{format(c)}</th>)}</tr>
            </thead>
            <tbody>
              {rows.slice(1).map((row, r) => (
                <tr key={r}>{row.map((c, j) => <td key={j}>{format(c)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        )
      }
    } else if (line.trim() === '' || line.startsWith('---')) {
      i++
    } else {
      nodes.push(<p key={i} className={styles.p}>{format(line)}</p>)
      i++
    }
  }

  return nodes
}

const MarkdownContent = memo(function MarkdownContent({ text }: { text: string }) {
  return <>{markdownNodes(text)}</>
})

export function StreamingMarkdown({ blocks, pending }: { blocks: string[]; pending: string }) {
  return <div className={styles.root}>
    {blocks.map((text, index) => <MarkdownContent key={index} text={text} />)}
    {pending && <MarkdownContent key={blocks.length} text={pending} />}
  </div>
}

export default function SimpleMarkdown({ children, cite }: { children: string; cite?: (id: string) => ReactNode }) {
  return <div className={styles.root}>{markdownNodes(children, cite)}</div>
}
