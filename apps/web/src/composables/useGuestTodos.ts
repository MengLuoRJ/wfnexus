import { ref } from 'vue'
import {
  clearGuestTodos,
  emptyGuestTodos,
  loadGuestTodos,
  saveGuestTodos,
  type GuestTodoState,
} from '@/lib/todos'

const guestState = ref<GuestTodoState>(loadGuestTodos())

export function useGuestTodos() {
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
