import { afterEach, describe, expect, it } from 'vitest'
import {
  focusMain,
  isDialogOpen,
  isFocusLostOrIn,
  isFocusWaitingIn,
  isOverlayOpen,
  isPage,
} from '../../src/utils/focus'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('isFocusLostOrIn', () => {
  it('is true when focus is on the page itself', () => {
    expect(isFocusLostOrIn()).toBe(true)
  })

  it('is true when focus is inside one of the places, and not when it is elsewhere', () => {
    document.body.innerHTML = '<section id="room"><button>In</button></section><button id="out">Out</button>'
    const room = document.getElementById('room')
    room?.querySelector('button')?.focus()
    expect(isFocusLostOrIn(room)).toBe(true)

    document.getElementById('out')?.focus()
    expect(isFocusLostOrIn(room, null)).toBe(false)
  })

  it('leaves focus someone put on <main> alone', () => {
    document.body.innerHTML = '<main tabindex="-1"></main>'
    document.querySelector('main')?.focus()
    expect(isFocusLostOrIn()).toBe(false)
  })

  it('counts <main> as waiting only for a move the person is waiting on', () => {
    document.body.innerHTML = '<main tabindex="-1"></main><button>Elsewhere</button>'
    document.querySelector('main')?.focus()
    expect(isFocusWaitingIn()).toBe(true)

    document.querySelector('button')?.focus()
    expect(isFocusWaitingIn()).toBe(false)
  })
})

describe('focusMain', () => {
  it("moves focus to the page's main area", () => {
    document.body.innerHTML = '<button>Opener</button><main tabindex="-1"></main>'
    document.querySelector('button')?.focus()
    focusMain()
    expect(document.querySelector('main')).toHaveFocus()
  })

  it('leaves focus where it is on a page without one', () => {
    document.body.innerHTML = '<button>Opener</button>'
    document.querySelector('button')?.focus()
    focusMain()
    expect(document.querySelector('button')).toHaveFocus()
  })
})

describe('isPage', () => {
  it('knows the body and <main> from what is on them', () => {
    document.body.innerHTML = '<main tabindex="-1"><button>Inside</button></main>'

    expect(isPage(document.body)).toBe(true)
    expect(isPage(document.querySelector('main'))).toBe(true)
    expect(isPage(document.querySelector('button'))).toBe(false)
    expect(isPage(null)).toBe(false)
  })
})

describe('isDialogOpen and isOverlayOpen', () => {
  it.each([
    ['nothing', '<p></p>', false, false],
    ['a dialog', '<div role="dialog" aria-modal="true"></div>', true, true],
    ['a menu', '<div role="menu"></div>', false, true],
    ['a panel that is not modal', '<div role="dialog"></div>', false, true],
  ])('with %s open', (_what, html, isDialog, isOverlay) => {
    document.body.innerHTML = html

    expect(isDialogOpen()).toBe(isDialog)
    expect(isOverlayOpen()).toBe(isOverlay)
  })
})
