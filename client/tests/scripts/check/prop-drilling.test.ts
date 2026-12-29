import { describe, expect, it } from 'vitest'
import { findPropDrilling, type SourceFile } from '../../../scripts/check/prop-drilling.mjs'

// Each file is one component in components/, importing the others by name.
function component(name: string, params: string, body: string, { folder = '', above = '' } = {}): SourceFile {
  const up = folder ? '../' : './'
  const imports = ['Menu', 'Label', 'House', 'Room']
    .filter((other) => other !== name && body.includes(`<${other}`))
    .map((other) => `import ${other} from '${up}${other}'`)
  return {
    path: `src/components/${folder}${name}.tsx`,
    source: `${imports.join('\n')}\n${above}\nexport default function ${name}(${params}) {\n  ${body}\n}\n`,
  }
}

const MENU = component('Menu', '{ onEdit }', 'return <button onClick={onEdit}>Edit</button>')
const LABEL = component('Label', '{ onEdit }', 'return <Menu onEdit={onEdit} />')
const HOUSE = component('House', '{ onEdit }', 'return <Label onEdit={onEdit} />')
const ROOM = component('Room', '{ onEdit }', 'return <Menu onEdit={onEdit} />')

function home(jsx: string, above = ''): SourceFile {
  return component('Home', '', `const edit = () => {}\n  return <>${jsx}</>`, { above })
}

function messagesFor(...files: SourceFile[]): string[] {
  return findPropDrilling(files).map(({ message }) => message.replace(/ Give it a context.*/, ''))
}

const TOO_FAR = ["Home → House → Label → Menu: onEdit passes through House and Label, which don't use it."]

