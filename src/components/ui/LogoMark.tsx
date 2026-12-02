import { useId } from 'react'

/**
 * The product mark: three roles joined by a reporting line, the third faded as an open role.
 * Same drawing as public/favicon.svg; change both together. Next to the written name it is
 * decorative (no `title`); on its own (collapsed sidebar) pass `title` so it has a name.
 */
export function LogoMark({ size = 32, title }: { size?: number; title?: string }) {
  const gradient = `logo-${useId().replace(/:/g, '')}`
  const a11y = title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true }
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" style={{ flexShrink: 0, display: 'block' }} {...a11y}>
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0284C7" />
          <stop offset="1" stopColor="#075985" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill={`url(#${gradient})`} />
      <path d="M16 11.5v4.5M9.5 16h13M9.5 16v4.5M22.5 16v4.5" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" />
      <rect x="11" y="6" width="10" height="6" rx="2" fill="#fff" />
      <rect x="5" y="20" width="9" height="6" rx="2" fill="#fff" />
      <rect x="18" y="20" width="9" height="6" rx="2" fill="#fff" opacity=".55" />
    </svg>
  )
}
