import { ref, watch } from 'vue'
import { usePreferencesStore } from '@/stores/preferences'
import {
  clearGuestTodos,
  emptyGuestTodos,
  loadGuestTodos,
  saveGuestTodos,
  type GuestTodoState,
} from '@/lib/todos'

const guestState = ref<GuestTodoState>(loadGuestTodos())

export function useGuestTodos() {
  const preferences = usePreferencesStore()

  watch(
    () => preferences.realm,
    () => {
      guestState.value = loadGuestTodos()
    },
  )

  function replace(next: GuestTodoState) {
    guestState.value = next
    saveGuestTodos(next)
  }

  function reload() {
    guestState.value = loadGuestTodos()
  }

  function clear() {
    guestState.value = emptyGuestTodos()
    clearGuestTodos()
  }

  return { state: guestState, replace, reload, clear }
}
