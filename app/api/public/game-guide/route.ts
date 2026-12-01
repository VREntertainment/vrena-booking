import { gameMinimumAge, mergeStaffGameCatalog } from '../../../../lib/gameGuideCatalog'
import { gameGuideCollections, collectionText } from '../../../../lib/gameGuideCollections'
import { guideContent } from '../../../../lib/gameGuideContent'
import { gameGuidePosters } from '../../../../lib/gameGuidePosters'
import { uiText } from '../../../../lib/i18n/translations'
import { getCachedPublicStaffGameGuides } from '../../../../lib/publicGameGuides'

export async function GET() {
  const staffGuides = await getCachedPublicStaffGameGuides()
  const guides = new Map(staffGuides.map(guide => [guide.slug, guide]))
  const catalog = mergeStaffGameCatalog(staffGuides)
  const games = catalog.filter(game => Object.hasOwn(gameGuidePosters, game.id)).map(game => {
    const guide = guides.get(game.id)
    const collection = Object.hasOwn(gameGuideCollections, game.id) ? gameGuideCollections[game.id] : undefined
    const english = guideContent(game, guide, 'en', uiText.en)
    const sections = [
      ...(collection?.games ? [{ title: 'Mini-games', items: collection.games.map(item => ({ title: item.title, description: collectionText(item.description, 'en') })) }] : []),
      ...(collection?.modes ? [{ title: 'Game modes', items: collection.modes.map(item => ({ title: item.title, description: collectionText(item.description, 'en') })) }] : []),
      ...(collection?.maps ? [{ title: 'Maps', items: collection.maps.map(title => ({ title, description: '' })) }] : []),
    ]
    const websiteText = (field: 'guide_summary' | 'guide_rules' | 'guide_tips') =>
      guide?.[field]?.vi?.trim() || guide?.[field]?.en?.trim() || ''

    return {
      id: game.id,
      title: game.title,
      age: gameMinimumAge(game),
      maxPlayersPerArena: game.maxPlayersPerArena,
      venues: game.venues,
      summary: collection ? collectionText(collection.summary, 'en') : english.summary,
      fallbackRules: english.rules,
      localizedSummary: websiteText('guide_summary'),
      localizedRules: websiteText('guide_rules'),
      localizedTips: websiteText('guide_tips'),
      sections,
    }
  })

  const headers = { 'X-Robots-Tag': 'noindex, nofollow' }
  if (games.length < 15) {
    return Response.json({ error: 'Guide temporarily unavailable' }, {
      status: 503,
      headers: { ...headers, 'Cache-Control': 'no-store' },
    })
  }

  return Response.json({ games }, {
    headers: { ...headers, 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
  })
}
