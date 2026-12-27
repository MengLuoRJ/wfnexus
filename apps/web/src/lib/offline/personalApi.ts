/* eslint-disable @typescript-eslint/no-explicit-any */
import { idbGet, idbSet } from './db'
import { cacheState } from './cache'
import { getCachedPack } from './cache'
import { OfflineUnavailableError } from './localApi'
import { getOfflineIdentity, offlineSessionState, onOfflineRevalidated } from './session'

interface PersonalMirror {
  todos: any[]
  deletedTodos: Record<string, string>
  crafting: any[]
  deletedCrafting: Record<string, string>
  materials: any[]
  deletedMaterials: Record<string, string>
  inventory: any[]
  inventoryDelta: Record<string, number>
  inventoryAbsolute: Record<string, { quantity: number; at: string }>
  codex: any[]
  deletedCodex: Record<string, string>
  collection: any[]
  collectionDeletes: Record<string, string>
  dirty: Record<string, boolean>
}

interface LocalRequest {
  method: string
  path: string
  params: Record<string, any>
  body?: any
}

function emptyMirror(): PersonalMirror {
  return {
    todos: [],
    deletedTodos: {},
    crafting: [],
    deletedCrafting: {},
    materials: [],
    deletedMaterials: {},
    inventory: [],
    inventoryDelta: {},
    inventoryAbsolute: {},
    codex: [],
    deletedCodex: {},
    collection: [],
    collectionDeletes: {},
    dirty: {},
  }
}

function userId(): string | null {
  return offlineSessionState.snapshot?.id ?? getOfflineIdentity()?.id ?? null
}

function mirrorKey(uid: string, realm: string): string {
  return `${uid}:${realm}`
}

async function loadMirror(uid: string, realm: string): Promise<PersonalMirror> {
  const stored = await idbGet<PersonalMirror>('personal', mirrorKey(uid, realm))
  if (!stored) return emptyMirror()
  return { ...emptyMirror(), ...stored }
}

function saveMirror(uid: string, realm: string, mirror: PersonalMirror): Promise<void> {
  return idbSet('personal', mirrorKey(uid, realm), mirror)
}

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `00000000-0000-4000-8000-${String(Date.now()).padStart(12, '0').slice(-12)}`
}

function realmOf(body: any, params: any): string {
  return String(body?.realm ?? params?.realm ?? 'global')
}

async function catalogResource(resourceId: string, lang: string): Promise<any | null> {
  const pack = await getCachedPack<any>('catalog', 'global', lang)
  return pack?.resourceDetails?.[resourceId] ?? null
}

function materialOptionFromResource(resource: any, realm: string) {
  return {
    id: resource.id,
    uniqueName: resource.uniqueName,
    name: resource.name ?? resource.nameZh ?? resource.nameEn ?? resource.id,
    nameEn: resource.nameEn ?? resource.name ?? resource.id,
    nameZh: resource.nameZh ?? resource.name ?? resource.id,
    type: resource.type ?? 'Resource',
    typeName: resource.typeName ?? resource.type ?? 'Resource',
    typeNameEn: resource.typeName ?? resource.type ?? 'Resource',
    typeNameZh: resource.typeName ?? resource.type ?? 'Resource',
    imageUrl: resource.imageUrl ?? null,
    dropCount: resource.drops?.length ?? resource.dropCount ?? 0,
    source: 'resource' as const,
    craftingTargetId: null,
  }
}

function craftingGoalMaterials(pack: any, targetId: string): any[] {
  return pack?.targetDetails?.[targetId]?.plan?.materials ?? []
}

function buildTodoItem(body: any, realm: string, now: string): any {
  const category = body.category ?? 'limited'
  const quantity = Math.max(1, Math.min(999, Number(body.quantity ?? 1) || 1))
  const progress = Math.max(0, Math.min(quantity, Number(body.progress ?? (body.completed ? quantity : 0)) || 0))
  return {
    id: newId(),
    realm,
    kind: 'custom',
    category,
    recurring: category === 'limited' ? false : Boolean(body.recurring),
    sourceKey: null,
    cycleKey: category === 'limited' ? null : (body.cycleKey ?? null),
    title: String(body.title ?? '').trim() || 'Todo',
    note: body.note ?? null,
    dueAt: null,
    completed: progress >= quantity,
    quantity,
    progress,
    createdAt: now,
    updatedAt: now,
  }
}

