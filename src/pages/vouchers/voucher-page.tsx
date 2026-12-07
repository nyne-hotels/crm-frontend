import {
  ArrowLeftIcon,
  BanIcon,
  CheckIcon,
  DownloadIcon,
  EllipsisIcon,
  EyeIcon,
  GiftIcon,
  MailIcon,
  PencilIcon,
  PrinterIcon,
  SparklesIcon,
  TicketCheckIcon,
  Undo2Icon,
  XIcon,
} from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Field, FormError } from '@/components/field'
import { CreatedAndUpdated } from '@/components/last-updated'
import { PhoneInput } from '@/components/phone-input'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useGuestMutations } from '@/hooks/use-guests'
import { useMe } from '@/hooks/use-me'
import { useVoucher, useVoucherMutations, type VoucherChanges } from '@/hooks/use-vouchers'
import { ApiError, errorMessage } from '@/lib/api'
import { formatDate, formatDateTime, fullName } from '@/lib/format'
import { addDays } from '@/lib/leads'
import { can } from '@/lib/permissions'
import { formatPhone, phoneHref } from '@/lib/phone'
import type { GiftFor, GiftOccasion, Voucher, VoucherPaymentMethod, VoucherPerson } from '@/lib/types'
import {
  GIFT_FOR,
  GIFT_FOR_LABELS,
  GIFT_OCCASIONS,
  OCCASION_LABELS,
  PAYMENT_LABELS,
  PAYMENT_METHODS,
  pdfUrl,
  voucherAmount,
} from '@/lib/vouchers'
import { GuestPicker, type PickedGuest } from '../stays/guest-picker'
import { CancelVoucherDialog, EmailVoucherDialog, RedeemVoucherDialog } from './voucher-dialogs'
import { VoucherStatusChip } from './voucher-badges'

const NONE = 'none'

// /vouchers/:id – keyed by id, so opening another voucher starts afresh
export function VoucherPage() {
  const { id } = useParams()
  return <VoucherDetail key={id} id={Number(id)} />
}

function VoucherDetail({ id }: { id: number }) {
  const { data: me } = useMe()
  const { data: voucher, isPending, error } = useVoucher(id)
  const canEdit = can(me?.permissions, 'vouchers', 'edit')
  const canEditGuests = can(me?.permissions, 'guests', 'edit')

  if (isPending) {
    return (
      <div className="mx-auto grid max-w-6xl gap-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      </div>
    )
  }
  if (error || !voucher) {
    const missing = error instanceof ApiError && (error.status === 404 || error.status === 400)
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="font-heading text-xl font-semibold">{missing ? 'Voucher not found' : "Couldn't load this voucher"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{missing ? 'It may have been deleted.' : 'Try again in a moment.'}</p>
        <Button asChild variant="outline" className="mt-6">
          <Link to="/vouchers">Back to vouchers</Link>
        </Button>
      </div>
    )
  }

  const draft = voucher.status === 'draft' && canEdit
  return (
    <div className="mx-auto grid max-w-6xl gap-6">
      <Link to="/vouchers" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> Vouchers
      </Link>
      <Header voucher={voucher} canEdit={canEdit} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="grid gap-6">
          <PersonCard voucher={voucher} role="recipient" editable={draft} canEditGuests={canEditGuests} />
          <PersonCard voucher={voucher} role="purchaser" editable={draft} canEditGuests={canEditGuests} />
          <EnquiryCard voucher={voucher} editable={draft} />
        </div>
        <div className="grid gap-6">
          {draft ? <DraftDetailsCard voucher={voucher} /> : <IssuedDetailsCard voucher={voucher} />}
          {(voucher.emails.length > 0 || voucher.redeemedOn || voucher.cancelledAt) && <HistoryCard voucher={voucher} />}
        </div>
      </div>
      <CreatedAndUpdated created={voucher.created} lastUpdated={voucher.lastUpdated} className="border-t pt-4" />
    </div>
  )
}

// Prints the PDF from a hidden frame; where the browser won't, it opens in a new tab to print from there.
function printPdf(id: number) {
  const frame = document.createElement('iframe')
  frame.style.position = 'fixed'
  frame.style.width = '0'
  frame.style.height = '0'
  frame.style.border = '0'
  frame.src = pdfUrl(id)
  frame.onload = () => {
    try {
      frame.contentWindow?.focus()
      frame.contentWindow?.print()
    } catch {
      window.open(pdfUrl(id), '_blank', 'noopener')
    }
    setTimeout(() => frame.remove(), 60_000)
  }
  document.body.appendChild(frame)
}

