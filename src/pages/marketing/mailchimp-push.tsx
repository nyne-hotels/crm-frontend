import { RefreshCwIcon, SendIcon } from 'lucide-react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { usePushNow, usePushStatus } from '@/hooks/use-marketing'
import { useMe } from '@/hooks/use-me'
import { ApiError, errorMessage } from '@/lib/api'
import { formatCount, formatDateTime, fullName, plural } from '@/lib/format'
import { can } from '@/lib/permissions'
import type { PushOutcome } from '@/lib/types'
import { MailchimpProblem } from '../campaigns/mailchimp-problem'

const relative = new Intl.RelativeTimeFormat('en-GB', { numeric: 'auto' })
function ago(iso: string) {
  const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60_000)
  if (Math.abs(minutes) < 60) return relative.format(minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return relative.format(hours, 'hour')
  return relative.format(Math.round(hours / 24), 'day')
}

const PROBLEMS: Record<string, string> = {
  mailchimp_busy: 'Mailchimp was busy. It carries on by itself in a few minutes.',
  mailchimp_unavailable: 'Couldn’t reach Mailchimp. It carries on by itself in a few minutes.',
  mailchimp_not_found: 'Mailchimp doesn’t have the audience set in MAILCHIMP_AUDIENCE_ID. Check it in the API’s .env.',
  mailchimp_audience_unclear:
    'The Mailchimp account has more than one audience. Set MAILCHIMP_AUDIENCE_ID in the API’s .env to the one to push to.',
}

function outcomeText(o: PushOutcome) {
  const parts = [
    o.subscribed && `${plural(o.subscribed, 'guest')} added`,
    o.updated && `${plural(o.updated, 'guest')} updated`,
    o.unsubscribed && `${plural(o.unsubscribed, 'guest')} unsubscribed`,
    o.archived && `${plural(o.archived, 'guest')} archived`,
    o.failed && `${plural(o.failed, 'guest')} refused by Mailchimp`,
  ].filter(Boolean)
  return parts.length ? `Mailchimp updated: ${parts.join(', ')}` : 'Mailchimp was already up to date'
}

// Marketing → Email list: the list is pushed to the Mailchimp audience by
// itself, so it no longer needs exporting and importing there.
export function MailchimpPushPanel() {
  const { data: me } = useMe()
  const canPush = can(me?.permissions, 'marketingExport', 'edit')
  const { data } = usePushStatus()
  const push = usePushNow()

  if (!data?.configured) return null
  if (!data.enabled) {
    return (
      <p className="text-sm text-muted-foreground">
        This list isn’t sent to Mailchimp from here: export it and import it there. (To send it by itself, set{' '}
        <code className="rounded bg-muted px-1">MAILCHIMP_PUSH=on</code> in the live API’s settings.)
      </p>
    )
  }

  async function now() {
    try {
      const { outcome } = await push.mutateAsync()
      toast.success(outcomeText(outcome))
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const running = data.running || push.isPending
  const t = data.totals
  let state: string
  if (running) state = 'Sending changes to Mailchimp…'
  else if (!data.lastPushedAt) state = 'Not sent yet. The first time, the whole list goes to Mailchimp.'
  else if (data.waiting) state = `${plural(data.waiting, 'change')} waiting: sent within 5 minutes (at night, from 7am).`
  else state = `Up to date. Last checked ${ago(data.lastPushedAt)}.`

  return (
    <section className="grid gap-3 rounded-lg border bg-card p-4 text-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-medium">
            <SendIcon className="size-4 text-muted-foreground" />
            {data.audience?.name ? `Kept in step with the Mailchimp audience “${data.audience.name}”` : 'Kept in step with Mailchimp'}
          </p>
          <p className="text-muted-foreground">{state}</p>
        </div>
        {canPush && (
          <Button variant="outline" size="sm" disabled={running} onClick={now}>
            <RefreshCwIcon className={running ? 'animate-spin' : undefined} /> Sync now
          </Button>
        )}
      </div>

      {data.lastError &&
        (data.lastError === 'mailchimp_key_rejected' || data.lastError === 'mailchimp_not_configured' ? (
          <MailchimpProblem error={new ApiError(503, '', data.lastError)} />
        ) : (
          <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
            The last send didn’t finish. {PROBLEMS[data.lastError] ?? 'It tries again by itself in a few minutes.'}
          </p>
        ))}

      <p className="text-muted-foreground">
        Guests on this list are subscribed there with their name and birthday, and changes follow within minutes. A
        guest who opts out here is unsubscribed there. One who leaves the list for another reason (deleted, email changed
        or bounced) is archived. People who unsubscribed in Mailchimp are never subscribed again from here. People
        in Mailchimp who aren’t in the CRM are left alone.
      </p>

      {t && (
        <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
          {(
            [
              ['Subscribed in Mailchimp', t.subscribed, 'On this list'],
              ['Unsubscribed in Mailchimp', t.offInMailchimp, 'On this list, but unsubscribed or bounced there'],
              ['Unsubscribed by the CRM', t.unsubscribed, 'Opted out here, so unsubscribed there'],
              ['Archived by the CRM', t.archived, 'Left this list for another reason'],
            ] as const
          ).map(([label, n, hint]) => (
            <div key={label} className="rounded-md bg-muted/50 px-2 py-3" title={hint}>
              <div className="text-xl font-semibold tabular-nums">{formatCount(n)}</div>
              <div className="text-xs text-muted-foreground">{label}</div>
            </div>
          ))}
        </div>
      )}

      {data.failures.length > 0 && (
        <details className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 dark:border-amber-900 dark:bg-amber-950/40">
          <summary className="cursor-pointer font-medium">
            Mailchimp refused {plural(t?.failed ?? data.failures.length, 'address', 'addresses')}
          </summary>
          <p className="mt-1 text-muted-foreground">
            Usually a mistyped or made-up address. Correct it on the guest’s profile and it’s sent again; otherwise it’s
            tried again in a week.
          </p>
          <ul className="mt-2 grid gap-1.5">
            {data.failures.map((f) => (
              <li key={f.email} className="min-w-0">
                {f.contactId ? (
                  <Link to={`/guests/${f.contactId}`} className="font-medium underline underline-offset-4">
                    {fullName(f) || `Guest #${f.contactId}`}
                  </Link>
                ) : (
                  <span className="font-medium">No longer in the CRM</span>
                )}{' '}
                <span className="text-muted-foreground">
                  · {f.email} · {formatDateTime(f.at)}
                </span>
                <div className="truncate text-xs text-muted-foreground" title={f.error}>
                  {f.error}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
