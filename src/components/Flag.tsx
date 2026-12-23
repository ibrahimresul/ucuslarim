import { useState } from 'react'
import { flagUrl } from '../lib/flags'

/** Şehir adının yanındaki bayrak. Bilgi taşıyan ad zaten yazdığı için ekran okuyucuya söylenmez. */
export function Flag({ cc }: { cc: string }) {
  const url = flagUrl(cc)
  const [broken, setBroken] = useState<string>()
  return url && broken !== url ? <img className="flag" src={url} alt="" width={20} height={15} onError={() => setBroken(url)} /> : null
}
