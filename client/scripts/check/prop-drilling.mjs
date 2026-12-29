#!/usr/bin/env node
// Enforces the CLAUDE.md "Prop drilling" rule. A value belongs in a context
// once it goes too far, or takes two ways to the same place:
//
//   too far       Home → House → RoomLabel → SpaceMenu
//                 passes through two components that don't use it
//
//   two routes    Home → House → SpaceMenu
//                 Home → Room  → SpaceMenu
//                 reaches one component by two, each through one that doesn't
//
// A component only hands a prop on when every mention of it is one of:
//   <Child onEdit={onEdit} />                  under any name
//   <Child onEdit={(plant) => onEdit(plant)} /> an arrow that adds nothing
//   const change = onEdit                      another name, itself only handed on
//   <Child {...kwargs} />                      or an object that is only spread
// Anything else uses it: calling it with other arguments, reading into it, an
// HTML element, a library's component, or a primitive in ui/ or form/, whose
// props are how it is styled and labelled. ref, key and children aren't props
// a component is drilling.
//
// It starts wherever a component gives a child a value of its own, and walks
// down. It reads what the source says and never guesses, so a component that
// takes its props whole, a value hidden in an object that is also read, or one
// given by a spread or a tag only known at run time, passes.
//
// One that must stay carries, above the component named first in the message
// that has the prop or value:
//   // prop-drilling-ignore <name>: <reason>
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, posix, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseSync, traverse } from '@babel/core'

const clientRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')
const MOST_PASSES = 1
const PRIMITIVE = /(^|\/)components\/(ui|form)\//
const NOT_DRILLED = new Set(['ref', 'key', 'children'])
const EVERY_PROP = '*'
const IGNORE = /^\s*prop-drilling-ignore\s+([\w-]+)\s*(?::\s*(.*\S))?\s*$/
const RULE = 'CLAUDE.md "Prop drilling"'

// The function behind a component: declared, assigned, or wrapped by React.
function componentFunction(path) {
  if (!path?.node) return null
  if (path.isFunction()) return path
  if (!path.isCallExpression()) return null

  const { callee } = path.node
  const wrapper = callee.type === 'MemberExpression' ? callee.property.name : callee.name
  return ['memo', 'forwardRef'].includes(wrapper) ? componentFunction(path.get('arguments.0')) : null
}

// Object.assign(Menu, { Trigger, Items }), how a compound component is exported.
function compoundParts(node) {
  const isAssign =
    node.type === 'CallExpression' && node.callee.object?.name === 'Object' && node.callee.property?.name === 'assign'
  if (!isAssign) return null

  const [base, parts] = node.arguments
  const named = (parts?.properties ?? []).filter((part) => part.key?.name && part.value?.name)
  return { base: base?.name, parts: named.map((part) => [part.key.name, part.value.name]) }
}

function readImport(module, node) {
  for (const specifier of node.specifiers) {
    const name = specifier.type === 'ImportDefaultSpecifier' ? 'default' : specifier.imported?.name
    module.imports.set(specifier.local.name, { source: node.source.value, name })
  }
}

function readDeclaration(module, path, comments) {
  const add = (name, fn) => {
    module.exports.set(name, name)
    if (!fn) return

    const kind = /^[A-Z]/.test(name) ? module.components : module.helpers
    kind.set(name, { name, fn, comments, filename: module.filename })
  }
  if (path.isFunctionDeclaration() && path.node.id) add(path.node.id.name, path)
  if (!path.isVariableDeclaration()) return

  for (const declarator of path.get('declarations')) {
    if (declarator.node.id.type === 'Identifier') {
      add(declarator.node.id.name, componentFunction(declarator.get('init')))
    }
  }
}

function readDefaultExport(module, path, comments) {
  const compound = compoundParts(path.node)
  if (compound) {
    module.exports.set('default', compound.base)
    for (const [part, name] of compound.parts) module.parts.set(part, name)
    return
  }
  module.exports.set('default', path.node.name ?? path.node.id?.name)
  readDeclaration(module, path, comments)
}

