import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path/posix'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = fileURLToPath(new URL('../', import.meta.url))
const permitted = {
  tokens: [],
  core: ['tokens'],
  dom: ['core', 'tokens'],
  glass: ['core', 'tokens'],
  components: ['core', 'tokens', 'dom'],
  lab: ['core', 'tokens', 'dom', 'components', 'glass']
}
const entries = {
  tokens: ['config.ts', 'index.ts', 'geometry.ts', 'theme.css', 'budget.ts', 'timing.ts'],
  core: ['markup.ts', 'geometry.ts', 'elastic.ts', 'fusion.ts', 'optics.ts', 'basic.ts', 'adjust.ts', 'adjust-motion.ts', 'nav-motion.ts', 'nav.ts', 'data.ts', 'quality.ts'],
  dom: ['config.ts', 'point.ts', 'strain.ts', 'preferences.ts', 'scheduler.ts', 'rows.ts', 'optics.ts', 'rail.ts', 'transitions.ts', 'morph.ts', 'presence.ts', 'surface.ts', 'anchor.ts', 'pressure.ts'],
  components: ['basic', 'adjust', 'nav', 'data', 'crystal', 'fields', 'surfaces', 'collection'].flatMap(name => [name + '.ts', name + '.css']).concat('shared/copy.ts'),
  glass: ['index.ts']
}
const registry = JSON.parse(readFileSync(path.join(root, 'spec/dependencies.json'), 'utf8'))

export function checkDeps(manifest, registration = registry) {
  if (Object.keys(registration.runtime).length) throw new Error('Runtime dependencies not permitted')
  for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies', 'bundledDependencies', 'bundleDependencies']) {
    if (Object.keys(manifest[field] ?? {}).length) throw new Error('No runtime dependency allowed in ' + field)
  }
  const dev = manifest.devDependencies ?? {}
  const tools = registration.development
  for (const name of new Set([...Object.keys(dev), ...Object.keys(tools)])) {
    const [version, license, reason] = Object.hasOwn(tools, name) ? tools[name] : []
    if (!/^\d+\.\d+\.\d+$/.test(version) || !license || !reason || version !== dev[name]) {
      throw new Error('Unregistered tool/version ' + name)
    }
  }
}

function canonical(file) {
  return /^(packages|apps|spec)\//.test(file) ? file : 'packages/' + file
}

function owner(file) {
  const [base, group] = file.split('/')
  if (base === 'apps' && group === 'lab') return group
  if (base === 'packages' && group !== 'lab' && Object.hasOwn(entries, group)) return group
  throw new Error('Unregistered package ' + file)
}

// 只接受本库构建支持的显式相对路径。先匹配规范化后的源码位置，再比较完整依赖图。
export function checkEdge(source, request) {
  const file = canonical(source)
  const from = owner(file)
  const target = path.join(path.dirname(file), request).replace(/\.js$/, '.ts')
  if (from === 'lab' && request === '../../spec/budgets.json' && target === 'spec/budgets.json') return target
  if (!/^\.{1,2}\/[-a-zA-Z0-9./]+\.(?:js|css)$/.test(request)
    || (file.endsWith('.css') && !target.endsWith('.css'))) {
    throw new Error(file + ' unsupported import ' + request)
  }
  const to = owner(target)
  if (from === 'components' && to === from) {
    const family = name => name.split('/')[2].split('.')[0]
    // The public inspector composes the public range control, including its binding.
    const composed = file === 'packages/components/surfaces.ts' && target === 'packages/components/adjust.ts'
    if (!composed && family(file) !== family(target) && family(target) !== 'shared') {
      throw new Error(file + ' private component edge ' + request)
    }
  }
  const key = target.split('/').slice(2).join('/')
  if (from !== to && (!permitted[from].includes(to) || !entries[to]?.includes(key))) {
    throw new Error(file + ' forbidden edge ' + request)
  }
  if ((to === 'glass' && from === 'lab' && file !== 'apps/lab/optical.ts')
    || target === 'apps/lab/optical.ts') {
    throw new Error(file + ' cannot preload optional renderer ' + request)
  }
  return target
}

function specifier(node) {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return node.moduleSpecifier
  if (ts.isImportTypeNode(node)) return ts.isLiteralTypeNode(node.argument) ? node.argument.literal : node.argument
  if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
    return node.moduleReference.expression
  }
  if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
    return node.arguments[0] ?? node
  }
}

const globals = new Set([
  'window', 'self', 'globalThis', 'document', 'location', 'navigator', 'screen', 'performance',
  'requestAnimationFrame', 'cancelAnimationFrame', 'localStorage', 'sessionStorage', 'getComputedStyle',
  'matchMedia', 'setInterval', 'setTimeout', 'fetch', 'ResizeObserver', 'MutationObserver', 'Image'
])

function pureRead(node) {
  if (ts.isPropertyAccessExpression(node) && node.expression.getText() === 'Date' && node.name.text === 'now') return true
  if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'Date') return true
  if (ts.isNewExpression(node) && node.expression.getText() === 'Date' && !node.arguments?.length) return true
  if (!ts.isIdentifier(node) || !globals.has(node.text)) return false
  const parent = node.parent
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) return false
  if ((ts.isPropertyAssignment(parent) || ts.isPropertySignature(parent)) && parent.name === node) return false
  return true
}

