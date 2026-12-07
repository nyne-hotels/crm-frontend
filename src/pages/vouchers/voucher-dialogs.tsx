import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Field, FormError } from '@/components/field'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { usePropertyOptions } from '@/hooks/use-reference-data'
import { useVoucherMutations, type NewPersonInput } from '@/hooks/use-vouchers'
import { errorMessage } from '@/lib/api'
import { formatDate, fullName } from '@/lib/format'
import type { Voucher, VoucherPerson } from '@/lib/types'
import { TABLE_BY_NYNE } from '@/lib/vouchers'
import { GuestPicker, type PickedGuest } from '../stays/guest-picker'
import { NewPersonForm } from './new-person-form'

type Role = 'purchaser' | 'recipient'

// Email the PDF: to the purchaser, the recipient or both (the purchaser is
// ticked to start with: they usually hand it over). Someone with no email
// can't be ticked; a bounced address is flagged.
export function EmailVoucherDialog({
  voucher,
  open,
  onOpenChange,
}: {
  voucher: Voucher
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { email } = useVoucherMutations()
  const people: Record<Role, VoucherPerson | null> = { purchaser: voucher.purchaser, recipient: voucher.recipient }
  const [to, setTo] = useState<Role[]>(voucher.purchaser.email ? ['purchaser'] : [])
  const [error, setError] = useState<string | null>(null)

  async function send(e: FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      await email.mutateAsync({ id: voucher.id, to })
      toast.success(to.length > 1 ? 'Voucher emailed to both' : `Voucher emailed to the ${to[0]}`)
      onOpenChange(false)
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Email the voucher</DialogTitle>
          <DialogDescription>The PDF goes as an attachment, from Nyne Hotels. Each person gets their own email.</DialogDescription>
        </DialogHeader>
        <form id="email-voucher" onSubmit={send} className="grid gap-3">
          <FormError message={error} />
          {(['purchaser', 'recipient'] as Role[]).map((role) => {
            const p = people[role]
            const id = `email-${role}`
            return (
              <div key={role} className="flex items-start gap-2.5">
                <Checkbox
                  id={id}
                  checked={to.includes(role)}
                  disabled={!p?.email}
                  onCheckedChange={(c) => setTo((now) => (c === true ? [...now, role] : now.filter((r) => r !== role)))}
                  className="mt-0.5"
                />
                <Label htmlFor={id} className="grid gap-0.5 font-normal">
                  <span>
                    <span className="font-medium">{role === 'purchaser' ? 'Purchaser' : 'Recipient'}:</span>{' '}
                    {p ? fullName(p) : '–'}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {p?.email ?? 'No email on their profile: add one there to send it'}
                    {p?.emailStatus === 'bounced' && <span className="text-destructive"> · bounced before</span>}
                  </span>
                </Label>
              </div>
            )
          })}
          {!!voucher.emails.length && (
            <p className="text-xs text-muted-foreground">
              Already sent {voucher.emails.length === 1 ? 'once' : `${voucher.emails.length} times`}; the last on{' '}
              {formatDate(voucher.emails[0].at)}.
            </p>
          )}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="email-voucher" disabled={!to.length || email.isPending}>
            {email.isPending ? 'Sending…' : 'Send'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// Mark redeemed: the day, where (a hotel or Table by Nyne), and a note such as the bill number.
export function RedeemVoucherDialog({
  voucher,
  open,
  onOpenChange,
}: {
  voucher: Voucher
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { redeem } = useVoucherMutations()
  const { data: hotels = [] } = usePropertyOptions()
  const [redeemedOn, setRedeemedOn] = useState(voucher.today)
  const [place, setPlace] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const places = [TABLE_BY_NYNE, ...hotels.map((h) => h.name)]

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!place) return setError('Choose where it was used')
    try {
      await redeem.mutateAsync({ id: voucher.id, redeemedOn, place, note: note.trim() || null })
      toast.success(`${voucher.code} marked redeemed`)
      onOpenChange(false)
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Mark {voucher.code} redeemed</DialogTitle>
          <DialogDescription>
            Once redeemed it can't be used again.
            {voucher.expired && ` It expired on ${formatDate(voucher.validUntil)}.`}
          </DialogDescription>
        </DialogHeader>
        <form id="redeem-voucher" onSubmit={save} className="grid gap-4">
          <FormError message={error} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Used on" htmlFor="redeemedOn">
              <Input
                id="redeemedOn"
                type="date"
                value={redeemedOn}
                max={voucher.today}
                onChange={(e) => setRedeemedOn(e.target.value)}
                required
              />
            </Field>
            <Field label="Where" htmlFor="place">
              <Select value={place} onValueChange={setPlace}>
                <SelectTrigger id="place" className="w-full">
                  <SelectValue placeholder="Choose" />
                </SelectTrigger>
                <SelectContent>
                  {places.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field label="Note" htmlFor="redeemNote" hint="Optional, e.g. the bill number.">
            <Input id="redeemNote" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="redeem-voucher" disabled={redeem.isPending}>
            {redeem.isPending ? 'Saving…' : 'Mark redeemed'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// Cancel: a draft that isn't going ahead, or an issued voucher withdrawn. A reason is needed.
export function CancelVoucherDialog({
  voucher,
  open,
  onOpenChange,
}: {
  voucher: Voucher
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { cancel } = useVoucherMutations()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const issued = voucher.status === 'issued'

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      await cancel.mutateAsync({ id: voucher.id, reason: reason.trim() })
      toast.success(issued ? `${voucher.code} cancelled` : 'Voucher cancelled')
      onOpenChange(false)
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{issued ? `Cancel ${voucher.code}?` : 'Cancel this voucher?'}</DialogTitle>
          <DialogDescription>
            {issued
              ? 'The code stops being valid, and its PDF is marked cancelled. This can’t be undone: issue a new voucher if needed.'
              : 'For a purchase that isn’t going ahead. This can’t be undone.'}
          </DialogDescription>
        </DialogHeader>
        <form id="cancel-voucher" onSubmit={save} className="grid gap-3">
          <FormError message={error} />
          <Field label="Why" htmlFor="cancelReason">
            <Textarea
              id="cancelReason"
              rows={2}
              value={reason}
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
              placeholder={issued ? 'e.g. Refunded at the purchaser’s request' : 'e.g. Decided not to buy'}
              autoFocus
            />
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Keep it
          </Button>
          <Button type="submit" form="cancel-voucher" variant="destructive" disabled={!reason.trim() || cancel.isPending}>
            {cancel.isPending ? 'Cancelling…' : 'Cancel voucher'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// New voucher, by hand: for someone buying one by phone or in person rather
// than through a voucher campaign's form. Staff choose who's buying it (or add
// them); the draft opens with no lead or campaign, ready for the recipient,
// amount and payment.
export function NewVoucherDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate()
  const { create } = useVoucherMutations()
  const [purchaser, setPurchaser] = useState<PickedGuest | null>(null)
  const [adding, setAdding] = useState<string | null>(null) // what was typed in the search
  const [error, setError] = useState<string | null>(null)

  function close(next: boolean) {
    if (!next) {
      setPurchaser(null)
      setAdding(null)
      setError(null)
    }
    onOpenChange(next)
  }

  async function start(from: { purchaserContactId: number } | { newPurchaser: NewPersonInput }) {
    const voucher = await create.mutateAsync(from)
    toast.success('Voucher started. Add the recipient, amount and payment, then generate it.')
    close(false)
    navigate(`/vouchers/${voucher.id}`)
  }

  async function startPicked(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!purchaser) return setError('Choose who is buying the voucher')
    try {
      await start({ purchaserContactId: purchaser.id })
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New voucher</DialogTitle>
          <DialogDescription>
            For a voucher bought by phone or in person. Choose who is buying it; you add the recipient, amount and
            payment next.
          </DialogDescription>
        </DialogHeader>
        {adding !== null ? (
          <NewPersonForm
            typed={adding}
            submitLabel="Add and start the voucher"
            pending={create.isPending}
            onCancel={() => setAdding(null)}
            onSubmit={(person) => start({ newPurchaser: person })}
          />
        ) : (
          <form id="new-voucher" onSubmit={startPicked} className="grid gap-3">
            <FormError message={error} />
            <Field label="Purchaser" htmlFor="new-voucher-purchaser">
              <GuestPicker
                id="new-voucher-purchaser"
                value={purchaser}
                onChange={setPurchaser}
                newLabel="New person"
                onNewGuest={(typed) => setAdding(typed)}
              />
            </Field>
          </form>
        )}
        {adding === null && (
          <DialogFooter>
            <Button variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button type="submit" form="new-voucher" disabled={!purchaser || create.isPending}>
              {create.isPending ? 'Starting…' : 'Start voucher'}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}
