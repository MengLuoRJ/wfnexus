import type {
  AppSettings,
  AssistantCapture,
  AssistantHudState,
  AssistantResult,
  CaptureMode,
  NotificationLiveContext,
  NotificationOpenPayload,
  NotificationScheduleEntry,
  UpdaterStatus,
  WindowStatus,
} from '@wfnexus/desktop-shared/types/desktop.type'
import type { AppErrorDto } from '@wfnexus/desktop-shared/errors/app.error'
import type {
  HotkeyStatus,
  NotificationDeviceInfo,
  AuthTokenState,
  AppInfo,
} from '@wfnexus/desktop-shared/types/desktop.type'
import { ipcDesktop, ipcRequest, ipcSubscription } from './internal/ipc-common'

export const ipcAppGetInfo = () => ipcRequest<AppInfo>(() => ipcDesktop().app.getInfo())
export const ipcAppOpenExternal = (url: string) =>
  ipcRequest<true>(() => ipcDesktop().app.openExternal(url))
export const ipcAppOpenDataDir = () => ipcRequest<true>(() => ipcDesktop().app.openDataDir())

export const ipcWindowGetStatus = () =>
  ipcRequest<WindowStatus>(() => ipcDesktop().window.getStatus())
export const ipcWindowMinimize = () =>
  ipcRequest<WindowStatus>(() => ipcDesktop().window.minimize())
export const ipcWindowToggleMaximize = () =>
  ipcRequest<WindowStatus>(() => ipcDesktop().window.toggleMaximize())
export const ipcWindowHide = () => ipcRequest<WindowStatus>(() => ipcDesktop().window.hide())
export const ipcWindowShow = () => ipcRequest<WindowStatus>(() => ipcDesktop().window.show())
export const ipcWindowReady = () => ipcRequest<WindowStatus>(() => ipcDesktop().window.ready())
export const ipcWindowSetTitleBarTheme = (dark: boolean) =>
  ipcRequest<true>(() => ipcDesktop().window.setTitleBarTheme(dark))
export const ipcWindowOnStatus = (listener: (status: WindowStatus) => void) =>
  ipcSubscription<WindowStatus>((cb) => ipcDesktop().window.onStatus(cb), listener)
export const ipcWindowOnNavigate = (listener: (path: string) => void) =>
  ipcSubscription<string>((cb) => ipcDesktop().window.onNavigate(cb), listener)

export const ipcSettingsGetSnapshot = () =>
  ipcRequest<AppSettings>(() => ipcDesktop().settings.getSnapshot())
export const ipcSettingsUpdate = (patch: Partial<AppSettings>) =>
  ipcRequest<AppSettings>(() => ipcDesktop().settings.update(patch))
export const ipcSettingsOnChanged = (listener: (settings: AppSettings) => void) =>
  ipcSubscription<AppSettings>((cb) => ipcDesktop().settings.onChanged(cb), listener)
export const ipcSettingsOnHotkeyStatus = (listener: (status: HotkeyStatus) => void) =>
  ipcSubscription<HotkeyStatus>((cb) => ipcDesktop().settings.onHotkeyStatus(cb), listener)

export const ipcAuthGetToken = () => ipcRequest<AuthTokenState>(() => ipcDesktop().auth.getToken())
export const ipcAuthSetToken = (token: string) =>
  ipcRequest<AuthTokenState>(() => ipcDesktop().auth.setToken(token))
export const ipcAuthClearToken = () =>
  ipcRequest<AuthTokenState>(() => ipcDesktop().auth.clearToken())

export const ipcNotificationsGetDeviceInfo = () =>
  ipcRequest<NotificationDeviceInfo>(() => ipcDesktop().notifications.getDeviceInfo())
export const ipcNotificationsConfigure = (context: NotificationLiveContext) =>
  ipcRequest<NotificationLiveContext>(() => ipcDesktop().notifications.configure(context))
export const ipcNotificationsShow = (title: string, body: string, link: string | null = null) =>
  ipcRequest<true>(() => ipcDesktop().notifications.show(title, body, link))
export const ipcNotificationsReplaceSchedule = (items: NotificationScheduleEntry[]) =>
  ipcRequest<number>(() => ipcDesktop().notifications.replaceSchedule(items))
export const ipcNotificationsSetBadge = (count: number) =>
  ipcRequest<true>(() => ipcDesktop().notifications.setBadge(count))
export const ipcNotificationsOnLive = (listener: (payload: unknown) => void) =>
  ipcSubscription<unknown>((cb) => ipcDesktop().notifications.onLive(cb), listener)
export const ipcNotificationsOnOpen = (listener: (payload: NotificationOpenPayload) => void) =>
  ipcSubscription<NotificationOpenPayload>((cb) => ipcDesktop().notifications.onOpen(cb), listener)
export const ipcNotificationsOnScheduleFired = (
  listener: (payload: NotificationOpenPayload) => void,
) =>
  ipcSubscription<NotificationOpenPayload>(
    (cb) => ipcDesktop().notifications.onScheduleFired(cb),
    listener,
  )

export const ipcAssistantGetHudState = () =>
  ipcRequest<AssistantHudState>(() => ipcDesktop().assistant.getHudState())
export const ipcAssistantTrigger = (mode?: CaptureMode) =>
  ipcRequest<true>(() => ipcDesktop().assistant.trigger(mode))
export const ipcAssistantPresent = (result: AssistantResult) =>
  ipcRequest<true>(() => ipcDesktop().assistant.present(result))
export const ipcAssistantClear = () => ipcRequest<true>(() => ipcDesktop().assistant.clear())
export const ipcAssistantCloseHud = () => ipcRequest<true>(() => ipcDesktop().assistant.closeHud())
export const ipcAssistantOpenDetail = (requestId: string) =>
  ipcRequest<true>(() => ipcDesktop().assistant.openDetail(requestId))
export const ipcAssistantOnCapture = (listener: (capture: AssistantCapture) => void) =>
  ipcSubscription<AssistantCapture>((cb) => ipcDesktop().assistant.onCapture(cb), listener)
export const ipcAssistantOnResult = (listener: (result: AssistantResult) => void) =>
  ipcSubscription<AssistantResult>((cb) => ipcDesktop().assistant.onResult(cb), listener)
export const ipcAssistantOnBusy = (listener: (busy: boolean) => void) =>
  ipcSubscription<boolean>((cb) => ipcDesktop().assistant.onBusy(cb), listener)
export const ipcAssistantOnError = (listener: (error: AppErrorDto) => void) =>
  ipcSubscription<AppErrorDto>((cb) => ipcDesktop().assistant.onError(cb), listener)
export const ipcAssistantOnOpenDetail = (listener: (requestId: string) => void) =>
  ipcSubscription<string>((cb) => ipcDesktop().assistant.onOpenDetail(cb), listener)

export const ipcUpdaterGetStatus = () =>
  ipcRequest<UpdaterStatus>(() => ipcDesktop().updater.getStatus())
export const ipcUpdaterCheck = () => ipcRequest<UpdaterStatus>(() => ipcDesktop().updater.check())
export const ipcUpdaterDownload = () =>
  ipcRequest<UpdaterStatus>(() => ipcDesktop().updater.download())
export const ipcUpdaterInstall = () => ipcRequest<true>(() => ipcDesktop().updater.install())
export const ipcUpdaterOnStatus = (listener: (status: UpdaterStatus) => void) =>
  ipcSubscription<UpdaterStatus>((cb) => ipcDesktop().updater.onStatus(cb), listener)
