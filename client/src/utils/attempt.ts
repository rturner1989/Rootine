// Runs `run` and hands back what it threw instead of rethrowing. Components
// call this rather than holding a try/catch themselves: the React Compiler
// can't yet compile a try block containing conditionals or optional chaining,
// and skips the whole component when it meets one.
export async function attempt(run: () => Promise<unknown>): Promise<{ error: unknown } | null> {
  try {
    await run()
    return null
  } catch (error) {
    return { error }
  }
}
