import type { ReactNode } from 'react'
import Action from '../ui/Action'
import Heading from '../ui/Heading'
import AuthProviders from './body/AuthProviders'
import AuthSwitch from './body/AuthSwitch'

export type AuthBodyProps = {
  preheading?: ReactNode
  heading?: ReactNode
  subtitle?: ReactNode
  children?: ReactNode
  showProviders?: boolean
  showSwitch?: boolean
  className?: string
}

export default function AuthBody({
  preheading,
  heading,
  subtitle,
  children,
  showProviders = true,
  showSwitch = true,
  className = '',
}: AuthBodyProps) {
  return (
    <main className="flex flex-col flex-1 px-12 py-16 min-h-0 overflow-y-auto">
      <div className="flex-1 flex items-center justify-center">
        <div className={`w-full max-w-auth mx-auto ${className}`}>
          {heading && (
            <Heading variant="display" className="text-ink mb-5" preheading={preheading} subtitle={subtitle}>
              {heading}
            </Heading>
          )}
          {children}
          {showProviders && <AuthProviders />}
          {showSwitch && <AuthSwitch />}
        </div>
      </div>

      <p className="mt-auto text-[11px] text-ink-softer text-center pt-8">
        By signing in you agree to our{' '}
        <Action to="#" variant="unstyled" className="underline hover:text-emerald">
          Terms
        </Action>{' '}
        &amp;{' '}
        <Action to="#" variant="unstyled" className="underline hover:text-emerald">
          Privacy
        </Action>
        .
      </p>
    </main>
  )
}
