package app.waweb.local

/**
 * Pure display-name and chat-summary merge rules shared by ChatStore and tests.
 * These helpers never invent names: they only preserve a real WhatsApp name
 * over generic or ID-derived fallbacks.
 */
object ChatNameResolver {
    private val NUMERIC = Regex("^\\+?\\d{7,}$")

    fun isGeneric(candidate: String): Boolean {
        val value = candidate.trim()
        return value.isBlank() || value.matches(NUMERIC) ||
            value == "WhatsApp contact" || value == "WhatsApp group"
    }

    fun safeDisplayName(chatId: String, candidate: String): String {
        val value = candidate.trim()
        val rawId = chatId.substringBefore('@')
        if (value.isNotBlank() && value != rawId && !value.contains('@') && (!value.matches(NUMERIC) || value.startsWith("+"))) return value
        return when {
            chatId.endsWith("@lid") -> "WhatsApp contact"
            chatId.endsWith("@s.whatsapp.net") && rawId.matches(Regex("^\\d{7,15}$")) -> "+$rawId"
            chatId.endsWith("@g.us") -> "WhatsApp group"
            else -> "WhatsApp contact"
        }
    }

    /**
     * Choose the name to store. A real existing name is never replaced by a
     * generic or ID-derived label (for example when message sync supplies only
     * the raw chat id); a real new WhatsApp name still replaces a generic one.
     */
    fun resolve(chatId: String, candidate: String, existing: String): String {
        val current = existing.trim()
        val next = safeDisplayName(chatId, candidate)
        return when {
            isGeneric(next) -> if (current.isNotBlank()) current else next
            !isGeneric(current) && current == next -> current
            else -> next
        }
    }
}

/** Chat-list summary fields must never move backwards when older messages sync in. */
object ChatSummary {
    fun shouldReplacePreview(currentTimestamp: Long, candidateTimestamp: Long): Boolean =
        currentTimestamp <= 0L || candidateTimestamp >= currentTimestamp

    fun latestTimestamp(currentTimestamp: Long, candidateTimestamp: Long): Long =
        if (candidateTimestamp > currentTimestamp) candidateTimestamp else currentTimestamp
}
