import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import v8 from '@vitest/coverage-v8'
import { V8CoverageProvider } from '@vitest/coverage-v8/dist/provider.js'

/**
 * Counts what the unit tests and the browser flows run together, so nothing a flow already checks
 * needs a unit test as well. `npm run coverage` runs the flows first, which leave what each page ran
 * in `coverage/flows` (see `covered` in `tests/flows/flow.ts`), then the unit tests, which report both.
 */
const FLOWS_DIR = path.resolve('coverage/flows')

/** The map from served code back to the source, which Vite puts at the end of each file in development. */
function sourceMap(code) {
  const inline = /\/\/# sourceMappingURL=data:application\/json;base64,([\w+/=]+)\s*$/.exec(code)?.[1]
  return inline ? JSON.parse(Buffer.from(inline, 'base64').toString()) : null
}

const startOf = ({ start }) => `${start.line}:${start.column}`
const wholeOf = (place) => `${startOf(place)}-${place.end.line}:${place.end.column}`

/** The kinds of thing that are counted: where each is listed, where its hits are, and where it sits in the file. */
const KINDS = [
  { map: 'statementMap', hits: 's', name: () => '', place: (statement) => statement },
  { map: 'fnMap', hits: 'f', name: () => '', place: (fn) => fn.loc },
  { map: 'branchMap', hits: 'b', name: (branch) => `${branch.type}/${branch.locations.length} `, place: (b) => b.loc },
]

/**
 * Adds a flow's hits to the unit tests' count of the same file. The unit tests' list of what there is to
 * cover is the one that stands: the browser is served slightly different code, with extra lines for imports
 * and some ends in another place. So a place is matched in full, or by its start when only one begins there.
 * Anything that can't be matched is left out, which can only make the total lower than the truth.
 */
function addHits(total, flow) {
  for (const { map, hits, name, place } of KINDS) {
    const exact = new Map()
    const byStart = new Map()
    for (const [id, item] of Object.entries(total[map])) {
      exact.set(name(item) + wholeOf(place(item)), id)
      const start = name(item) + startOf(place(item))
      byStart.set(start, byStart.has(start) ? null : id)
    }
    for (const [flowId, item] of Object.entries(flow[map])) {
      const id = exact.get(name(item) + wholeOf(place(item))) ?? byStart.get(name(item) + startOf(place(item)))
      if (!id) continue
      const ran = flow[hits][flowId]
      if (Array.isArray(ran)) total[hits][id] = total[hits][id].map((count, i) => count + ran[i])
      else total[hits][id] += ran
    }
  }
}

class WithFlows extends V8CoverageProvider {
  async generateCoverage(context) {
    const total = await super.generateCoverage(context)
    const recordings = existsSync(FLOWS_DIR) ? readdirSync(FLOWS_DIR) : []
    if (recordings.length === 0)
      throw new Error('The flows left no coverage. Use `npm run coverage`, which runs them first.')
    for (const name of recordings)
      for (const { url, source, functions } of JSON.parse(readFileSync(path.join(FLOWS_DIR, name), 'utf8'))) {
        const file = path.join(this.ctx.config.root, decodeURIComponent(new URL(url).pathname))
        const map = sourceMap(source)
        if (!map || !this.isIncluded(file)) continue
        const address = pathToFileURL(file).href
        const ran = await this.remapCoverage(
          address,
          0,
          { code: source, map: { ...map, sources: [address] } },
          functions,
        )
        for (const [covered, flow] of Object.entries(ran)) {
          const filename = covered.startsWith('file:') ? fileURLToPath(covered) : covered
          addHits(total.fileCoverageFor(filename).data, flow.data ?? flow)
        }
      }
    return total
  }
}

export default { ...v8, getProvider: () => new WithFlows() }
