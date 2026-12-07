import { XIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Field, FormError } from '@/components/field'
import { PhoneInput } from '@/components/phone-input'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { NewPersonInput } from '@/hooks/use-vouchers'
import { errorMessage } from '@/lib/api'
import { formatPhone } from '@/lib/phone'

// A person added on the voucher pages: a voucher's recipient, or the
// purchaser of one added by hand. They become a contact. What was typed in
// the search fills the name, email or phone. A voucher may be posted, so an
// address is enough on its own.
export function NewPersonForm({
  typed,
  submitLabel,
  pending,
  onSubmit,
  onCancel,
}: {
  typed: string
  submitLabel: string // e.g. "Add recipient"
  pending: boolean
  onSubmit: (person: NewPersonInput) => Promise<void>
  onCancel: () => void
}) {
  const [first, ...rest] = typed.includes('@') || /^[+\d]/.test(typed) ? [''] : typed.split(/\s+/)
  const [firstName, setFirstName] = useState(first ?? '')
  const [lastName, setLastName] = useState(rest.join(' '))
  const [email, setEmail] = useState(typed.includes('@') ? typed : '')
  const [phone, setPhone] = useState(/^[+\d][\d\s-]+$/.test(typed) ? typed : '')
  const [phoneCountry, setPhoneCountry] = useState<string | null>('LK')
  const [address, setAddress] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    e.stopPropagation() // inside a dialog's form, don't submit that one too
    setError(null)
    if (!firstName.trim()) return setError('Enter their first name')
    if (!email.trim() && !phone.trim() && !address.trim()) {
      return setError('Enter an email, a phone or a postal address, so the voucher can reach them')
    }
    if (phone.trim() && !formatPhone(phone, phoneCountry)) return setError('Enter a valid phone number')
    try {
      await onSubmit({
        firstName: firstName.trim(),
        lastName: lastName.trim() || null,
        email: email.trim() || null,
        phone: phone.trim() ? { value: phone.trim(), country: phoneCountry } : null,
        address: address.trim() || null,
      })
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <form onSubmit={save} className="grid gap-3 rounded-md border p-3">
      <p className="flex items-center justify-between gap-2 text-sm font-medium">
        New person
        <Button type="button" variant="ghost" size="sm" className="h-6 px-1.5" onClick={onCancel}>
          <XIcon /> Find someone already here
        </Button>
      </p>
      <FormError message={error} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="First name" htmlFor="np-first">
          <Input id="np-first" value={firstName} onChange={(e) => setFirstName(e.target.value)} autoFocus maxLength={100} />
        </Field>
        <Field label="Last name" htmlFor="np-last">
          <Input id="np-last" value={lastName} onChange={(e) => setLastName(e.target.value)} maxLength={100} />
        </Field>
      </div>
      <Field label="Email" htmlFor="np-email">
        <Input id="np-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
      </Field>
      <Field label="Phone" htmlFor="np-phone">
        <PhoneInput id="np-phone" country={phoneCountry} onCountryChange={setPhoneCountry} number={phone} onNumberChange={setPhone} />
      </Field>
      <Field label="Postal address" htmlFor="np-address" hint="To post the voucher. Saved on their profile.">
        <Textarea id="np-address" rows={3} value={address} onChange={(e) => setAddress(e.target.value)} maxLength={500} />
      </Field>
      <Button type="submit" className="w-fit" disabled={pending}>
        {pending ? 'Adding…' : submitLabel}
      </Button>
    </form>
  )
}
