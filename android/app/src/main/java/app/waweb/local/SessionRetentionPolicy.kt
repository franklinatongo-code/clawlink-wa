package app.waweb.local

import org.json.JSONObject
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.random.Random

/**
 * Pure Kotlin session-retention rules mirroring the hardened Baileys lifecycle contract
 * for ClawLink v2's Android WebView engine (`app.waweb.local.WhatsAppEngine`).
 *
 * Copy into `app/src/main/java/app/waweb/local/SessionRetentionPolicy.kt`.
 */
object SessionRetentionPolicy {

    enum class Action {
        CONNECTED,
        FAST_RESTART,
        RETRY_BACKOFF,
        WAIT_UNPAIRED_GRACE,
        HALT_CONFLICT,
        CONFIRMED_LOGOUT,
        CONNECTING,
    }

    data class Decision(
        val action: Action,
        val uiState: String,
        val detail: String,
        val clearSession: Boolean,
        val haltReconnect: Boolean,
        val delayMs: Long = 0L,
    )

    data class SessionMetadata(
        val hasSession: Boolean,
        val lastConnectedAt: Long,
        val conflictHalted: Boolean,
        val version: Int = 1,
    ) {
        fun toJsonString(): String = JSONObject()
            .put("version", version)
            .put("hasSession", hasSession)
            .put("lastConnectedAt", lastConnectedAt)
            .put("conflictHalted", conflictHalted)
            .toString()

        companion object {
            fun parseWithFallback(
                primaryRaw: String?,
                backupRaw: String?,
                fallbackHasSession: Boolean = false,
                fallbackLastConnectedAt: Long = 0L,
            ): SessionMetadata {
                parseSingle(primaryRaw)?.let { return it }
                parseSingle(backupRaw)?.let { return it }
                return SessionMetadata(
                    hasSession = fallbackHasSession,
                    lastConnectedAt = fallbackLastConnectedAt,
                    conflictHalted = false,
                )
            }

            private fun parseSingle(raw: String?): SessionMetadata? {
                if (raw.isNullOrBlank()) return null
                return runCatching {
                    val obj = JSONObject(raw)
                    if (!obj.has("hasSession")) return null
                    SessionMetadata(
                        hasSession = obj.optBoolean("hasSession", false),
                        lastConnectedAt = obj.optLong("lastConnectedAt", 0L).coerceAtLeast(0L),
                        conflictHalted = obj.optBoolean("conflictHalted", false),
                        version = obj.optInt("version", 1),
                    )
                }.getOrNull()
            }
        }
    }

    /**
     * Tracks monotonic navigation/injection generations so late callbacks from a
     * replaced WebView load or renderer crash cannot mutate live session state.
     */
    class GenerationGuard {
        @Volatile
        private var current: Long = 0L

        @Synchronized
        fun next(): Long {
            current += 1L
            return current
        }

        fun current(): Long = current

        fun isCurrent(token: Long): Boolean = token == current
    }

    /**
     * Unlimited, bounded, jittered exponential backoff for transient drops.
     */
    fun computeBackoffMs(
        attempt: Int,
        baseMs: Long = 2_000L,
        maxMs: Long = 90_000L,
        jitterRatio: Double = 0.25,
        randomUnit: Double = Random.nextDouble(),
    ): Long {
        val safeBase = max(100L, baseMs)
        val safeMax = max(safeBase, maxMs)
        val safeJitter = jitterRatio.coerceIn(0.0, 0.5)
        val cappedAttempt = attempt.coerceIn(0, 20)
        val raw = min(safeMax.toDouble(), safeBase.toDouble() * 2.0.pow(cappedAttempt.toDouble()))
        val sample = randomUnit.coerceIn(0.0, 1.0)
        val factor = 1.0 + (sample * 2.0 - 1.0) * safeJitter
        val floor = max(100L, (safeBase * (1.0 - safeJitter)).toLong())
        return (raw * factor).toLong().coerceIn(floor, safeMax)
    }

    /**
     * Routes WhatsApp Web `Socket.state` changes safely without wiping stored sessions
     * on transient UNPAIRED frames during reloads or expired QR transitions.
     */
    fun routeSocketState(
        rawState: String,
        hasStoredSession: Boolean,
        conflictHalted: Boolean,
        unpairedSinceMs: Long,
        nowMs: Long,
        attempt: Int,
        unpairedGraceMs: Long = 12_000L,
        randomUnit: Double = Random.nextDouble(),
    ): Decision {
        val state = rawState.trim().uppercase()
        return when {
            state == "CONNECTED" || state == "OPEN" -> Decision(
                action = Action.CONNECTED,
                uiState = "CONNECTED",
                detail = "Linked and listening for messages",
                clearSession = false,
                haltReconnect = false,
            )

            state.contains("CONFLICT") -> Decision(
                action = Action.HALT_CONFLICT,
                uiState = "ERROR",
                detail = "WhatsApp opened elsewhere. Auto-reconnect paused; tap Reconnect to resume here.",
                clearSession = false,
                haltReconnect = true,
            )

            state == "RESTART" || state == "515" -> Decision(
                action = Action.FAST_RESTART,
                uiState = "CONNECTING",
                detail = "Restarting WhatsApp stream while preserving your session",
                clearSession = false,
                haltReconnect = false,
                delayMs = 300L,
            )

            state.contains("LOGGED_OUT") || state.contains("LOGOUT") || state == "TOS_BLOCK" || state == "SMB_TOS_BLOCK" -> Decision(
                action = Action.CONFIRMED_LOGOUT,
                uiState = "LOGGED_OUT",
                detail = "Scan the QR code to link WhatsApp",
                clearSession = true,
                haltReconnect = true,
            )

            state.contains("UNPAIRED") -> {
                if (!hasStoredSession) {
                    Decision(
                        action = Action.CONFIRMED_LOGOUT,
                        uiState = "LOGGED_OUT",
                        detail = "Scan the QR code to link WhatsApp",
                        clearSession = true,
                        haltReconnect = true,
                    )
                } else if (unpairedSinceMs > 0L && nowMs - unpairedSinceMs >= unpairedGraceMs) {
                    Decision(
                        action = Action.CONFIRMED_LOGOUT,
                        uiState = "LOGGED_OUT",
                        detail = "WhatsApp session expired. Scan the QR code to link again.",
                        clearSession = true,
                        haltReconnect = true,
                    )
                } else {
                    Decision(
                        action = Action.WAIT_UNPAIRED_GRACE,
                        uiState = "CONNECTING",
                        detail = "Verifying your saved WhatsApp session",
                        clearSession = false,
                        haltReconnect = false,
                        delayMs = 2_000L,
                    )
                }
            }

            conflictHalted -> Decision(
                action = Action.HALT_CONFLICT,
                uiState = "ERROR",
                detail = "WhatsApp opened elsewhere. Auto-reconnect paused; tap Reconnect to resume here.",
                clearSession = false,
                haltReconnect = true,
            )

            state == "OFFLINE" || state == "TIMEOUT" || state == "DISCONNECTED" || state == "PROXYBLOCK" -> Decision(
                action = Action.RETRY_BACKOFF,
                uiState = "OFFLINE",
                detail = "Waiting for a network connection",
                clearSession = false,
                haltReconnect = false,
                delayMs = computeBackoffMs(attempt = attempt, randomUnit = randomUnit),
            )

            else -> Decision(
                action = Action.CONNECTING,
                uiState = "CONNECTING",
                detail = if (hasStoredSession) "Restoring your WhatsApp session" else "Connecting in the background",
                clearSession = false,
                haltReconnect = false,
            )
        }
    }
}