function Header({ voucher, canEdit }: { voucher: Voucher; canEdit: boolean }) {
  const { undoRedeem } = useVoucherMutations()
  const [emailing, setEmailing] = useState(false)
  const [redeeming, setRedeeming] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [undoing, setUndoing] = useState(false)
  const issued = voucher.status === 'issued'
  const hasCode = !!voucher.code

  return (
    <header className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <GiftIcon className="size-5 text-amber-700 dark:text-amber-400" />
        <h1 className="font-heading text-2xl font-semibold tabular-nums">{voucher.code ?? 'Voucher to issue'}</h1>
        <VoucherStatusChip status={voucher.status} expired={voucher.expired} />
        {voucher.lead && (
          <span className="text-sm text-muted-foreground">
            From{' '}
            <Link to={`/leads/${voucher.lead.id}`} className="underline-offset-4 hover:underline">
              lead #{voucher.lead.id}
            </Link>
            {voucher.campaign && ` · ${voucher.campaign.name}`}
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {hasCode && voucher.status !== 'cancelled' && (
          <>
            <Button size="sm" variant="outline" asChild>
              <a href={pdfUrl(voucher.id, true)} download>
                <DownloadIcon /> Download PDF
              </a>
            </Button>
            <Button size="sm" variant="outline" onClick={() => printPdf(voucher.id)}>
              <PrinterIcon /> Print
            </Button>
          </>
        )}
        {issued && canEdit && (
          <>
            <Button size="sm" variant="outline" onClick={() => setEmailing(true)}>
              <MailIcon /> Email
            </Button>
            <Button size="sm" variant="outline" onClick={() => setRedeeming(true)}>
              <TicketCheckIcon /> Mark redeemed
            </Button>
          </>
        )}
        {voucher.status === 'draft' && (
          <Button size="sm" variant="outline" asChild>
            <a href={pdfUrl(voucher.id)} target="_blank" rel="noreferrer">
              <EyeIcon /> Preview PDF
            </a>
          </Button>
        )}
        {voucher.status === 'redeemed' && canEdit && (
          <Button size="sm" variant="ghost" onClick={() => setUndoing(true)}>
            <Undo2Icon /> Undo redemption
          </Button>
        )}
        {(voucher.status === 'draft' || issued) && canEdit && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon" variant="ghost" className="size-8" aria-label="More">
                <EllipsisIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem variant="destructive" onSelect={() => setCancelling(true)}>
                <BanIcon /> Cancel voucher
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {voucher.expired && (
        <p className="text-sm text-destructive">Expired on {formatDate(voucher.validUntil)}.</p>
      )}

      {emailing && <EmailVoucherDialog voucher={voucher} open onOpenChange={setEmailing} />}
      {redeeming && <RedeemVoucherDialog voucher={voucher} open onOpenChange={setRedeeming} />}
      {cancelling && <CancelVoucherDialog voucher={voucher} open onOpenChange={setCancelling} />}
      <ConfirmDialog
        open={undoing}
        onOpenChange={setUndoing}
        title="Undo the redemption?"
        description={`For a redemption recorded by mistake. ${voucher.code} becomes valid again.`}
        confirmLabel="Undo redemption"
        onConfirm={async () => {
          await undoRedeem.mutateAsync(voucher.id)
          toast.success(`${voucher.code} can be used again`)
        }}
      />
    </header>
  )
}

// ---------------------------------------------------------------------
// The recipient and the purchaser. On a draft each can be changed: the
// recipient is found or added (an address alone is enough, since a voucher
// may be posted); the purchaser is found. Their postal address can be added
// here, as it's what posting needs; it's saved on their profile.
// ---------------------------------------------------------------------
function PersonCard({
  voucher,
  role,
  editable,
  canEditGuests,
}: {
  voucher: Voucher
  role: 'purchaser' | 'recipient'
  editable: boolean
  canEditGuests: boolean
}) {
  const { update } = useVoucherMutations()
  const person = role === 'recipient' ? voucher.recipient : voucher.purchaser
  const [changing, setChanging] = useState(false)
  const [adding, setAdding] = useState<string | null>(null) // what was typed in the search
  const title = role === 'recipient' ? 'Recipient' : 'Purchaser'

  async function pick(guest: PickedGuest) {
    const changes: VoucherChanges = role === 'recipient' ? { recipientContactId: guest.id } : { purchaserContactId: guest.id }
    try {
      await update.mutateAsync({ id: voucher.id, ...changes })
      toast.success(`${guest.name} is the ${role}`)
      setChanging(false)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const picker = (
    <GuestPicker
      value={null}
      onChange={pick}
      newLabel="New person"
      onNewGuest={role === 'recipient' ? (typed) => setAdding(typed) : undefined}
    />
  )

  return (
    <Card className="gap-3">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>{title}</CardTitle>
        {editable && person && !changing && adding === null && (
          <Button size="sm" variant="ghost" className="h-7" onClick={() => setChanging(true)}>
            <PencilIcon /> Change
          </Button>
        )}
      </CardHeader>
      <CardContent className="grid gap-3">
        {adding !== null ? (
          <NewRecipientForm voucher={voucher} typed={adding} onDone={() => setAdding(null)} />
        ) : !person || changing ? (
          <div className="grid gap-2">
            {role === 'recipient' && !person && (
              <p className="text-sm text-muted-foreground">
                Who the voucher is for. Ask the purchaser: their name, and an email or postal address to send it to.
              </p>
            )}
            {editable ? picker : <p className="text-sm text-muted-foreground">Not added.</p>}
            {changing && (
              <Button size="sm" variant="ghost" className="w-fit" onClick={() => setChanging(false)}>
                Keep {fullName(person!) || 'them'}
              </Button>
            )}
          </div>
        ) : (
          <PersonDetails person={person} canEditGuests={canEditGuests} needsAddress={role === 'recipient'} />
        )}
      </CardContent>
    </Card>
  )
}

function PersonDetails({
  person,
  canEditGuests,
  needsAddress,
}: {
  person: VoucherPerson
  canEditGuests: boolean
  needsAddress: boolean
}) {
  return (
    <div className="grid gap-1 text-sm">
      <Link to={`/guests/${person.id}`} className="w-fit font-medium underline-offset-4 hover:underline">
        {fullName(person) || <span className="text-muted-foreground italic">No name: add it on their profile</span>}
      </Link>
      {person.deleted && <p className="text-destructive">This contact has been deleted.</p>}
      {person.email ? (
        <a href={`mailto:${person.email}`} className="w-fit text-muted-foreground hover:underline">
          {person.email}
          {person.emailStatus === 'bounced' && <span className="text-destructive"> (bounced)</span>}
        </a>
      ) : (
        <span className="text-muted-foreground">No email</span>
      )}
      {person.phone ? (
        <a href={phoneHref(person.phone)} className="w-fit text-muted-foreground tabular-nums hover:underline">
          {person.phone}
        </a>
      ) : (
        <span className="text-muted-foreground">No phone</span>
      )}
      <AddressEditor person={person} canEdit={canEditGuests} needsAddress={needsAddress} />
    </div>
  )
}

// The postal address, saved on the contact.
function AddressEditor({ person, canEdit, needsAddress }: { person: VoucherPerson; canEdit: boolean; needsAddress: boolean }) {
  const { update } = useGuestMutations()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(person.address ?? '')

  async function save(e: FormEvent) {
    e.preventDefault()
    try {
      await update.mutateAsync({ id: person.id, address: value.trim() || null })
      toast.success('Address saved on their profile')
      setEditing(false)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  if (editing) {
    return (
      <form onSubmit={save} className="mt-2 grid gap-2">
        <Textarea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          rows={3}
          maxLength={500}
          autoFocus
          aria-label="Postal address"
          placeholder={'House and street\nTown\nPostcode, country'}
        />
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={update.isPending}>
            <CheckIcon /> Save address
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setValue(person.address ?? '')
              setEditing(false)
            }}
          >
            Cancel
          </Button>
        </div>
      </form>
    )
  }
  return (
    <div className="mt-2 grid gap-1">
      <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Postal address</span>
      {person.address ? (
        <p className="whitespace-pre-line">{person.address}</p>
      ) : (
        <p className="text-muted-foreground">{needsAddress ? 'None yet: needed to post the voucher.' : 'None on file.'}</p>
      )}
      {canEdit && (
        <Button
          size="sm"
          variant="ghost"
          className="h-7 w-fit px-2"
          onClick={() => {
            setValue(person.address ?? '')
            setEditing(true)
          }}
        >
          <PencilIcon /> {person.address ? 'Change address' : 'Add address'}
        </Button>
      )}
    </div>
  )
}

// A recipient who isn't in the CRM yet, added as a contact.
function NewRecipientForm({ voucher, typed, onDone }: { voucher: Voucher; typed: string; onDone: () => void }) {
  const { update } = useVoucherMutations()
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
    setError(null)
    if (!firstName.trim()) return setError('Enter the recipient’s first name')
    if (!email.trim() && !phone.trim() && !address.trim()) {
      return setError('Enter an email, a phone or a postal address, so the voucher can reach them')
    }
    if (phone.trim() && !formatPhone(phone, phoneCountry)) return setError('Enter a valid phone number')
    try {
      await update.mutateAsync({
        id: voucher.id,
        newRecipient: {
          firstName: firstName.trim(),
          lastName: lastName.trim() || null,
          email: email.trim() || null,
          phone: phone.trim() ? { value: phone.trim(), country: phoneCountry } : null,
          address: address.trim() || null,
        },
      })
      toast.success(`${firstName.trim()} added as a contact and the recipient`)
      onDone()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <form onSubmit={save} className="grid gap-3 rounded-md border p-3">
      <p className="flex items-center justify-between gap-2 text-sm font-medium">
        New person
        <Button type="button" variant="ghost" size="sm" className="h-6 px-1.5" onClick={onDone}>
          <XIcon /> Find someone already here
        </Button>
      </p>
      <FormError message={error} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="First name" htmlFor="r-first">
          <Input id="r-first" value={firstName} onChange={(e) => setFirstName(e.target.value)} autoFocus maxLength={100} />
        </Field>
        <Field label="Last name" htmlFor="r-last">
          <Input id="r-last" value={lastName} onChange={(e) => setLastName(e.target.value)} maxLength={100} />
        </Field>
      </div>
      <Field label="Email" htmlFor="r-email">
        <Input id="r-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
      </Field>
      <Field label="Phone" htmlFor="r-phone">
        <PhoneInput id="r-phone" country={phoneCountry} onCountryChange={setPhoneCountry} number={phone} onNumberChange={setPhone} />
      </Field>
      <Field label="Postal address" htmlFor="r-address" hint="To post the voucher. Saved on their profile.">
        <Textarea id="r-address" rows={3} value={address} onChange={(e) => setAddress(e.target.value)} maxLength={500} />
      </Field>
      <Button type="submit" className="w-fit" disabled={update.isPending}>
        {update.isPending ? 'Adding…' : 'Add recipient'}
      </Button>
    </form>
  )
}

// What the purchaser told the form: who it's for, the occasion, roughly how much.
function EnquiryCard({ voucher, editable }: { voucher: Voucher; editable: boolean }) {
  const { update } = useVoucherMutations()

  async function save(changes: VoucherChanges) {
    try {
      await update.mutateAsync({ id: voucher.id, ...changes })
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle>The gift</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-2 text-sm">
          <Detail label="For">
            {editable ? (
              <Select value={voucher.giftFor ?? NONE} onValueChange={(v) => save({ giftFor: v === NONE ? null : (v as GiftFor) })}>
                <SelectTrigger className="h-8 w-56" aria-label="Who the gift is for">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Not said</SelectItem>
                  {GIFT_FOR.map((g) => (
                    <SelectItem key={g} value={g}>
                      {GIFT_FOR_LABELS[g]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : voucher.giftFor ? (
              GIFT_FOR_LABELS[voucher.giftFor]
            ) : (
              <Muted>Not said</Muted>
            )}
          </Detail>
          <Detail label="Occasion">
            {editable ? (
              <Select
                value={voucher.occasion ?? NONE}
                onValueChange={(v) => save({ occasion: v === NONE ? null : (v as GiftOccasion) })}
              >
                <SelectTrigger className="h-8 w-56" aria-label="The occasion">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Not said</SelectItem>
                  {GIFT_OCCASIONS.map((o) => (
                    <SelectItem key={o} value={o}>
                      {OCCASION_LABELS[o]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : voucher.occasion ? (
              OCCASION_LABELS[voucher.occasion]
            ) : (
              <Muted>Not said</Muted>
            )}
          </Detail>
          <Detail label="Had in mind">
            {voucher.intendedValue != null ? voucherAmount(voucher.intendedValue, voucher.currency) : <Muted>Not said</Muted>}
          </Detail>
        </dl>
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------
// A draft's amount, expiry, message and payment, then Generate. Generate
// saves anything not yet saved first, and is only on when nothing's missing.
// ---------------------------------------------------------------------
function DraftDetailsCard({ voucher }: { voucher: Voucher }) {
  const { update, issue } = useVoucherMutations()
  const [amount, setAmount] = useState(voucher.amount != null ? String(voucher.amount) : '')
  const [validUntil, setValidUntil] = useState(voucher.validUntil ?? '')
  const [message, setMessage] = useState(voucher.message ?? '')
  const [paymentMethod, setPaymentMethod] = useState<VoucherPaymentMethod | ''>(voucher.paymentMethod ?? '')
  const [paymentReference, setPaymentReference] = useState(voucher.paymentReference ?? '')
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)

  const amountValue = amount.trim() ? Number(amount.replace(/,/g, '')) : null
  const changes: VoucherChanges = {}
  if (amountValue !== voucher.amount) changes.amount = amountValue
  if ((validUntil || null) !== voucher.validUntil) changes.validUntil = validUntil || null
  if ((message.trim() || null) !== voucher.message) changes.message = message.trim() || null
  if ((paymentMethod || null) !== voucher.paymentMethod) changes.paymentMethod = paymentMethod || null
  if ((paymentReference.trim() || null) !== voucher.paymentReference) changes.paymentReference = paymentReference.trim() || null
  const dirty = Object.keys(changes).length > 0
  const busy = update.isPending || issue.isPending

  function check(): string | null {
    if (amountValue != null && (!Number.isFinite(amountValue) || amountValue <= 0)) return 'Enter the amount as a number, e.g. 25000'
    return null
  }

  async function save(e?: FormEvent) {
    e?.preventDefault()
    setError(null)
    const problem = check()
    if (problem) {
      setError(problem)
      return false
    }
    if (!dirty) return true
    try {
      await update.mutateAsync({ id: voucher.id, ...changes })
      if (e) toast.success('Saved')
      return true
    } catch (err) {
      setError(errorMessage(err))
      return false
    }
  }

  async function generate() {
    setConfirming(false)
    if (!(await save())) return
    try {
      const issued = await issue.mutateAsync(voucher.id)
      toast.success(`Voucher ${issued.code} generated. Download, print or email it.`)
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  // what's missing, counting what's typed but not saved yet
  const missing = voucher.missing.filter((m) => {
    if (m === 'the amount') return !(amountValue && amountValue > 0)
    if (m === 'the expiry date' || m === 'an expiry date after today') return !(validUntil && validUntil > voucher.today)
    if (m === 'how it was paid') return !paymentMethod
    if (m === 'the payment reference') return !paymentReference.trim()
    return true
  })
  if (validUntil && validUntil <= voucher.today && !missing.includes('an expiry date after today')) {
    missing.push('an expiry date after today')
  }

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Voucher</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="grid gap-4">
          <FormError message={error} />
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field
              label={`Amount (${voucher.currency})`}
              htmlFor="amount"
              hint={
                voucher.intendedValue != null && amountValue == null ? (
                  <button
                    type="button"
                    className="underline underline-offset-2 hover:text-foreground"
                    onClick={() => setAmount(String(voucher.intendedValue))}
                  >
                    Use {voucherAmount(voucher.intendedValue, voucher.currency)} from the form
                  </button>
                ) : (
                  'As printed on the voucher.'
                )
              }
            >
              <Input
                id="amount"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 25,000"
              />
            </Field>
            <Field
              label="Valid until"
              htmlFor="validUntil"
              hint={
                <span className="flex gap-2">
                  {[
                    ['6 months', 182],
                    ['1 year', 365],
                  ].map(([label, days]) => (
                    <button
                      key={label}
                      type="button"
                      className="underline underline-offset-2 hover:text-foreground"
                      onClick={() => setValidUntil(addDays(voucher.today, days as number))}
                    >
                      {label}
                    </button>
                  ))}
                </span>
              }
            >
              <Input
                id="validUntil"
                type="date"
                min={addDays(voucher.today, 1)}
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Message on the voucher" htmlFor="message" hint={`Optional, from the purchaser. ${300 - message.length} characters left.`}>
            <Textarea
              id="message"
              rows={2}
              maxLength={300}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="e.g. Happy anniversary, with all my love"
            />
          </Field>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field label="Paid by" htmlFor="paymentMethod">
              <Select value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as VoucherPaymentMethod)}>
                <SelectTrigger id="paymentMethod" className="w-full">
                  <SelectValue placeholder="Choose" />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {PAYMENT_LABELS[m]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Payment reference" htmlFor="paymentReference" hint="e.g. the transfer or receipt number.">
              <Input
                id="paymentReference"
                value={paymentReference}
                maxLength={120}
                onChange={(e) => setPaymentReference(e.target.value)}
              />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t pt-4">
            <Button type="button" onClick={() => setConfirming(true)} disabled={busy || missing.length > 0}>
              <SparklesIcon /> {issue.isPending ? 'Generating…' : 'Generate voucher'}
            </Button>
            <Button type="submit" variant="outline" disabled={busy || !dirty}>
              {update.isPending ? 'Saving…' : 'Save'}
            </Button>
            {dirty && <span className="text-xs text-muted-foreground">Unsaved changes</span>}
          </div>
          {missing.length > 0 && (
            <div className="rounded-md bg-muted/60 px-3 py-2 text-sm">
              <p className="font-medium">Before generating, add:</p>
              <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                {missing.map((m) => (
                  <li key={m}>{m.charAt(0).toUpperCase() + m.slice(1)}</li>
                ))}
              </ul>
            </div>
          )}
        </form>
      </CardContent>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Generate the voucher?"
        description={`It gets its code, and the amount, expiry, names and message are fixed from then on${
          amountValue ? `: ${voucherAmount(amountValue, voucher.currency)} for ${fullName(voucher.recipient ?? { firstName: null, lastName: null })}` : ''
        }${validUntil ? `, valid until ${formatDate(validUntil)}` : ''}.`}
        confirmLabel="Generate"
        onConfirm={generate}
      />
    </Card>
  )
}

function IssuedDetailsCard({ voucher }: { voucher: Voucher }) {
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle>Voucher</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          <Detail label="Code">
            <span className="font-medium tabular-nums">{voucher.code ?? <Muted>Not issued</Muted>}</span>
          </Detail>
          <Detail label="Amount">{voucherAmount(voucher.amount, voucher.currency) ?? <Muted>–</Muted>}</Detail>
          <Detail label="Valid until">
            {voucher.validUntil ? (
              <span className={voucher.expired ? 'text-destructive' : undefined}>{formatDate(voucher.validUntil)}</span>
            ) : (
              <Muted>–</Muted>
            )}
          </Detail>
          <Detail label="Message">{voucher.message ? <span className="italic">“{voucher.message}”</span> : <Muted>None</Muted>}</Detail>
          <Detail label="Paid by">
            {voucher.paymentMethod ? (
              <>
                {PAYMENT_LABELS[voucher.paymentMethod]}
                {voucher.paymentReference && <span className="text-muted-foreground"> · {voucher.paymentReference}</span>}
              </>
            ) : (
              <Muted>–</Muted>
            )}
          </Detail>
          {voucher.issuedAt && (
            <Detail label="Issued">
              {formatDateTime(voucher.issuedAt)}
              {voucher.issuedBy && <span className="text-muted-foreground"> by {voucher.issuedBy}</span>}
            </Detail>
          )}
        </dl>
      </CardContent>
    </Card>
  )
}

// Emails sent, the redemption and the cancellation.
function HistoryCard({ voucher }: { voucher: Voucher }) {
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle>History</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-2 text-sm">
          {voucher.cancelledAt && (
            <li>
              <span className="font-medium">Cancelled</span> {formatDateTime(voucher.cancelledAt)}
              {voucher.cancelledBy && ` by ${voucher.cancelledBy}`}
              {voucher.cancelReason && <p className="text-muted-foreground">{voucher.cancelReason}</p>}
            </li>
          )}
          {voucher.redeemedOn && (
            <li>
              <span className="font-medium">Redeemed</span> at {voucher.redeemedPlace} on {formatDate(voucher.redeemedOn)}
              {voucher.redeemedBy && <span className="text-muted-foreground"> · recorded by {voucher.redeemedBy}</span>}
              {voucher.redeemedNote && <p className="text-muted-foreground">{voucher.redeemedNote}</p>}
            </li>
          )}
          {voucher.emails.map((e, i) => (
            <li key={i}>
              <span className="font-medium">Emailed</span> to the {e.role} ({e.email}) {formatDateTime(e.at)}
              {e.by && <span className="text-muted-foreground"> by {e.by}</span>}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </>
  )
}

const Muted = ({ children }: { children: ReactNode }) => <span className="text-muted-foreground">{children}</span>
