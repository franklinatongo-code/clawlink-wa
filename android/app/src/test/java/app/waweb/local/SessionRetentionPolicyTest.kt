package app.waweb.local

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Copy into `app/src/test/java/app/waweb/local/SessionRetentionPolicyTest.kt`
 * and run `./gradlew :app:testDebugUnitTest`.
 */
class SessionRetentionPolicyTest {

    @Test
    fun conflictHaltsAutoReconnectWithoutClearingSession() {
        val decision = SessionRetentionPolicy.routeSocketState(
            rawState = "CONFLICT",
            hasStoredSession = true,
            conflictHalted = false,
            unpairedSinceMs = 0L,
            nowMs = 10_000L,
            attempt = 0,
        )
        assertEquals(SessionRetentionPolicy.Action.HALT_CONFLICT, decision.action)
        assertEquals("ERROR", decision.uiState)
        assertFalse(decision.clearSession)
        assertTrue(decision.haltReconnect)
    }

    @Test
    fun transientUnpairedWaitsGraceWindowWhenSessionExists() {
        val first = SessionRetentionPolicy.routeSocketState(
            rawState = "UNPAIRED",
            hasStoredSession = true,
            conflictHalted = false,
            unpairedSinceMs = 1_000L,
            nowMs = 5_000L,
            attempt = 0,
            unpairedGraceMs = 12_000L,
        )
        assertEquals(SessionRetentionPolicy.Action.WAIT_UNPAIRED_GRACE, first.action)
        assertFalse(first.clearSession)

        val expired = SessionRetentionPolicy.routeSocketState(
            rawState = "UNPAIRED",
            hasStoredSession = true,
            conflictHalted = false,
            unpairedSinceMs = 1_000L,
            nowMs = 14_000L,
            attempt = 0,
            unpairedGraceMs = 12_000L,
        )
        assertEquals(SessionRetentionPolicy.Action.CONFIRMED_LOGOUT, expired.action)
        assertTrue(expired.clearSession)
    }

    @Test
    fun backoffIsBoundedAndHandlesHighAttemptCounts() {
        val low = SessionRetentionPolicy.computeBackoffMs(attempt = 0, baseMs = 2_000L, maxMs = 90_000L, jitterRatio = 0.25, randomUnit = 0.0)
        val high = SessionRetentionPolicy.computeBackoffMs(attempt = 500, baseMs = 2_000L, maxMs = 90_000L, jitterRatio = 0.25, randomUnit = 1.0)
        assertTrue(low in 1_500L..2_500L)
        assertEquals(90_000L, high)
    }

    @Test
    fun generationGuardRejectsStaleTokens() {
        val guard = SessionRetentionPolicy.GenerationGuard()
        val first = guard.next()
        val second = guard.next()
        assertFalse(guard.isCurrent(first))
        assertTrue(guard.isCurrent(second))
    }

    @Test
    fun metadataRecoversFromBackupWhenPrimaryIsCorrupt() {
        val backup = SessionRetentionPolicy.SessionMetadata(
            hasSession = true,
            lastConnectedAt = 123456789L,
            conflictHalted = false,
        ).toJsonString()
        val recovered = SessionRetentionPolicy.SessionMetadata.parseWithFallback(
            primaryRaw = "{corrupt-json",
            backupRaw = backup,
        )
        assertTrue(recovered.hasSession)
        assertEquals(123456789L, recovered.lastConnectedAt)
    }
}
