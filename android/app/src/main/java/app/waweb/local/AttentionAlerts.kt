package app.waweb.local

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import org.json.JSONArray

class AttentionAlerts(private val context: Context) {
    private val prefs = context.getSharedPreferences("clawlink_attention", Context.MODE_PRIVATE)
    private val manager = context.getSystemService(NotificationManager::class.java)

    fun inspect(messageId: String, chatId: String, chatName: String, text: String, isGroup: Boolean) {
        val settings = (context.applicationContext as ClawLinkApplication).settings.current()
        if (!settings.attentionEnabled || (isGroup && !settings.attentionGroups) || quietNow(settings)) return
        if (messageId.isBlank() || wasSeen(messageId)) return
        val finding = AttentionAnalyzer.analyze(text) ?: return
        remember(messageId)
        val serious = finding.level == "SERIOUS"
        val channelId = if (serious) "attention_serious" else "attention_needs"
        ensureChannels()
        val intent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra("attention_chat_id", chatId)
        }
        val pending = intent?.let { PendingIntent.getActivity(context, chatId.hashCode(), it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE) }
        val notification = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(if (serious) "Serious attention · $chatName" else "Needs attention · $chatName")
            .setContentText(finding.reason)
            .setStyle(NotificationCompat.BigTextStyle().bigText("${finding.reason}. Open ClawLink to review the conversation."))
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setAutoCancel(true).setOnlyAlertOnce(true)
            .apply { if (pending != null) setContentIntent(pending) }
            .build()
        manager.notify((messageId.hashCode() and 0x7fffffff), notification)
    }

    private fun wasSeen(id: String): Boolean = runCatching {
        val a = JSONArray(prefs.getString("seen", "[]"))
        (0 until a.length()).any { a.optString(it) == id }
    }.getOrDefault(false)

    private fun remember(id: String) {
        val old = runCatching { JSONArray(prefs.getString("seen", "[]")) }.getOrDefault(JSONArray())
        val next = JSONArray()
        for (i in (old.length() - 499).coerceAtLeast(0) until old.length()) next.put(old.optString(i))
        next.put(id)
        while (next.length() > 500) next.remove(0)
        prefs.edit().putString("seen", next.toString()).apply()
    }

    private fun quietNow(settings: AppSettings): Boolean {
        if (!settings.quietHours) return false
        val now = java.text.SimpleDateFormat("HH:mm", java.util.Locale.US).format(java.util.Date())
        val start = settings.quietStart; val end = settings.quietEnd
        return if (start <= end) now >= start && now < end else now >= start || now < end
    }

    private fun ensureChannels() {
        if (Build.VERSION.SDK_INT < 26) return
        manager.createNotificationChannel(NotificationChannel("attention_needs", "Needs attention", NotificationManager.IMPORTANCE_DEFAULT).apply { description = "Messages that may need a reply or follow-up" })
        manager.createNotificationChannel(NotificationChannel("attention_serious", "Serious attention", NotificationManager.IMPORTANCE_HIGH).apply { description = "Urgent messages that may need immediate review" })
    }
}
