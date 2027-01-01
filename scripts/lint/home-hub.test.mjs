import { RuleTester } from 'oxlint/plugins-dev'
import { describe, it } from 'vitest'
import plugin from './home-hub.mjs'

RuleTester.describe = describe
RuleTester.it = it

const inEffect = (body) => `function Part() {
  const [value, setValue] = useState(null)
  useEffect(() => { ${body} }, [])
}`
const errors = [{ messageId: 'load' }]

new RuleTester().run('no-load-in-effect', plugin.rules['no-load-in-effect'], {
  valid: [
    { name: 'reading a promise with use', code: 'function Part({ asking }) { const value = use(asking) }' },
    { name: 'loading after a click', code: 'const go = async () => { setValue(await load()) }' },
    { name: 'setting state from a browser event', code: inEffect('addEventListener("online", () => setValue(1))') },
    {
      name: 'keeping a value up to date',
      code: inEffect('const go = () => load().then(setValue); go(); const timer = setInterval(go, 1000)'),
    },
    { name: 'a request whose answer is not kept', code: inEffect('void load().then(() => log("done"))') },
    { name: 'state set before the wait', code: inEffect('const go = async () => { setValue(1); await save() }; go()') },
  ],
  invalid: [
    { name: 'then with a function', code: inEffect('load().then((found) => { if (found) setValue(found) })'), errors },
    { name: 'then with the setter itself', code: inEffect('load().then(setValue)'), errors },
    { name: 'catch', code: inEffect('load().catch(() => setValue("failed"))'), errors },
    {
      name: 'await first',
      code: inEffect('const go = async () => { const a = await load(); setValue(a) }; go()'),
      errors,
    },
    { name: 'await inside the setter', code: inEffect('(async () => { setValue(await load()) })()'), errors },
    {
      name: 'React.useEffect',
      code: 'function Part() { const [a, setA] = React.useState(0); React.useEffect(() => { load().then(setA) }, []) }',
      errors,
    },
  ],
})
