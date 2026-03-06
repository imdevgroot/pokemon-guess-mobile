import { useState, useEffect, useCallback, useRef } from 'react'
import {
  View, Text, Image, TextInput, TouchableOpacity, ScrollView,
  StyleSheet, ActivityIndicator, Modal, FlatList, Animated,
  Platform, Dimensions, StatusBar, KeyboardAvoidingView,
} from 'react-native'
import {
  fetchPokemon, fetchPokemonList, getDailyPokemonId,
  getRandomPokemonId, comparePokemon, formatName, HINTS,
} from './lib/pokemon'
import { getStats, recordResult, getDailyState, saveDailyState } from './lib/storage'

// Haptics stub — no native deps needed
const Haptics = { impactAsync: () => {}, notificationAsync: () => {}, ImpactFeedbackStyle: {}, NotificationFeedbackType: {} }

const { width: SCREEN_W } = Dimensions.get('window')

const COLORS = {
  bg: '#05071a',
  card: '#0d1235',
  accent: '#4fc3f7',
  accentDim: 'rgba(79,195,247,0.15)',
  accentBorder: 'rgba(79,195,247,0.3)',
  gold: '#facc15',
  green: '#22c55e',
  red: '#ef4444',
  yellow: '#eab308',
  text: '#ffffff',
  textMuted: 'rgba(255,255,255,0.6)',
  textDim: 'rgba(255,255,255,0.35)',
  exact: '#22c55e',
  close: '#eab308',
  wrong: '#374151',
}

const RESULT_ICON = { exact: '🟩', close: '🟨', wrong: '🟥' }
const TYPE_COLORS = {
  fire:'#f97316',water:'#3b82f6',grass:'#22c55e',electric:'#eab308',
  psychic:'#ec4899',ice:'#67e8f9',dragon:'#7c3aed',dark:'#374151',
  fairy:'#f9a8d4',normal:'#9ca3af',fighting:'#dc2626',flying:'#60a5fa',
  poison:'#a855f7',ground:'#d97706',rock:'#78716c',bug:'#84cc16',
  ghost:'#6d28d9',steel:'#6b7280',
}

// ── Silhouette component ──────────────────────────────────────────
function Silhouette({ uri, revealed, showHint }) {
  const fadeAnim = useRef(new Animated.Value(0)).current

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }).start()
  }, [uri])

  if (!uri) return <View style={s.silhouettePlaceholder}><ActivityIndicator color={COLORS.accent} size="large" /></View>

  return (
    <View style={s.silhouetteWrap}>
      <Animated.Image
        source={{ uri }}
        style={[
          s.silhouette,
          !revealed && !showHint && s.silhouetteDark,
          showHint && !revealed && s.silhouetteBlur,
          { opacity: fadeAnim },
        ]}
        resizeMode="contain"
      />
    </View>
  )
}

// ── Type badge ────────────────────────────────────────────────────
function TypeBadge({ type }) {
  if (!type) return <View style={s.typeEmpty}><Text style={s.typeBadgeText}>—</Text></View>
  return (
    <View style={[s.typeBadge, { backgroundColor: (TYPE_COLORS[type] || '#555') + '33', borderColor: TYPE_COLORS[type] || '#555' }]}>
      <Text style={[s.typeBadgeText, { color: TYPE_COLORS[type] || '#ccc' }]}>{type}</Text>
    </View>
  )
}

// ── Guess row ─────────────────────────────────────────────────────
function GuessRow({ guess, comp, shake }) {
  const shakeAnim = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (shake) {
      Animated.sequence([
        Animated.timing(shakeAnim, { toValue: 8, duration: 60, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: -8, duration: 60, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: 6, duration: 60, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
      ]).start()
    }
  }, [shake])

  const Cell = ({ value, result, label }) => (
    <View style={[s.cell, { backgroundColor: COLORS[result] + '33', borderColor: COLORS[result] }]}>
      <Text style={s.cellEmoji}>{RESULT_ICON[result]}</Text>
      <Text style={s.cellLabel} numberOfLines={1}>{label ?? value}</Text>
    </View>
  )

  return (
    <Animated.View style={[s.guessRow, { transform: [{ translateX: shakeAnim }] }]}>
      <View style={s.guessName}>
        <Image source={{ uri: guess.sprite }} style={s.guessSprite} />
        <Text style={s.guessNameText} numberOfLines={1}>{formatName(guess.name)}</Text>
      </View>
      <Cell value={guess.generation} result={comp.generation} label={`Gen ${guess.generation}`} />
      <TypeBadge type={guess.types[0]} />
      <TypeBadge type={guess.types[1]} />
      <Cell value={guess.height} result={comp.height} label={`${(guess.height/10).toFixed(1)}m`} />
      <Cell value={guess.weight} result={comp.weight} label={`${(guess.weight/10).toFixed(0)}kg`} />
    </Animated.View>
  )
}

