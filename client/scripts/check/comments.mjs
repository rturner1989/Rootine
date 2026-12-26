#!/usr/bin/env node
// Enforces the parts of the CLAUDE.md "Comments" rules a parser can see.
// Whether a comment carries a real "why" stays a review call (/comment-audit).
//
//   inside-construct  a comment between the entries of a multi-line object,
//                     array, type, JSX prop list or argument list. It goes
//                     above the construct instead, as one block:
//
//                       // ✗                        // ✓ explains both keys
//                       const tones = {             const tones = {
//                         // explains mint            mint: '…',
//                         mint: '…',                  coral: '…',
//                         coral: '…',               }
//                       }
//
//   ticket-reference  ticket ids and PR numbers belong in the commit or PR body.
//   banner            divider lines of repeated = - * # ~ _.
//   unowned-todo      to-do and fix-me markers without an owner, as in TODO(rob).
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from '@babel/parser'

const clientRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')
const SOURCE_FILE = /\.(ts|tsx|js|jsx|mjs)$/

// Multi-line nodes whose entries a comment must not sit between.
const CONSTRUCTS = new Set([
  'ObjectExpression',
  'ObjectPattern',
  'ArrayExpression',
  'ArrayPattern',
  'JSXOpeningElement',
  'CallExpression',
  'NewExpression',
  'TSTypeLiteral',
  'TSInterfaceBody',
  'TSEnumBody',
  'TSEnumDeclaration',
  'TSTupleType',
])

// Nodes that open ordinary code again: a function or JSX body inside a
// construct is free to carry its own comments.
const CODE_SCOPES = new Set([
  'Program',
  'BlockStatement',
  'ClassBody',
  'ArrowFunctionExpression',
  'FunctionExpression',
  'ObjectMethod',
  'JSXElement',
  'JSXFragment',
  'JSXExpressionContainer',
])

const PRAGMA = /^\s*(biome-ignore|@ts-expect-error|@vitest-environment|@jsx|#__PURE__|@__PURE__)/
const TICKET_REFERENCE = /\bTICKET-\d+\b|\bPR\s?#\d+\b/
const BANNER = /^[\s*]*([-=*#~_])\1{2,}(?:\s*$|.*\1{3}\s*$)/m
const UNOWNED_TODO = /\b(TODO|FIXME|XXX|HACK)\b(?!\()/

const MESSAGES = {
  'inside-construct': 'comment inside a multi-line construct; put one comment above it',
  'ticket-reference': 'ticket or PR reference in a comment; it belongs in the commit or PR body',
  banner: 'banner comment; let the file structure show the sections',
  'unowned-todo': 'TODO without an owner; write TODO(name) or delete it',
}

function isMultiLine(node) {
  return node.loc.start.line !== node.loc.end.line
}

function childNodes(node) {
  return Object.entries(node).flatMap(([key, value]) => {
    if (key === 'loc' || key.endsWith('Comments')) return []
    const values = Array.isArray(value) ? value : [value]
    return values.filter((child) => child && typeof child.type === 'string')
  })
}

function constructOwners(program, comments) {
  const owners = new Map()

  function visit(node, enclosing) {
    let scope = enclosing
    if (CODE_SCOPES.has(node.type)) scope = null
    if (CONSTRUCTS.has(node.type) && isMultiLine(node)) scope = node

    for (const comment of comments) {
      if (comment.start > node.start && comment.end < node.end) owners.set(comment, scope)
    }
    for (const child of childNodes(node)) visit(child, scope)
  }

  visit(program, null)
  return owners
}

export function findCommentViolations(source, filename) {
  const ast = parse(source, {
    sourceType: 'module',
    plugins: ['typescript', 'jsx'],
    errorRecovery: true,
  })
  const owners = constructOwners(ast.program, ast.comments)

  return ast.comments.flatMap((comment) => {
    const text = comment.value
    const rules = []
    if (PRAGMA.test(text)) return []
    if (owners.get(comment)) rules.push('inside-construct')
    if (TICKET_REFERENCE.test(text)) rules.push('ticket-reference')
    if (BANNER.test(text)) rules.push('banner')
    if (UNOWNED_TODO.test(text)) rules.push('unowned-todo')

    return rules.map((rule) => ({ filename, line: comment.loc.start.line, rule, message: MESSAGES[rule] }))
  })
}

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.name === 'node_modules') return []
    return entry.isDirectory() ? walk(path) : [path]
  })
}

function main() {
  const paths = ['src', 'tests', 'scripts'].flatMap((folder) => walk(join(clientRoot, folder)))
  const violations = paths
    .filter((path) => SOURCE_FILE.test(path))
    .flatMap((path) => findCommentViolations(readFileSync(path, 'utf8'), relative(clientRoot, path)))

  if (violations.length === 0) return

  console.error('Comments (CLAUDE.md "Comments"):')
  for (const violation of violations) {
    console.error(`  ${violation.filename}:${violation.line} ${violation.rule}: ${violation.message}`)
  }
  process.exit(1)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
