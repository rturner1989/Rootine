import type { Ref } from 'react'
import TextInput from './TextInput'

export type TypedConfirmInputProps = {
  label: string
  expected: string
  value: string
  onChange: (value: string) => void
  ref?: Ref<HTMLInputElement>
}

export default function TypedConfirmInput({ label, expected, value, onChange, ref }: TypedConfirmInputProps) {
  return (
    <TextInput
      ref={ref}
      label={label}
      type="text"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={expected}
      hint={
        <>
          Match exactly: <strong className="font-bold">{expected}</strong>
        </>
      }
      autoComplete="off"
    />
  )
}