// helpers: a file's other functions, which may draw components of their own
// (a renderX outside its component).
function readModule({ path: filename, source }) {
  const maps = { imports: new Map(), exports: new Map(), parts: new Map(), components: new Map(), helpers: new Map() }
  const module = { filename, ...maps }
  const ast = parseSync(source, {
    filename,
    babelrc: false,
    configFile: false,
    parserOpts: { plugins: ['typescript', 'jsx'] },
  })
  module.comments = ast.comments

  traverse(ast, {
    Program(program) {
      for (const statement of program.get('body')) {
        const comments = statement.node.leadingComments ?? []
        if (statement.isImportDeclaration()) readImport(module, statement.node)
        else if (statement.isExportDefaultDeclaration()) {
          readDefaultExport(module, statement.get('declaration'), comments)
        } else if (statement.isExportNamedDeclaration()) {
          for (const { exported, local } of statement.node.specifiers) module.exports.set(exported.name, local.name)
          if (statement.node.declaration) readDeclaration(module, statement.get('declaration'), comments)
        } else readDeclaration(module, statement, comments)
      }
      program.stop()
    },
  })
  return module
}

// The component a JSX tag draws, or null for an HTML element, a library's
// component, or anything else this can't see into.
function drawnBy(modules, filename, tag) {
  const isPart = tag.type === 'JSXMemberExpression'
  const local = isPart ? tag.object.name : tag.name
  const module = modules.get(filename)
  if (!isPart && module.components.has(local)) return module.components.get(local)

  const imported = module.imports.get(local)
  if (!imported?.source.startsWith('.')) return null

  const target = modules.get(`${posix.join(posix.dirname(filename), imported.source)}.tsx`)
  const name = isPart ? target?.parts.get(tag.property.name) : target?.exports.get(imported.name)
  return target?.components.get(name) ?? null
}

// (plant) => onEdit(plant): the arrow, when it hands its arguments on unchanged.
function plainArrowAround(call, reference) {
  const arrow = call.parentPath
  const isCall = call.isCallExpression() || call.isOptionalCallExpression()
  if (!isCall || call.node.callee !== reference.node || !arrow.isArrowFunctionExpression()) return null

  const given = arrow.node.params.map((param) => param.name)
  const passed = call.node.arguments.map((argument) => argument.name)
  const isUnchanged = given.length === passed.length && given.every((name, index) => name && name === passed[index])
  return isUnchanged ? arrow : null
}

// The JSX spreads of an object literal, when spreading is all it is for.
function spreadsOf(object) {
  const holder = object.parentPath
  if (holder.isJSXSpreadAttribute()) return [holder]
  if (!holder.isVariableDeclarator() || holder.node.id.type !== 'Identifier') return null

  const uses = holder.scope.getBinding(holder.node.id.name).referencePaths.map((use) => use.parentPath)
  return uses.length > 0 && uses.every((use) => use.isJSXSpreadAttribute()) ? uses : null
}

// What a mention sits in, past an arrow that only passes its arguments along.
function placeOf(reference) {
  return (plainArrowAround(reference.parentPath, reference) ?? reference).parentPath
}

// Where one mention of a value hands it: [{ child, prop }], or null when the
// mention uses it.
function handedTo(modules, filename, reference, followed = []) {
  const handOver = (attributes, prop) => {
    const targets = attributes.map((attribute) => ({ child: drawnBy(modules, filename, attribute.parent.name), prop }))
    return targets.every(({ child }) => child && !PRIMITIVE.test(child.filename)) ? targets : null
  }
  const place = placeOf(reference)
  if (place.isJSXExpressionContainer() && place.parentPath.isJSXAttribute()) {
    return handOver([place.parentPath], place.parent.name.name)
  }
  if (place.isJSXSpreadAttribute()) return handOver([place], EVERY_PROP)

  if (place.isVariableDeclarator() && place.node.id.type === 'Identifier') {
    return handOvers(modules, filename, place.scope.getBinding(place.node.id.name), followed)
  }
  if (!place.isObjectProperty() || !place.parentPath.isObjectExpression()) return null

  const spreads = spreadsOf(place.parentPath)
  return spreads && handOver(spreads, place.node.key.name)
}

// The same for every mention of it, or null when any of them uses it.
// followed: the names already followed, so one that names itself ends there.
function handOvers(modules, filename, binding, followed = []) {
  if (!binding?.referenced || binding.constantViolations.length > 0 || followed.includes(binding)) return null

  const mentions = binding.referencePaths.map((mention) => handedTo(modules, filename, mention, [...followed, binding]))
  return mentions.every(Boolean) ? mentions.flat() : null
}

