const canonical = text => text.normalize('NFKC').replace(/\s+/gu, '').toLowerCase()
const originalSix = ['勇气','释然','亲近','喜悦','眷恋','好奇'].map(canonical)
const distinct = values => [...new Set(values)]

/** Diagnostic inventory, not an automatic judgment of emotion or dialogue quality. */
export function summarizeQuality(records) {
  const results = records.map(({id, story, source, finalReply, outcome}) => {
    const strings = finalReply?.suggestedEmotionProfile?.strings ?? []
    const labels = strings.map(row => row.labelZh)
    const intensities = strings.map(row => row.suggestedIntensity)
    const highest = Math.max(...intensities)
    return {id, story, source, outcome, count:strings.length, labels, intensities,
      strongest:strings.filter(row => row.suggestedIntensity === highest).map(row => row.labelZh),
      distinctDirections:distinct(strings.flatMap(row => row.flavorIntent)),
      labelsOutsideClassic:labels.filter(label => !originalSix.includes(canonical(label))),
      observations:finalReply?.observedEmotions ?? [], proposedExpression:finalReply?.suggestionReason ?? null,
      allDistinctRationales:strings.length ? distinct(strings.map(row => canonical(row.rationale))).length === strings.length : null,
      rationaleLengths:strings.map(row => row.rationale.length),
    }
  })
  const usable = results.filter(r => r.count)
  const signatures = usable.map(r => r.labels.map(canonical).sort().join('|'))
  const flavorSignatures = usable.map(r => r.distinctDirections.slice().sort().join('|'))
  return {
    origin:records[0]?.source,
    completedSuggestions:usable.length, uniqueLabelSets:distinct(signatures).length,
    distinctLabels:distinct(usable.flatMap(r => r.labels.map(canonical))).length,
    uniqueFlavorDirectionSets:distinct(flavorSignatures).length,
    allClassicOnly:usable.length ? usable.every(r => r.labelsOutsideClassic.length === 0) : null,
    cases:results,
    semanticVerdict:'requires item-by-item review of the actual story, dialogue, labels and rationales',
  }
}
