/**
 * Our own Oxlint rules. Oxlint's support for these is in alpha, so an Oxlint update may need a change here.
 * The tests beside this file run with `npm test`.
 */

const EFFECTS = new Set(['useEffect', 'useLayoutEffect'])
const ANSWERS = new Set(['then', 'catch', 'finally'])
/** An effect that calls one of these keeps a value up to date, which `use` can't do. */
const KEEPS_GOING = new Set(['addEventListener', 'setInterval', 'setTimeout', 'subscribe'])

/** The last part of what is called: `then` for `load().then()`, `useState` for `React.useState()`. */
const calledName = ({ callee }) => (callee.type === 'MemberExpression' ? callee.property.name : callee.name)
const isFunction = (node) => /Function/.test(node.type)

/** Visits `node` and everything in it, in the order it is written. */
function walk(node, visit) {
  visit(node)
  for (const [key, child] of Object.entries(node)) {
    if (key === 'parent') continue
    for (const item of Array.isArray(child) ? child : [child]) {
      if (typeof item?.type === 'string') walk(item, visit)
    }
  }
}

function everyIn(node, matches) {
  const found = []
  walk(node, (item) => {
    if (matches(item)) found.push(item)
  })
  return found
}

/** Whether `fn` itself awaits something that ends before `position`. */
function awaitsBefore(fn, position) {
  let found = false
  const look = (node) => {
    if (node !== fn && isFunction(node)) return
    if (node.type === 'AwaitExpression' && node.range[1] <= position) found = true
    for (const [key, child] of Object.entries(node)) {
      if (key === 'parent') continue
      for (const item of Array.isArray(child) ? child : [child]) if (typeof item?.type === 'string') look(item)
    }
  }
  look(fn)
  return found
}

/** Finds an effect that loads something once and puts the answer in state. */
const noLoadInEffect = {
  meta: {
    type: 'suggestion',
    messages: {
      load: 'Don’t load data in an effect and copy it into state. Start the request where it is asked for, such as the click, and read its promise with `use` inside `Suspense`.',
    },
    schema: [],
  },
  create(context) {
    const setters = new Set()
    const isSetter = (node) => node?.type === 'Identifier' && setters.has(node.name)
    const isSetterCall = (node) => node.type === 'CallExpression' && isSetter(node.callee)

    return {
      VariableDeclarator({ id, init }) {
        if (id.type !== 'ArrayPattern' || init?.type !== 'CallExpression') return
        if (!['useState', 'useReducer'].includes(calledName(init))) return
        const setter = id.elements[1]
        if (setter?.type === 'Identifier') setters.add(setter.name)
      },
      CallExpression(node) {
        const effect = node.arguments[0]
        if (!EFFECTS.has(calledName(node)) || !effect || !isFunction(effect)) return
        const calls = everyIn(effect, (item) => item.type === 'CallExpression')
        if (calls.some((call) => KEEPS_GOING.has(calledName(call)))) return

        const handlers = calls.filter((call) => ANSWERS.has(calledName(call))).flatMap((call) => call.arguments)
        const fromThen = handlers.some(
          (handler) => isSetter(handler) || (isFunction(handler) && everyIn(handler, isSetterCall).length > 0),
        )
        const fromAwait = everyIn(effect, (item) => isFunction(item) && item.async).some((fn) =>
          everyIn(fn, isSetterCall).some((call) => awaitsBefore(fn, call.range[1])),
        )
        if (fromThen || fromAwait) context.report({ node: node.callee, messageId: 'load' })
      },
    }
  },
}

export default { meta: { name: 'home-hub' }, rules: { 'no-load-in-effect': noLoadInEffect } }
