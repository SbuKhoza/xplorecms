import { useEffect, useState } from 'react'
import { X, ExternalLink } from 'lucide-react'
import { POPUP_LIMITS } from '../../lib/popupScreens'
import { validateExternalUrl } from '../../lib/externalUrl'

/**
 * A live approximation of the mobile popup (components/PopupModal.js in the app): same content rules, not pixel-identical.
 *  - the image is never stretched (contain) and is only linked when a valid address exists
 *  - the button appears only with a valid link
 *  - the countdown bar and number replay the configured duration
 */
export default function PopupPreview({ draft }) {
  const title = (draft.title || '').trim(), description = (draft.description || '').trim(), image = (draft.imageUrl || '').trim()
  const link = validateExternalUrl(draft.externalUrl)
  const hasLink = link.ok && !!link.value
  const secs = Number(draft.durationSeconds)
  const timed = draft.autoDismiss === true && Number.isInteger(secs) && secs >= POPUP_LIMITS.durationMin && secs <= POPUP_LIMITS.durationMax
  const [run, setRun] = useState(0)
  const [left, setLeft] = useState(timed ? secs : null)
  useEffect(() => {
    setLeft(timed ? secs : null)
    if (!timed) return undefined
    const end = Date.now() + secs * 1000
    const id = setInterval(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 250)
    return () => clearInterval(id)
  }, [timed, secs, run])

  const empty = !title && !description && !image
  return (
    <div className="mx-auto w-full max-w-[300px]" aria-label="Popup preview">
      <div className="relative overflow-hidden rounded-[28px] border-4 border-ink bg-ink/80 p-3" style={{ minHeight: 420 }}>
        <div className="grid min-h-[396px] place-items-center rounded-2xl bg-ink/60 p-3">
          {empty ? (
            <p className="px-4 text-center text-sm text-white/70">Add a heading, some text or an image to see the popup.</p>
          ) : (
            <div className="relative w-full overflow-hidden rounded-3xl bg-[#FFFDF9] shadow-2xl">
              {image && (
                hasLink
                  ? <a href={link.value} target="_blank" rel="noreferrer noopener" aria-label="Image (opens the link)"><img src={image} alt="" className="max-h-44 w-full bg-[#F1ECE6] object-contain" /></a>
                  : <img src={image} alt="" className="max-h-44 w-full bg-[#F1ECE6] object-contain" />
              )}
              <div className={image ? 'px-5 pt-4' : 'px-5 pt-6'}>
                {title && <h3 className="pr-8 text-lg font-black leading-snug text-ink">{title}</h3>}
                {description && <p className="mt-2 max-h-36 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-muted">{description}</p>}
              </div>
              <div className="px-5 pb-5 pt-3">
                {hasLink && (
                  <a href={link.value} target="_blank" rel="noreferrer noopener" className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand text-sm font-extrabold text-white">
                    {(draft.buttonText || '').trim() || POPUP_LIMITS.defaultButtonText} <ExternalLink className="size-4" />
                  </a>
                )}
                {timed && draft.showCountdown === true && (
                  <div className="mt-3" data-testid="preview-countdown">
                    <div className="h-1 overflow-hidden rounded bg-[#EADFD3]"><div key={run} className="h-full bg-brand" style={{ width: '100%', animation: `popup-countdown ${secs}s linear forwards` }} /></div>
                    <p className="mt-1.5 text-center text-[11px] text-muted">Closes in {Math.max(1, left ?? secs)}s</p>
                  </div>
                )}
              </div>
              <span className="absolute right-2.5 top-2.5 grid size-9 place-items-center rounded-full bg-ink/70 text-white"><X className="size-4" /></span>
            </div>
          )}
        </div>
      </div>
      <style>{'@keyframes popup-countdown{from{width:100%}to{width:0}}'}</style>
      <div className="mt-2 flex items-center justify-between text-xs text-muted">
        <span>{timed ? `Closes after ${secs}s, or when closed` : 'Stays until closed'}</span>
        {timed && <button type="button" onClick={() => setRun((n) => n + 1)} className="font-semibold text-brand underline">Replay</button>}
      </div>
    </div>
  )
}
