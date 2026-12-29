import type { Achievement } from '../../types/achievement'

export const MILESTONES_SHOWN = 12

// The medal picked on the card: the one chosen, while it is still shown, and the
// newest until then.
export function pickedMilestone(achievements: Achievement[], pickedId: number | null): Achievement | null {
  const shown = achievements.slice(0, MILESTONES_SHOWN)
  return shown.find(({ id }) => id === pickedId) ?? shown[0] ?? null
}

// Who a medal is for, after its date. On the Simple view: the plant's nickname,
// or the whole house. On the house (drawn: id to nickname of each plant drawn)
// it points at the gold dot when the medal's plant wears it, and says nothing
// of a plant that is not drawn.
export function milestoneNote(achievement: Achievement, drawn?: Map<number, string>): string | null {
  const nickname = achievement.metadata.plant_nickname
  if (!drawn) return typeof nickname === 'string' ? nickname : 'for the whole house'

  if (achievement.plant_id === null) return 'for the whole house'

  const drawnName = drawn.get(achievement.plant_id)
  if (drawnName === undefined) return null

  return `look for the gold dot on ${drawnName}'s pot`
}
