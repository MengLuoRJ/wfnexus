export const DEV_SERVER_URL =
  typeof __WFNEXUS_DEV_SERVER_URL__ === 'string' ? __WFNEXUS_DEV_SERVER_URL__ : ''

export const IS_DEV = import.meta.env.DEV || Boolean(DEV_SERVER_URL)
