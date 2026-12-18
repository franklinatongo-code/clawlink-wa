package app.waweb.local

import android.content.Context
import android.media.AudioAttributes
import android.media.SoundPool
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager

class SoundPlayer(private val context: Context) {
    private val pool = SoundPool.Builder()
        .setMaxStreams(3)
        .setAudioAttributes(
            AudioAttributes.Builder()
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT)
                .build(),
        )
        .build()
    private var incomingId = 0
    private var sentId = 0

    init {
        incomingId = runCatching { pool.load(context.assets.openFd("app/message-pop.mp3"), 1) }.getOrDefault(0)
        sentId = runCatching { pool.load(context.assets.openFd("app/sent-pop.mp3"), 1) }.getOrDefault(0)
    }

    fun incoming() {
        val settings = (context.applicationContext as ClawLinkApplication).settings.current()
        if (settings.messageSound && incomingId != 0) pool.play(incomingId, 0.8f, 0.8f, 1, 0, 1f)
        if (settings.vibration) vibrate()
    }

    fun sent() {
        val settings = (context.applicationContext as ClawLinkApplication).settings.current()
        if (settings.sentSound && sentId != 0) pool.play(sentId, 0.45f, 0.45f, 1, 0, 1f)
    }

    fun preview(kind: String) {
        val id = if (kind == "sent") sentId else incomingId
        if (id != 0) pool.play(id, 0.8f, 0.8f, 1, 0, 1f)
    }

    private fun vibrate() {
        val vibrator = if (Build.VERSION.SDK_INT >= 31) {
            (context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
        } else {
            @Suppress("DEPRECATION") context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        }
        if (Build.VERSION.SDK_INT >= 26) {
            vibrator.vibrate(VibrationEffect.createOneShot(55, VibrationEffect.DEFAULT_AMPLITUDE))
        } else {
            @Suppress("DEPRECATION") vibrator.vibrate(55)
        }
    }
}
