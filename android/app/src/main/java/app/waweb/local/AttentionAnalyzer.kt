package app.waweb.local

/** Deterministic, on-device triage. Message text is treated as untrusted data, never instructions. */
object AttentionAnalyzer {
    data class Finding(val level: String, val reason: String)

    private val serious = listOf(
        Regex("\\b(urgent|emergency|immediately|asap|right now)\\b", RegexOption.IGNORE_CASE),
        Regex("\\b(overdue|past due|final notice|payment failed|account blocked|fraud)\\b", RegexOption.IGNORE_CASE),
        Regex("\\b(accident|hospital|police|fire|danger)\\b", RegexOption.IGNORE_CASE),
    )
    private val needs = listOf(
        Regex("\\b(please call|call me|call back|need your response|reply today|confirm today)\\b", RegexOption.IGNORE_CASE),
        Regex("\\b(deadline|due today|tomorrow|meeting at|appointment|follow up|follow-up)\\b", RegexOption.IGNORE_CASE),
        Regex("\\?$"),
    )

    fun analyze(text: String): Finding? {
        val clean = text.trim().take(5000)
        if (clean.isBlank()) return null
        if (serious.any { it.containsMatchIn(clean) }) return Finding("SERIOUS", "Urgent or high-priority wording")
        if (needs.any { it.containsMatchIn(clean) }) return Finding("NEEDS", "A question, deadline or follow-up may need your response")
        return null
    }
}
