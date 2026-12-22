import { Collapse } from 'animal-island-ui'
import { QRCodeSVG } from 'qrcode.react'
import { useTranslation } from 'react-i18next'

// Share the application origin only. Local loopback addresses point to the phone itself.
export function mobileAddress(url: URL): string | null {
  const host = url.hostname.replace(/\.$/, '')
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    /^(?:127\.|0\.0\.0\.0$|\[::1\]$)/.test(host) ||
    host === 'localhost' ||
    host.endsWith('.localhost')
  )
    return null
  return url.origin + '/'
}
export function MobileAccess() {
  const { t } = useTranslation()
  const address = mobileAddress(new URL(window.location.href))
  return (
    <Collapse
      className="mobile-access"
      question={t('Mobile access')}
      answer={
        address ? (
          <>
            <QRCodeSVG value={address} title={t('Scan to open Subly')} size={160} marginSize={4} />
            <strong>{address}</strong>
            <p>{t('Only the address is shared. Sign in on your phone to view the ledger.')}</p>
          </>
        ) : (
          <p>{t('Open Subly using your server address to generate a QR code.')}</p>
        )
      }
    />
  )
}