// ── Autocomplete input ────────────────────────────────────────────
function GuessInput({ pokemonList, onGuess, disabled, guessedNames }) {
  const [text, setText] = useState('')
  const [suggestions, setSuggestions] = useState([])

  function handleChange(val) {
    setText(val)
    if (val.length < 2) { setSuggestions([]); return }
    const lower = val.toLowerCase()
    const filtered = pokemonList.filter(p => p.startsWith(lower) && !guessedNames.includes(p)).slice(0, 6)
    setSuggestions(filtered)
  }

  function select(name) {
    setText('')
    setSuggestions([])
    onGuess(name)
  }

  return (
    <View style={s.inputWrap}>
      <View style={s.inputRow}>
        <TextInput
          style={s.input}
          value={text}
          onChangeText={handleChange}
          placeholder="Type a Pokémon name..."
          placeholderTextColor={COLORS.textDim}
          editable={!disabled}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {text.length > 0 && (
          <TouchableOpacity onPress={() => { setText(''); setSuggestions([]) }} style={s.clearBtn}>
            <Text style={s.clearBtnText}>✕</Text>
          </TouchableOpacity>
        )}
      </View>
      {suggestions.length > 0 && (
        <View style={s.suggestions}>
          {suggestions.map(name => (
            <TouchableOpacity key={name} style={s.suggestionItem} onPress={() => select(name)}>
              <Image
                source={{ uri: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${pokemonList.indexOf(name) + 1}.png` }}
                style={s.suggSprite}
              />
              <Text style={s.suggText}>{formatName(name)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  )
}

// ── Stats Modal ────────────────────────────────────────────────────
function StatsModal({ visible, onClose }) {
  const [stats, setStats] = useState(null)

  useEffect(() => {
    if (visible) getStats().then(setStats)
  }, [visible])

  if (!stats) return null
  const winRate = stats.played > 0 ? Math.round((stats.won / stats.played) * 100) : 0

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.modalOverlay}>
        <View style={s.modalCard}>
          <Text style={s.modalTitle}>📊 Your Stats</Text>
          <View style={s.statsGrid}>
            {[
              { label: 'Played', val: stats.played },
              { label: 'Won %', val: `${winRate}%` },
              { label: 'Streak', val: stats.streak },
              { label: 'Best', val: stats.bestStreak },
            ].map(({ label, val }) => (
              <View key={label} style={s.statCell}>
                <Text style={s.statVal}>{val}</Text>
                <Text style={s.statLabel}>{label}</Text>
              </View>
            ))}
          </View>
          <TouchableOpacity style={s.closeBtn} onPress={onClose}>
            <Text style={s.closeBtnText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  )
}

// ── Main Game ─────────────────────────────────────────────────────
export default function App() {
  const [mode, setMode] = useState('classic') // 'daily' | 'classic'
  const [pokemonList, setPokemonList] = useState([])
  const [answer, setAnswer] = useState(null)
  const [guesses, setGuesses] = useState([])
  const [comparisons, setComparisons] = useState([])
  const [hints, setHints] = useState([])
  const [gameOver, setGameOver] = useState(false)
  const [won, setWon] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [showHint, setShowHint] = useState(false)
  const [shakeIndex, setShakeIndex] = useState(null)
  const [showStats, setShowStats] = useState(false)
  const [showResult, setShowResult] = useState(false)

  const loadAnswer = useCallback(async (id) => {
    setLoading(true)
    setError('')
    try {
      const p = await fetchPokemon(id)
      setAnswer(p)
    } catch {
      setError('Failed to load Pokémon. Check connection.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchPokemonList('all').then(setPokemonList).catch(() => {})
  }, [])

  useEffect(() => {
    resetGame()
  }, [mode])

  async function resetGame() {
    setGuesses([])
    setComparisons([])
    setHints([])
    setGameOver(false)
    setWon(false)
    setRevealed(false)
    setShowHint(false)
    setShowResult(false)
    setAnswer(null)

    if (mode === 'daily') {
      const today = new Date().toISOString().split('T')[0]
      const id = getDailyPokemonId(today)

      const saved = await getDailyState()
      if (saved?.date === today) {
        // Restore saved state
        loadAnswer(id)
        Promise.all(saved.guesses.map(n => fetchPokemon(n))).then(async pokes => {
          const ans = await fetchPokemon(id)
          const comps = pokes.map(g => comparePokemon(g, ans))
          setGuesses(pokes)
          setComparisons(comps)
          const h = []
          pokes.forEach((g, i) => { if (g.name !== ans.name && i < 5) h.push(HINTS[i](ans)) })
          setHints(h)
          if (saved.won || saved.lost) {
            setGameOver(true)
            setRevealed(true)
            setWon(saved.won)
            setShowResult(true)
          }
          if (pokes.length >= 4) setShowHint(true)
        })
        return
      }
      loadAnswer(id)
    } else {
      loadAnswer(getRandomPokemonId('all'))
    }
  }

  async function handleGuess(name) {
    if (!answer || gameOver) return
    if (guesses.some(g => g.name === name)) return

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    const guess = await fetchPokemon(name)
    const comp = comparePokemon(guess, answer)
    const newGuesses = [...guesses, guess]
    const newComps = [...comparisons, comp]

    setGuesses(newGuesses)
    setComparisons(newComps)

    const isWin = guess.name === answer.name
    const isLoss = !isWin && newGuesses.length >= 6

    if (!isWin) {
      setShakeIndex(newGuesses.length - 1)
      setTimeout(() => setShakeIndex(null), 400)
    }

    if (newGuesses.length >= 4 && !isWin) setShowHint(true)

    if (!isWin && newGuesses.length - 1 < 5) {
      setHints(prev => [...prev, HINTS[newGuesses.length - 1](answer)])
    }

    if (isWin) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      setWon(true)
      setGameOver(true)
      setRevealed(true)
      setShowResult(true)
      await recordResult(true, newGuesses.length)
      if (mode === 'daily') {
        const today = new Date().toISOString().split('T')[0]
        await saveDailyState({ date: today, guesses: newGuesses.map(g => g.name), won: true, lost: false })
      }
    } else if (isLoss) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      setGameOver(true)
      setRevealed(true)
      setShowResult(true)
      await recordResult(false, newGuesses.length)
      if (mode === 'daily') {
        const today = new Date().toISOString().split('T')[0]
        await saveDailyState({ date: today, guesses: newGuesses.map(g => g.name), won: false, lost: true })
      }
    } else if (mode === 'daily') {
      const today = new Date().toISOString().split('T')[0]
      await saveDailyState({ date: today, guesses: newGuesses.map(g => g.name), won: false, lost: false })
    }
  }

  const tableHeaders = ['Pokémon', 'Gen', 'T1', 'T2', 'H', 'W']

  return (
    <View style={s.root}>
      <StatusBar barStyle="light-content" backgroundColor="#05071a" />
      <StatsModal visible={showStats} onClose={() => setShowStats(false)} />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">

          {/* Header */}
          <View style={s.header}>
            <Text style={s.title}>Who&apos;s That Pokémon?</Text>
            <View style={s.headerRight}>
              <TouchableOpacity onPress={() => setShowStats(true)} style={s.iconBtn}>
                <Text style={s.iconBtnText}>📊</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Mode tabs */}
          <View style={s.tabs}>
            {['daily','classic'].map(m => (
              <TouchableOpacity
                key={m}
                style={[s.tab, mode === m && s.tabActive]}
                onPress={() => { if (mode !== m) setMode(m) }}
              >
                <Text style={[s.tabText, mode === m && s.tabTextActive]}>
                  {m === 'daily' ? '📅 Daily' : '🎲 Classic'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Silhouette */}
          {loading ? (
            <View style={s.silhouettePlaceholder}>
              <ActivityIndicator color={COLORS.accent} size="large" />
            </View>
          ) : answer ? (
            <View style={s.silhouetteWrap}>
              <Image
                source={{ uri: answer.artwork }}
                style={[
                  s.silhouette,
                  !revealed && !showHint && s.silhouetteDark,
                  showHint && !revealed && s.silhouetteBlur,
                ]}
                resizeMode="contain"
              />
              {!revealed && (
                <Text style={s.questionText}>
                  {showHint ? '🔍 Hint unlocked!' : "Who's that Pokémon?"}
                </Text>
              )}
              {revealed && (
                <Text style={s.revealText}>{formatName(answer.name)}!</Text>
              )}
            </View>
          ) : null}

          {/* Hints */}
          {hints.length > 0 && (
            <View style={s.hintsBox}>
              {hints.map((h, i) => (
                <View key={i} style={s.hintRow}>
                  <Text style={s.hintText}>{h}</Text>
                </View>
              ))}
            </View>
          )}

          {/* Result banner */}
          {showResult && answer && (
            <View style={[s.resultBanner, won ? s.resultWin : s.resultLose]}>
              <Text style={s.resultEmoji}>{won ? '🎉' : '😔'}</Text>
              <Text style={s.resultText}>
                {won ? `Got it in ${guesses.length}!` : `It was ${formatName(answer.name)}!`}
              </Text>
              {!won && (
                <View style={s.answerInfo}>
                  <Image source={{ uri: answer.artwork }} style={s.answerImg} />
                  <View>
                    <Text style={s.answerName}>{formatName(answer.name)}</Text>
                    <Text style={s.answerDetail}>Gen {answer.generation} · {answer.types.join(' / ')}</Text>
                    <Text style={s.answerDetail}>{(answer.height/10).toFixed(1)}m · {(answer.weight/10).toFixed(1)}kg</Text>
                    {answer.isLegendary && <Text style={[s.answerDetail, { color: COLORS.gold }]}>⭐ Legendary</Text>}
                  </View>
                </View>
              )}
              <View style={s.resultBtns}>
                {mode === 'classic' && (
                  <TouchableOpacity style={s.newGameBtn} onPress={resetGame}>
                    <Text style={s.newGameBtnText}>🎲 New Pokémon</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={s.statsBtn} onPress={() => setShowStats(true)}>
                  <Text style={s.statsBtnText}>📊 Stats</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Guess table */}
          {guesses.length > 0 && (
            <View style={s.tableWrap}>
              <View style={s.tableHeader}>
                {tableHeaders.map(h => (
                  <Text key={h} style={[s.th, h === 'Pokémon' && s.thWide]}>{h}</Text>
                ))}
              </View>
              {guesses.map((g, i) => (
                <GuessRow key={i} guess={g} comp={comparisons[i]} shake={i === shakeIndex} />
              ))}
            </View>
          )}

          {/* Input */}
          {!gameOver && answer && (
            <View style={s.inputSection}>
              <GuessInput
                pokemonList={pokemonList}
                onGuess={handleGuess}
                disabled={gameOver || loading}
                guessedNames={guesses.map(g => g.name)}
              />
              <Text style={s.guessCount}>{6 - guesses.length} guess{6 - guesses.length !== 1 ? 'es' : ''} remaining</Text>
            </View>
          )}

          {error ? <Text style={s.error}>{error}</Text> : null}
          <View style={{ height: 60 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}

// ── Styles ────────────────────────────────────────────────────────
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { paddingTop: 56, paddingHorizontal: 16, paddingBottom: 32 },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  title: { color: COLORS.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.5 },
  headerRight: { flexDirection: 'row', gap: 8 },
  iconBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.accentDim, alignItems: 'center', justifyContent: 'center' },
  iconBtnText: { fontSize: 16 },

  tabs: { flexDirection: 'row', backgroundColor: '#0d1235', borderRadius: 12, padding: 4, marginBottom: 24, borderWidth: 1, borderColor: COLORS.accentBorder },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  tabActive: { backgroundColor: COLORS.accent },
  tabText: { color: COLORS.textMuted, fontWeight: '600', fontSize: 14 },
  tabTextActive: { color: '#05071a' },

  silhouetteWrap: { alignItems: 'center', marginBottom: 20 },
  silhouettePlaceholder: { height: 200, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  silhouette: { width: 200, height: 200 },
  silhouetteDark: { tintColor: '#05071a', opacity: 0.9 },
  silhouetteBlur: { opacity: 0.15 },
  questionText: { color: COLORS.textMuted, fontSize: 16, marginTop: 8, fontStyle: 'italic' },
  revealText: { color: COLORS.accent, fontSize: 22, fontWeight: '800', marginTop: 8 },

  hintsBox: { backgroundColor: '#0d1235', borderRadius: 12, padding: 12, marginBottom: 16, borderWidth: 1, borderColor: COLORS.accentBorder, gap: 6 },
  hintRow: { paddingVertical: 4 },
  hintText: { color: COLORS.text, fontSize: 14 },

  resultBanner: { borderRadius: 16, padding: 20, marginBottom: 20, borderWidth: 1, alignItems: 'center' },
  resultWin: { backgroundColor: 'rgba(34,197,94,0.1)', borderColor: 'rgba(34,197,94,0.4)' },
  resultLose: { backgroundColor: 'rgba(239,68,68,0.1)', borderColor: 'rgba(239,68,68,0.4)' },
  resultEmoji: { fontSize: 40, marginBottom: 8 },
  resultText: { color: COLORS.text, fontSize: 18, fontWeight: '700', marginBottom: 12 },
  answerInfo: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  answerImg: { width: 70, height: 70 },
  answerName: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  answerDetail: { color: COLORS.textMuted, fontSize: 13, marginTop: 2 },
  resultBtns: { flexDirection: 'row', gap: 12, flexWrap: 'wrap', justifyContent: 'center' },
  newGameBtn: { backgroundColor: COLORS.accent, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10 },
  newGameBtnText: { color: '#05071a', fontWeight: '700', fontSize: 15 },
  statsBtn: { backgroundColor: COLORS.accentDim, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10, borderWidth: 1, borderColor: COLORS.accentBorder },
  statsBtnText: { color: COLORS.accent, fontWeight: '700', fontSize: 15 },

  tableWrap: { marginBottom: 20 },
  tableHeader: { flexDirection: 'row', marginBottom: 4, paddingHorizontal: 4 },
  th: { flex: 1, color: COLORS.textDim, fontSize: 11, fontWeight: '600', textAlign: 'center', textTransform: 'uppercase' },
  thWide: { flex: 2, textAlign: 'left' },

  guessRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6, gap: 4 },
  guessName: { flex: 2, flexDirection: 'row', alignItems: 'center', gap: 4 },
  guessSprite: { width: 32, height: 32 },
  guessNameText: { color: COLORS.text, fontSize: 12, fontWeight: '600', flex: 1 },
  cell: { flex: 1, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 6, minHeight: 44 },
  cellEmoji: { fontSize: 10 },
  cellLabel: { color: COLORS.text, fontSize: 9, marginTop: 1, textAlign: 'center' },
  typeBadge: { flex: 1, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4, minHeight: 44 },
  typeEmpty: { flex: 1, borderRadius: 8, borderWidth: 1, borderColor: '#374151', backgroundColor: '#37415133', alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  typeBadgeText: { fontSize: 9, fontWeight: '600' },

  inputSection: { marginBottom: 12 },
  inputWrap: { position: 'relative', zIndex: 100 },
  inputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0d1235', borderRadius: 12, borderWidth: 1, borderColor: COLORS.accentBorder, paddingHorizontal: 14 },
  input: { flex: 1, height: 48, color: COLORS.text, fontSize: 16 },
  clearBtn: { padding: 8 },
  clearBtnText: { color: COLORS.textDim, fontSize: 16 },
  suggestions: { position: 'absolute', top: 52, left: 0, right: 0, backgroundColor: '#0d1235', borderRadius: 12, borderWidth: 1, borderColor: COLORS.accentBorder, overflow: 'hidden', zIndex: 999 },
  suggestionItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)', gap: 10 },
  suggSprite: { width: 32, height: 32 },
  suggText: { color: COLORS.text, fontSize: 15 },
  guessCount: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center', marginTop: 8 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  modalCard: { backgroundColor: '#0d1235', borderRadius: 20, padding: 28, width: '100%', borderWidth: 1, borderColor: COLORS.accentBorder, alignItems: 'center' },
  modalTitle: { color: COLORS.text, fontSize: 20, fontWeight: '800', marginBottom: 24 },
  statsGrid: { flexDirection: 'row', gap: 12, marginBottom: 24 },
  statCell: { flex: 1, alignItems: 'center', backgroundColor: COLORS.accentDim, borderRadius: 12, paddingVertical: 16, borderWidth: 1, borderColor: COLORS.accentBorder },
  statVal: { color: COLORS.text, fontSize: 26, fontWeight: '800' },
  statLabel: { color: COLORS.textMuted, fontSize: 12, marginTop: 4 },
  closeBtn: { backgroundColor: COLORS.accent, borderRadius: 10, paddingHorizontal: 32, paddingVertical: 12 },
  closeBtnText: { color: '#05071a', fontWeight: '700', fontSize: 16 },

  error: { color: COLORS.red, textAlign: 'center', marginTop: 16 },
})
