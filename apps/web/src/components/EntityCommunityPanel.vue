<script setup lang="ts">
import type { CommunityTargetKind } from '@/api/community'
import EntityBuildsCard from '@/components/EntityBuildsCard.vue'
import EntityGuideCard from '@/components/EntityGuideCard.vue'
import EntityShortReviewCard from '@/components/EntityShortReviewCard.vue'

withDefaults(
  defineProps<{
    targetKind: CommunityTargetKind
    targetId: string
    targetName?: string
    canBuild?: boolean
  }>(),
  { targetName: '', canBuild: false },
)
</script>

<template>
  <div class="space-y-5" data-testid="entity-community-panel">
    <EntityBuildsCard v-if="canBuild" :key="`builds:${targetId}`" :target-id="targetId" :target-name="targetName" />
    <EntityShortReviewCard
      :key="`reviews:${targetKind}:${targetId}`"
      :target-kind="targetKind"
      :target-id="targetId"
      :target-name="targetName"
    />
    <EntityGuideCard
      :key="`guides:${targetKind}:${targetId}`"
      :target-kind="targetKind"
      :target-id="targetId"
      :target-name="targetName"
    />
  </div>
</template>
