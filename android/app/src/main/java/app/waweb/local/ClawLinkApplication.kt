package app.waweb.local

import android.app.Application

class ClawLinkApplication : Application() {
    val settings: SettingsStore by lazy { SettingsStore(this) }
    val store: ChatStore by lazy { ChatStore(this) }
    val sounds: SoundPlayer by lazy { SoundPlayer(this) }
    val attention: AttentionAlerts by lazy { AttentionAlerts(this) }
    val engine: WhatsAppEngine by lazy { WhatsAppEngine(this) }
    val archive: SyncArchive by lazy { SyncArchive(this) }
}
