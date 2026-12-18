package app.waweb.local

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action !in setOf(Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED)) return
        val settings = (context.applicationContext as ClawLinkApplication).settings.current()
        if (settings.backgroundSync) {
            // Some OEMs reject foreground-service starts at boot; the next app launch recovers safely.
            runCatching { SessionService.start(context) }
        }
    }
}
