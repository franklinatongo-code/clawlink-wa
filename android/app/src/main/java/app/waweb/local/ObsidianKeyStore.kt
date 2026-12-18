package app.waweb.local

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class ObsidianKeyStore(context: Context) {
    private val prefs = context.getSharedPreferences("clawlink_obsidian_secret", Context.MODE_PRIVATE)
    private fun key(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey("clawlink_obsidian_key_v1", null) as? SecretKey)?.let { return it }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        gen.init(KeyGenParameterSpec.Builder("clawlink_obsidian_key_v1", KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build())
        return gen.generateKey()
    }
    @Synchronized fun save(value: String) {
        val c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, key())
        prefs.edit().putString("iv", Base64.encodeToString(c.iv, Base64.NO_WRAP)).putString("value", Base64.encodeToString(c.doFinal(value.toByteArray()), Base64.NO_WRAP)).apply()
    }
    @Synchronized fun get(): String = try {
        val iv = prefs.getString("iv", null) ?: return ""
        val value = prefs.getString("value", null) ?: return ""
        val c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)))
        String(c.doFinal(Base64.decode(value, Base64.NO_WRAP)))
    } catch (_: Exception) { "" }
}
