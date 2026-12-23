import { afterEach, describe, expect, it, vi } from 'vitest'
import { isSearchShortcut, searchShortcut } from '../../src/utils/keyboardShortcut'

function onPlatform(platform: string) {
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform)
}

function press(init: KeyboardEventInit) {
  return isSearchShortcut(new KeyboardEvent('keydown', init))
}

describe('the search shortcut', () => {
  afterEach(() => vi.restoreAllMocks())

  it('is ⌘K on a Mac, leaving Ctrl K to text fields', () => {
    onPlatform('MacIntel')

    expect(press({ key: 'k', metaKey: true })).toBe(true)
    expect(press({ key: 'k', ctrlKey: true })).toBe(false)
    expect(searchShortcut()).toEqual({ label: '⌘K', ariaKeyShortcuts: 'Meta+K' })
  })

  it('is Ctrl K elsewhere', () => {
    onPlatform('Win32')

    expect(press({ key: 'k', ctrlKey: true })).toBe(true)
    expect(press({ key: 'K', ctrlKey: true })).toBe(true)
    expect(press({ key: 'k', metaKey: true })).toBe(false)
    expect(searchShortcut()).toEqual({ label: 'Ctrl K', ariaKeyShortcuts: 'Control+K' })
  })

  it.each([
    { key: 'k' },
    { key: 'j', ctrlKey: true },
    { key: 'k', ctrlKey: true, shiftKey: true },
    { key: 'k', ctrlKey: true, altKey: true },
  ])('ignores %j', (init) => {
    onPlatform('Win32')
    expect(press(init)).toBe(false)
  })
})
