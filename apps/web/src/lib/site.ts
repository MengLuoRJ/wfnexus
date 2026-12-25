export const SITE_LINKS = {
  status: 'https://status.aiurcovenant.net',
  discord: 'https://discord.gg/C5Xd7waJ3Z',
  qqGroup: '1127289916',
  qq: 'https://qm.qq.com/cgi-bin/qm/qr?k=ompMGdocRdUcn8_kZoj5U047_mVcPuer&jump_from=webapi&authKey=KTYqzWHV87iNOZHbN+2kmuNR2rU2XiGZhQy1hdTxasr06y7Y3CMxQAJLadDVTRZQ',
  email: 'support@wfnexus.net',
} as const

const ICP_LINK = 'https://beian.miit.gov.cn/'
const PSB_LINK = 'https://beian.mps.gov.cn/'
const DEFAULT_ICP_NUMBER = '蜀ICP备17022112号-6'

export interface FilingRecord {
  number: string
  href: string
}

export interface FilingRecords {
  icp?: FilingRecord
  psb?: FilingRecord
}

export function resolveFilingRecords(env: {
  VITE_ICP_NUMBER?: string
  VITE_PSB_NUMBER?: string
}): FilingRecords {
  const icp = env.VITE_ICP_NUMBER?.trim() || DEFAULT_ICP_NUMBER
  const psb = env.VITE_PSB_NUMBER?.trim()
  const psbCode = psb?.match(/\d+/)?.[0]

  return {
    ...(icp ? { icp: { number: icp, href: ICP_LINK } } : {}),
    ...(psb
      ? {
          psb: {
            number: psb,
            href: psbCode ? `${PSB_LINK}#/query/webSearch?code=${psbCode}` : PSB_LINK,
          },
        }
      : {}),
  }
}
