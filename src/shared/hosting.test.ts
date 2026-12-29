import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

/*
 * The host answers a request for a missing file with the app's page, and adds the headers set for that
 * address. A long lifetime there makes a browser keep the wrong answer, and the app stays broken.
 */
it('never tells browsers to keep a file without checking it', () => {
  const lines = readFileSync('public/_headers', 'utf8').split('\n')
  expect(lines.filter((line) => /^\s*cache-control:/i.test(line))).toEqual([])
})
