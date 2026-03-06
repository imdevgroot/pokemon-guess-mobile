import AsyncStorage from '@react-native-async-storage/async-storage'

const STATS_KEY = 'wtp_stats'
const DAILY_KEY = 'wtp_daily'

export async function getStats() {
  try {
    const raw = await AsyncStorage.getItem(STATS_KEY)
    if (!raw) return { played: 0, won: 0, streak: 0, bestStreak: 0, distribution: {} }
    return JSON.parse(raw)
  } catch {
    return { played: 0, won: 0, streak: 0, bestStreak: 0, distribution: {} }
  }
}

export async function recordResult(won, guessCount) {
  const stats = await getStats()
  stats.played += 1
  if (won) {
    stats.won += 1
    stats.streak += 1
    stats.bestStreak = Math.max(stats.bestStreak, stats.streak)
    const key = String(guessCount)
    stats.distribution[key] = (stats.distribution[key] || 0) + 1
  } else {
    stats.streak = 0
  }
  await AsyncStorage.setItem(STATS_KEY, JSON.stringify(stats))
}

export async function getDailyState() {
  try {
    const raw = await AsyncStorage.getItem(DAILY_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export async function saveDailyState(state) {
  await AsyncStorage.setItem(DAILY_KEY, JSON.stringify(state))
}
