/**
 * Spinner — circular loading indicator.
 *
 * `size="md"` (default, 32px) suits page/route fallbacks. `size="sm"` (16px)
 * is for inline use inside buttons, inputs, and list rows.
 *
 * `scheme="leaf"` is the default; `current` takes the text colour around it,
 * for a spinner on a filled button.
 */

const SIZE_CLASSES = {
  sm: 'w-4 h-4 border-2',
  md: 'w-8 h-8 border-[3px]',
} as const

const SCHEME_CLASSES = {
  leaf: 'border-leaf',
  current: 'border-current',
} as const

export type SpinnerSize = keyof typeof SIZE_CLASSES

export type SpinnerProps = {
  size?: SpinnerSize
  scheme?: keyof typeof SCHEME_CLASSES
  className?: string
}

export default function Spinner({ size = 'md', scheme = 'leaf', className = '' }: SpinnerProps) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={`${SIZE_CLASSES[size]} ${SCHEME_CLASSES[scheme]} border-t-transparent rounded-full animate-spin motion-reduce:animate-none ${className}`}
    />
  )
}
