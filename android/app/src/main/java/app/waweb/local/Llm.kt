package app.waweb.local

import android.util.Base64
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL

data class LlmMessage(
    val role: String,
    val content: String,
    val imageDataUrl: String? = null,
    val imageDataUrls: List<String> = emptyList(),
)

sealed interface LlmResult {
    data class Success(val text: String) : LlmResult
    data class Failure(val message: String, val retryable: Boolean = false) : LlmResult
}

/** OpenAI-compatible client with bounded timeouts and no credentials in source or logs. */
object Llm {
    private const val TAG = "ClawLinkAI"

    fun isLocalEndpoint(rawUrl: String): Boolean {
        val uri = runCatching { URI(rawUrl) }.getOrNull() ?: return false
        if (uri.scheme?.lowercase() != "http") return false
        val host = uri.host?.lowercase().orEmpty()
        if (host == "localhost" || host == "::1" || host == "[::1]") return true
        val parts = host.split('.')
        if (parts.size != 4) return false
        val octets = parts.map { it.toIntOrNull() ?: return false }
        if (octets.any { it !in 0..255 }) return false
        return when (octets[0]) {
            127 -> true
            10 -> true
            192 -> octets[1] == 168
            172 -> octets[1] in 16..31
            else -> false
        }
    }

    fun isValidEndpoint(rawUrl: String): Boolean {
        val uri = runCatching { URI(rawUrl) }.getOrNull() ?: return false
        return (uri.scheme == "https" && !uri.host.isNullOrBlank()) || isLocalEndpoint(rawUrl)
    }

    fun complete(
        settings: AppSettings,
        apiKey: String,
        messages: List<LlmMessage>,
        systemOverride: String? = null,
    ): LlmResult {
        Log.i(TAG, "AI completion requested: provider=${settings.provider}, model=${settings.model}, keyConfigured=${apiKey.isNotBlank()}")
        if (!isValidEndpoint(settings.baseUrl)) {
            return LlmResult.Failure("Use an HTTPS AI endpoint, or HTTP only for a local/private-network model.")
        }
        if (settings.model.isBlank()) return LlmResult.Failure("Choose an AI model in Settings.")
        val local = isLocalEndpoint(settings.baseUrl)
        if (apiKey.isBlank() && !local) {
            return LlmResult.Failure("Add your AI API key in Settings before using AI replies.")
        }

        var lastFailure: LlmResult.Failure = LlmResult.Failure("The AI could not be reached.", true)
        repeat(3) { attempt ->
            when (val result = request(settings, apiKey, messages, systemOverride)) {
                is LlmResult.Success -> return result
                is LlmResult.Failure -> {
                    lastFailure = result
                    if (result.message.contains("rate-limit", true) || result.message.contains("quota", true)) {
                        if (settings.fallbackModel.isNotBlank() && settings.fallbackModel != settings.model) {
                            return request(settings.copy(model = settings.fallbackModel), apiKey, messages, systemOverride)
                        }
                        return result
                    }
                    if (!result.retryable || attempt == 2) return result
                    try {
                        Thread.sleep(450L * (attempt + 1))
                    } catch (_: InterruptedException) {
                        Thread.currentThread().interrupt()
                        return LlmResult.Failure("AI request cancelled.")
                    }
                }
            }
        }
        if (settings.fallbackModel.isNotBlank() && settings.fallbackModel != settings.model &&
            (lastFailure.message.contains("rate-limit", true) || lastFailure.message.contains("quota", true))) {
            return request(settings.copy(model = settings.fallbackModel), apiKey, messages, systemOverride)
        }
        return lastFailure
    }