export async function handlePersonalLocalRequest(request: LocalRequest): Promise<unknown | undefined> {
  const { method, path, params } = request
  const body = request.body as any
  if (!cacheState.enabled) return undefined
  const uid = userId()
  if (!uid) return undefined
  if (!(path === '/api/v1/me' || path.startsWith('/api/v1/todos') || path.startsWith('/api/v1/crafting/goals') || path.startsWith('/api/v1/planning/') || path.startsWith('/api/v1/codex/progress') || path.startsWith('/api/v1/library/collection'))) {
    return undefined
  }
  const realm = realmOf(body, params)
  const lang = String(params.lang ?? cacheState.currentLang ?? 'zh-CN')
  const mirror = await loadMirror(uid, realm)
  const now = new Date().toISOString()
  const serverTime = now

  // Todos
  if (path === '/api/v1/todos') {
    if (method === 'GET') return { realm, items: mirror.todos, serverTime }
    if (method === 'POST') {
      const todo = buildTodoItem(body, realm, now)
      mirror.todos.push(todo)
      mirror.dirty.todos = true
      await saveMirror(uid, realm, mirror)
      return { todo }
    }
  }
  if (path === '/api/v1/todos/system' && method === 'PUT') {
    const sourceKey = String(body?.sourceKey ?? body?.source_key ?? '')
    const cycleKeyBody = String(body?.cycleKey ?? '')
    const existing = mirror.todos.find((item) => item.kind === 'system' && item.sourceKey === sourceKey)
    if (existing) {
      existing.cycleKey = cycleKeyBody
      existing.completed = Boolean(body.completed)
      existing.title = body.title ?? existing.title
      existing.dueAt = body.dueAt ?? existing.dueAt
      existing.category = body.category ?? existing.category
      existing.recurring = body.recurring ?? existing.recurring
      existing.updatedAt = now
      mirror.dirty.todos = true
      await saveMirror(uid, realm, mirror)
      return { todo: existing }
    }
    const todo = {
      id: newId(),
      realm,
      kind: 'system',
      category: body?.category ?? 'weekly',
      recurring: body?.recurring ?? true,
      sourceKey,
      cycleKey: cycleKeyBody,
      title: body?.title ?? sourceKey,
      note: null,
      dueAt: body?.dueAt ?? null,
      completed: Boolean(body?.completed),
      quantity: 1,
      progress: body?.completed ? 1 : 0,
      createdAt: now,
      updatedAt: now,
    }
    mirror.todos.push(todo)
    mirror.dirty.todos = true
    await saveMirror(uid, realm, mirror)
    return { todo }
  }
  const todoMatch = /^\/api\/v1\/todos\/([^/]+)$/.exec(path)
  if (todoMatch && todoMatch[1] !== 'system') {
    const id = decodeURIComponent(todoMatch[1]!)
    const index = mirror.todos.findIndex((item) => item.id === id)
    if (method === 'DELETE') {
      if (index >= 0) mirror.todos.splice(index, 1)
      mirror.deletedTodos[id] = now
      mirror.dirty.todos = true
      await saveMirror(uid, realm, mirror)
      return { ok: true }
    }
    if (method === 'PATCH' && index >= 0) {
      const todo = mirror.todos[index]
      const patch = body ?? {}
      if (patch.title !== undefined) todo.title = patch.title
      if (patch.note !== undefined) todo.note = patch.note
      if (patch.quantity !== undefined) todo.quantity = patch.quantity
      if (patch.progress !== undefined) todo.progress = Math.max(0, Math.min(todo.quantity, patch.progress))
      if (patch.completed !== undefined) {
        todo.progress = patch.completed ? todo.quantity : 0
        todo.completed = Boolean(patch.completed)
      } else {
        todo.completed = todo.progress >= todo.quantity
      }
      if (patch.cycleKey !== undefined) todo.cycleKey = patch.cycleKey
      todo.updatedAt = now
      mirror.dirty.todos = true
      await saveMirror(uid, realm, mirror)
      return { todo }
    }
  }

  // Crafting goals
  if (path === '/api/v1/crafting/goals' && method === 'GET') {
    const pack = await getCachedPack<any>('crafting', 'global', lang)
    if (mirror.crafting.length === 0 && pack) {
      mirror.crafting = []
    }
    return { realm, goals: mirror.crafting, plan: { credits: 0, buildTime: 0, parallelBuildTime: 0, materials: [], warnings: [] }, serverTime }
  }
  if (path === '/api/v1/crafting/goals' && method === 'POST') {
    const pack = await getCachedPack<any>('crafting', 'global', lang)
    const target = pack?.targets?.find((entry: any) => entry.id === body?.targetId)
    if (!target) throw new OfflineUnavailableError('Crafting target not found', 'TARGET_NOT_FOUND')
    const existing = mirror.crafting.find((goal) => goal.targetId === target.id)
    if (existing) return { goal: existing }
    const goal = {
      id: newId(),
      realm,
      targetId: target.id,
      uniqueName: target.uniqueName,
      quantity: Math.max(1, Math.min(999, Number(body?.quantity ?? 1) || 1)),
      status: 'planned',
      startedAt: null,
      finishAt: null,
      createdAt: now,
      updatedAt: now,
      target,
      materials: craftingGoalMaterials(pack, target.id),
    }
    mirror.crafting.push(goal)
    mirror.dirty.crafting = true
    await saveMirror(uid, realm, mirror)
    return { goal }
  }
  const craftingMatch = /^\/api\/v1\/crafting\/goals\/([^/]+)$/.exec(path)
  if (craftingMatch) {
    const id = decodeURIComponent(craftingMatch[1]!)
    const index = mirror.crafting.findIndex((goal) => goal.id === id)
    if (method === 'DELETE') {
      if (index >= 0) mirror.crafting.splice(index, 1)
      mirror.deletedCrafting[id] = now
      mirror.dirty.crafting = true
      await saveMirror(uid, realm, mirror)
      return { ok: true }
    }
    if (method === 'PATCH' && index >= 0) {
      const goal = mirror.crafting[index]
      const patch = body ?? {}
      if (patch.quantity !== undefined) goal.quantity = patch.quantity
      if (patch.status !== undefined) {
        if (patch.status === 'crafting' && goal.status !== 'crafting') {
          goal.startedAt = now
          const buildTime = Number(goal.target?.buildTime ?? 0) * 1000
          goal.finishAt = patch.finishAt ?? new Date(Date.now() + buildTime).toISOString()
        } else if (patch.status === 'crafting' && patch.finishAt !== undefined) {
          goal.finishAt = patch.finishAt
        } else if (patch.status !== 'crafting') {
          goal.startedAt = null
          goal.finishAt = null
        }
        goal.status = patch.status
      }
      goal.updatedAt = now
      mirror.dirty.crafting = true
      await saveMirror(uid, realm, mirror)
      return { goal }
    }
  }
  if (path === '/api/v1/crafting/goals/merge' && method === 'POST') {
    return { realm, goals: mirror.crafting, plan: { credits: 0, buildTime: 0, parallelBuildTime: 0, materials: [], warnings: [] }, serverTime, merged: { goals: 0, skipped: 0 } }
  }

  // Planning materials & inventory
  if (path === '/api/v1/planning/material-options' && method === 'GET') {
    const pack = await getCachedPack<any>('catalog', 'global', lang)
    const q = String(params.q ?? '').trim().toLowerCase()
    const type = params.type ? String(params.type) : null
    const resources: any[] = pack?.resources ?? []
    const items = resources
      .filter((resource) => {
        if (type && resource.type !== type) return false
        if (!q) return true
        return (
          String(resource.name ?? resource.nameZh ?? '').toLowerCase().includes(q) ||
          String(resource.nameEn ?? '').toLowerCase().includes(q) ||
          String(resource.uniqueName ?? '').toLowerCase().includes(q)
        )
      })
      .map((resource) => materialOptionFromResource(resource, realm))
    const page = Math.max(1, Number(params.page) || 1)
    const totalPages = Math.max(1, Math.ceil(items.length / 48))
    return {
      realm,
      filters: { q: q || null, type },
      types: [],
      total: items.length,
      page: Math.min(page, totalPages),
      totalPages,
      pageSize: 48,
      items: items.slice((Math.min(page, totalPages) - 1) * 48, Math.min(page, totalPages) * 48),
      serverTime,
    }
  }
  if (path === '/api/v1/planning/materials' && method === 'GET') {
    return { realm, materials: mirror.materials, serverTime }
  }
  if (path === '/api/v1/planning/materials' && method === 'POST') {
    const resource = await catalogResource(String(body?.resourceId ?? ''), lang)
    const option = resource
      ? materialOptionFromResource(resource, realm)
      : {
          id: String(body?.resourceId ?? newId()),
          uniqueName: String(body?.resourceId ?? ''),
          name: String(body?.resourceId ?? 'Material'),
          nameEn: String(body?.resourceId ?? 'Material'),
          nameZh: String(body?.resourceId ?? 'Material'),
          type: 'Resource',
          typeName: 'Resource',
          typeNameEn: 'Resource',
          typeNameZh: 'Resource',
          imageUrl: null,
          dropCount: 0,
          source: 'resource' as const,
          craftingTargetId: null,
        }
    const quantity = Math.max(1, Math.min(2_147_483_647, Number(body?.quantity ?? 1) || 1))
    const existing = mirror.materials.find((item) => item.resourceId === option.id)
    if (existing) return { material: existing }
    const material = {
      id: newId(),
      realm,
      resourceId: option.id,
      uniqueName: option.uniqueName,
      quantity,
      progress: 0,
      completed: false,
      createdAt: now,
      updatedAt: now,
      resource: option,
    }
    mirror.materials.push(material)
    mirror.dirty.materials = true
    await saveMirror(uid, realm, mirror)
    return { material }
  }
  const materialMatch = /^\/api\/v1\/planning\/materials\/([^/]+)$/.exec(path)
  if (materialMatch && materialMatch[1] !== 'merge') {
    const id = decodeURIComponent(materialMatch[1]!)
    const index = mirror.materials.findIndex((item) => item.id === id)
    if (method === 'DELETE') {
      if (index >= 0) mirror.materials.splice(index, 1)
      mirror.deletedMaterials[id] = now
      mirror.dirty.materials = true
      await saveMirror(uid, realm, mirror)
      return { ok: true }
    }
    if (method === 'PATCH' && index >= 0) {
      const material = mirror.materials[index]
      const patch = body ?? {}
      if (patch.quantity !== undefined) material.quantity = patch.quantity
      if (patch.progress !== undefined) material.progress = Math.max(0, Math.min(material.quantity, patch.progress))
      if (patch.completed !== undefined) {
        material.progress = patch.completed ? material.quantity : 0
        material.completed = Boolean(patch.completed)
      } else {
        material.completed = material.progress >= material.quantity
      }
      material.updatedAt = now
      mirror.dirty.materials = true
      await saveMirror(uid, realm, mirror)
      return { material }
    }
  }
  if (path === '/api/v1/planning/inventory' && method === 'GET') {
    return { realm, items: mirror.inventory, serverTime }
  }
  if (path === '/api/v1/planning/inventory' && method === 'PATCH') {
    for (const item of Array.isArray(body?.items) ? body.items : []) {
      const uniqueName = String(item.uniqueName ?? '')
      if (!uniqueName) continue
      const quantity = Math.max(0, Math.floor(Number(item.quantity) || 0))
      const existing = mirror.inventory.find((entry) => entry.uniqueName === uniqueName)
      if (existing) {
        existing.quantity = quantity
        existing.updatedAt = now
      } else {
        mirror.inventory.push({ uniqueName, quantity, updatedAt: now })
      }
      mirror.inventoryAbsolute[uniqueName] = { quantity, at: now }
      delete mirror.inventoryDelta[uniqueName]
    }
    mirror.dirty.inventory = true
    await saveMirror(uid, realm, mirror)
    return { realm, items: mirror.inventory, serverTime }
  }
  if (path === '/api/v1/planning/inventory/consume' && method === 'POST') {
    for (const item of Array.isArray(body?.items) ? body.items : []) {
      const uniqueName = String(item.uniqueName ?? '')
      const count = Math.max(0, Math.floor(Number(item.count) || 0))
      if (!uniqueName || count <= 0) continue
      const existing = mirror.inventory.find((entry) => entry.uniqueName === uniqueName)
      const current = existing?.quantity ?? 0
      const next = Math.max(0, current - count)
      if (existing) {
        existing.quantity = next
        existing.updatedAt = now
      } else {
        mirror.inventory.push({ uniqueName, quantity: next, updatedAt: now })
      }
      mirror.inventoryDelta[uniqueName] = (mirror.inventoryDelta[uniqueName] ?? 0) - count
    }
    mirror.dirty.inventory = true
    await saveMirror(uid, realm, mirror)
    return { realm, items: mirror.inventory, serverTime }
  }

  // Codex progress
  if (path === '/api/v1/codex/progress') {
    if (method === 'GET') return { realm, items: mirror.codex, serverTime }
    if (method === 'PUT') {
      const entryId = String(body?.entryId ?? '')
      if (!entryId) throw new OfflineUnavailableError('entryId required', 'INVALID_ENTRY')
      const existing = mirror.codex.find((item) => item.entryId === entryId)
      const progress = {
        entryId,
        realm,
        scannedCount: Math.max(0, Number(body?.scannedCount ?? existing?.scannedCount ?? 0) || 0),
        unlocked: body?.unlocked !== undefined ? Boolean(body.unlocked) : Boolean(existing?.unlocked),
        updatedAt: now,
      }
      if (existing) Object.assign(existing, progress)
      else mirror.codex.push(progress)
      delete mirror.deletedCodex[entryId]
      mirror.dirty.codex = true
      await saveMirror(uid, realm, mirror)
      return { progress }
    }
  }
  const codexMatch = /^\/api\/v1\/codex\/progress\/([^/]+)$/.exec(path)
  if (codexMatch && method === 'DELETE') {
    const entryId = decodeURIComponent(codexMatch[1]!)
    mirror.codex = mirror.codex.filter((item) => item.entryId !== entryId)
    mirror.deletedCodex[entryId] = now
    mirror.dirty.codex = true
    await saveMirror(uid, realm, mirror)
    return { ok: true }
  }

  // Library collection
  if (path === '/api/v1/library/collection') {
    if (method === 'GET') return { realm, items: mirror.collection, serverTime }
    if (method === 'PUT') {
      const kind = String(body?.kind ?? '')
      const itemId = String(body?.itemId ?? '')
      const owned = Boolean(body?.owned)
      const key = `${kind}|${itemId}`
      if (owned) {
        const existing = mirror.collection.find((item) => item.kind === kind && item.itemId === itemId)
        if (existing) existing.updatedAt = now
        else mirror.collection.push({ kind, itemId, updatedAt: now })
        delete mirror.collectionDeletes[key]
        mirror.dirty.collection = true
        await saveMirror(uid, realm, mirror)
        return { record: { realm, kind, itemId, owned: true, updatedAt: now } }
      }
      mirror.collection = mirror.collection.filter((item) => !(item.kind === kind && item.itemId === itemId))
      mirror.collectionDeletes[key] = now
      mirror.dirty.collection = true
      await saveMirror(uid, realm, mirror)
      return { record: { realm, kind, itemId, owned: false, updatedAt: now } }
    }
  }

  return undefined
}

