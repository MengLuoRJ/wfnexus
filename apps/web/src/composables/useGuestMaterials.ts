import { ref } from 'vue'
import {
  clearGuestMaterials,
  emptyGuestMaterials,
  loadGuestMaterials,
  saveGuestMaterials,
  type GuestMaterialState,
} from '@/lib/planning'

const guestState = ref<GuestMaterialState>(loadGuestMaterials())

export function useGuestMaterials() {
  function replace(next: GuestMaterialState) {
    guestState.value = next
    saveGuestMaterials(next)
  }

  function reload() {
    guestState.value = loadGuestMaterials()
  }

  function clear() {
    guestState.value = emptyGuestMaterials()
    clearGuestMaterials()
  }

  return { state: guestState, replace, reload, clear }
}
