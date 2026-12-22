package app.waweb.local

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

/** Keeps the app-scoped WebView process alive without owning or recreating its storage. */
class SessionService : Service() {
    private val app by lazy { application as ClawLinkApplication }
    private var wakeLock: PowerManager.WakeLock? = null
    private val listener = AppEventListener { type, _ ->
        if (type == "state") updateNotification()
        if (type == "settings") applyPowerPolicy()
    }

    override fun onCreate() {
        super.onCreate()
        createChannel()
        startForegroundWithType(buildNotification())
        AppEvents.add(listener)
        applyPowerPolicy()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (!app.settings.current().backgroundSync) {
            stopSelf()
            return START_NOT_STICKY
        }
        app.engine.start()
        updateNotification()
        return START_STICKY
    }

    private fun startForegroundWithType(notification: Notification) {
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun buildNotification(): Notification {
        val open = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val state = app.engine.stateJson()
        val text = when (state?.optString("connection")) {
            "CONNECTED" -> "Linked · listening for messages"
            "OFFLINE" -> "Offline · reconnecting automatically"
            "LOGGED_OUT", "NOT_LINKED" -> "Open ClawLink to link WhatsApp"
            else -> "Keeping your WhatsApp session ready"
        }
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle("Clawlink V3.74")
            .setContentText(text)
            .setContentIntent(open)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
    }

    private fun updateNotification() {
        val manager = getSystemService(NotificationManager::class.java)
        manager.notify(NOTIFICATION_ID, buildNotification())
    }

    private fun createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "WhatsApp connection",
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = "Keeps ClawLink connected in the background"
                setShowBadge(false)
            }
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    @SuppressLint("WakelockTimeout")
    private fun applyPowerPolicy() {
        val settings = app.settings.current()
        val manager = getSystemService(Context.POWER_SERVICE) as PowerManager
        if (settings.backgroundSync && settings.wakeLock) {
            if (wakeLock == null) {
                wakeLock = manager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ClawLink:WhatsAppSession")
            }
            if (wakeLock?.isHeld == false) wakeLock?.acquire()
        } else if (wakeLock?.isHeld == true) {
            wakeLock?.release()
        }
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        app.engine.flushSession()
        super.onTaskRemoved(rootIntent)
    }

    override fun onTrimMemory(level: Int) {
        if (level >= TRIM_MEMORY_BACKGROUND) {
            app.engine.flushSession()
        }
        super.onTrimMemory(level)
    }

    override fun onDestroy() {
        app.engine.flushSession()
        AppEvents.remove(listener)
        if (wakeLock?.isHeld == true) wakeLock?.release()
        wakeLock = null
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        private const val CHANNEL_ID = "whatsapp_session"
        private const val NOTIFICATION_ID = 73

        fun start(context: Context) {
            val intent = Intent(context, SessionService::class.java)
            ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, SessionService::class.java))
        }
    }
}
