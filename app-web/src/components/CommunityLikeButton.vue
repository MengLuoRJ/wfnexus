<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  communityKeys,
  likeCommunityTarget,
  type CommunityLikeTargetType,
  type CommunityRealm,
} from '@/api/community'
import { toWorldStateLang } from '@/api/worldstate'
import { useQuery } from '@tanstack/vue-query'
import { communityErrorMessage } from '@/lib/community'
import { usePreferencesStore } from '@/stores/preferences'

const props = withDefaults(
  defineProps<{
    targetType: CommunityLikeTargetType
    targetId: string
    likeCount: number
    likedByMe: boolean
    isOwn?: boolean
    size?: 'xs' | 'sm' | 'md'
  }>(),
  { isOwn: false, size: 'sm' },
)

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realm = computed<CommunityRealm>(() => preferences.realm)

const { data: session } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)

const liked = ref(props.likedByMe)
const count = ref(props.likeCount)
const busy = ref(false)
watch(
  () => [props.likedByMe, props.likeCount, props.targetId] as const,
  ([nextLiked, nextCount]) => {
    liked.value = nextLiked
    count.value = nextCount
  },
)

async function toggle() {
  if (!user.value) {
    await router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  if (props.isOwn) {
    toast.add({ title: t('community.likes.own'), color: 'neutral' })
    return
  }
  if (busy.value) return
  busy.value = true
  try {
    const result = await likeCommunityTarget(
      {
        realm: realm.value,
        targetType: props.targetType,
        targetId: props.targetId,
        liked: !liked.value,
      },
      { lang: apiLang.value },
    )
    liked.value = result.liked
    count.value = result.likeCount
    await queryClient.invalidateQueries({ queryKey: communityKeys.root })
  } catch (error) {
    toast.add({
      title: communityErrorMessage(error, (key) => t(key)) || t('community.likes.failed'),
      color: 'error',
    })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UButton
    :size="size"
    :variant="liked ? 'soft' : 'outline'"
    :color="liked ? 'primary' : 'neutral'"
    :icon="liked ? 'i-tabler-heart-filled' : 'i-tabler-heart'"
    :loading="busy"
    :disabled="isOwn"
    :aria-label="liked ? t('community.likes.unlike') : t('community.likes.like')"
    :data-testid="`like-${targetType}-${targetId}`"
    @click.stop.prevent="toggle"
  >
    {{ count }}
  </UButton>
</template>
