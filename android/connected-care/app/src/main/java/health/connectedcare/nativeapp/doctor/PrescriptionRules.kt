package health.connectedcare.nativeapp.doctor

private val NSAID_RE = Regex("nsaid|ibuprofen|diclofenac|aceclofenac|naproxen|ketorolac|piroxicam|indomethacin", RegexOption.IGNORE_CASE)
private val ANTICOAG_RE = Regex("warfarin|heparin|rivaroxaban|apixaban|clopidogrel|dabigatran", RegexOption.IGNORE_CASE)
private val ACE_INHIB_RE = Regex("ace inhibitor|enalapril|lisinopril|ramipril|captopril", RegexOption.IGNORE_CASE)
private val POTASSIUM_RE = Regex("potassium|spironolactone|amiloride|triamterene", RegexOption.IGNORE_CASE)

/** Minimal shape [computeInteractionWarnings] needs from a medicine line. */
data class MedForInteraction(val name: String, val generic: String, val drugClass: String? = null)

private fun classText(m: MedForInteraction) = "${m.generic} ${m.drugClass.orEmpty()} ${m.name}"

/** Rule-based interaction hints for the prescription editor (not a full DDI engine). */
fun computeInteractionWarnings(meds: List<MedForInteraction>): List<String> {
    if (meds.size < 2) return emptyList()
    val warnings = mutableListOf<String>()
    val genericRoots = mutableMapOf<String, String>()

    for (m in meds) {
        val g = m.generic.lowercase().trim()
        if (g.isBlank() || g == "—" || g.contains("custom")) continue
        val root = g.split(Regex("\\s+")).firstOrNull() ?: continue
        val existing = genericRoots[root]
        if (existing != null) {
            warnings += "Duplicate generic \"$root\" ($existing and ${m.name})"
        } else {
            genericRoots[root] = m.name
        }
    }

    val nsaids = meds.filter { NSAID_RE.containsMatchIn(classText(it)) }
    if (nsaids.size >= 2) warnings += "Multiple NSAID-class medicines — increased GI bleed risk"

    val hasAnticoag = meds.any { ANTICOAG_RE.containsMatchIn(classText(it)) }
    if (hasAnticoag && nsaids.isNotEmpty()) warnings += "NSAID with anticoagulant — elevated bleeding risk"

    val aceInhibitors = meds.filter { ACE_INHIB_RE.containsMatchIn(classText(it)) }
    val potassiumMeds = meds.filter { POTASSIUM_RE.containsMatchIn(classText(it)) }
    if (aceInhibitors.isNotEmpty() && potassiumMeds.isNotEmpty()) {
        warnings += "ACE inhibitor with potassium-affecting drug — monitor serum potassium"
    }

    return warnings.distinct()
}
