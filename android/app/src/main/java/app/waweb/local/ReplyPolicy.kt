package app.waweb.local

data class PolicyConfig(
    val automationEnabled: Boolean,
    val directScope: String,
    val groupScope: String,
    val quietHours: Boolean,
    val selectedChatIds: Set<String> = emptySet(),
)

data class PolicyDecision(val allowed: Boolean, val reason: String)

/** Pure, hard send-layer policy. UI switches never bypass this decision. */
object QuietHours {
    fun isActive(start: String, end: String, minuteOfDay: Int? = null): Boolean {
        val startMinute = parse(start) ?: return false
        val endMinute = parse(end) ?: return false
        val now = minuteOfDay ?: java.util.Calendar.getInstance().let {
            it.get(java.util.Calendar.HOUR_OF_DAY) * 60 + it.get(java.util.Calendar.MINUTE)
        }
        if (startMinute == endMinute) return true
        return if (startMinute < endMinute) {
            now in startMinute until endMinute
        } else {
            now >= startMinute || now < endMinute
        }
    }

    private fun parse(value: String): Int? {
        val parts = value.split(':')
        val hour = parts.getOrNull(0)?.toIntOrNull() ?: return null
        val minute = parts.getOrNull(1)?.toIntOrNull() ?: return null
        if (hour !in 0..23 || minute !in 0..59) return null
        return hour * 60 + minute
    }
}

object ReplyPolicy {
    const val DEFAULT = "DEFAULT"
    const val ALWAYS = "ALWAYS"
    const val NEVER = "NEVER"

    fun decide(
        config: PolicyConfig,
        isGroup: Boolean,
        isKnownChat: Boolean,
        isMentioned: Boolean,
        chatMode: String,
        isChannel: Boolean = false,
        chatId: String = "",
    ): PolicyDecision {
        if (!config.automationEnabled) return PolicyDecision(false, "Automation is off")
        if (config.quietHours) return PolicyDecision(false, "Quiet hours are active")
        // Channel/newsletter automated sending is not enabled: WhatsApp's channel
        // send path is not verified for unattended replies.
        if (isChannel) return PolicyDecision(false, "Channel chats are not automated")
        if (chatMode == NEVER) return PolicyDecision(false, "AI is disabled for this chat")
        if (chatMode == ALWAYS) return PolicyDecision(true, "Chat override: always")

        val scope = if (isGroup) config.groupScope else config.directScope
        return when (scope) {
            "ALL" -> PolicyDecision(true, if (isGroup) "All groups" else "All direct chats")
            "NEW" -> if (!isGroup && !isKnownChat) {
                PolicyDecision(true, "New direct conversation")
            } else {
                PolicyDecision(false, "Not a new direct conversation")
            }
            "SELECTED" -> if (chatId.isNotBlank() && chatId in config.selectedChatIds) {
                PolicyDecision(true, "Chat is on the AI reply allowlist")
            } else {
                PolicyDecision(false, "Chat is not on the AI reply allowlist")
            }
            "MENTIONS" -> if (isGroup && isMentioned) {
                PolicyDecision(true, "Mentioned in group")
            } else {
                PolicyDecision(false, "Group mention required")
            }
            else -> PolicyDecision(false, "Scope is off")
        }
    }
}
