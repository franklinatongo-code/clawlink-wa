package app.waweb.local

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject

data class StoredMessage(
    val body: String,
    val sender: String,
    val fromMe: Boolean,
    val timestamp: Long,
    val type: String = "chat",
    val mediaDesc: String = "",
)

data class KeywordRule(
    val id: Long,
    val pattern: String,
    val matchType: String,
    val response: String,
)

data class ScheduledItem(
    val id: Long,
    val chatId: String,
    val body: String,
    val sendAt: Long,
)

class ChatStore(context: Context) : SQLiteOpenHelper(context, "clawlink.db", null, 11) {
    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """CREATE TABLE chats (
                id TEXT PRIMARY KEY NOT NULL,
                name TEXT NOT NULL DEFAULT '',
                is_group INTEGER NOT NULL DEFAULT 0,
                last_message TEXT NOT NULL DEFAULT '',
                last_timestamp INTEGER NOT NULL DEFAULT 0,
                unread INTEGER NOT NULL DEFAULT 0,
                ai_mode TEXT NOT NULL DEFAULT 'DEFAULT',
                custom_prompt TEXT NOT NULL DEFAULT '',
                known INTEGER NOT NULL DEFAULT 1,
                labels TEXT NOT NULL DEFAULT '',
                notes TEXT NOT NULL DEFAULT '',
                pinned INTEGER NOT NULL DEFAULT 0,
                muted INTEGER NOT NULL DEFAULT 0,
                lead_status TEXT NOT NULL DEFAULT 'NONE',
                avatar_data TEXT NOT NULL DEFAULT '',
                custom_avatar_data TEXT NOT NULL DEFAULT '',
                ai_context_enabled INTEGER NOT NULL DEFAULT 0
            )""",
        )
        db.execSQL(
            """CREATE TABLE messages (
                id TEXT PRIMARY KEY NOT NULL,
                chat_id TEXT NOT NULL,
                body TEXT NOT NULL DEFAULT '',
                sender TEXT NOT NULL DEFAULT '',
                timestamp INTEGER NOT NULL DEFAULT 0,
                from_me INTEGER NOT NULL DEFAULT 0,
                type TEXT NOT NULL DEFAULT 'chat',
                status TEXT NOT NULL DEFAULT '',
                quoted_id TEXT NOT NULL DEFAULT '',
                quoted_body TEXT NOT NULL DEFAULT '',
                quoted_sender TEXT NOT NULL DEFAULT '',
                reaction TEXT NOT NULL DEFAULT '',
                media_desc TEXT NOT NULL DEFAULT '',
                sender_id TEXT NOT NULL DEFAULT '',
                media_path TEXT NOT NULL DEFAULT '',
                media_mime TEXT NOT NULL DEFAULT '',
                filename TEXT NOT NULL DEFAULT '',
                narration_pending INTEGER NOT NULL DEFAULT 0
            )""",
        )
        db.execSQL(
            """CREATE TABLE contact_avatars (
                id TEXT PRIMARY KEY NOT NULL,
                avatar_data TEXT NOT NULL DEFAULT ''
            )""",
        )
        db.execSQL("CREATE INDEX messages_chat_time ON messages(chat_id, timestamp)")
        db.execSQL(
            """CREATE TABLE assistant (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                role TEXT NOT NULL,
                body TEXT NOT NULL,
                timestamp INTEGER NOT NULL
            )""",
        )
        db.execSQL(
            """CREATE TABLE quick_replies (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL DEFAULT '',
                body TEXT NOT NULL DEFAULT '',
                shortcut TEXT NOT NULL DEFAULT '',
                created_at INTEGER NOT NULL DEFAULT 0
            )""",
        )
        db.execSQL(
            """CREATE TABLE rules (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                pattern TEXT NOT NULL,
                match_type TEXT NOT NULL DEFAULT 'contains',
                response TEXT NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 1,
                created_at INTEGER NOT NULL DEFAULT 0
            )""",
        )
        db.execSQL(
            """CREATE TABLE scheduled (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                chat_id TEXT NOT NULL,
                body TEXT NOT NULL,
                send_at INTEGER NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                created_at INTEGER NOT NULL DEFAULT 0
            )""",
        )
        db.execSQL(
            """CREATE TABLE ai_selected (
                chat_id TEXT PRIMARY KEY NOT NULL,
                created_at INTEGER NOT NULL DEFAULT 0
            )""",
        )
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        if (oldVersion < 2) {
            runCatching {
                db.execSQL("ALTER TABLE chats ADD COLUMN labels TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE chats ADD COLUMN notes TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE chats ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0")
                db.execSQL("ALTER TABLE chats ADD COLUMN muted INTEGER NOT NULL DEFAULT 0")
                db.execSQL("ALTER TABLE chats ADD COLUMN lead_status TEXT NOT NULL DEFAULT 'NONE'")
                db.execSQL("ALTER TABLE messages ADD COLUMN status TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE messages ADD COLUMN quoted_id TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE messages ADD COLUMN quoted_body TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE messages ADD COLUMN quoted_sender TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE messages ADD COLUMN reaction TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE messages ADD COLUMN media_desc TEXT NOT NULL DEFAULT ''")
            }
            runCatching {
                db.execSQL(
                    """CREATE TABLE IF NOT EXISTS quick_replies (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        title TEXT NOT NULL DEFAULT '',
                        body TEXT NOT NULL DEFAULT '',
                        shortcut TEXT NOT NULL DEFAULT '',
                        created_at INTEGER NOT NULL DEFAULT 0
                    )""",
                )
                db.execSQL(
                    """CREATE TABLE IF NOT EXISTS rules (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        pattern TEXT NOT NULL,
                        match_type TEXT NOT NULL DEFAULT 'contains',
                        response TEXT NOT NULL,
                        enabled INTEGER NOT NULL DEFAULT 1,
                        created_at INTEGER NOT NULL DEFAULT 0
                    )""",
                )
                db.execSQL(
                    """CREATE TABLE IF NOT EXISTS scheduled (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        chat_id TEXT NOT NULL,
                        body TEXT NOT NULL,
                        send_at INTEGER NOT NULL,
                        status TEXT NOT NULL DEFAULT 'pending',
                        created_at INTEGER NOT NULL DEFAULT 0
                    )""",
                )
            }
        }
        if (oldVersion < 3) {
            db.execSQL("ALTER TABLE chats ADD COLUMN avatar_data TEXT NOT NULL DEFAULT ''")
        }
        if (oldVersion < 4) {
            db.execSQL("UPDATE messages SET body = '', type = 'image', media_desc = 'Photo attachment' WHERE length(body) > 1200 AND substr(body, 1, 4) = '/9j/'")
            db.execSQL("UPDATE chats SET last_message = 'Photo attachment' WHERE length(last_message) > 1200 AND substr(last_message, 1, 4) = '/9j/'")
        }
        if (oldVersion < 5) {
            db.execSQL("UPDATE messages SET body = '', type = 'image', media_desc = 'Photo attachment' WHERE length(body) > 40 AND substr(body, 1, 4) = '/9j/'")
            db.execSQL("UPDATE chats SET last_message = 'Photo attachment' WHERE length(last_message) > 40 AND substr(last_message, 1, 4) = '/9j/'")
        }
        if (oldVersion < 11) {
            db.execSQL("ALTER TABLE chats ADD COLUMN custom_avatar_data TEXT NOT NULL DEFAULT ''")
        }
        if (oldVersion < 6) {
            runCatching {
                db.execSQL("ALTER TABLE messages ADD COLUMN sender_id TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE messages ADD COLUMN media_path TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE messages ADD COLUMN media_mime TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE messages ADD COLUMN filename TEXT NOT NULL DEFAULT ''")
            }
            db.execSQL(
                """CREATE TABLE IF NOT EXISTS contact_avatars (
                    id TEXT PRIMARY KEY NOT NULL,
                    avatar_data TEXT NOT NULL DEFAULT ''
                )""",
            )
        }
        if (oldVersion < 9) {
            db.execSQL("ALTER TABLE messages ADD COLUMN narration_pending INTEGER NOT NULL DEFAULT 0")
        }
        if (oldVersion < 10) {
            db.execSQL("ALTER TABLE chats ADD COLUMN ai_context_enabled INTEGER NOT NULL DEFAULT 0")
        }
        if (oldVersion < 8) {
            db.execSQL(
                """CREATE TABLE IF NOT EXISTS ai_selected (
                    chat_id TEXT PRIMARY KEY NOT NULL,
                    created_at INTEGER NOT NULL DEFAULT 0
                )""",
            )
        }
    }

    @Synchronized
    fun isKnownChat(chatId: String): Boolean = readableDatabase.query(
        "chats", arrayOf("known"), "id = ?", arrayOf(chatId),
        null, null, null,
    ).use { it.moveToFirst() && it.getInt(0) == 1 }

    @Synchronized
    fun chatMode(chatId: String): String = chatString(chatId, "ai_mode") ?: ReplyPolicy.DEFAULT

    @Synchronized
    fun chatPrompt(chatId: String): String = chatString(chatId, "custom_prompt").orEmpty()

    @Synchronized
    fun chatLeadStatus(chatId: String): String = chatString(chatId, "lead_status") ?: "NONE"

    private fun chatString(chatId: String, column: String): String? = readableDatabase.query(
        "chats", arrayOf(column), "id = ?", arrayOf(chatId), null, null, null,
    ).use { if (it.moveToFirst()) it.getString(0) else null }

    @Synchronized
    fun upsertChat(
        chatId: String,
        name: String,
        isGroup: Boolean,
        lastMessage: String = "",
        timestamp: Long = 0L,
        unread: Int? = null,
    ) {
        val db = writableDatabase
        val existing = readableDatabase.query(
            "chats", arrayOf("name", "last_timestamp"), "id = ?", arrayOf(chatId), null, null, null,
        ).use {
            if (it.moveToFirst()) Pair(it.getString(0).orEmpty(), it.getLong(1)) else null
        }
        val resolvedName = ChatNameResolver.resolve(chatId, name, existing?.first.orEmpty())
        val currentTimestamp = existing?.second ?: 0L
        val values = ContentValues().apply {
            put("name", resolvedName)
            put("is_group", if (isGroup) 1 else 0)
            // A stale snapshot must not rewind the chat-list preview or ordering.
            if (lastMessage.isNotEmpty() && ChatSummary.shouldReplacePreview(currentTimestamp, timestamp)) {
                put("last_message", lastMessage.take(8_000))
            }
            if (timestamp > 0) put("last_timestamp", ChatSummary.latestTimestamp(currentTimestamp, timestamp))
            unread?.let { put("unread", it.coerceAtLeast(0)) }
            put("known", 1)
        }
        val updated = db.update("chats", values, "id = ?", arrayOf(chatId))
        if (updated == 0) {
            values.put("id", chatId)
            db.insertWithOnConflict("chats", null, values, SQLiteDatabase.CONFLICT_IGNORE)
        }
    }

    @Synchronized
    fun insertIncoming(
        id: String,
        chatId: String,
        chatName: String,
        body: String,
        sender: String,
        timestamp: Long,
        isGroup: Boolean,
        type: String,
        quotedId: String = "",
        quotedBody: String = "",
        quotedSender: String = "",
        mediaDesc: String = "",
        senderId: String = "",
    ): Boolean = insertMessage(
        id, chatId, chatName, body, sender, timestamp, false, isGroup, type, true,
        "", quotedId, quotedBody, quotedSender, mediaDesc, senderId,
    )

    @Synchronized
    fun insertSynced(
        id: String,
        chatId: String,
        body: String,
        sender: String,
        timestamp: Long,
        fromMe: Boolean,
        isGroup: Boolean,
        type: String,
        status: String = "",
        quotedId: String = "",
        quotedBody: String = "",
        quotedSender: String = "",
        mediaDesc: String = "",
        senderId: String = "",
    ): Boolean = insertMessage(
        id, chatId, chatId.substringBefore('@'), body, sender, timestamp, fromMe, isGroup, type, false,
        status, quotedId, quotedBody, quotedSender, mediaDesc, senderId,
    )

    @Synchronized
    fun insertOutgoing(
        id: String,
        chatId: String,
        body: String,
        timestamp: Long = System.currentTimeMillis(),
        status: String = "sent",
        quotedId: String = "",
        quotedBody: String = "",
        quotedSender: String = "",
        type: String = "chat",
    ): Boolean = insertMessage(
        id, chatId, chatId.substringBefore('@'), body, "Me", timestamp,
        true, chatId.endsWith("@g.us"), type, false,
        status, quotedId, quotedBody, quotedSender, "", "",
    )

    private fun insertMessage(
        id: String,
        chatId: String,
        chatName: String,
        body: String,
        sender: String,
        timestamp: Long,
        fromMe: Boolean,
        isGroup: Boolean,
        type: String,
        incrementUnread: Boolean,
        status: String,
        quotedId: String,
        quotedBody: String,
        quotedSender: String,
        mediaDesc: String,
        senderId: String = "",
    ): Boolean {
        if (id.isBlank() || chatId.isBlank()) return false
        val db = writableDatabase
        db.beginTransaction()
        return try {
            val values = ContentValues().apply {
                put("id", id)
                put("chat_id", chatId)
                put("body", body.take(64_000))
                put("sender", sender.take(500))
                put("timestamp", timestamp)
                put("from_me", if (fromMe) 1 else 0)
                put("type", type.take(40))
                put("status", status.take(20))
                put("quoted_id", quotedId.take(300))
                put("quoted_body", quotedBody.take(8_000))
                put("quoted_sender", quotedSender.take(300))
                put("media_desc", mediaDesc.take(8_000))
                put("sender_id", senderId.take(300))
                put("narration_pending", if (incrementUnread && !fromMe) 1 else 0)
            }
            val inserted = db.insertWithOnConflict(
                "messages", null, values, SQLiteDatabase.CONFLICT_IGNORE,
            ) != -1L
            if (!inserted) {
                // A later sync can refine sender identity or media labels for an
                // already stored message. Keep the original body and timestamp.
                val updates = ContentValues()
                if (senderId.isNotBlank()) updates.put("sender_id", senderId.take(300))
                if (sender.isNotBlank() && sender != chatId && !sender.endsWith("@g.us")) updates.put("sender", sender.take(500))
                if (mediaDesc.isNotBlank()) updates.put("media_desc", mediaDesc.take(8_000))
                if (updates.size() > 0) db.update("messages", updates, "id = ? AND chat_id = ?", arrayOf(id, chatId))
            }
            if (inserted) {
                val existing = readableDatabase.query(
                    "chats", arrayOf("name", "last_timestamp"), "id = ?", arrayOf(chatId), null, null, null,
                ).use {
                    if (it.moveToFirst()) Pair(it.getString(0).orEmpty(), it.getLong(1)) else null
                }
                val currentTimestamp = existing?.second ?: 0L
                val chatValues = ContentValues().apply {
                    val resolvedName = ChatNameResolver.resolve(chatId, chatName, existing?.first.orEmpty())
                    if (resolvedName.isNotBlank()) put("name", resolvedName)
                    put("is_group", if (isGroup) 1 else 0)
                    // Only a message at least as new as the current summary may
                    // replace it. Older synced/history messages leave the chat
                    // list preview and ordering untouched.
                    if (ChatSummary.shouldReplacePreview(currentTimestamp, timestamp)) {
                        put("last_message", body.take(8_000).ifBlank { mediaLabel(type) })
                        put("last_timestamp", timestamp)
                    }
                    put("known", 1)
                    if (!incrementUnread || fromMe) put("unread", 0)
                }
                if (existing != null) {
                    if (incrementUnread && !fromMe) {
                        db.execSQL("UPDATE chats SET unread = unread + 1 WHERE id = ?", arrayOf(chatId))
                    }
                    db.update("chats", chatValues, "id = ?", arrayOf(chatId))
                } else {
                    chatValues.put("id", chatId)
                    chatValues.put("unread", if (incrementUnread && !fromMe) 1 else 0)
                    db.insertWithOnConflict("chats", null, chatValues, SQLiteDatabase.CONFLICT_IGNORE)
                }
            }
            db.setTransactionSuccessful()
            inserted
        } finally {
            db.endTransaction()
        }
    }

    @Synchronized
    fun setChatMode(chatId: String, mode: String) {
        ensureChat(chatId)
        writableDatabase.execSQL(
            "UPDATE chats SET ai_mode = ? WHERE id = ?",
            arrayOf(if (mode in setOf("DEFAULT", "ALWAYS", "NEVER")) mode else "DEFAULT", chatId),
        )
    }

    @Synchronized
    fun setChatPrompt(chatId: String, prompt: String) {
        ensureChat(chatId)
        writableDatabase.execSQL(
            "UPDATE chats SET custom_prompt = ? WHERE id = ?",
            arrayOf(prompt.take(4_000), chatId),
        )
    }

    @Synchronized
    fun updateChatMeta(chatId: String, json: JSONObject) {
        ensureChat(chatId)
        val values = ContentValues()
        if (json.has("labels")) {
            val labels = when (val raw = json.opt("labels")) {
                is JSONArray -> (0 until raw.length()).map { raw.optString(it).trim() }.filter { it.isNotEmpty() }
                else -> json.optString("labels").split(',').map { it.trim() }.filter { it.isNotEmpty() }
            }.distinctBy { it.lowercase() }.take(12)
            values.put("labels", labels.joinToString(", ").take(400))
        }
        if (json.has("notes")) values.put("notes", json.optString("notes").take(4_000))
        if (json.has("aiContextEnabled")) values.put("ai_context_enabled", if (json.optBoolean("aiContextEnabled")) 1 else 0)
        if (json.has("pinned")) values.put("pinned", if (json.optBoolean("pinned")) 1 else 0)
        if (json.has("muted")) values.put("muted", if (json.optBoolean("muted")) 1 else 0)
        if (json.has("leadStatus")) {
            val status = json.optString("leadStatus").uppercase()
            values.put("lead_status", if (status in LEAD_STAGES) status else "NONE")
        }
        if (values.size() > 0) writableDatabase.update("chats", values, "id = ?", arrayOf(chatId))
    }

    @Synchronized
    fun aiContactContext(chatId: String): String {
        if (chatId.isBlank()) return ""
        readableDatabase.query("chats", arrayOf("ai_context_enabled", "labels", "notes"), "id = ?", arrayOf(chatId), null, null, null).use { c ->
            if (!c.moveToFirst()) return ""
            return ContactProfileContext.build(c.getInt(0) == 1, c.getString(1), c.getString(2))
        }
    }

    @Synchronized
    fun markRead(chatId: String) {
        writableDatabase.execSQL("UPDATE chats SET unread = 0 WHERE id = ?", arrayOf(chatId))
    }

    @Synchronized
    fun pendingNarrationJson(chatId: String, limit: Int = 400): JSONArray {
        val result = JSONArray()
        if (chatId.isBlank()) return result
        readableDatabase.rawQuery(
            "SELECT id, body, sender, type, media_desc FROM messages WHERE chat_id = ? AND from_me = 0 AND narration_pending = 1 ORDER BY timestamp ASC LIMIT ?",
            arrayOf(chatId, limit.coerceIn(1, 400).toString()),
        ).use { cursor ->
            while (cursor.moveToNext()) {
                val type = cursor.getString(3).orEmpty()
                val text = when (type) {
                    "sticker" -> cursor.getString(4).orEmpty().ifBlank { "Sticker" }
                    "image" -> cursor.getString(4).orEmpty().ifBlank { "Photo" }
                    "video" -> cursor.getString(4).orEmpty().ifBlank { "Video" }
                    "ptt" -> cursor.getString(4).orEmpty().ifBlank { "Voice message" }
                    "audio" -> cursor.getString(4).orEmpty().ifBlank { "Audio" }
                    else -> cursor.getString(1).orEmpty()
                }
                if (text.isNotBlank()) result.put(JSONObject()
                    .put("id", cursor.getString(0))
                    .put("chatId", chatId)
                    .put("sender", cursor.getString(2).orEmpty())
                    .put("text", text)
                    .put("kind", if (type in setOf("sticker", "image", "video", "ptt", "audio")) "description" else "incoming"))
            }
        }
        return result
    }

    @Synchronized
    fun markNarrationComplete(messageId: String, chatId: String): Boolean {
        if (messageId.isBlank() || chatId.isBlank()) return false
        val db = writableDatabase
        val values = ContentValues().apply { put("narration_pending", 0) }
        val changed = db.update("messages", values,
            "id = ? AND chat_id = ? AND narration_pending = 1 AND from_me = 0",
            arrayOf(messageId, chatId))
        if (changed > 0) db.execSQL("UPDATE chats SET unread = CASE WHEN unread > 0 THEN unread - 1 ELSE 0 END WHERE id = ?", arrayOf(chatId))
        return changed > 0
    }

    private fun ensureChat(chatId: String) {
        if (chatId.isBlank()) return
        writableDatabase.execSQL(
            "INSERT OR IGNORE INTO chats(id, name, is_group, known) VALUES(?, ?, ?, 1)",
            arrayOf(chatId, ChatNameResolver.safeDisplayName(chatId, ""), if (chatId.endsWith("@g.us")) 1 else 0),
        )
    }

    /** Replace the native AI reply allowlist used by ReplyPolicy SELECTED scope. */
    @Synchronized
    fun setSelectedChats(chatIds: List<String>) {
        val db = writableDatabase
        db.beginTransaction()
        try {
            db.delete("ai_selected", null, null)
            val now = System.currentTimeMillis()
            chatIds.forEach { id ->
                val values = ContentValues().apply {
                    put("chat_id", id)
                    put("created_at", now)
                }
                db.insertWithOnConflict("ai_selected", null, values, SQLiteDatabase.CONFLICT_IGNORE)
            }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    @Synchronized
    fun selectedChatIds(): Set<String> {
        val result = linkedSetOf<String>()
        readableDatabase.query("ai_selected", arrayOf("chat_id"), null, null, null, null, "created_at ASC, chat_id ASC").use { c ->
            while (c.moveToNext()) c.getString(0)?.let(result::add)
        }
        return result
    }

    @Synchronized
    fun updateChatAvatar(chatId: String, dataUrl: String): Boolean {
        val safeImage = dataUrl.startsWith("data:image/jpeg;base64,") || dataUrl.startsWith("data:image/png;base64,") || dataUrl.startsWith("data:image/webp;base64,")
        val safeWhatsAppUrl = dataUrl.startsWith("https://pps.whatsapp.net/") || dataUrl.startsWith("https://mmg.whatsapp.net/")
        if (chatId.isBlank() || chatId.length > 300 || dataUrl.length > 600_000 || !(safeImage || safeWhatsAppUrl)) return false
        ensureChat(chatId)
        val values = ContentValues().apply { put("avatar_data", dataUrl) }
        return writableDatabase.update("chats", values, "id = ? AND custom_avatar_data = ''", arrayOf(chatId)) > 0
    }

    @Synchronized
    fun setCustomChatAvatar(chatId: String, dataUrl: String): Boolean {
        val safeImage = dataUrl.startsWith("data:image/jpeg;base64,") || dataUrl.startsWith("data:image/png;base64,") || dataUrl.startsWith("data:image/webp;base64,")
        if (chatId.isBlank() || chatId.length > 300 || dataUrl.length > 600_000 || !safeImage) return false
        ensureChat(chatId)
        val values = ContentValues().apply { put("custom_avatar_data", dataUrl) }
        return writableDatabase.update("chats", values, "id = ?", arrayOf(chatId)) > 0
    }

    @Synchronized
    fun clearCustomChatAvatar(chatId: String): Boolean {
        if (chatId.isBlank() || chatId.length > 300) return false
        val values = ContentValues().apply { put("custom_avatar_data", "") }
        return writableDatabase.update("chats", values, "id = ?", arrayOf(chatId)) > 0
    }

    @Synchronized
    fun chatCount(): Int = readableDatabase.rawQuery("SELECT COUNT(*) FROM chats", null).use { cursor ->
        if (cursor.moveToFirst()) cursor.getInt(0) else 0
    }

    @Synchronized
    fun chatsJson(): JSONArray {
        val array = JSONArray()
        readableDatabase.query(
            "chats",
            arrayOf(
                "id", "name", "is_group", "last_message", "last_timestamp", "unread", "ai_mode", "custom_prompt",
                "labels", "notes", "pinned", "muted", "lead_status", "avatar_data", "ai_context_enabled", "custom_avatar_data",
            ),
            null, null, null, null, "pinned DESC, last_timestamp DESC, name COLLATE NOCASE",
        ).use { cursor ->
            while (cursor.moveToNext()) {
                array.put(JSONObject().apply {
                    val chatId = cursor.getString(0).orEmpty()
                    put("id", chatId)
                    put("name", ChatNameResolver.safeDisplayName(chatId, cursor.getString(1).orEmpty()))
                    put("isGroup", cursor.getInt(2) == 1)
                    put("lastMessage", cursor.getString(3))
                    put("timestamp", cursor.getLong(4))
                    put("unread", cursor.getInt(5))
                    put("aiMode", cursor.getString(6))
                    put("customPrompt", cursor.getString(7))
                    put("labels", cursor.getString(8))
                    put("notes", cursor.getString(9))
                    put("pinned", cursor.getInt(10) == 1)
                    put("muted", cursor.getInt(11) == 1)
                    put("leadStatus", cursor.getString(12).ifBlank { "NONE" })
                    put("avatarData", cursor.getString(15).takeIf { !it.isNullOrBlank() } ?: cursor.getString(13).orEmpty())
                    put("customAvatar", !cursor.getString(15).isNullOrBlank())
                    put("aiContextEnabled", cursor.getInt(14) == 1)
                })
            }
        }
        return array
    }

    @Synchronized
    fun messagesJson(
        chatId: String,
        limit: Int = 220,
        beforeTimestamp: Long? = null,
        beforeRowId: Long? = null,
    ): JSONArray {
        val array = JSONArray()
        if (chatId.isBlank() || chatId.length > 300) return array
        val limitClause = if (limit <= 0 && beforeTimestamp == null) "" else " LIMIT ${limit.coerceIn(1, 220)}"
        val beforeClause = if (beforeTimestamp != null && beforeRowId != null) {
            " AND (timestamp < ? OR (timestamp = ? AND rowid < ?))"
        } else ""
        val queryArgs = if (beforeTimestamp != null && beforeRowId != null) {
            arrayOf(chatId, beforeTimestamp.toString(), beforeTimestamp.toString(), beforeRowId.toString())
        } else {
            arrayOf(chatId)
        }
        readableDatabase.rawQuery(
            """SELECT id, body, sender, timestamp, from_me, type, status, quoted_id, quoted_body,
                      quoted_sender, reaction, media_desc, sender_id, media_path, media_mime, filename,
                      (SELECT avatar_data FROM contact_avatars WHERE contact_avatars.id = messages.sender_id) AS sender_avatar,
                      rowid AS cursor
               FROM messages
               WHERE chat_id = ?$beforeClause
                 AND type NOT IN ('gp2','protocol','e2e_notification','notification_template','notification',
                                  'message_history_notice','group-history','album','ciphertext','ciphertext_v2',
                                  'revoked','poll_creation','poll_result_snapshot','rich_response','call_log',
                                  'sender_key_distribution','payment','product','order','buttons_response',
                                  'template_button_reply','scheduled_call','call')
               ORDER BY timestamp DESC, rowid DESC$limitClause""",
            queryArgs,
        ).use { cursor ->
            val rows = mutableListOf<JSONObject>()
            while (cursor.moveToNext()) {
                val rawType = cursor.getString(5).orEmpty()
                val rawBody = cursor.getString(1).orEmpty().trim()
                // Skip contentless internal/unknown message types instead of
                // surfacing them as a bare "File" placeholder.
                if (rawType == "unknown" && rawBody.isEmpty()) continue
                if (rawType == "chat" && rawBody.isEmpty()) continue
                val mediaFile = cursor.getString(13).orEmpty()
                rows.add(JSONObject().apply {
                    put("id", cursor.getString(0))
                    put("body", cursor.getString(1))
                    val rawSender = cursor.getString(2).orEmpty()
                    val senderId = cursor.getString(12).orEmpty()
                    val senderLooksLikeId = rawSender.contains('@') || rawSender.matches(Regex("^\\+?\\d{7,}$"))
                    val senderLabel = if (senderLooksLikeId) {
                        val safePhone = ChatNameResolver.safeDisplayName(senderId, "")
                        when {
                            safePhone.startsWith("+") -> safePhone
                            chatId.endsWith("@g.us") -> "Group member"
                            else -> "Unknown contact"
                        }
                    } else rawSender
                    put("sender", senderLabel)
                    put("timestamp", cursor.getLong(3))
                    put("fromMe", cursor.getInt(4) == 1)
                    put("type", cursor.getString(5))
                    put("status", cursor.getString(6))
                    put("quotedId", cursor.getString(7))
                    put("quotedBody", cursor.getString(8))
                    put("quotedSender", cursor.getString(9))
                    put("reaction", cursor.getString(10))
                    put("mediaDesc", cursor.getString(11))
                    if (senderId.isNotBlank()) put("senderId", senderId)
                    if (mediaFile.isNotBlank()) {
                        put("mediaUrl", "https://appassets.androidplatform.net/media/" + mediaFile)
                        put("mediaMime", cursor.getString(14).orEmpty())
                    }
                    val savedName = cursor.getString(15).orEmpty()
                    if (savedName.isNotBlank()) put("filename", savedName)
                    val senderAvatar = cursor.getString(16).orEmpty()
                    if (senderAvatar.isNotBlank()) put("senderAvatar", senderAvatar)
                    put("cursor", cursor.getLong(17))
                })
            }
            rows.asReversed().forEach(array::put)
        }
        return array
    }

    @Synchronized
    fun updateMessageMediaFile(messageId: String, storedName: String, mime: String, originalName: String): String? {
        if (messageId.isBlank() || storedName.isBlank() || storedName.contains('/') || storedName.contains("..")) return null
        val chatId = readableDatabase.query(
            "messages", arrayOf("chat_id"), "id = ?", arrayOf(messageId), null, null, null,
        ).use { if (it.moveToFirst()) it.getString(0) else null } ?: return null
        val values = ContentValues().apply {
            put("media_path", storedName.take(120))
            put("media_mime", mime.take(120))
            if (originalName.isNotBlank()) put("filename", originalName.take(240))
        }
        writableDatabase.update("messages", values, "id = ?", arrayOf(messageId))
        return chatId
    }

    @Synchronized
    fun updateContactAvatar(contactId: String, dataUrl: String): Boolean {
        val safeImage = dataUrl.startsWith("data:image/jpeg;base64,") || dataUrl.startsWith("data:image/png;base64,") || dataUrl.startsWith("data:image/webp;base64,")
        val safeWhatsAppUrl = dataUrl.startsWith("https://pps.whatsapp.net/") || dataUrl.startsWith("https://mmg.whatsapp.net/")
        if (contactId.isBlank() || contactId.length > 300 || dataUrl.length > 600_000 || !(safeImage || safeWhatsAppUrl)) return false
        val values = ContentValues().apply {
            put("id", contactId)
            put("avatar_data", dataUrl)
        }
        return writableDatabase.insertWithOnConflict("contact_avatars", null, values, SQLiteDatabase.CONFLICT_REPLACE) != -1L
    }

    @Synchronized
    fun archiveRows(): List<JSONObject> {
        val rows = mutableListOf<JSONObject>()
        readableDatabase.rawQuery("SELECT m.id,m.chat_id,COALESCE(c.name,''),m.body,m.sender,m.timestamp,m.from_me,m.type,c.is_group,m.media_desc,m.filename FROM messages m LEFT JOIN chats c ON c.id=m.chat_id ORDER BY m.timestamp ASC", null).use { c ->
            while (c.moveToNext()) {
                val chatId = c.getString(1).orEmpty(); val type = c.getString(7).orEmpty()
                rows.add(JSONObject().apply {
                    put("id", c.getString(0)); put("chatId", chatId); put("chatName", c.getString(2))
                    put("body", c.getString(3)); put("sender", c.getString(4)); put("timestamp", c.getLong(5))
                    put("fromMe", c.getInt(6) == 1); put("type", type)
                    put("isGroup", c.getInt(8) == 1)
                    put("mediaDesc", c.getString(9).orEmpty()); put("filename", c.getString(10).orEmpty())
                    put("kind", when { chatId.endsWith("@newsletter") -> "channel"; c.getInt(8) == 1 -> "group"; else -> "personal" })
                })
            }
        }
        return rows
    }

    @Synchronized
    fun chatNameForArchive(chatId: String): String {
        if (chatId.isBlank()) return ""
        return readableDatabase.query(
            "chats", arrayOf("name"), "id = ?", arrayOf(chatId), null, null, null,
        ).use { if (it.moveToFirst()) ChatNameResolver.safeDisplayName(chatId, it.getString(0).orEmpty()) else ChatNameResolver.safeDisplayName(chatId, "") }
    }

    @Synchronized
    fun recentMessages(chatId: String, limit: Int): List<StoredMessage> {
        val result = mutableListOf<StoredMessage>()
        readableDatabase.query(
            "messages", arrayOf("body", "sender", "timestamp", "from_me", "type", "media_desc"),
            "chat_id = ?", arrayOf(chatId), null, null, "timestamp DESC", limit.toString(),
        ).use { cursor ->
            while (cursor.moveToNext()) {
                val body = cursor.getString(0).orEmpty()
                val mediaDesc = cursor.getString(5).orEmpty()
                if (body.isNotBlank() || mediaDesc.isNotBlank() || cursor.getString(4) in MEDIA_TYPES) {
                    result.add(
                        StoredMessage(
                            body = body,
                            sender = cursor.getString(1).orEmpty(),
                            fromMe = cursor.getInt(3) == 1,
                            timestamp = cursor.getLong(2),
                            type = cursor.getString(4) ?: "chat",
                            mediaDesc = mediaDesc,
                        ),
                    )
                }
            }
        }
        return result.asReversed()
    }

    @Synchronized
    fun messageQuote(id: String): Pair<String, String>? {
        if (id.isBlank()) return null
        return readableDatabase.query(
            "messages", arrayOf("sender", "body"), "id = ?", arrayOf(id), null, null, null,
        ).use {
            if (it.moveToFirst()) (it.getString(0).orEmpty() to it.getString(1).orEmpty()) else null
        }
    }

    @Synchronized
    fun updateMessageStatus(messageId: String, status: String): String? {
        if (messageId.isBlank()) return null
        val chatId = readableDatabase.query(
            "messages", arrayOf("chat_id"), "id = ?", arrayOf(messageId), null, null, null,
        ).use { if (it.moveToFirst()) it.getString(0) else null } ?: return null
        writableDatabase.execSQL(
            "UPDATE messages SET status = ? WHERE id = ?",
            arrayOf(status.take(20), messageId),
        )
        return chatId
    }

    @Synchronized
    fun updateMessageMedia(messageId: String, mediaDesc: String): String? {
        if (messageId.isBlank()) return null
        val chatId = readableDatabase.query(
            "messages", arrayOf("chat_id"), "id = ?", arrayOf(messageId), null, null, null,
        ).use { if (it.moveToFirst()) it.getString(0) else null } ?: return null
        writableDatabase.execSQL(
            "UPDATE messages SET media_desc = ? WHERE id = ?",
            arrayOf(mediaDesc.take(8_000), messageId),
        )
        return chatId
    }

    @Synchronized
    fun setReaction(chatId: String, messageId: String, emoji: String): Boolean {
        ensureChat(chatId)
        val updated = writableDatabase.update(
            "messages",
            ContentValues().apply { put("reaction", emoji.take(16)) },
            "id = ?",
            arrayOf(messageId),
        )
        return updated > 0
    }

    @Synchronized
    fun deleteMessage(chatId: String, messageId: String): Boolean {
        val removed = writableDatabase.delete(
            "messages",
            "id = ? AND chat_id = ?",
            arrayOf(messageId, chatId),
        ) > 0
        if (removed) {
            val values = ContentValues()
            readableDatabase.rawQuery(
                "SELECT body, type, timestamp FROM messages WHERE chat_id = ? ORDER BY timestamp DESC LIMIT 1",
                arrayOf(chatId),
            ).use { cursor ->
                if (cursor.moveToFirst()) {
                    val body = cursor.getString(0).orEmpty()
                    values.put("last_message", body.ifBlank { mediaLabel(cursor.getString(1).orEmpty()) }.take(8_000))
                    values.put("last_timestamp", cursor.getLong(2))
                } else {
                    values.put("last_message", "")
                    values.put("last_timestamp", 0)
                }
            }
            writableDatabase.update("chats", values, "id = ?", arrayOf(chatId))
        }
        return removed
    }

    @Synchronized
    fun chatName(chatId: String): String {
        if (chatId.isBlank()) return ""
        return readableDatabase.query(
            "chats", arrayOf("name"), "id = ?", arrayOf(chatId), null, null, null,
        ).use { if (it.moveToFirst()) ChatNameResolver.safeDisplayName(chatId, it.getString(0).orEmpty()) else ChatNameResolver.safeDisplayName(chatId, "") }
    }

    @Synchronized
    fun searchChatIds(query: String): Set<String> {
        val clean = query.trim()
        if (clean.length < 2) return emptySet()
        val like = "%$clean%"
        val result = mutableSetOf<String>()
        readableDatabase.rawQuery(
            "SELECT DISTINCT chat_id FROM messages WHERE body LIKE ? OR media_desc LIKE ? OR sender LIKE ? LIMIT 80",
            arrayOf(like, like, like),
        ).use { cursor ->
            while (cursor.moveToNext()) result.add(cursor.getString(0))
        }
        return result
    }

    @Synchronized
    fun addAssistant(role: String, body: String) {
        writableDatabase.execSQL(
            "INSERT INTO assistant(role, body, timestamp) VALUES(?, ?, ?)",
            arrayOf(if (role == "user") "user" else "assistant", body.take(64_000), System.currentTimeMillis()),
        )
        writableDatabase.execSQL(
            "DELETE FROM assistant WHERE id NOT IN (SELECT id FROM assistant ORDER BY id DESC LIMIT 100)",
        )
    }

    @Synchronized
    fun assistantJson(): JSONArray {
        val array = JSONArray()
        readableDatabase.query(
            "assistant", arrayOf("role", "body", "timestamp"), null, null,
            null, null, "id DESC", "80",
        ).use { cursor ->
            val rows = mutableListOf<JSONObject>()
            while (cursor.moveToNext()) {
                rows.add(JSONObject().apply {
                    put("role", cursor.getString(0))
                    put("body", cursor.getString(1))
                    put("timestamp", cursor.getLong(2))
                    put("fromMe", cursor.getString(0) == "user")
                })
            }
            rows.asReversed().forEach(array::put)
        }
        return array
    }

    @Synchronized
    fun recentAssistant(limit: Int): List<Pair<String, String>> {
        val rows = mutableListOf<Pair<String, String>>()
        readableDatabase.query(
            "assistant", arrayOf("role", "body"), null, null,
            null, null, "id DESC", limit.toString(),
        ).use { cursor ->
            while (cursor.moveToNext()) rows.add(cursor.getString(0) to cursor.getString(1))
        }
        return rows.asReversed()
    }

    // ---- Quick replies ----
    @Synchronized
    fun quickRepliesJson(): JSONArray {
        val array = JSONArray()
        readableDatabase.rawQuery(
            "SELECT id, title, body, shortcut FROM quick_replies ORDER BY title COLLATE NOCASE LIMIT 100", null,
        ).use { cursor ->
            while (cursor.moveToNext()) {
                array.put(JSONObject().apply {
                    put("id", cursor.getLong(0))
                    put("title", cursor.getString(1))
                    put("body", cursor.getString(2))
                    put("shortcut", cursor.getString(3))
                })
            }
        }
        return array
    }

    @Synchronized
    fun saveQuickReply(json: JSONObject): Long {
        val title = json.optString("title").trim().take(80)
        val body = json.optString("body").trim().take(4000)
        val shortcut = json.optString("shortcut").trim().take(24)
        if (body.isBlank()) return -1L
        val id = json.optLong("id", 0L)
        return if (id > 0) {
            writableDatabase.execSQL(
                "UPDATE quick_replies SET title = ?, body = ?, shortcut = ? WHERE id = ?",
                arrayOf(title.ifBlank { body.take(36) }, body, shortcut, id),
            )
            id
        } else {
            val values = ContentValues().apply {
                put("title", title.ifBlank { body.take(36) })
                put("body", body)
                put("shortcut", shortcut)
                put("created_at", System.currentTimeMillis())
            }
            writableDatabase.insert("quick_replies", null, values)
        }
    }

    @Synchronized
    fun deleteQuickReply(id: Long) {
        if (id > 0) writableDatabase.delete("quick_replies", "id = ?", arrayOf(id.toString()))
    }

    // ---- Keyword rules ----
    @Synchronized
    fun rulesJson(): JSONArray {
        val array = JSONArray()
        readableDatabase.rawQuery(
            "SELECT id, pattern, match_type, response, enabled FROM rules ORDER BY id DESC LIMIT 100", null,
        ).use { cursor ->
            while (cursor.moveToNext()) {
                array.put(JSONObject().apply {
                    put("id", cursor.getLong(0))
                    put("pattern", cursor.getString(1))
                    put("matchType", cursor.getString(2))
                    put("response", cursor.getString(3))
                    put("enabled", cursor.getInt(4) == 1)
                })
            }
        }
        return array
    }

    @Synchronized
    fun activeRules(): List<KeywordRule> {
        val rules = mutableListOf<KeywordRule>()
        readableDatabase.rawQuery(
            "SELECT id, pattern, match_type, response FROM rules WHERE enabled = 1 ORDER BY id ASC", null,
        ).use { cursor ->
            while (cursor.moveToNext()) {
                rules.add(KeywordRule(cursor.getLong(0), cursor.getString(1), cursor.getString(2), cursor.getString(3)))
            }
        }
        return rules
    }

    @Synchronized
    fun saveRule(json: JSONObject): Long {
        val pattern = json.optString("pattern").trim().take(300)
        val matchType = json.optString("matchType", "contains").lowercase()
            .takeIf { it in setOf("contains", "exact", "prefix", "regex") } ?: "contains"
        val response = json.optString("response").trim().take(3000)
        val enabled = json.optBoolean("enabled", true)
        if (pattern.isBlank() || response.isBlank()) return -1L
        val id = json.optLong("id", 0L)
        return if (id > 0) {
            writableDatabase.execSQL(
                "UPDATE rules SET pattern = ?, match_type = ?, response = ?, enabled = ? WHERE id = ?",
                arrayOf(pattern, matchType, response, if (enabled) 1 else 0, id),
            )
            id
        } else {
            val values = ContentValues().apply {
                put("pattern", pattern)
                put("match_type", matchType)
                put("response", response)
                put("enabled", if (enabled) 1 else 0)
                put("created_at", System.currentTimeMillis())
            }
            writableDatabase.insert("rules", null, values)
        }
    }

    @Synchronized
    fun deleteRule(id: Long) {
        if (id > 0) writableDatabase.delete("rules", "id = ?", arrayOf(id.toString()))
    }

    // ---- Scheduled messages ----
    @Synchronized
    fun scheduledJson(): JSONArray {
        val array = JSONArray()
        readableDatabase.rawQuery(
            """SELECT s.id, s.chat_id, COALESCE(c.name, s.chat_id), s.body, s.send_at, s.status
               FROM scheduled s LEFT JOIN chats c ON c.id = s.chat_id
               ORDER BY CASE WHEN s.status = 'pending' THEN 0 ELSE 1 END, s.send_at ASC LIMIT 100""",
            null,
        ).use { cursor ->
            while (cursor.moveToNext()) {
                array.put(JSONObject().apply {
                    put("id", cursor.getLong(0))
                    put("chatId", cursor.getString(1))
                    put("chatName", cursor.getString(2))
                    put("body", cursor.getString(3))
                    put("sendAt", cursor.getLong(4))
                    put("status", cursor.getString(5))
                })
            }
        }
        return array
    }

    @Synchronized
    fun addScheduled(chatId: String, body: String, sendAt: Long): Long {
        if (chatId.isBlank() || body.isBlank() || sendAt <= 0) return -1L
        ensureChat(chatId)
        val values = ContentValues().apply {
            put("chat_id", chatId)
            put("body", body.trim().take(12_000))
            put("send_at", sendAt)
            put("status", "pending")
            put("created_at", System.currentTimeMillis())
        }
        return writableDatabase.insert("scheduled", null, values)
    }

    @Synchronized
    fun recoverInterruptedScheduled() {
        writableDatabase.execSQL("UPDATE scheduled SET status = 'pending' WHERE status = 'sending'")
    }

    @Synchronized
    fun dueScheduled(now: Long): List<ScheduledItem> {
        val items = mutableListOf<ScheduledItem>()
        readableDatabase.query(
            "scheduled", arrayOf("id", "chat_id", "body", "send_at"),
            "status = 'pending' AND send_at <= ?", arrayOf(now.toString()), null, null, "send_at ASC", "25",
        ).use { cursor ->
            while (cursor.moveToNext()) {
                items.add(ScheduledItem(cursor.getLong(0), cursor.getString(1), cursor.getString(2), cursor.getLong(3)))
            }
        }
        return items
    }

    @Synchronized
    fun markScheduled(id: Long, status: String) {
        writableDatabase.execSQL(
            "UPDATE scheduled SET status = ? WHERE id = ?",
            arrayOf(status.take(20), id),
        )
    }

    @Synchronized
    fun deleteScheduled(id: Long) {
        if (id > 0) writableDatabase.delete("scheduled", "id = ?", arrayOf(id.toString()))
    }

    @Synchronized
    fun statsJson(): JSONObject {
        var unread = 0
        var aiChats = 0
        var totalMessages = 0
        var leads = 0
        var pendingScheduled = 0
        readableDatabase.rawQuery("SELECT COALESCE(SUM(unread), 0) FROM chats", null).use {
            if (it.moveToFirst()) unread = it.getInt(0)
        }
        readableDatabase.rawQuery("SELECT COUNT(*) FROM chats WHERE ai_mode = 'ALWAYS'", null).use {
            if (it.moveToFirst()) aiChats = it.getInt(0)
        }
        readableDatabase.rawQuery("SELECT COUNT(*) FROM messages", null).use {
            if (it.moveToFirst()) totalMessages = it.getInt(0)
        }
        readableDatabase.rawQuery(
            "SELECT COUNT(*) FROM chats WHERE lead_status NOT IN ('', 'NONE')", null,
        ).use {
            if (it.moveToFirst()) leads = it.getInt(0)
        }
        readableDatabase.rawQuery(
            "SELECT COUNT(*) FROM scheduled WHERE status = 'pending'", null,
        ).use {
            if (it.moveToFirst()) pendingScheduled = it.getInt(0)
        }
        return JSONObject()
            .put("unread", unread)
            .put("selectedChats", aiChats)
            .put("messages", totalMessages)
            .put("leads", leads)
            .put("scheduled", pendingScheduled)
    }

    @Synchronized
    fun clearAssistant() {
        writableDatabase.delete("assistant", null, null)
    }

    @Synchronized
    fun clearHistory() {
        writableDatabase.beginTransaction()
        try {
            writableDatabase.delete("messages", null, null)
            writableDatabase.delete("assistant", null, null)
            writableDatabase.execSQL("UPDATE chats SET last_message = '', last_timestamp = 0, unread = 0")
            writableDatabase.setTransactionSuccessful()
        } finally {
            writableDatabase.endTransaction()
        }
    }

    private fun mediaLabel(type: String): String = when (type) {
        "image" -> "Photo"
        "video" -> "Video"
        "ptt", "audio" -> "Voice message"
        "document" -> "Document"
        "sticker" -> "Sticker"
        else -> "New message"
    }

    private companion object {
        val LEAD_STAGES = setOf("NONE", "NEW", "CONTACTED", "QUALIFIED", "PROPOSAL", "WON", "LOST")
        val MEDIA_TYPES = setOf("image", "video", "ptt", "audio", "document", "sticker")
    }
}
