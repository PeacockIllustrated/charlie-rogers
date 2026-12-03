'use client'

import { useEffect, useState } from 'react'
import { readStoredAttribution } from '@/components/AttributionCapture'
import { BUY_REASON_LIMIT, HEARD_ABOUT } from '@/lib/shop/attribution'

// The two optional questions on the checkout and the enquiry form, plus the
// hidden record of how this browser arrived. Both are optional so they never
// stand between someone and an order.
export function SourceQuestions({
  idPrefix,
  values,
  reasonLabel,
}: {
  idPrefix: string
  values?: Record<string, string>
  reasonLabel: string
}) {
  const [attribution, setAttribution] = useState('')
  useEffect(() => {
    setAttribution(JSON.stringify(readStoredAttribution()))
  }, [])

  return (
    <fieldset className="space-y-5">
      <legend className="font-sans text-xs uppercase tracking-eyebrow text-bensham">Two quick questions</legend>
      <input type="hidden" name="attribution" value={attribution} />
      <div>
        <label htmlFor={`${idPrefix}-heard`} className="input-label">
          How did you hear about Charlie Rogers?
          <span className="ml-2 normal-case tracking-normal text-ink-mute">optional</span>
        </label>
        <select id={`${idPrefix}-heard`} name="heardAbout" defaultValue={values?.heardAbout ?? ''} className="input">
          <option value="">Choose one</option>
          {HEARD_ABOUT.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-reason`} className="input-label">
          {reasonLabel}
          <span className="ml-2 normal-case tracking-normal text-ink-mute">optional</span>
        </label>
        <textarea
          id={`${idPrefix}-reason`}
          name="buyReason"
          rows={2}
          maxLength={BUY_REASON_LIMIT}
          defaultValue={values?.buyReason ?? ''}
          className="input"
        />
        <p className="mt-1 font-sans text-xs text-ink-mute">It helps the family and the gallery know what people love about his work.</p>
      </div>
    </fieldset>
  )
}
