import { nextTheme, themeLabel, useTheme } from '../theme'

export function ThemeSwitch() {
  const { theme, toggle } = useTheme()
  const to = themeLabel(nextTheme(theme))
  const on = theme === 'light'
  return (
    <button className={`theme-switch ${on ? 'is-on' : ''}`} onClick={toggle} aria-label={`Switch to ${to} theme`} title={`Switch to ${to} theme`}>
      <span className="ts-track"><span className="ts-knob" /></span>
      <span className="ts-label">{themeLabel(theme)}</span>
    </button>
  )
}
