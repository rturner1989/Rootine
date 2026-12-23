// Who the user is here — the identity half of an intent, shared by the
// onboarding picker and the Me page's read-only summary. How the wizard
// *behaves* per intent (which steps it skips, where it lands) lives in
// components/onboarding/intentConfig.ts, which composes onto these.
// Keys are the canonical `users.onboarding_intent` enum values.
import type { OnboardingIntent } from '../types/user'

type IntentInfo = { label: string; emoji: string; description: string }

export const INTENTS: Record<OnboardingIntent, IntentInfo> = {
  forgetful: {
    label: 'Forgetful',
    emoji: '🌵',
    description: 'Plants, yes. Watering them on time — not so much. Help me remember.',
  },
  just_starting: {
    label: 'Just starting out',
    emoji: '🌱',
    description: 'New to plants. Walk me through it, one at a time.',
  },
  sick_plant: {
    label: "Something's wrong",
    emoji: '🤒',
    description: "One of mine isn't doing well. Help me figure out why.",
  },
  browsing: {
    label: 'Browsing',
    emoji: '📚',
    description: 'Curious, not committing. Let me poke around first.',
  },
}

export const INTENT_KEYS = Object.keys(INTENTS)