// component.handsOn: each prop's name → where it is handed, or null when used.
// component.propOf: the prop each local name holds.
function readProps(modules, component) {
  component.handsOn = new Map()
  component.propOf = new Map()
  const [param] = component.fn.node.params
  const pattern = param?.type === 'AssignmentPattern' ? param.left : param
  if (pattern?.type !== 'ObjectPattern' || PRIMITIVE.test(component.filename)) return

  const read = (prop, local) => {
    const binding = component.fn.scope.getBinding(local)
    component.propOf.set(binding, prop)
    return handOvers(modules, component.filename, binding)
  }
  for (const property of pattern.properties) {
    if (property.type === 'RestElement') {
      component.handsOn.set(EVERY_PROP, read(EVERY_PROP, property.argument.name))
      continue
    }
    const prop = property.key.name
    const value = property.value.type === 'AssignmentPattern' ? property.value.left : property.value
    const targets = value.type === 'Identifier' ? read(prop, value.name) : null
    const isOpened = targets?.some((target) => target.prop === EVERY_PROP)
    component.handsOn.set(prop, isOpened ? null : targets)
  }
}

function targetsOf(component, prop) {
  if (NOT_DRILLED.has(prop)) return null
  if (component.handsOn.has(prop)) return component.handsOn.get(prop)

  const rest = component.handsOn.get(EVERY_PROP)
  return rest?.map((target) => (target.prop === EVERY_PROP ? { ...target, prop } : target)) ?? null
}

// Every way down from a component for one prop, ending at whoever uses it.
function chainsFrom(component, prop, above = []) {
  const chain = [...above, component]
  const targets = targetsOf(component, prop)
  if (!targets || above.includes(component)) return [chain]
  return targets.flatMap((target) => chainsFrom(target.child, target.prop, chain))
}

// The name a value goes by first: change, for { change }, (id) => change(id)
// or const edit = change. Null for a value written on the spot.
function firstName(value, followed = []) {
  if (value.isArrowFunctionExpression()) {
    const callee = value.get('body.callee')
    return callee.node && plainArrowAround(value.get('body'), callee) ? firstName(callee, followed) : null
  }
  const binding = value.isIdentifier() ? value.scope.getBinding(value.node.name) : null
  if (!binding || followed.includes(binding)) return null

  const { path, constant } = binding
  const isRename = constant && path.isVariableDeclarator() && path.node.id.type === 'Identifier' && path.node.init
  return (isRename && firstName(path.get('init'), [...followed, binding])) || binding
}

// The object literal behind a spread, written there or named first.
function spreadObject(argument) {
  if (argument.isObjectExpression()) return argument

  const declaration = argument.isIdentifier() ? argument.scope.getBinding(argument.node.name)?.path : null
  const init = declaration?.isVariableDeclarator() ? declaration.get('init') : null
  return init?.isObjectExpression() ? init : null
}

// Every prop a component gives a child it draws: [{ child, prop, name }].
// What an unknown spread holds can't be read, so it gives nothing.
function readGifts(modules, component) {
  const gifts = []
  const give = (child, prop, value) => gifts.push({ child, prop, name: firstName(value) })

  component.fn.traverse({
    JSXOpeningElement(element) {
      const child = drawnBy(modules, component.filename, element.node.name)
      if (!child || PRIMITIVE.test(child.filename)) return

      for (const attribute of element.get('attributes')) {
        if (attribute.isJSXAttribute()) {
          const value = attribute.get('value')
          give(child, attribute.node.name.name, value.isJSXExpressionContainer() ? value.get('expression') : value)
          continue
        }
        const properties = spreadObject(attribute.get('argument'))?.get('properties') ?? []
        for (const property of properties) {
          if (property.isObjectProperty()) give(child, property.node.key.name, property.get('value'))
        }
      }
    },
  })
  return gifts
}

function readIgnores(modules) {
  return [...modules.values()].flatMap(({ filename, comments }) =>
    comments.flatMap((comment) => {
      const match = comment.value.match(IGNORE)
      return match ? [{ comment, filename, prop: match[1], reason: match[2], isUsed: false }] : []
    }),
  )
}

function whyIgnoreFails({ prop, reason }) {
  if (!reason) return `prop-drilling-ignore ${prop} needs a reason: "prop-drilling-ignore ${prop}: <why>"`
  return `prop-drilling-ignore ${prop} matches nothing that starts here; delete it`
}

