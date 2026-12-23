import { useEffect, useState } from 'react'
import { Archive, ArchiveRestore, Copy, FolderOpen } from 'lucide-react'
import { examples } from '../../../../packages/shared/examples'
import { calculate, type Snapshot, type Summary } from '../../../../packages/shared/finance'
import { api, message } from '../api'
import { comparisonRows } from './Results'

export const loadSnapshot = (id: string, revision?: number) =>
  api<Snapshot>('simulations/' + id + (revision ? '?revision=' + revision : ''))
type Item = Pick<Snapshot, 'input' | 'results' | 'number' | 'engineVersion'>

export function Library({
  items,
  open,
  duplicate,
  archive,
}: {
  items: Summary[]
  open: (id: string) => void
  duplicate: (row: Summary) => void
  archive: (row: Summary) => void
}) {
  const [archived, setArchived] = useState(false)
  const visible = items.filter((row) => !!row.archivedAt === archived)
  return (
    <section className="panel sim-block library">
      <div className="sim-heading">
        <h2>Saved scenarios</h2>
        <button className="text-btn" onClick={() => setArchived(!archived)}>
          {archived ? 'Show active' : 'Show archived'}
        </button>
      </div>
      {visible.length === 0 && (
        <p>
          {archived
            ? 'No archived scenarios.'
            : 'Save a scenario to see it here. Each save keeps a new revision.'}
        </p>
      )}
      {visible.map((row) => (
        <article key={row.id}>
          <div>
            <h3>{row.name}</h3>
            <small>
              Revision {row.revision} · {new Date(row.updatedAt).toLocaleString()}
            </small>
          </div>
          <div className="actions">
            <button className="text-btn" onClick={() => open(row.id)}>
              <FolderOpen size={17} />
              Open
            </button>
            <button className="text-btn" onClick={() => duplicate(row)}>
              <Copy size={16} />
              Duplicate
            </button>
            <button className="text-btn" onClick={() => archive(row)}>
              {archived ? (
                <>
                  <ArchiveRestore size={17} />
                  Restore
                </>
              ) : (
                <>
                  <Archive size={17} />
                  Archive
                </>
              )}
            </button>
          </div>
        </article>
      ))}
    </section>
  )
}

export function Comparison({ items }: { items: Summary[] }) {
  const [selection, setSelection] = useState<[string, string]>(
    items.length >= 2 ? [items[0].id, items[1].id] : ['A', 'B'],
  )
  const [pair, setPair] = useState<Item[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    let current = true
    setPair([])
    setError('')
    const fetchItem = async (id: string): Promise<Item> => {
      if (id !== 'A' && id !== 'B') return loadSnapshot(id)
      const input = examples[id === 'A' ? 6 : 7]
      const results = calculate(input)
      return { input, results, number: 0, engineVersion: results.version }
    }
    void Promise.all(selection.map(fetchItem))
      .then((data) => {
        if (current) setPair(data)
      })
      .catch((e) => {
        if (current) setError(message(e))
      })
    return () => {
      current = false
    }
  }, [selection])
  const [a, b] = pair
  const first: Record<string, string> = a ? comparisonRows(a.results) : {}
  const second: Record<string, string> = b ? comparisonRows(b.results) : {}
  return (
    <section className="panel sim-block comparison">
      <h2>Compare scenarios</h2>
      <p>
        Choose two saved months or try the participation examples. Comparisons use the latest saved
        revision.
      </p>
      <div className="two-fields">
        {selection.map((value, i) => (
          <label key={i} className="sim-field">
            Scenario {i === 0 ? 'A' : 'B'}
            <select
              value={value}
              onChange={(e) =>
                setSelection(i === 0 ? [e.target.value, selection[1]] : [selection[0], e.target.value])
              }
            >
              <optgroup label="Saved">
                {items.map((row) => (
                  <option key={row.id} value={row.id} disabled={row.id === selection[1 - i]}>
                    {row.name}
                    {row.archivedAt ? ' (archived)' : ''} · r{row.revision}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Examples">
                {['A', 'B'].map((id, j) => (
                  <option key={id} value={id} disabled={id === selection[1 - i]}>
                    {examples[6 + j].name}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
        ))}
      </div>
      {selection.includes('A') && selection.includes('B') && (
        <p className="target-answer">
          Doubling combined time from 500 to 1,000 hours with the same profit halves the labor rate from
          $42 to $21 per hour. Everyone keeps the same share.
        </p>
      )}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : a && b ? (
        <table>
          <caption className="sr-only">Side-by-side financial results in US dollars</caption>
          <thead>
            <tr>
              <th>Monthly results</th>
              {pair.map(({ input, results, number, engineVersion }, i) => (
                <th key={i} scope="col">
                  {input.name}
                  <small>
                    {input.month} · {results.status}
                  </small>
                  <small>
                    {number ? 'r' + number : 'Example'} · v{engineVersion}
                  </small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.keys(first).map((key) => (
              <tr key={key}>
                <th scope="row">{key}</th>
                <td>{first[key]}</td>
                <td>{second[key]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p role="status">Loading comparison…</p>
      )}
    </section>
  )
}
