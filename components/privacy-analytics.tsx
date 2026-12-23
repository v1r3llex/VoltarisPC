'use client'

import { Analytics, type BeforeSendEvent } from '@vercel/analytics/next'
import { publicAnalyticsUrl } from '@/lib/analytics-privacy'

function beforeSend(event: BeforeSendEvent) {
  const url = publicAnalyticsUrl(event.url, window.location.origin)
  return url ? { ...event, url } : null
}

export function PrivacyAnalytics() {
  return <Analytics beforeSend={beforeSend}/>
}
