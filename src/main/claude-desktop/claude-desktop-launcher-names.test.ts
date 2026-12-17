import { expect, it } from 'vitest'
import { launcherProfileFolder } from './claude-desktop-launcher-names'

it('reads the profile folder a launcher opens', () => {
  const home = '/Users/me'
  expect(
    launcherProfileFolder(
      'exec open -n -a "/Applications/Claude.app" --args --user-data-dir="$HOME/Library/Application Support/Claude-Work"\n',
      home
    )
  ).toBe('Claude-Work')
  expect(
    launcherProfileFolder("--user-data-dir='~/Library/Application Support/Claude'", home)
  ).toBe('Claude')
  expect(launcherProfileFolder('flag = " --user-data-dir="', home)).toBe(null)
  expect(launcherProfileFolder('echo hi', home)).toBe(null)
})
