import { describe, expect, it } from 'vitest'
import { findCommentViolations } from '../../../scripts/check/comments.mjs'

function rulesFor(source: string) {
  return findCommentViolations(source, 'example.tsx').map((violation) => violation.rule)
}

describe('check/comments', () => {
  it('flags a comment between the entries of a multi-line object', () => {
    expect(rulesFor("const tones = {\n  // mint is the default\n  mint: 'a',\n  coral: 'b',\n}\n")).toEqual([
      'inside-construct',
    ])
  })

  it('flags a trailing comment inside a multi-line array, type, call and JSX prop list', () => {
    const source = [
      'const list = [\n  1, // one\n  2,\n]',
      'type Shape = {\n  id: number // the id\n  name: string\n}',
      "call(\n  'a', // first\n  'b',\n)",
      'const view = (\n  <Box\n    // the label\n    label="x"\n    size="sm"\n  />\n)',
    ].join('\n')
    expect(rulesFor(source)).toEqual(['inside-construct', 'inside-construct', 'inside-construct', 'inside-construct'])
  })

  it('allows one comment above the construct, and comments on a single-line one', () => {
    expect(
      rulesFor("// mint is the default\nconst tones = {\n  mint: 'a',\n}\nconst pair = { a: 1 /* inline */ }\n"),
    ).toEqual([])
  })

  it('allows comments inside a function or JSX body nested in a construct', () => {
    const source = [
      'const handlers = {',
      '  onSave: () => {',
      '    // the server stamps the time',
      '    save()',
      '  },',
      '}',
      'const view = (',
      '  <List>',
      '    {/* rows render newest first */}',
      '    <Row />',
      '  </List>',
      ')',
    ].join('\n')
    expect(rulesFor(source)).toEqual([])
  })

  it('allows tool pragmas inside a construct', () => {
    expect(
      rulesFor(
        'const shape = {\n  // biome-ignore lint/suspicious/noExplicitAny: test double\n  value: 1 as any,\n}\n',
      ),
    ).toEqual([])
  })

  it('flags ticket and PR references, banners and unowned to-dos', () => {
    expect(rulesFor('// added for TICKET-12\n// see PR #45\n// ======\n// TODO tidy this\n')).toEqual([
      'ticket-reference',
      'ticket-reference',
      'banner',
      'unowned-todo',
    ])
  })

  it('flags a labelled section banner but not prose that starts with an operator', () => {
    expect(rulesFor('// --- Helpers ---\nconst a = 1\n')).toEqual(['banner'])
    expect(rulesFor("// narrows the same way the\n// === 'function' check did\nconst a = 1\n")).toEqual([])
  })

  it('allows an owned to-do and a colour hex', () => {
    expect(rulesFor('// TODO(rob): drop once the API ships totals\n// leaf-deep is #188633\n')).toEqual([])
  })
})
