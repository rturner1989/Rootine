import type { Plant } from '../types/plant'
import { isLate } from './careOrder'
import { upcomingCare } from './careStatus'
import type { HomeRoom } from './homeRooms'
import { pluralize } from './pluralize'

const COUNT_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine']
const STREAK_WORTH_SAYING = 3

export type HeadlineWords = { lead: string; emphasis: string; hasLate: boolean; detail: string }

function nextUp(plants: Plant[]): string {
  const upcoming = plants
    .flatMap((plant) => {
      const care = upcomingCare(plant)
      return care ? [{ nickname: plant.nickname, days: care.days }] : []
    })
    .sort((first, second) => first.days - second.days || first.nickname.localeCompare(second.nickname))

  if (upcoming.length === 0) return 'Nothing scheduled yet.'

  const [{ nickname, days }] = upcoming
  return `Next up: ${nickname}, ${days === 1 ? 'tomorrow' : `in ${pluralize(days, 'day')}`}.`
}

function lateSentence(lateCount: number): string {
  if (lateCount === 0) return 'All due today, none overdue.'
  if (lateCount === 1) return 'One is overdue.'
  return `${lateCount} are overdue.`
}

export function headlineWords(rooms: HomeRoom[], careStreakDays: number): HeadlineWords {
  const waiting = rooms.flatMap((room) => room.waiting)

  if (waiting.length === 0) {
    const plants = rooms.flatMap((room) => room.plants)
    return { lead: 'Nothing', emphasis: 'needs you', hasLate: false, detail: nextUp(plants) }
  }

  const lateCount = waiting.filter(isLate).length
  const sentences = [lateSentence(lateCount)]
  if (careStreakDays >= STREAK_WORTH_SAYING) {
    sentences.push(`Your ${careStreakDays}-day care streak is still alive.`)
  }
  const common = { hasLate: lateCount > 0, detail: sentences.join(' ') }

  if (waiting.length === 1) return { lead: waiting[0].nickname, emphasis: 'needs you', ...common }
  return { lead: `${COUNT_WORDS[waiting.length] ?? waiting.length} plants`, emphasis: 'need you', ...common }
}