function script(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
  const pure = ['tokens', 'core'].includes(owner(file))
  const edges = []
  const line = position => source.getLineAndCharacterOfPosition(position).line + 1
  function invalid(node, detail) {
    throw new Error(file + ':' + line(node.getStart()) + ' ' + detail)
  }
  function inspect(node) {
    const spec = specifier(node)
    if (spec) {
      if (!ts.isStringLiteralLike(spec)) invalid(node, 'dynamic dependency requires a literal')
      edges.push(checkEdge(file, spec.text))
    }
    if (file !== 'packages/dom/scheduler.ts' && ts.isIdentifier(node) &&
      ['requestAnimationFrame','cancelAnimationFrame'].includes(node.text)) invalid(node,'use the shared frame scheduler')
    if (pure && pureRead(node)) invalid(node, 'impure read ' + node.getText())
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'require') {
      invalid(node, 'CommonJS is not a public entry')
    }
    if (node.kind === ts.SyntaxKind.AnyKeyword) invalid(node, 'explicit any')
    if (ts.isCatchClause(node) && !node.block.statements.length) invalid(node, 'empty catch')
    if (ts.isFunctionLike(node) && node.body && line(node.end) - line(node.getStart()) + 1 > 60) {
      invalid(node, 'function exceeds 60 lines')
    }
    ts.forEachChild(node, inspect)
  }
  if (source.parseDiagnostics.length) invalid(source, 'syntax error')
  if (/\/\/[ \t]*@ts-(ignore|expect-error|nocheck)/.test(text)) invalid(source, 'suppressed diagnostic')
  inspect(source)
  return edges
}

function style(file, text) {
  const edges = []
  const local = text.replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@import\s*(?:url\(\s*)?(['"])([^'"]+)\1\s*\)?\s*;/gi, (_, quote, request) => {
      edges.push(checkEdge(file, request))
      return ''
    })
  // 已登记的 CSS 依赖仅允许显式引用的本地样式与本页 SVG 片段。
  if (/@import\b|url\((?!\s*['"]?#[\w-]+['"]?\s*\))|(?:image-set|src)\s*\(/i.test(local)) {
    throw new Error(file + ' unsupported CSS resource')
  }
  return edges
}

export function inspectSource(source, text) {
  const file = canonical(source)
  if (text.includes('\r')) throw new Error(file + ' must use LF')
  if (text.replace(/\n$/, '').split('\n').length > 350) throw new Error(file + ' exceeds 350 lines')
  if (file.endsWith('.css')) return style(file, text)
  if (file.endsWith('.ts')) return script(file, text)
  throw new Error('Unsupported source ' + file)
}

export function checkGraph(graph) {
  const visited = new Set()
  const pending = new Set()
  function visit(name) {
    if (pending.has(name)) throw new Error('Dependency cycle ' + [...pending, name].join(' -> '))
    if (visited.has(name)) return
    if (!graph.has(name)) throw new Error('Missing dependency ' + [...pending, name].join(' -> '))
    pending.add(name)
    for (const edge of graph.get(name)) visit(edge)
    pending.delete(name)
    visited.add(name)
  }
  for (const name of graph.keys()) visit(name)
}

function collect(folder, graph) {
  for (const entry of readdirSync(path.join(root, folder), { withFileTypes: true })) {
    const file = path.join(folder, entry.name)
    if (entry.isSymbolicLink()) throw new Error('Unexpected symlink ' + file)
    if (entry.isDirectory()) collect(file, graph)
    else {
      owner(file)
      graph.set(file, inspectSource(file, readFileSync(path.join(root, file), 'utf8')))
    }
  }
}

// 单独在没有 DOM 或 Node 类型的环境中编译纯模块，覆盖未在上方列举的环境全局量。
function verifyPureTypes(graph) {
  const roots = [...graph.keys()].filter(name => /^packages\/(tokens|core)\/.*\.ts$/.test(name))
  const program = ts.createProgram(roots.map(name => path.join(root, name)), {
    target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
    noEmit: true, types: [], lib: ['lib.es2022.d.ts'], strict: true, skipLibCheck: true
  })
  const diagnostics = program.getSemanticDiagnostics()
  if (diagnostics.length) {
    const details = ts.formatDiagnostics(diagnostics, {
      getCurrentDirectory: () => root, getCanonicalFileName: name => name, getNewLine: () => '\n'
    })
    throw new Error('Pure module compile failed\n' + details)
  }
}

function main() {
  checkDeps(JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')))
  JSON.parse(readFileSync(path.join(root, 'spec/budgets.json'), 'utf8'))
  const graph = new Map([['spec/budgets.json', []]])
  collect('packages', graph)
  collect('apps', graph)
  checkGraph(graph)
  verifyPureTypes(graph)
  console.log('Boundaries verified for ' + (graph.size - 1) + ' sources')
}

if (import.meta.main) main()
