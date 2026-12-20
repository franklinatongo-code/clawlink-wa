package app.waweb.local
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.IBinder
import android.os.PowerManager
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/** Foreground text-to-speech playback for a conversation explicitly selected by the user. */
class NarrationService : Service(), TextToSpeech.OnInitListener {
    private var tts: TextToSpeech? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private val queue = ArrayDeque<JSONObject>()
    private var initialized = false
    private var finished = 0
    private var total = 0
    private var currentItem: JSONObject? = null
    private var currentUtteranceId: String? = null
    private var lastSpokenSender: String? = null
    private var paused = false
    private val prefs by lazy { getSharedPreferences(PREFS, Context.MODE_PRIVATE) }
    private val liveEnabled get() = prefs.getBoolean(KEY_LIVE, false)

    override fun onCreate() {
        super.onCreate()
        createChannel()
        startForeground(NOTIFICATION_ID, notification("Preparing narration…"))
        val power = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ClawLink:Narration").apply {
            setReferenceCounted(false)
            acquire(3 * 60 * 60 * 1000L)
        }
        tts = TextToSpeech(this, this)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) { stopNarration(); return START_NOT_STICKY }
        if (intent?.action == ACTION_PAUSE) { paused = true; currentUtteranceId = null; tts?.stop(); updateNotification("Narration paused"); return START_NOT_STICKY }
        if (intent?.action == ACTION_RESUME) { paused = false; updateNotification("Resuming narration"); speakCurrentOrNext(); return START_STICKY }
        if (intent?.action == ACTION_SKIP) { currentUtteranceId = null; tts?.stop(); currentItem = null; paused = false; speakNext(); return START_NOT_STICKY }
        if (intent?.action == ACTION_LIVE_ON) {
            prefs.edit().putBoolean(KEY_LIVE, true).apply()
            updateNotification("Live reading is on · waiting for incoming messages")
            return START_STICKY
        }
        if (intent?.action == ACTION_LIVE_OFF) {
            prefs.edit().putBoolean(KEY_LIVE, false).apply()
            if (queue.isEmpty()) stopSelf() else updateNotification("Finishing queued messages · live reading off")
            return START_NOT_STICKY
        }
        if (intent?.action == ACTION_ENQUEUE) {
            val item = runCatching { JSONObject(intent.getStringExtra(EXTRA_ITEM).orEmpty()) }.getOrNull()
            item?.let { addItem(it) }
            if (initialized) speakNext()
            return START_STICKY
        }
        if (intent?.action == ACTION_START) {
            val parsed = runCatching { JSONArray(intent.getStringExtra(EXTRA_ITEMS).orEmpty()) }.getOrNull()
            if (parsed == null || parsed.length() == 0 || parsed.length() > 400) { stopNarration(); return START_NOT_STICKY }
            // Keep the active message intact; append new requests behind it.
            if (currentItem == null) {
                queue.clear()
                lastSpokenSender = null
                finished = 0
                total = 0
            }
            for (i in 0 until parsed.length()) addItem(parsed.optJSONObject(i) ?: continue)
            updateNotification("Queued $total parts · ClawLink narration")
            if (initialized) speakNext()
        }
        return START_NOT_STICKY
    }

    override fun onInit(status: Int) {
        if (status != TextToSpeech.SUCCESS) { updateNotification("Speech engine unavailable"); stopNarration(); return }
        val engine = tts ?: return
        val language = engine.setLanguage(Locale.getDefault())
        if (language == TextToSpeech.LANG_MISSING_DATA || language == TextToSpeech.LANG_NOT_SUPPORTED) {
            updateNotification("Install a supported text-to-speech voice in Android settings")
            stopNarration()
            return
        }
        initialized = true
        engine.setSpeechRate(0.96f)
        engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) {}
            override fun onDone(utteranceId: String?) {
                if (paused || currentItem == null || utteranceId != currentUtteranceId) return
                currentUtteranceId = null
                completeCurrentItem(); finished++; speakNext()
            }
            @Deprecated("Deprecated in Java")
            override fun onError(utteranceId: String?) {
                if (paused || currentItem == null || utteranceId != currentUtteranceId) return
                currentUtteranceId = null; currentItem = null; finished++; speakNext()
            }
            override fun onError(utteranceId: String?, errorCode: Int) {
                if (paused || currentItem == null || utteranceId != currentUtteranceId) return
                currentUtteranceId = null; currentItem = null; finished++; speakNext()
            }
        })
        speakNext()
    }

    @Synchronized
    private fun speakCurrentOrNext() {
        if (!initialized || paused) return
        val item = currentItem ?: queue.removeFirstOrNull() ?: run { speakNext(); return }
        speakItem(item)
    }

    @Synchronized
    private fun speakNext() {
        if (!initialized || paused || currentItem != null) return
        val item = queue.removeFirstOrNull()
        if (item == null) {
            currentItem = null
            if (liveEnabled) updateNotification("Live reading is on · waiting for incoming messages")
            else {
                if (total > 0) updateNotification("Finished reading $finished parts")
                stopSelf()
            }
            return
        }
        currentItem = item
        speakItem(item)
    }

    private fun speakItem(item: JSONObject) {
        if (paused) return
        tts?.setPitch(when (item.optString("kind")) { "description" -> 1.20f; "outgoing" -> 1.07f; else -> 0.94f })
        updateNotification("Reading $finished of $total")
        val sender = item.optString("sender").trim()
        val body = item.optString("text").trim()
        val spokenText = if (sender.isBlank()) body else {
            val prefix = if (sender.equals(lastSpokenSender, ignoreCase = true)) "" else "$sender: "
            lastSpokenSender = sender
            prefix + body
        }
        val utteranceId = "clawlink-${System.nanoTime()}"
        currentUtteranceId = utteranceId
        val result = tts?.speak(spokenText, TextToSpeech.QUEUE_FLUSH, null, utteranceId)
        if (result == TextToSpeech.ERROR && currentUtteranceId == utteranceId) {
            currentUtteranceId = null; currentItem = null; finished++; speakNext()
        }
    }

    private fun notification(message: String): Notification {
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val stop = PendingIntent.getService(this, 1, Intent(this, NarrationService::class.java).setAction(ACTION_STOP), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val toggle = PendingIntent.getService(this, 2, Intent(this, NarrationService::class.java).setAction(if (paused) ACTION_RESUME else ACTION_PAUSE), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val skip = PendingIntent.getService(this, 3, Intent(this, NarrationService::class.java).setAction(ACTION_SKIP), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification).setContentTitle("ClawLink · Reading chat")
            .setContentText(message).setContentIntent(open).addAction(0, if (paused) "Resume" else "Pause", toggle).addAction(0, "Skip", skip).addAction(0, "Stop", stop)
            .setOngoing(true).setOnlyAlertOnce(true).setCategory(NotificationCompat.CATEGORY_TRANSPORT)
            .setPriority(NotificationCompat.PRIORITY_LOW).build()
    }

    private fun updateNotification(message: String) {
        getSystemService(NotificationManager::class.java).notify(NOTIFICATION_ID, notification(message))
    }

    private fun createChannel() {
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(CHANNEL_ID, "Chat narration", NotificationManager.IMPORTANCE_LOW).apply {
                description = "Playback progress and stop controls while ClawLink reads a chat"
                setShowBadge(false)
            })
    }

    private fun addItem(item: JSONObject) {
        val text = item.optString("text").trim().take(3500)
        if (text.isBlank() || queue.size >= 400) return
        val kind = item.optString("kind", "incoming").takeIf { it in setOf("incoming", "outgoing", "description") } ?: "incoming"
        queue.add(JSONObject().put("text", text).put("kind", kind)
            .put("sender", item.optString("sender").take(180))
            .put("id", item.optString("id")).put("chatId", item.optString("chatId")))
        total++
        updateNotification("Queued live message · $total total")
    }

    private fun completeCurrentItem() {
        val item = currentItem ?: return
        val id = item.optString("id")
        val chatId = item.optString("chatId")
        if (id.isNotBlank() && chatId.isNotBlank()) {
            runCatching { (application as ClawLinkApplication).store.markNarrationComplete(id, chatId) }
        }
        currentItem = null
    }

    private fun stopNarration() {
        prefs.edit().putBoolean(KEY_LIVE, false).apply()
        queue.clear()
        paused = false
        currentUtteranceId = null
        currentItem = null
        tts?.stop()
        stopSelf()
    }

    override fun onDestroy() {
        tts?.stop(); tts?.shutdown(); tts = null
        if (wakeLock?.isHeld == true) wakeLock?.release()
        wakeLock = null
        if (android.os.Build.VERSION.SDK_INT >= 24) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
        }
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        private const val CHANNEL_ID = "chat_narration"
        private const val NOTIFICATION_ID = 741
        private const val ACTION_START = "app.waweb.local.action.NARRATE"
        private const val ACTION_STOP = "app.waweb.local.action.STOP_NARRATION"
        private const val ACTION_PAUSE = "app.waweb.local.action.PAUSE_NARRATION"
        private const val ACTION_RESUME = "app.waweb.local.action.RESUME_NARRATION"
        private const val ACTION_SKIP = "app.waweb.local.action.SKIP_NARRATION"
        private const val ACTION_LIVE_ON = "app.waweb.local.action.LIVE_ON"
        private const val ACTION_LIVE_OFF = "app.waweb.local.action.LIVE_OFF"
        private const val ACTION_ENQUEUE = "app.waweb.local.action.ENQUEUE"
        private const val EXTRA_ITEMS = "narration_items"
        private const val EXTRA_ITEM = "narration_item"
        private const val PREFS = "clawlink_narration"
        private const val KEY_LIVE = "live_enabled"
        private const val KEY_CHAT_PREFIX = "chat_live:"
        fun start(context: Context, items: JSONArray) {
            val intent = Intent(context, NarrationService::class.java).setAction(ACTION_START).putExtra(EXTRA_ITEMS, items.toString())
            ContextCompat.startForegroundService(context, intent)
        }
        fun stop(context: Context) { context.startService(Intent(context, NarrationService::class.java).setAction(ACTION_STOP)) }
        fun control(context: Context, action: String) {
            val mapped = when (action) { "pause" -> ACTION_PAUSE; "resume" -> ACTION_RESUME; "skip" -> ACTION_SKIP; else -> return }
            context.startService(Intent(context, NarrationService::class.java).setAction(mapped))
        }
        fun setLive(context: Context, enabled: Boolean) {
            val action = if (enabled) ACTION_LIVE_ON else ACTION_LIVE_OFF
            if (enabled) ContextCompat.startForegroundService(context, Intent(context, NarrationService::class.java).setAction(action))
            else context.startService(Intent(context, NarrationService::class.java).setAction(action))
        }
        fun isLiveEnabled(context: Context): Boolean =
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_LIVE, false)
        fun setChatEnabled(context: Context, chatId: String, enabled: Boolean) {
            if (chatId.isBlank() || chatId.length > 300) return
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putBoolean(KEY_CHAT_PREFIX + chatId, enabled).apply()
        }
        fun enqueueIncoming(context: Context, item: JSONObject) {
            val chatId = item.optString("chatId")
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val overrideKey = KEY_CHAT_PREFIX + chatId
            val override = if (chatId.isNotBlank() && prefs.contains(overrideKey)) prefs.getBoolean(overrideKey, false) else null
            if (override != true && !(override == null && isLiveEnabled(context))) return
            val intent = Intent(context, NarrationService::class.java)
                .setAction(ACTION_ENQUEUE).putExtra(EXTRA_ITEM, item.toString())
            ContextCompat.startForegroundService(context, intent)
        }
    }
}