describe('check/prop-drilling', () => {
  describe('too far', () => {
    it('fails a prop that passes through two components, naming the chain and where it starts', () => {
      const [violation, ...others] = findPropDrilling([home('<House onEdit={edit} />'), HOUSE, LABEL, MENU])
      expect(others).toEqual([])
      expect(violation.message).toContain(TOO_FAR[0])
      expect(violation.message).toContain('CLAUDE.md "Prop drilling"')
      expect(violation).toMatchObject({ filename: 'src/components/House.tsx', line: 3 })
    })

    it('passes a prop that goes through one', () => {
      expect(messagesFor(home('<Label onEdit={edit} />'), LABEL, MENU)).toEqual([])
    })

    it.each([
      ['renamed', '{ onChange }', 'return <Label onEdit={onChange} />', 'onChange'],
      ['given a default', '{ onEdit = null }', 'return <Label onEdit={onEdit} />', 'onEdit'],
      ['wrapped in an arrow that adds nothing', '{ onEdit }', 'return <Label onEdit={(id) => onEdit(id)} />', 'onEdit'],
      [
        'put in an object that is only spread',
        '{ onEdit }',
        'const actions = { onEdit }\n  return <Label {...actions} />',
        'onEdit',
      ],
      [
        'wrapped in an arrow that calls it if it is there',
        '{ onEdit }',
        'return <Label onEdit={(id) => onEdit?.(id)} />',
        'onEdit',
      ],
      ['given another name first', '{ onEdit }', 'const change = onEdit\n  return <Label onEdit={change} />', 'onEdit'],
      ['spread as an object literal', '{ onEdit }', 'return <Label {...{ onEdit: onEdit }} />', 'onEdit'],
      ['spread with the rest', '{ ...kwargs }', 'return <Label {...kwargs} />', 'onEdit'],
    ])('follows a prop %s', (_case, params, body, name) => {
      const files = [home(`<House ${name}={edit} />`), component('House', params, body), LABEL, MENU]
      expect(messagesFor(...files)).toEqual([
        `Home → House → Label → Menu: ${name} passes through House and Label, which don't use it.`,
      ])
    })

    it.each([
      ['calls it with something of its own', 'return <Label onEdit={() => onEdit(7)} />'],
      ['calls it itself', 'onEdit()\n  return <Label onEdit={onEdit} />'],
      ['also puts it on an element', 'return <a onClick={onEdit}><Label onEdit={onEdit} /></a>'],
      ['reads into it', 'return <Label onEdit={onEdit.now} />'],
    ])('counts a component that %s as using it', (_case, body) => {
      const files = [home('<House onEdit={edit} />'), component('House', '{ onEdit }', body), LABEL, MENU]
      expect(messagesFor(...files)).toEqual([])
    })

    it.each(['ui/', 'form/'])('counts handing a prop to a primitive in %s as using it', (folder) => {
      const primitive = component('Menu', '{ onEdit }', 'return <button onClick={onEdit}>Edit</button>', { folder })
      const label = { ...LABEL, source: LABEL.source.replace('./Menu', `./${folder}Menu`) }
      const room = { ...ROOM, source: ROOM.source.replace('./Menu', `./${folder}Menu`) }
      expect(messagesFor(home('<House onEdit={edit} />'), HOUSE, label, primitive)).toEqual([])
      expect(messagesFor(home('<Label onEdit={edit} /><Room onEdit={edit} />'), label, room, primitive)).toEqual([])
    })

    it('names a chain once, from its top, when it goes on through the rest', () => {
      const house = component('House', '{ ...kwargs }', 'return <Room {...kwargs} />')
      const room = component('Room', '{ onEdit }', 'return <Label onEdit={onEdit} />')
      expect(messagesFor(home('<House onEdit={edit} />'), house, room, LABEL, MENU)).toEqual([
        "Home → House → Room → Label → Menu: onEdit passes through House, Room and Label, which don't use it.",
      ])
    })

    it('names a chain once, from its top, through two components that spread the rest', () => {
      const house = component('House', '{ ...kwargs }', 'return <Room {...kwargs} />')
      const room = component('Room', '{ ...kwargs }', 'return <Label {...kwargs} />')
      expect(messagesFor(home('<House onEdit={edit} />'), house, room, LABEL, MENU)).toEqual([
        "Home → House → Room → Label → Menu: onEdit passes through House, Room and Label, which don't use it.",
      ])
    })

    it('names a second chain that joins the first part way, given in a spread', () => {
      const other = {
        path: 'src/components/Other.tsx',
        source:
          "import House from './House'\nexport default function Other() {\n  const actions = { onEdit: () => 2 }\n  return <House {...actions} />\n}\n",
      }
      const room = component('Room', '{ onEdit }', 'return <House onEdit={onEdit} />')
      expect(messagesFor(home('<Room onEdit={edit} />'), room, other, HOUSE, LABEL, MENU)).toEqual([
        "Home → Room → House → Label → Menu: onEdit passes through Room, House and Label, which don't use it.",
        "Other → House → Label → Menu: onEdit passes through House and Label, which don't use it.",
      ])
    })

    it('does not blame a spread it cannot read', () => {
      const room = component('Room', '{ onEdit }', 'return <House onEdit={onEdit} />')
      const owner = home('<Room onEdit={edit} /><House {...attributes} />')
      expect(messagesFor(owner, room, HOUSE, LABEL, MENU)).toEqual([
        "Home → Room → House → Label → Menu: onEdit passes through Room, House and Label, which don't use it.",
      ])
    })

    it('counts a prop that is spread open as used', () => {
      const house = component('House', '{ actions }', 'return <Label {...actions} />')
      const label = component('Label', '{ ...kwargs }', 'return <Room {...kwargs} />')
      const room = component('Room', '{ ...kwargs }', 'return <Menu {...kwargs} />')
      expect(messagesFor(home('<House actions={edit} /><Label {...edit} />'), house, label, room, MENU)).toEqual([])
    })

    it('starts at a render function outside its component', () => {
      const owner = {
        path: 'src/components/Home.tsx',
        source:
          "import House from './House'\nfunction renderHouse(edit) {\n  return <House onEdit={edit} />\n}\nexport default function Home() {\n  return renderHouse(() => {})\n}\n",
      }
      expect(messagesFor(owner, HOUSE, LABEL, MENU)).toEqual([
        "renderHouse → House → Label → Menu: onEdit passes through House and Label, which don't use it.",
      ])
    })

    it('starts again at a component that uses the prop and hands it on', () => {
      const room = component('Room', '{ onEdit }', 'onEdit()\n  return <House onEdit={onEdit} />')
      expect(messagesFor(home('<Room onEdit={edit} />'), room, HOUSE, LABEL, MENU)).toEqual([
        "Room → House → Label → Menu: onEdit passes through House and Label, which don't use it.",
      ])
    })

    it('ends at a value that names itself', () => {
      const house = component('House', '{ onEdit }', 'const poll = () => poll()\n  return <Label onEdit={poll} />')
      expect(messagesFor(home('<House onEdit={edit} />'), house, LABEL, MENU)).toEqual([])
    })

    it('names a chain once when something else draws its middle without the prop', () => {
      const files = [home('<House onEdit={edit} /><Label />'), HOUSE, LABEL, MENU]
      const longer = component('Room', '{ onEdit }', 'return <House onEdit={onEdit} />')
      expect(messagesFor(home('<Room onEdit={edit} /><House />'), longer, ...files.slice(1))).toEqual([
        "Home → Room → House → Label → Menu: onEdit passes through Room, House and Label, which don't use it.",
      ])
      expect(messagesFor(...files)).toEqual(TOO_FAR)
    })

    it('does not follow a ref or children', () => {
      const pass = (name: string, child: string) =>
        component(name, '{ ref, children }', `return <${child} ref={ref}>{children}</${child}>`)
      const files = [home('<House ref={edit}>Hi</House>'), pass('House', 'Label'), pass('Label', 'Menu')]
      expect(
        messagesFor(...files, component('Menu', '{ ref, children }', 'return <p ref={ref}>{children}</p>')),
      ).toEqual([])
    })

    it('reads a compound component whose parts it cannot name', () => {
      const compound = {
        path: 'src/components/Label.tsx',
        source:
          'const parts = {}\nfunction Label() { return null }\nexport default Object.assign(Label, { ...parts, open() {} })\n',
      }
      expect(messagesFor(home('<Label />'), compound)).toEqual([])
    })

    it('finds the parts of a compound component, and one wrapped by React', () => {
      const compound = {
        path: 'src/components/Label.tsx',
        source: `import { memo } from 'react'\nimport Menu from './Menu'\nfunction Label() { return null }\nconst Bar = memo(({ onEdit }) => <Menu onEdit={onEdit} />)\nexport default Object.assign(Label, { Bar })\n`,
      }
      const house = component('House', '{ onEdit }', 'return <Label.Bar onEdit={onEdit} />')
      expect(messagesFor(home('<House onEdit={edit} />'), house, compound, MENU)).toEqual([
        "Home → House → Bar → Menu: onEdit passes through House and Bar, which don't use it.",
      ])
    })
  })

  describe('two routes', () => {
    it('fails a value that reaches one component by two, each through a component that hands it on', () => {
      expect(messagesFor(home('<Label onEdit={edit} /><Room onEdit={edit} />'), LABEL, ROOM, MENU)).toEqual([
        "Home → Menu: edit gets there through Label and Room, which don't use it.",
      ])
    })

    it('passes one handed straight to the component as well as through another', () => {
      expect(messagesFor(home('<Menu onEdit={edit} /><Room onEdit={edit} />'), ROOM, MENU)).toEqual([])
    })

    it.each([
      ['one route', 'const change = edit', '<Label onEdit={edit} /><Room onEdit={change} />'],
      ['both', 'const change = (id) => edit(id)', '<Label onEdit={change} /><Room onEdit={change} />'],
      [
        'a callback',
        'const rows = [1]',
        '{rows.map(() => { const change = edit; return <><Label onEdit={change} /><Room onEdit={change} /></> })}',
      ],
      ['a spread object', 'const actions = { onEdit: edit }', '<Label {...actions} /><Room onEdit={edit} />'],
    ])('follows a value given another name on %s, and reports its first', (_case, line, jsx) => {
      const owner = component('Home', '', `const edit = () => {}\n  ${line}\n  return <>${jsx}</>`)
      expect(messagesFor(owner, LABEL, ROOM, MENU)).toEqual([
        "Home → Menu: edit gets there through Label and Room, which don't use it.",
      ])
    })

    it('passes an import or a constant, which needs no handing down', () => {
      const owner = {
        path: 'src/components/Home.tsx',
        source:
          "import edit from 'icons'\nimport Label from './Label'\nimport Room from './Room'\nconst change = () => {}\nexport default function Home() {\n  return <><Label onEdit={edit} /><Room onEdit={edit} /><Label onEdit={change} /><Room onEdit={change} /></>\n}\n",
      }
      expect(messagesFor(owner, LABEL, ROOM, MENU)).toEqual([])
    })

    it('does not take a reassigned name for the value it started as', () => {
      const owner = component(
        'Home',
        '',
        'const edit = () => {}\n  let change = edit\n  if (edit.locked) change = null\n  return <><Label onEdit={edit} /><Room onEdit={change} /></>',
      )
      expect(messagesFor(owner, LABEL, ROOM, MENU)).toEqual([])
    })

    it('fails a prop its owner hands both ways', () => {
      const house = component('House', '{ onEdit }', 'return <><Label onEdit={onEdit} /><Room onEdit={onEdit} /></>')
      expect(messagesFor(house, LABEL, ROOM, MENU)).toEqual([
        "House → Menu: onEdit gets there through Label and Room, which don't use it.",
      ])
    })

    it('passes two uses of the same route', () => {
      expect(messagesFor(home('<Room onEdit={edit} /><Room onEdit={edit} />'), ROOM, MENU)).toEqual([])
    })
  })

  describe('prop-drilling-ignore', () => {
    const REASON = '// prop-drilling-ignore onEdit: the wizard hands each step its own'

    it('lets a chain stay with a reason above the component it starts at', () => {
      const house = component('House', '{ onEdit }', 'return <Label onEdit={onEdit} />', { above: REASON })
      expect(messagesFor(home('<House onEdit={edit} />'), house, LABEL, MENU)).toEqual([])
    })

    it('lets two routes stay with a reason above the component that has the value', () => {
      const owner = home('<Label onEdit={edit} /><Room onEdit={edit} />', REASON.replace('onEdit', 'edit'))
      expect(messagesFor(owner, LABEL, ROOM, MENU)).toEqual([])
    })

    it('fails without a reason, and still names the chain', () => {
      const house = component('House', '{ onEdit }', 'return <Label onEdit={onEdit} />', {
        above: '// prop-drilling-ignore onEdit',
      })
      expect(messagesFor(home('<House onEdit={edit} />'), house, LABEL, MENU)).toEqual([
        ...TOO_FAR,
        'prop-drilling-ignore onEdit needs a reason: "prop-drilling-ignore onEdit: <why>"',
      ])
    })

    it('fails once there is nothing left to ignore', () => {
      const label = component('Label', '{ onEdit }', 'return <Menu onEdit={onEdit} />', { above: REASON })
      expect(messagesFor(home('<Label onEdit={edit} />'), label, MENU)).toEqual([
        'prop-drilling-ignore onEdit matches nothing that starts here; delete it',
      ])
    })
  })
})
