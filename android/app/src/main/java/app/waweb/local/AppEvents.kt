package app.waweb.local

import android.os.Handler
import android.os.Looper
import org.json.JSONObject
import java.util.concurrent.CopyOnWriteArraySet

fun interface AppEventListener {
    fun onEvent(type: String, payload: JSONObject)
}

object AppEvents {
    private val main = Handler(Looper.getMainLooper())
    private val listeners = CopyOnWriteArraySet<AppEventListener>()

    fun add(listener: AppEventListener) = listeners.add(listener)
    fun remove(listener: AppEventListener) = listeners.remove(listener)

    fun emit(type: String, payload: JSONObject = JSONObject()) {
        main.post {
            payload.putOpt("timestamp", System.currentTimeMillis())
            listeners.forEach { listener ->
                runCatching { listener.onEvent(type, payload) }
            }
        }
    }
}