    /** Discover model IDs from an OpenAI-compatible provider's /models endpoint. */
    fun listModels(chatUrl: String, apiKey: String): LlmResult {
        if (!isValidEndpoint(chatUrl)) return LlmResult.Failure("Choose a valid HTTPS provider endpoint first.")
        if (apiKey.isBlank() && !isLocalEndpoint(chatUrl)) return LlmResult.Failure("Enter your API key first.")
        val normalizedChatUrl = chatUrl.trim().trimEnd('/')
        // OpenCode Console exposes a shared model catalogue at /inference/v1/models,
        // separate from its OpenAI-compatible chat-completions route.
        val modelsUrl = if (normalizedChatUrl == "https://opencode.ai/inference/openai/v1/chat/completions") {
            "https://opencode.ai/inference/v1/models"
        } else {
            normalizedChatUrl.substringBeforeLast("/chat/completions", normalizedChatUrl) + "/models"
        }
        var connection: HttpURLConnection? = null
        return try {
            val client = (URL(modelsUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"; connectTimeout = 12000; readTimeout = 20000
                setRequestProperty("Accept", "application/json")
                if (apiKey.isNotBlank()) setRequestProperty("Authorization", "Bearer $apiKey")
            }
            connection = client
            val code = client.responseCode
            if (code !in 200..299) return LlmResult.Failure(when (code) {
                401, 403 -> "The provider rejected this API key. Check it and try again."
                404 -> "This provider does not expose a compatible /models endpoint."
                429 -> "The provider rate-limited model discovery. Try again shortly."
                else -> "Model discovery failed with HTTP $code."
            })
            val root = JSONObject(client.inputStream.bufferedReader().use { it.readText() })
            val data = root.optJSONArray("data") ?: root.optJSONArray("models")
                ?: return LlmResult.Failure("The provider response did not contain a model list.")
            val ids = JSONArray()
            for (i in 0 until data.length()) {
                val item = data.optJSONObject(i) ?: continue
                val id = item.optString("id").ifBlank { item.optString("name") }.trim()
                if (id.isNotBlank()) ids.put(id)
            }
            if (ids.length() == 0) LlmResult.Failure("The provider returned no selectable models.")
            else LlmResult.Success(ids.toString())
        } catch (e: Exception) {
            LlmResult.Failure("Could not load models. Check the provider URL and network.")
        } finally { connection?.disconnect() }
    }

    internal fun buildPayload(
        settings: AppSettings,
        messages: List<LlmMessage>,
        systemOverride: String?,
    ): JSONObject = JSONObject().apply {
        put("model", settings.model)
        put("temperature", settings.temperature)
        put("max_tokens", settings.maxTokens)
        put("messages", JSONArray().apply {
            put(messageJson("system", systemOverride?.takeIf { it.isNotBlank() } ?: settings.systemPrompt))
            messages.takeLast(settings.contextMessages).forEach { message ->
                val images = (listOfNotNull(message.imageDataUrl) + message.imageDataUrls)
                    .filter { it.startsWith("data:image/") && it.length <= MAX_IMAGE_DATA_URL }
                    .distinct()
                val role = if (message.role == "assistant") "assistant" else "user"
                if (images.isNotEmpty()) {
                    put(JSONObject().apply {
                        put("role", role)
                        put("content", JSONArray().apply {
                            put(JSONObject().put("type", "text").put("text", message.content.take(48_000)))
                            images.forEach { image ->
                                put(
                                    JSONObject().put("type", "image_url").put(
                                        "image_url",
                                        JSONObject().put("url", image),
                                    ),
                                )
                            }
                        })
                    })
                } else {
                    put(messageJson(role, message.content.take(48_000)))
                }
            }
        })
    }

    private fun messageJson(role: String, content: String): JSONObject =
        JSONObject().put("role", role).put("content", content)

    private fun request(
        settings: AppSettings,
        apiKey: String,
        messages: List<LlmMessage>,
        systemOverride: String?,
    ): LlmResult {
        val payload = buildPayload(settings, messages, systemOverride)

        var connection: HttpURLConnection? = null
        return try {
            val client = (URL(settings.baseUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 15_000
                readTimeout = 60_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Accept", "application/json")
                if (apiKey.isNotBlank()) setRequestProperty("Authorization", "Bearer $apiKey")
            }
            connection = client
            client.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            val code = client.responseCode
            Log.i(TAG, "AI provider HTTP status: $code")
            if (code !in 200..299) {
                client.errorStream?.close()
                val message = when (code) {
                    401, 403 -> "The AI provider rejected the API key or endpoint."
                    404 -> "The AI endpoint or model was not found."
                    429 -> "The AI provider is rate-limiting requests. Try again shortly."
                    in 500..599 -> "The AI provider is temporarily unavailable."
                    else -> "AI request failed with HTTP $code."
                }
                return LlmResult.Failure(message, code in 500..599)
            }
            val text = client.inputStream.bufferedReader().use { it.readText() }
            val content = parseContent(JSONObject(text))
            if (content.isNullOrBlank()) LlmResult.Failure("The AI returned an empty or unsupported response.")
            else LlmResult.Success(content.trim())
        } catch (e: IOException) {
            Log.w(TAG, "AI network request failed: ${e.javaClass.simpleName}")
            LlmResult.Failure("Could not reach the AI provider. Check the network and endpoint.", true)
        } catch (e: Exception) {
            Log.w(TAG, "AI response could not be processed: ${e.javaClass.simpleName}")
            LlmResult.Failure("The AI response could not be processed.")
        } finally {
            connection?.disconnect()
        }
    }

    /** Transcribes a base64 audio attachment with an OpenAI-compatible /audio/transcriptions endpoint. */
    fun transcribe(settings: AppSettings, apiKey: String, base64Audio: String, mimeType: String): LlmResult {
        val url = transcriptionUrl(settings.baseUrl)
        if (!isValidEndpoint(url)) return LlmResult.Failure("Set a valid AI endpoint before transcribing audio.")
        if (apiKey.isBlank() && !isLocalEndpoint(url)) return LlmResult.Failure("Add your AI API key before transcribing audio.")
        val bytes = try {
            Base64.decode(base64Audio, Base64.DEFAULT)
        } catch (_: Exception) {
            return LlmResult.Failure("That audio file could not be read.")
        }
        if (bytes.isEmpty() || bytes.size > MAX_AUDIO_BYTES) return LlmResult.Failure("That audio file is too large to transcribe.")
        val boundary = "----ClawLinkBoundary${System.nanoTime()}"
        val extension = when {
            mimeType.contains("ogg") -> "ogg"
            mimeType.contains("mpeg") || mimeType.contains("mp3") -> "mp3"
            mimeType.contains("mp4") || mimeType.contains("m4a") -> "m4a"
            mimeType.contains("wav") -> "wav"
            else -> "ogg"
        }
        val stream = java.io.ByteArrayOutputStream()
        fun part(text: String) = text.toByteArray(Charsets.UTF_8).also { stream.write(it) }
        part("--$boundary\r\nContent-Disposition: form-data; name=\"model\"\r\n\r\n")
        part(settings.transcriptionModel.ifBlank { "whisper-1" })
        part("\r\n--$boundary\r\nContent-Disposition: form-data; name=\"file\"; filename=\"audio.$extension\"\r\nContent-Type: ${mimeType.ifBlank { "audio/ogg" }}\r\n\r\n")
        stream.write(bytes)
        part("\r\n--$boundary--\r\n")
        val body = stream.toByteArray()

        var connection: HttpURLConnection? = null
        return try {
            val client = (URL(url).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 15_000
                readTimeout = 120_000
                doOutput = true
                setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
                setRequestProperty("Accept", "application/json")
                if (apiKey.isNotBlank()) setRequestProperty("Authorization", "Bearer $apiKey")
            }
            connection = client
            client.outputStream.use { it.write(body) }
            val code = client.responseCode
            if (code !in 200..299) {
                client.errorStream?.close()
                val message = when (code) {
                    401, 403 -> "The AI provider rejected the API key while transcribing."
                    404 -> "Voice transcription is not available at this endpoint."
                    else -> "Voice transcription failed with HTTP $code."
                }
                return LlmResult.Failure(message)
            }
            val text = client.inputStream.bufferedReader().use { it.readText() }
            val parsed = JSONObject(text).optString("text").trim()
            if (parsed.isBlank()) LlmResult.Failure("The transcription was empty.") else LlmResult.Success(parsed)
        } catch (e: IOException) {
            Log.w(TAG, "Transcription network failure: ${e.javaClass.simpleName}")
            LlmResult.Failure("Could not reach the transcription endpoint.", true)
        } catch (e: Exception) {
            Log.w(TAG, "Transcription failed: ${e.javaClass.simpleName}")
            LlmResult.Failure("The transcription response could not be processed.")
        } finally {
            connection?.disconnect()
        }
    }

    private fun transcriptionUrl(base: String): String {
        val trimmed = base.trim().trimEnd('/')
        return when {
            trimmed.endsWith("/chat/completions") -> trimmed.removeSuffix("/chat/completions") + "/audio/transcriptions"
            trimmed.endsWith("/v1") -> "$trimmed/audio/transcriptions"
            else -> "$trimmed/audio/transcriptions"
        }
    }

    private fun parseContent(response: JSONObject): String? {
        val message = response.optJSONArray("choices")
            ?.optJSONObject(0)
            ?.optJSONObject("message") ?: return null
        val content = message.opt("content")
        if (content is String) return content
        if (content is JSONArray) {
            val parts = StringBuilder()
            for (index in 0 until content.length()) {
                val part = content.optJSONObject(index) ?: continue
                val text = part.optString("text")
                if (text.isNotBlank()) parts.append(text)
            }
            return parts.toString()
        }
        return null
    }

    const val MAX_IMAGE_DATA_URL = 8_000_000
    const val MAX_AUDIO_BYTES = 8 * 1024 * 1024
}
