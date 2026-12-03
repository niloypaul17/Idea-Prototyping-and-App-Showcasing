// Post a job, internship or room to let. Free. The database rules make sure members can only post
// real listings under their own name (never "Demo" or "Featured").
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { supabase, errorText } from '../lib/supabase'
import {
  FIELDS,
  FOR_WHOM,
  KINDS,
  WORK_MODES,
  type Field as FieldId,
  type ForWhom,
  type ListingKind,
  type WorkMode,
} from '../lib/opportunities'
import { Button, Card, Field, Notice, PageHeader, inputClass } from '../components/ui'

export default function PostOpportunity() {
  const navigate = useNavigate()
  const [kind, setKind] = useState<ListingKind>('job')
  const [title, setTitle] = useState('')
  const [org, setOrg] = useState('')
  const [area, setArea] = useState('')
  const [field, setField] = useState<FieldId>('software')
  const [workMode, setWorkMode] = useState<WorkMode>('onsite')
  const [paid, setPaid] = useState(true)
  const [payLabel, setPayLabel] = useState('')
  const [rent, setRent] = useState('')
  const [forWhom, setForWhom] = useState<ForWhom>('anyone')
  const [details, setDetails] = useState('')
  const [applyBy, setApplyBy] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const room = kind === 'to_let'

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (title.trim().length < 3) return setError('Please give it a title.')
    if (room && !(Number(rent) > 0)) return setError('Please enter the monthly rent.')
    setBusy(true)
    setError('')
    const { data, error } = await supabase
      .from('listings')
      .insert({
        kind,
        title: title.trim(),
        org: org.trim() || (room ? 'House owner' : ''),
        area: area.trim(),
        details: details.trim(),
        apply_by: applyBy || null,
        ...(room
          ? { rent: Number(rent), for_whom: forWhom, paid: true }
          : {
              field,
              work_mode: workMode,
              paid,
              pay_label: payLabel.trim() || (paid ? '' : 'Unpaid'),
            }),
      })
      .select('id')
      .single()
    setBusy(false)
    if (error) return setError(errorText(error))
    navigate(`/opportunities/${data.id}`, { replace: true })
  }

  return (
    <div className="mx-auto max-w-[640px] pb-8">
      <PageHeader title="Post an opportunity" subtitle="Free · people apply inside the app" />
      <form onSubmit={submit} className="space-y-4 px-4 md:px-6">
        <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label="Kind">
          {KINDS.map((k) => (
            <button
              type="button"
              key={k.id}
              role="radio"
              aria-checked={kind === k.id}
              onClick={() => setKind(k.id)}
              className={`h-10 rounded-[10px] text-[13px] font-medium transition-colors ${
                kind === k.id ? 'bg-ink-900 text-paper' : 'text-ink-700 hover:bg-ink-100'
              }`}
            >
              {k.id === 'to_let' ? 'Room to let' : k.label.slice(0, -1)}
            </button>
          ))}
        </div>

        <Card className="space-y-4 p-4">
          <Field label="Title">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              placeholder={room ? 'Room for a female student' : 'Junior web developer'}
              className={inputClass}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={room ? 'Who is letting it' : 'Organisation'}>
              <input
                value={org}
                onChange={(e) => setOrg(e.target.value)}
                maxLength={60}
                placeholder={room ? 'House owner' : 'Your company or team'}
                className={inputClass}
              />
            </Field>
            <Field label="Area">
              <input
                value={area}
                onChange={(e) => setArea(e.target.value)}
                maxLength={60}
                placeholder="Kuril, Dhaka"
                className={inputClass}
              />
            </Field>
          </div>

          {room ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Rent per month (৳)">
                <input
                  value={rent}
                  onChange={(e) => setRent(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  inputMode="numeric"
                  placeholder="6500"
                  className={inputClass}
                />
              </Field>
              <Field label="For">
                <select
                  value={forWhom}
                  onChange={(e) => setForWhom(e.target.value as ForWhom)}
                  className={inputClass}
                >
                  {Object.entries(FOR_WHOM).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Field">
                  <select
                    value={field}
                    onChange={(e) => setField(e.target.value as FieldId)}
                    className={inputClass}
                  >
                    {Object.entries(FIELDS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Where">
                  <select
                    value={workMode}
                    onChange={(e) => setWorkMode(e.target.value as WorkMode)}
                    className={inputClass}
                  >
                    {Object.entries(WORK_MODES).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Paid?">
                  <select
                    value={paid ? 'yes' : 'no'}
                    onChange={(e) => setPaid(e.target.value === 'yes')}
                    className={inputClass}
                  >
                    <option value="yes">Paid</option>
                    <option value="no">Unpaid</option>
                  </select>
                </Field>
                <Field label={paid ? 'Pay' : 'What they get'}>
                  <input
                    value={payLabel}
                    onChange={(e) => setPayLabel(e.target.value)}
                    maxLength={40}
                    placeholder={paid ? '৳15,000 / month' : 'Certificate'}
                    className={inputClass}
                  />
                </Field>
              </div>
            </>
          )}

          <Field label="Details" hint="What the work or room is like, and who it suits.">
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength={1200}
              rows={4}
              className={`${inputClass} h-auto! py-2.5`}
            />
          </Field>
          {!room && (
            <Field label="Apply by (optional)">
              <input
                type="date"
                value={applyBy}
                onChange={(e) => setApplyBy(e.target.value)}
                className={inputClass}
              />
            </Field>
          )}
        </Card>

        <p className="px-1 text-xs leading-5 text-ink-500">
          Don’t ask applicants for money, and don’t put phone numbers here. Applications and CVs
          stay private between you and the applicant.
        </p>
        {error && <Notice>{error}</Notice>}
        <Button type="submit" busy={busy} className="w-full">
          Post it
        </Button>
      </form>
    </div>
  )
}