export async function recordOnlinePersonalResponse(
  path: string,
  method: string,
  params: Record<string, any>,
  body: any,
  data: any,
): Promise<void> {
  if (!cacheState.enabled) return
  const uid = userId()
  if (!uid) return
  const isPersonal =
    path.startsWith('/api/v1/todos') ||
    path.startsWith('/api/v1/crafting/goals') ||
    path.startsWith('/api/v1/planning/') ||
    path.startsWith('/api/v1/codex/progress') ||
    path.startsWith('/api/v1/library/collection')
  if (!isPersonal) return
  const realm = realmOf(body, params)
  const mirror = await loadMirror(uid, realm)
  const upper = method.toUpperCase()
  if (upper === 'GET') {
    if (path === '/api/v1/todos') mirror.todos = data?.items ?? []
    else if (path === '/api/v1/crafting/goals') mirror.crafting = data?.goals ?? []
    else if (path === '/api/v1/planning/materials') mirror.materials = data?.materials ?? []
    else if (path === '/api/v1/planning/inventory') mirror.inventory = data?.items ?? []
    else if (path === '/api/v1/codex/progress') mirror.codex = data?.items ?? []
    else if (path === '/api/v1/library/collection') mirror.collection = data?.items ?? []
  } else {
    const upsert = (list: any[], entity: any, match: (item: any) => boolean) => {
      if (!entity) return list
      const index = list.findIndex(match)
      if (index >= 0) list[index] = entity
      else list.push(entity)
      return list
    }
    if (path === '/api/v1/todos' || path.startsWith('/api/v1/todos/')) {
      if (upper === 'DELETE') {
        const id = decodeURIComponent(path.split('/').pop() ?? '')
        mirror.todos = mirror.todos.filter((item) => item.id !== id)
      } else if (data?.todo) {
        const todo = data.todo
        mirror.todos = upsert(mirror.todos, todo, (item) =>
          item.id === todo.id || (item.kind === 'system' && todo.kind === 'system' && item.sourceKey === todo.sourceKey),
        )
      }
    } else if (path.startsWith('/api/v1/crafting/goals')) {
      if (upper === 'DELETE') {
        const id = decodeURIComponent(path.split('/').pop() ?? '')
        mirror.crafting = mirror.crafting.filter((item) => item.id !== id)
      } else if (data?.goal) {
        mirror.crafting = upsert(mirror.crafting, data.goal, (item) => item.id === data.goal.id || item.targetId === data.goal.targetId)
      }
    } else if (path.startsWith('/api/v1/planning/materials')) {
      if (upper === 'DELETE') {
        const id = decodeURIComponent(path.split('/').pop() ?? '')
        mirror.materials = mirror.materials.filter((item) => item.id !== id)
      } else if (data?.material) {
        mirror.materials = upsert(mirror.materials, data.material, (item) => item.id === data.material.id || item.resourceId === data.material.resourceId)
      }
    } else if (path.startsWith('/api/v1/planning/inventory')) {
      if (Array.isArray(data?.items)) mirror.inventory = data.items
    } else if (path.startsWith('/api/v1/codex/progress')) {
      if (upper === 'DELETE') {
        const id = decodeURIComponent(path.split('/').pop() ?? '')
        mirror.codex = mirror.codex.filter((item) => item.entryId !== id)
      } else if (data?.progress) {
        mirror.codex = upsert(mirror.codex, data.progress, (item) => item.entryId === data.progress.entryId)
      }
    } else if (path === '/api/v1/library/collection' && data?.record) {
      const record = data.record
      mirror.collection = mirror.collection.filter((item) => !(item.kind === record.kind && item.itemId === record.itemId))
      if (record.owned) mirror.collection.push({ kind: record.kind, itemId: record.itemId, updatedAt: record.updatedAt ?? new Date().toISOString() })
    }
  }
  await saveMirror(uid, realm, mirror)
}

