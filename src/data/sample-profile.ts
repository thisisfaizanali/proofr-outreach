import type { UserProfile } from '../types'

// Demo values layered on the CV facts by both sample buttons and by the hero specimen,
// so the specimen always matches what a sample run produces.
export const SAMPLE_EXTRAS: Pick<UserProfile, 'headline' | 'pitch' | 'interests' | 'roles' | 'cities'> = {
  headline: 'Software engineer, IIT Delhi CSE 2025',
  pitch: 'I built a UPI payments reconciliation tool used by 3 campus stores.',
  interests: ['AI', 'Fintech'],
  roles: ['Engineering'],
  cities: ['Bengaluru'],
}
