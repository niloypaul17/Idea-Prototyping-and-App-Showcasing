// A small card on every page while posts and stories are sent in the background (lib/posting.ts): how far it is, then what
// became of it. It can be folded into a thin line.
import { blurWhy } from '../../lib/extras'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Check, ChevronUp, CircleAlert, Clapperboard, Clock, Images, X } from 'lucide-react'
import { useSession } from '../../hooks/useSession'
import { closeJob, recover, tryAgain, useJobs, type Job } from '../../lib/posting'
import { num, t } from '../../lib/i18n'
import './posting.css'

export function PostingBar() {
  const me = useSession().session?.user.id
  const jobs = useJobs().filter((j) => j.args.me === me)
  const [folded, setFolded] = useState(0) // the job that was folded
  const sending = jobs.some((j) => j.state === 'sending' || j.state === 'waiting')
  useEffect(() => void (me && recover(me)), [me])
  useEffect(() => {
    if (!sending) return
    const ask = (e: BeforeUnloadEvent) => e.preventDefault() // closing now would lose the post
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [sending])

  const waiting = jobs.filter((j) => j.state === 'waiting').length
  const show = jobs.filter((j) => j.state !== 'waiting')
  const line = show.find((j) => j.key === folded && (j.state === 'sending' || j.state === 'checking'))
  return (
    <div className="posting" role="region" aria-label={t('Posts being sent')}>
      {line && <button type="button" className="posting-line" aria-label={t('Show the progress')} onClick={() => setFolded(0)}><Bar job={line} /></button>}
      {show.filter((j) => j !== line).map((j) => <Card key={j.key} job={j} waiting={j.state === 'sending' ? waiting : 0} onFold={() => setFolded(j.key)} />)}
    </div>
  )
}

const Bar = ({ job }: { job: Job }) => (
  <span className={`posting-bar ${job.state === 'checking' ? 'is-checking' : ''}`} role="progressbar" aria-label={t('Progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={job.state === 'checking' ? undefined : Math.round(job.share * 100)}>
    <span style={{ transform: `scaleX(${job.state === 'checking' ? 1 : Math.max(0.03, job.share)})` }} />
  </span>
)

function Card({ job, waiting, onFold }: { job: Job; waiting: number; onFold: () => void }) {
  const go = useNavigate()
  const { state, args } = job
  const story = Boolean(args.story)
  const going = state === 'sending' || state === 'checking'
  useEffect(() => {
    if (state !== 'live') return
    const timer = setTimeout(() => closeJob(job.key), 6000)
    return () => clearTimeout(timer)
  }, [state, job.key])

  const title = {
    waiting: '',
    sending: story ? t('Sharing your story') : t('Sending your post'),
    checking: t('Haatmilao AI is checking it'),
    live: story ? t('Your story is live for 24 hours.') : t('Your post is live'),
    rejected: story ? t('This story is not allowed') : t('This post is not allowed'),
    busy: t('Still being checked'),
    long: t('Being checked'),
    failed: t('It was not posted'),
  }[state]
  const text = {
    waiting: '',
    sending: `${t('{n}%. Go on using the app, just keep it open.', { n: num(Math.round(job.share * 100)) })}${waiting ? ' ' + t('{n} more after this.', { n: num(waiting) }) : ''}`,
    checking: t('This takes some seconds. Go on using the app.'),
    live: job.blur ? t('Others see this blurred until they tap it: {why}.', { why: t(blurWhy(job.blur)) }) : job.unchecked ? t('Posted without the AI check.') : t('Haatmilao AI checked it.'),
    rejected: t('{reason} Only you can see it.', { reason: job.reason }),
    busy: t('Haatmilao AI is busy. Only you see it until it is checked.'),
    long: t('Haatmilao AI is checking it. That can take some minutes; you get a notification when it is up. You can close the app.'),
    failed: job.reason,
  }[state]
  const Icon = state === 'live' ? Check : state === 'busy' || state === 'long' ? Clock : state === 'rejected' || state === 'failed' ? CircleAlert : story ? Clapperboard : Images
  return (
    <div className="posting-card">
      <span className={`posting-face ${state === 'rejected' || state === 'failed' ? 'is-bad' : ''}`}>
        {job.picture && going && <img src={job.picture} alt="" onError={(e) => e.currentTarget.remove()} />}
        <Icon size={20} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p role="status" className="text-sm font-semibold leading-5 text-ink-950">{title}</p>
        <p className="text-xs leading-[18px] text-ink-900">{text}</p>
        {going && <Bar job={job} />}
        {state === 'failed' && <button type="button" className="btn-glass mt-1 h-11 px-4 text-sm" onClick={() => tryAgain(job.key)}>{t('Try again')}</button>}
      </div>
      {(state === 'live' || state === 'busy' || state === 'long') && (
        <button type="button" className="h-11 shrink-0 px-2 text-sm font-medium text-accent-strong underline" onClick={() => (closeJob(job.key), void go('/'), window.scrollTo({ top: 0 }))}>{t('See it')}</button>
      )}
      <button type="button" className="grid size-11 shrink-0 place-items-center rounded-xl text-ink-900" aria-label={going ? t('Make it small') : state === 'failed' ? t('Throw this post away') : t('Close')} onClick={() => (going ? onFold() : closeJob(job.key))}>
        {going ? <ChevronUp size={18} aria-hidden /> : <X size={18} aria-hidden />}
      </button>
    </div>
  )
}
