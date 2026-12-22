import { definePlugin, defineRule } from '@oxlint/plugins'

const language = new Set(['language', 'resolvedLanguage'])
const formatters = new Set(['formatNumber', 'formatCompactNumber', 'formatMoney'])
const property = (node) => node?.name ?? node?.value
const rule = defineRule({
  meta: {
    type: 'problem',
    messages: { invalid: 'Use a valid BCP 47 locale or convert UI languages with toIntlLocale().' },
  },
  create(context) {
    const unsafe = (node, seen = new Set()) => {
      if (!node || seen.has(node)) return false
      seen.add(node)
      switch (node.type) {
        case 'Literal': {
          if (typeof node.value !== 'string') return false
          if (['zhCN', 'zhTW'].includes(node.value)) return true
          try {
            Intl.getCanonicalLocales(node.value)
            return false
          } catch {
            return true
          }
        }
        case 'TSAsExpression':
        case 'TSNonNullExpression':
        case 'ChainExpression':
          return unsafe(node.expression, seen)
        case 'ArrayExpression':
          return node.elements.some((n) => unsafe(n, seen))
        case 'MemberExpression':
          return language.has(property(node.property))
        case 'LogicalExpression':
          return unsafe(node.left, seen) || unsafe(node.right, seen)
        case 'ConditionalExpression':
          return unsafe(node.consequent, seen) || unsafe(node.alternate, seen)
        case 'Identifier': {
          if (language.has(node.name)) return true
          let scope = context.sourceCode.getScope(node)
          while (scope && !scope.set.has(node.name)) scope = scope.upper
          const symbol = scope?.set.get(node.name)
          for (const def of symbol?.defs ?? []) {
            const decl = def.node
            if (decl.id?.type === 'ObjectPattern') {
              if (
                decl.id.properties.some(
                  (p) =>
                    language.has(property(p.key)) && property(p.value?.left ?? p.value) === node.name,
                )
              )
                return true
            } else if (unsafe(decl.init, seen)) return true
          }
          return (
            symbol?.references.some(
              (r) =>
                r.isWrite() &&
                !r.init &&
                r.identifier.range[0] < node.range[0] &&
                unsafe(r.writeExpr, seen),
            ) ?? false
          )
        }
        default:
          return false
      }
    }
    function check(node) {
      const callee = node.callee
      let pos
      if (callee.type === 'MemberExpression') {
        const method = property(callee.property)
        if (
          callee.object.name === 'Intl' ||
          [
            'toLocaleString',
            'toLocaleDateString',
            'toLocaleTimeString',
            'toLocaleLowerCase',
            'toLocaleUpperCase',
          ].includes(method)
        )
          pos = 0
        if (method === 'localeCompare') pos = 1
      } else if (formatters.has(callee.name)) pos = 1
      if (pos !== undefined && unsafe(node.arguments[pos]))
        context.report({ node: node.arguments[pos], messageId: 'invalid' })
    }
    return { NewExpression: check, CallExpression: check }
  },
})
export default definePlugin({ meta: { name: 'project' }, rules: { 'intl-locale': rule } })
