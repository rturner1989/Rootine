import Logo from './Logo'

// Hidden at 1024px and up by the .min-width-notice rule in globals.css,
// which also hides the app below that width. No JS reads the viewport.
export default function MinWidthNotice() {
  return (
    <section
      aria-labelledby="min-width-notice-title"
      className="min-width-notice fixed inset-0 z-[200] flex-col items-center justify-center gap-6 bg-[image:var(--gradient-mint)] p-8 text-center"
    >
      <Logo size="lg" />
      <div className="max-w-sm">
        <h1 id="min-width-notice-title" className="font-display text-2xl italic text-forest leading-tight">
          Rootine is made for bigger screens.
        </h1>
        <p className="mt-2 text-sm text-ink-soft leading-snug">A mobile app is on the way.</p>
      </div>
    </section>
  )
}
