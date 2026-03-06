const DIFFICULTIES = {
  all: { min: 1, max: 1025 },
  classic: { min: 1, max: 151 },
  advanced: { min: 1, max: 386 },
}

export const GEN_RANGES = [
  [1, 151], [152, 251], [252, 386], [387, 493],
  [494, 649], [650, 721], [722, 809], [810, 905], [906, 1025],
]

export function getGeneration(id) {
  for (let i = 0; i < GEN_RANGES.length; i++) {
    if (id >= GEN_RANGES[i][0] && id <= GEN_RANGES[i][1]) return i + 1
  }
  return 9
}

export function getDailyPokemonId(dateStr, difficulty = 'all') {
  const { min, max } = DIFFICULTIES[difficulty] || DIFFICULTIES.all
  let hash = 0
  for (let i = 0; i < dateStr.length; i++) {
    hash = (hash * 31 + dateStr.charCodeAt(i)) >>> 0
  }
  return (hash % (max - min + 1)) + min
}

export function getRandomPokemonId(difficulty = 'all') {
  const { min, max } = DIFFICULTIES[difficulty] || DIFFICULTIES.all
  return Math.floor(Math.random() * (max - min + 1)) + min
}

export async function fetchPokemon(nameOrId) {
  const url = `https://pokeapi.co/api/v2/pokemon/${nameOrId}`
  const res = await fetch(url)
  if (!res.ok) throw new Error('Pokemon not found')
  const data = await res.json()

  const speciesRes = await fetch(data.species.url)
  const species = await speciesRes.json()

  const id = data.id
  return {
    id,
    name: data.name,
    types: data.types.map(t => t.type.name),
    height: data.height,
    weight: data.weight,
    generation: getGeneration(id),
    habitat: species.habitat?.name ?? null,
    isLegendary: species.is_legendary,
    isMythical: species.is_mythical,
    sprite: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`,
    artwork: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`,
  }
}

export async function fetchPokemonList(difficulty = 'all') {
  const { max } = DIFFICULTIES[difficulty] || DIFFICULTIES.all
  const res = await fetch(`https://pokeapi.co/api/v2/pokemon?limit=${max}`)
  const data = await res.json()
  return data.results.map(p => p.name)
}

export function comparePokemon(guess, answer) {
  return {
    generation: guess.generation === answer.generation ? 'exact'
      : Math.abs(guess.generation - answer.generation) <= 1 ? 'close' : 'wrong',
    type1: guess.types[0] === answer.types[0] ? 'exact'
      : answer.types.includes(guess.types[0]) ? 'close' : 'wrong',
    type2: guess.types[1] === answer.types[1] ? 'exact'
      : guess.types[1] && answer.types.includes(guess.types[1]) ? 'close' : 'wrong',
    height: guess.height === answer.height ? 'exact'
      : Math.abs(guess.height - answer.height) <= 5 ? 'close' : 'wrong',
    weight: guess.weight === answer.weight ? 'exact'
      : Math.abs(guess.weight - answer.weight) <= 50 ? 'close' : 'wrong',
  }
}

export function formatName(name) {
  return name.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join('-')
}

export const HINTS = [
  p => `🌍 Generation ${p.generation}`,
  p => `⚡ Primary Type: ${p.types[0]}`,
  p => p.types[1] ? `⚡ Secondary: ${p.types[1]}` : '⚡ No secondary type',
  p => `🏠 Habitat: ${p.habitat ?? 'Unknown'}`,
  p => `🔤 First letter: ${p.name[0].toUpperCase()}`,
]
