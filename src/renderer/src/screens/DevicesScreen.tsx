import { useEffect, useState } from 'react'
import { KeyRound, Monitor, Plus, Power, Smartphone, Trash2, type LucideIcon } from 'lucide-react'
import { SectionShell } from '../components/SectionShell'
import { useNavListener } from '../input/useNavListener'
import { useNavigationStore } from '../state/navigationStore'
import type { RemotePairingInfo, WolStatus } from '@shared/remoteTypes'

interface Card {
  id: string
  icon: LucideIcon
  title: string
  detail: string
  status: { label: string; tone: 'on' | 'off' | 'warn' }
  action: { label: string; run: () => void } | null
}

function ago(ts: number | null): string {
  if (!ts) return 'Not seen yet'
  const mins = Math.round((Date.now() - ts) / 60000)
  if (mins < 2) return 'Active now'
  if (mins < 60) return `Seen ${mins} min ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `Seen ${hrs} h ago`
  return `Seen ${new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`
}

/**
 * Devices: this PC and every phone linked to it, in one place. Link a new
 * phone (a one-time code), unlink one, and get the PC ready to be woken
 * from the phone. The same information lives in Settings > Phone Link;
 * this is the at-a-glance view.
 */
export function DevicesScreen(): JSX.Element {
  const goHome = useNavigationStore((s) => s.goHome)
  const [info, setInfo] = useState<RemotePairingInfo | null>(null)
  const [wol, setWol] = useState<WolStatus | null>(null)
  const [index, setIndex] = useState(0)
  const [note, setNote] = useState<string | null>(null)
  const [confirmUnlink, setConfirmUnlink] = useState<string | null>(null)

  useEffect(() => {
    const load = (): void => {
      window.api.remote.getPairingInfo().then(setInfo).catch(() => {})
    }
    load()
    window.api.remote.getWolStatus().then(setWol).catch(() => {})
    return window.api.remote.onDevicesChanged(load)
  }, [])

  const cards: Card[] = []
  cards.push({
    id: 'pc',
    icon: Monitor,
    title: 'This PC',
    detail: info
      ? info.listening
        ? `Phones connect on ${info.addresses[0] ?? 'this PC'}:${info.port}`
        : `Phone link isn't running: ${info.error ?? 'unknown reason'}`
      : 'Checking...',
    status: info?.listening ? { label: 'Ready', tone: 'on' } : { label: 'Off', tone: 'warn' },
    action: null
  })
  cards.push({
    id: 'wake',
    icon: Power,
    title: 'Wake from your phone',
    detail: wol
      ? wol.ready
        ? 'Windows is set up. The phone can turn this PC on.'
        : wol.supported
          ? 'Needs a one-time setup (Windows will ask for permission).'
          : wol.error ?? 'This network adapter can’t be woken remotely.'
      : 'Checking...',
    status: wol?.ready ? { label: 'Ready', tone: 'on' } : { label: 'Not set up', tone: 'warn' },
    action:
      wol && !wol.ready && wol.supported
        ? {
            label: 'Set it up',
            run: () => {
              setNote('Setting up wake... Windows will ask for permission.')
              window.api.remote
                .runWolSetup()
                .then((r) => {
                  setNote(r.ok ? 'Done. You may also need Wake-on-LAN turned on in the BIOS.' : r.error ?? 'Setup failed.')
                  return window.api.remote.getWolStatus().then(setWol)
                })
                .catch(() => setNote('Setup failed.'))
            }
          }
        : null
  })
  for (const d of info?.devices ?? []) {
    const confirming = confirmUnlink === d.id
    cards.push({
      id: `phone:${d.id}`,
      icon: Smartphone,
      title: d.name,
      detail: `Linked ${new Date(d.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`,
      status: { label: ago(d.lastSeenAt), tone: d.lastSeenAt && Date.now() - d.lastSeenAt < 120_000 ? 'on' : 'off' },
      action: {
        label: confirming ? 'Press again to unlink' : 'Unlink',
        run: () => {
          if (!confirming) return setConfirmUnlink(d.id)
          setConfirmUnlink(null)
          window.api.remote.revokeDevice(d.id).then(setInfo).catch(() => {})
        }
      }
    })
  }
  cards.push({
    id: 'link',
    icon: info?.code ? KeyRound : Plus,
    title: info?.code ? `Code: ${info.code}` : 'Link a phone',
    detail: info?.code
      ? 'Type this in the Nexus app on your phone (Pair a PC). On the same Wi-Fi it finds this PC by itself.'
      : 'Open the Nexus app on your phone and choose Pair a PC, or show a code here.',
    status: { label: info?.code ? 'Waiting' : 'Optional', tone: info?.code ? 'warn' : 'off' },
    action: {
      label: info?.code ? 'New code' : 'Show a code',
      run: () => void window.api.remote.newPairingCode().then(setInfo).catch(() => {})
    }
  })

  const i = Math.min(index, cards.length - 1)

  useNavListener((action) => {
    switch (action) {
      case 'left':
        setConfirmUnlink(null)
        return setIndex(Math.max(0, i - 1))
      case 'right':
        setConfirmUnlink(null)
        return setIndex(Math.min(cards.length - 1, i + 1))
      case 'up':
        return setIndex(Math.max(0, i - 3))
      case 'down':
        return setIndex(Math.min(cards.length - 1, i + 3))
      case 'confirm':
        cards[i]?.action?.run()
        return
      case 'back':
      case 'menu':
        if (confirmUnlink) return setConfirmUnlink(null)
        return goHome()
      default:
        return
    }
  }, 'devices')

  const tone = { on: 'bg-emerald-400', off: 'bg-white/30', warn: 'bg-amber-400' }

  return (
    <SectionShell active="devices">
      <div className="flex h-full flex-col gap-6">
        <p className="text-sm text-white/50">
          Everything linked to this PC. Phones on the same Wi-Fi control Nexus directly, with nothing in between.
        </p>
        <div className="grid grid-cols-3 gap-5">
          {cards.map((c, ci) => (
            <div
              key={c.id}
              onMouseEnter={() => setIndex(ci)}
              className={`nx-rise flex flex-col gap-4 rounded-3xl bg-white/[0.05] p-6 ring-1 transition-all duration-300 ${
                ci === i ? 'ring-0' : 'ring-white/10'
              }`}
              style={{
                animationDelay: `${ci * 50}ms`,
                boxShadow: ci === i ? '0 0 0 3px #fff, 0 24px 60px -16px rgb(var(--color-accent) / 0.5)' : undefined
              }}
            >
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
                  <c.icon className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-lg font-extrabold">{c.title}</div>
                </div>
                <span className="flex items-center gap-2 text-xs font-semibold text-white/70">
                  <span className={`h-2 w-2 rounded-full ${tone[c.status.tone]}`} />
                  {c.status.label}
                </span>
              </div>
              <p className="min-h-[44px] text-sm leading-relaxed text-white/70">{c.detail}</p>
              {c.action && (
                <button
                  onClick={() => {
                    setIndex(ci)
                    c.action?.run()
                  }}
                  className={`flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold transition-colors ${
                    c.action.label.startsWith('Press again') ? 'bg-red-500 text-white' : 'bg-white/10 hover:bg-white/15'
                  }`}
                >
                  {c.id.startsWith('phone:') && <Trash2 className="h-4 w-4" />}
                  {c.action.label}
                </button>
              )}
            </div>
          ))}
        </div>
        {note && <p className="text-sm text-white/70">{note}</p>}
      </div>
    </SectionShell>
  )
}
