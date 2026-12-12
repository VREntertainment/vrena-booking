import { gameGuideCopy } from './gameGuideCopy'
import { guideTextItems, isStaffGuideLanguage, normalizedGuideText, type PublicGameGuideGame, type StaffGameGuide } from './gameGuideCatalog'
import type { LanguageCode } from './i18n/languages'

export function guideContent(game: PublicGameGuideGame, guide: StaffGameGuide | undefined, language: LanguageCode, text: Record<string, string>) {
  const customSummaryKeys: Record<string, string> = { revolta: 'gameGuideRevoltaSummary', 'city-z': 'gameGuideCityZSummary', 'station-zarya': 'gameGuideStationZaryaSummary' }
  const custom = customSummaryKeys[game.id]
  const block = game.id === 'mini-block-towers'
  const escape = game.category === 'Escape'
  const shooting = game.category === 'PVP'
  const fallbackLanguage = isStaffGuideLanguage(guide?.guide_language) ? guide.guide_language : 'en'
  // Unknown and collection games must not inherit a different game's weapons or scoring rules.
  const summary = custom ? text[custom] : block ? text.gameGuideBlockTowersSummary : escape ? text.gameGuideEscapeSummary : shooting ? text.gameGuideFpsSummary : gameGuideCopy[language].neutralSummary
  const rules = custom ? text[custom.replace('Summary', 'Rules')] : escape || !shooting ? '' : block ? text.gameGuideBlockTowersRules : text.gameGuideFpsRules
  const tips = custom ? '' : block ? text.gameGuideBlockTowersTips : escape ? text.gameGuideEscapeTips : shooting ? text.gameGuideFpsTips : ''
  return {
    summary: normalizedGuideText(guide?.guide_summary, language, fallbackLanguage, summary),
    rules: guideTextItems(normalizedGuideText(guide?.guide_rules, language, fallbackLanguage, rules)),
    tips: guideTextItems(normalizedGuideText(guide?.guide_tips, language, fallbackLanguage, tips)),
  }
}