async function apiFetch<T = any>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const base = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ?? ''
  const response = await fetch(`${base}${path}`, {
    credentials: 'include',
    ...init,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-WFN-Client': 'web',
      ...(init.headers ?? {}),
    },
  })
  if (response.status === 401 || response.status === 403) throw new Error('SESSION_INVALID')
  if (!response.ok) {
    const text = await response.text().catch(() => '')
    throw new Error(`Sync request failed (${response.status}) ${text.slice(0, 120)}`)
  }
  return (await response.json()) as T
}

function newer(a: string | null | undefined, b: string | null | undefined): boolean {
  return Date.parse(a ?? '') > Date.parse(b ?? '')
}

export async function syncPersonalData(userIdValue?: string): Promise<void> {
  const uid = userIdValue ?? userId()
  if (!uid) return
  const realm = cacheState.currentRealm
  const mirror = await loadMirror(uid, realm)
  const anyDirty = Object.values(mirror.dirty).some(Boolean)
  if (anyDirty) {
    // Todos
    if (mirror.dirty.todos) {
      const server = await apiFetch<{ items: any[] }>(`/api/v1/todos?realm=${realm}`)
      const serverById = new Map(server.items.map((item) => [item.id, item]))
      for (const [id, deletedAt] of Object.entries(mirror.deletedTodos)) {
        const remote = serverById.get(id)
        if (remote && !newer(remote.updatedAt, deletedAt)) {
          await apiFetch(`/api/v1/todos/${encodeURIComponent(id)}`, { method: 'DELETE' })
        }
      }
      for (const local of mirror.todos) {
        const remote = serverById.get(local.id)
        if (!remote) {
          if (local.kind === 'custom') {
            await apiFetch('/api/v1/todos/merge', {
              method: 'POST',
              body: JSON.stringify({
                realm,
                custom: [
                  {
                    id: local.id,
                    category: local.category,
                    recurring: local.recurring,
                    cycleKey: local.cycleKey,
                    title: local.title,
                    note: local.note,
                    quantity: local.quantity,
                    progress: local.progress,
                    completed: local.completed,
                  },
                ],
                system: [],
              }),
            })
          } else {
            await apiFetch('/api/v1/todos/system', {
              method: 'PUT',
              body: JSON.stringify({
                realm,
                sourceKey: local.sourceKey,
                cycleKey: local.cycleKey,
                category: local.category,
                recurring: local.recurring,
                title: local.title,
                dueAt: local.dueAt,
                completed: local.completed,
              }),
            })
          }
        } else if (local.kind === 'system') {
          const sameCycle = local.cycleKey === remote.cycleKey
          const completed = sameCycle ? Boolean(local.completed || remote.completed) : Boolean(local.completed)
          if (completed !== remote.completed || local.cycleKey !== remote.cycleKey) {
            await apiFetch('/api/v1/todos/system', {
              method: 'PUT',
              body: JSON.stringify({
                realm,
                sourceKey: local.sourceKey,
                cycleKey: local.cycleKey,
                category: local.category,
                recurring: local.recurring,
                title: local.title,
                dueAt: local.dueAt,
                completed,
              }),
            })
          }
        } else if (newer(local.updatedAt, remote.updatedAt)) {
          await apiFetch(`/api/v1/todos/${encodeURIComponent(local.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({
              title: local.title,
              note: local.note,
              completed: local.completed,
              quantity: local.quantity,
              progress: local.progress,
              cycleKey: local.cycleKey,
            }),
          })
        }
      }
      mirror.deletedTodos = {}
      mirror.dirty.todos = false
    }

    // Crafting goals
    if (mirror.dirty.crafting) {
      const server = await apiFetch<{ goals: any[] }>(`/api/v1/crafting/goals?realm=${realm}&lang=${cacheState.currentLang}`)
      const serverById = new Map(server.goals.map((goal) => [goal.id, goal]))
      const serverByTarget = new Map(server.goals.map((goal) => [goal.targetId, goal]))
      for (const [id, deletedAt] of Object.entries(mirror.deletedCrafting)) {
        const remote = serverById.get(id)
        if (remote && !newer(remote.updatedAt, deletedAt)) {
          await apiFetch(`/api/v1/crafting/goals/${encodeURIComponent(id)}`, { method: 'DELETE' })
        }
      }
      for (const local of mirror.crafting) {
        const remote = serverById.get(local.id) ?? serverByTarget.get(local.targetId)
        if (!remote) {
          await apiFetch(`/api/v1/crafting/goals/merge?lang=${cacheState.currentLang}`, {
            method: 'POST',
            body: JSON.stringify({
              realm,
              goals: [
                {
                  id: local.id,
                  targetId: local.targetId,
                  quantity: local.quantity,
                  status: local.status,
                  startedAt: local.startedAt,
                  finishAt: local.finishAt,
                },
              ],
            }),
          })
        } else if (newer(local.updatedAt, remote.updatedAt)) {
          await apiFetch(`/api/v1/crafting/goals/${encodeURIComponent(remote.id)}?lang=${cacheState.currentLang}`, {
            method: 'PATCH',
            body: JSON.stringify({
              quantity: local.quantity,
              status: local.status,
              finishAt: local.finishAt,
            }),
          })
        }
      }
      mirror.deletedCrafting = {}
      mirror.dirty.crafting = false
    }

    // Materials & inventory
    if (mirror.dirty.materials) {
      const server = await apiFetch<{ materials: any[] }>(`/api/v1/planning/materials?realm=${realm}&lang=${cacheState.currentLang}`)
      const serverById = new Map(server.materials.map((item) => [item.id, item]))
      const serverByResource = new Map(server.materials.map((item) => [item.resourceId, item]))
      for (const [id, deletedAt] of Object.entries(mirror.deletedMaterials)) {
        const remote = serverById.get(id)
        if (remote && !newer(remote.updatedAt, deletedAt)) {
          await apiFetch(`/api/v1/planning/materials/${encodeURIComponent(id)}?lang=${cacheState.currentLang}`, { method: 'DELETE' })
        }
      }
      for (const local of mirror.materials) {
        const remote = serverById.get(local.id) ?? serverByResource.get(local.resourceId)
        if (!remote) {
          await apiFetch(`/api/v1/planning/materials/merge?lang=${cacheState.currentLang}`, {
            method: 'POST',
            body: JSON.stringify({
              realm,
              materials: [
                {
                  id: local.id,
                  resourceId: local.resourceId,
                  quantity: local.quantity,
                  progress: local.progress,
                  completed: local.completed,
                },
              ],
            }),
          })
        } else if (newer(local.updatedAt, remote.updatedAt)) {
          const quantity = local.quantity
          const progress = Math.min(local.quantity, remote.progress ?? 0) >= local.quantity && local.completed
            ? local.quantity
            : Math.min(quantity, Math.max(remote.progress ?? 0, local.progress))
          await apiFetch(`/api/v1/planning/materials/${encodeURIComponent(remote.id)}?lang=${cacheState.currentLang}`, {
            method: 'PATCH',
            body: JSON.stringify({ quantity, progress, completed: progress >= quantity }),
          })
        }
      }
      mirror.deletedMaterials = {}
      mirror.dirty.materials = false
    }
    if (mirror.dirty.inventory) {
      const server = await apiFetch<{ items: any[] }>(`/api/v1/planning/inventory?realm=${realm}`)
      const quantities = new Map<string, number>()
      for (const item of server.items) quantities.set(item.uniqueName, item.quantity)
      for (const [uniqueName, delta] of Object.entries(mirror.inventoryDelta)) {
        if (!delta) continue
        const current = quantities.get(uniqueName) ?? 0
        quantities.set(uniqueName, Math.max(0, current + delta))
      }
      for (const [uniqueName, absolute] of Object.entries(mirror.inventoryAbsolute)) {
        quantities.set(uniqueName, absolute.quantity)
      }
      const changes = [...quantities.entries()].map(([uniqueName, quantity]) => ({ uniqueName, quantity }))
      if (changes.length) {
        for (let i = 0; i < changes.length; i += 200) {
          await apiFetch('/api/v1/planning/inventory', {
            method: 'PATCH',
            body: JSON.stringify({ realm, items: changes.slice(i, i + 200) }),
          })
        }
      }
      mirror.inventoryDelta = {}
      mirror.inventoryAbsolute = {}
      mirror.dirty.inventory = false
    }

    // Codex progress
    if (mirror.dirty.codex) {
      const server = await apiFetch<{ items: any[] }>(`/api/v1/codex/progress?realm=${realm}`)
      const serverByEntry = new Map(server.items.map((item) => [item.entryId, item]))
      for (const [entryId, deletedAt] of Object.entries(mirror.deletedCodex)) {
        const remote = serverByEntry.get(entryId)
        if (remote && !newer(remote.updatedAt, deletedAt)) {
          await apiFetch(`/api/v1/codex/progress/${encodeURIComponent(entryId)}?realm=${realm}`, { method: 'DELETE' })
        }
      }
      for (const local of mirror.codex) {
        const remote = serverByEntry.get(local.entryId)
        const merged = {
          entryId: local.entryId,
          realm,
          scannedCount: Math.max(local.scannedCount ?? 0, remote?.scannedCount ?? 0),
          unlocked: Boolean(local.unlocked || remote?.unlocked),
        }
        if (!remote || newer(local.updatedAt, remote.updatedAt) || merged.scannedCount !== remote.scannedCount || merged.unlocked !== remote.unlocked) {
          await apiFetch('/api/v1/codex/progress', {
            method: 'PUT',
            body: JSON.stringify(merged),
          })
        }
      }
      mirror.deletedCodex = {}
      mirror.dirty.codex = false
    }

    // Library collection
    if (mirror.dirty.collection) {
      const server = await apiFetch<{ items: any[] }>(`/api/v1/library/collection?realm=${realm}`)
      const serverByKey = new Map(server.items.map((item) => [`${item.kind}|${item.itemId}`, item]))
      for (const local of mirror.collection) {
        const remote = serverByKey.get(`${local.kind}|${local.itemId}`)
        if (!remote || newer(local.updatedAt, remote.updatedAt)) {
          await apiFetch('/api/v1/library/collection', {
            method: 'PUT',
            body: JSON.stringify({ realm, kind: local.kind, itemId: local.itemId, owned: true }),
          })
        }
      }
      for (const [key, deletedAt] of Object.entries(mirror.collectionDeletes)) {
        const remote = serverByKey.get(key)
        if (remote && !newer(remote.updatedAt, deletedAt)) {
          const [kind, itemId] = key.split('|')
          await apiFetch('/api/v1/library/collection', {
            method: 'PUT',
            body: JSON.stringify({ realm, kind, itemId, owned: false }),
          })
        }
      }
      mirror.collectionDeletes = {}
      mirror.dirty.collection = false
    }
    await saveMirror(uid, realm, mirror)
  }

  // Refresh mirror from server after sync (server remains authoritative).
  try {
    const [todos, crafting, materials, inventory, codex, collection] = await Promise.all([
      apiFetch<{ items: any[] }>(`/api/v1/todos?realm=${realm}`),
      apiFetch<{ goals: any[] }>(`/api/v1/crafting/goals?realm=${realm}&lang=${cacheState.currentLang}`),
      apiFetch<{ materials: any[] }>(`/api/v1/planning/materials?realm=${realm}&lang=${cacheState.currentLang}`),
      apiFetch<{ items: any[] }>(`/api/v1/planning/inventory?realm=${realm}`),
      apiFetch<{ items: any[] }>(`/api/v1/codex/progress?realm=${realm}`),
      apiFetch<{ items: any[] }>(`/api/v1/library/collection?realm=${realm}`),
    ])
    const fresh: PersonalMirror = {
      todos: todos.items ?? [],
      deletedTodos: {},
      crafting: crafting.goals ?? [],
      deletedCrafting: {},
      materials: materials.materials ?? [],
      deletedMaterials: {},
      inventory: inventory.items ?? [],
      inventoryDelta: {},
      inventoryAbsolute: {},
      codex: codex.items ?? [],
      deletedCodex: {},
      collection: collection.items ?? [],
      collectionDeletes: {},
      dirty: {},
    }
    await saveMirror(uid, realm, fresh)
  } catch {
    // Refresh is best-effort; keep the merged mirror for offline use.
  }
}

let syncRegistered = false
export function registerPersonalOfflineSync(): void {
  if (syncRegistered) return
  syncRegistered = true
  onOfflineRevalidated(() => syncPersonalData())
}
