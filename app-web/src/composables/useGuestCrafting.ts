import { ref, watch } from 'vue'
import { usePreferencesStore } from '@/stores/preferences'
import {
  clearGuestCrafting,
  emptyGuestCrafting,
  loadGuestCrafting,
  saveGuestCrafting,
  type GuestCraftingState,
} from '@/lib/crafting'

const guestState = ref<GuestCraftingState>(loadGuestCrafting())

export function useGuestCrafting() {
  const preferences = usePreferencesStore()

  watch(
    () => preferences.realm,
    () => {
      guestState.value = loadGuestCrafting()
    },
  )

  function replace(next: GuestCraftingState) {
    guestState.value = next
    saveGuestCrafting(next)
  }

  function reload() {
    guestState.value = loadGuestCrafting()
  }

  function clear() {
    guestState.value = emptyGuestCrafting()
    clearGuestCrafting()
  }

  return { state: guestState, replace, reload, clear }
}
