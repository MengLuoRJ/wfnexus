export const SITE_LINKS = {
  status: 'https://status.aiurcovenant.net',
  discord: 'https://discord.gg/U6EbQKdkH2',
  qqGroup: '857601125',
  qq: 'https://qm.qq.com/cgi-bin/qm/qr?k=IgP5DkVYkL-VlgMPESNmRaPiYFCQLrNI&jump_from=webapi&authKey=IH1aC/1uFvcRC43U2h3R4Ms2YhbMg082p4RTMSV4GHZSRmfIyLjJodIwwf8wAdL4',
  email: 'support@wfnexus.net',
} as const

const ICP_LINK = 'https://beian.miit.gov.cn/'
const PSB_LINK = 'https://beian.mps.gov.cn/'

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
  const icp = env.VITE_ICP_NUMBER?.trim()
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
