import { brandedGameName } from './anvio.ts'

export type PlayableGame = { id: string; parent_slug: string; title: string; kind: string }

export function playedGameLabel(id: string, catalog: ReadonlyMap<string, PlayableGame>) {
  const item = catalog.get(id)
  if (!item) return id
  const parent = catalog.get(item.parent_slug)?.title || item.parent_slug
  return brandedGameName(item.parent_slug, item.kind === 'game' ? item.title : parent + ' — ' + item.title)
}

export function playedGameList(ids: string[], catalog: ReadonlyMap<string, PlayableGame>) {
  return [...new Set(ids)].map(id => playedGameLabel(id, catalog)).join('; ')
}