function listed(names) {
  return new Intl.ListFormat('en-GB').format(names)
}

function tooFar(owner, gifts, isIgnored) {
  // A prop the owner only hands on belongs to a chain that starts above it.
  const isPassedOn = ({ name }) => Boolean(owner.handsOn.get(owner.propOf.get(name)))

  return gifts
    .filter((gift) => !isPassedOn(gift))
    .flatMap(({ child, prop }) => {
      const chains = chainsFrom(child, prop).filter((chain) => chain.length - 1 > MOST_PASSES)
      if (chains.length > 0 && isIgnored(child, prop)) return []

      return chains.map((chain) => {
        const names = chain.map(({ name }) => name)
        return {
          filename: child.filename,
          line: child.fn.node.loc.start.line,
          message: `${[owner.name, ...names].join(' → ')}: ${prop} passes through ${listed(names.slice(0, -1))}, which don't use it. Give it a context (${RULE})`,
        }
      })
    })
}

// A value that reaches one component by two routes or more, each through a
// component that only hands it on. A route that is too long is reported as that.
// An import or a module's constant is left out: whoever needs it can import it.
function twoRoutes(owner, gifts, isIgnored) {
  const isOwn = ({ name }) => name && !name.scope.path.isProgram()
  const byName = Map.groupBy(gifts.filter(isOwn), ({ name }) => name)

  return [...byName].flatMap(([{ identifier }, given]) => {
    const routes = given
      .flatMap(({ child, prop }) => chainsFrom(child, prop))
      .filter((route) => route.length > 1 && route.length - 1 <= MOST_PASSES)
    const shared = [...Map.groupBy(routes, (route) => route.at(-1))].flatMap(([end, reaching]) => {
      const through = [...new Set(reaching.map(([first]) => first.name))]
      return through.length > 1 ? [{ end, through }] : []
    })
    if (shared.length > 0 && isIgnored(owner, identifier.name)) return []

    return shared.map(({ end, through }) => ({
      filename: owner.filename,
      line: identifier.loc.start.line,
      message: `${owner.name} → ${end.name}: ${identifier.name} gets there through ${listed(through)}, which don't use it. Give it a context (${RULE})`,
    }))
  })
}

export function findPropDrilling(files) {
  const modules = new Map(files.map((file) => [file.path, readModule(file)]))
  const components = [...modules.values()].flatMap((module) => [...module.components.values()])
  for (const component of components) readProps(modules, component)
  // What a helper is called with isn't followed, so all it gives is its own.
  const helpers = [...modules.values()].flatMap((module) => [...module.helpers.values()])
  for (const helper of helpers) Object.assign(helper, { handsOn: new Map(), propOf: new Map() })

  const ignores = readIgnores(modules)
  const isIgnored = (component, name) => {
    const ignore = ignores.find((entry) => entry.prop === name && component.comments.includes(entry.comment))
    if (!ignore?.reason) return false

    ignore.isUsed = true
    return true
  }

  const drilled = [...components, ...helpers]
    .filter(({ filename }) => !PRIMITIVE.test(filename))
    .flatMap((owner) => {
      const gifts = readGifts(modules, owner)
      return [...tooFar(owner, gifts, isIgnored), ...twoRoutes(owner, gifts, isIgnored)]
    })
  const badIgnores = ignores
    .filter(({ isUsed }) => !isUsed)
    .map((ignore) => ({
      filename: ignore.filename,
      line: ignore.comment.loc.start.line,
      message: whyIgnoreFails(ignore),
    }))

  // One owner drawing the same component twice says the same thing twice.
  const byMessage = new Map([...drilled, ...badIgnores].map((violation) => [JSON.stringify(violation), violation]))
  return [...byMessage.values()]
}

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    return entry.isDirectory() ? walk(path) : [path]
  })
}

function main() {
  const files = walk(join(clientRoot, 'src'))
    .filter((path) => path.endsWith('.tsx'))
    .map((path) => ({
      path: relative(clientRoot, path).split(sep).join(posix.sep),
      source: readFileSync(path, 'utf8'),
    }))
  const violations = findPropDrilling(files)
  if (violations.length === 0) {
    console.log('Prop drilling OK')
    return
  }

  console.error(`Prop drilling (${RULE}):`)
  for (const { filename, line, message } of violations) console.error(`  ${filename}:${line} ${message}`)
  process.exit(1)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
