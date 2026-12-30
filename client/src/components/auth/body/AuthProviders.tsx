import Action from '../../ui/Action'
import Divider from '../../ui/Divider'

export default function AuthProviders() {
  return (
    <>
      <Divider className="my-5">or</Divider>
      <div className="flex flex-col gap-2.5">
        <Action disabled title="Coming soon" className="w-full">
          Continue with Google
        </Action>
        <Action disabled title="Coming soon" className="w-full">
          Continue with Apple
        </Action>
      </div>
    </>
  )
}
