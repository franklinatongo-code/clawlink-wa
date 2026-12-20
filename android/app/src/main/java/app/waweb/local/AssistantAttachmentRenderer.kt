package app.waweb.local

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.media.MediaMetadataRetriever
import android.os.Build
import android.os.ParcelFileDescriptor
import android.util.Base64
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.UUID

/** Converts supported non-image attachments into bounded image payloads for vision models. */
object AssistantAttachmentRenderer {
    data class PdfRenderResult(
        val images: List<String>,
        val pageCount: Int,
        val renderedPages: Int,
    )

    private const val MAX_PDF_PAGES = 6
    private const val MAX_IMAGE_EDGE = 1400
    private const val MAX_ENCODED_IMAGE_BYTES = 5 * 1024 * 1024

    fun renderPdf(context: Context, bytes: ByteArray, maxPages: Int = MAX_PDF_PAGES): PdfRenderResult {
        if (bytes.isEmpty() || bytes.size > 15 * 1024 * 1024) return PdfRenderResult(emptyList(), 0, 0)
        val file = File(context.cacheDir, "assistant-" + UUID.randomUUID().toString() + ".pdf")
        val images = mutableListOf<String>()
        var pageCount = 0
        try {
            file.writeBytes(bytes)
            ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { descriptor ->
                PdfRenderer(descriptor).use { renderer ->
                    pageCount = renderer.pageCount
                    val count = minOf(pageCount, maxPages.coerceIn(1, MAX_PDF_PAGES))
                    for (index in 0 until count) {
                        runCatching {
                            renderer.openPage(index).use { page ->
                                val scale = minOf(
                                    1.4f,
                                    MAX_IMAGE_EDGE.toFloat() / page.width.coerceAtLeast(1),
                                    MAX_IMAGE_EDGE.toFloat() / page.height.coerceAtLeast(1),
                                )
                                val width = (page.width * scale).toInt().coerceAtLeast(1)
                                val height = (page.height * scale).toInt().coerceAtLeast(1)
                                val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
                                try {
                                    bitmap.eraseColor(Color.WHITE)
                                    page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                                    bitmapToDataUrl(bitmap)
                                } finally {
                                    bitmap.recycle()
                                }
                            }
                        }.getOrNull()?.let(images::add)
                    }
                }
            }
        } catch (_: Exception) {
            // Invalid, encrypted, or unsupported PDFs return an empty result.
        } finally {
            runCatching { file.delete() }
        }
        return PdfRenderResult(images, pageCount, images.size)
    }

    fun normalizeImage(bytes: ByteArray): String? {
        if (bytes.isEmpty() || bytes.size > 15 * 1024 * 1024) return null
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        runCatching { BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds) }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
        var sample = 1
        while (maxOf(bounds.outWidth / sample, bounds.outHeight / sample) > MAX_IMAGE_EDGE) sample *= 2
        val options = BitmapFactory.Options().apply {
            inSampleSize = sample
            inPreferredConfig = Bitmap.Config.ARGB_8888
        }
        val bitmap = runCatching { BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options) }.getOrNull() ?: return null
        return try {
            bitmapToDataUrl(bitmap)
        } finally {
            bitmap.recycle()
        }
    }

    fun renderVideoFrame(context: Context, bytes: ByteArray): String? {
        if (bytes.isEmpty() || bytes.size > 15 * 1024 * 1024) return null
        val file = File(context.cacheDir, "assistant-" + UUID.randomUUID().toString() + ".video")
        val retriever = MediaMetadataRetriever()
        return try {
            file.writeBytes(bytes)
            retriever.setDataSource(file.absolutePath)
            val frame = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                retriever.getScaledFrameAtTime(
                    0,
                    MediaMetadataRetriever.OPTION_CLOSEST_SYNC,
                    MAX_IMAGE_EDGE,
                    MAX_IMAGE_EDGE,
                )
            } else {
                retriever.getFrameAtTime(0, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
            } ?: return null
            try {
                bitmapToDataUrl(frame)
            } finally {
                frame.recycle()
            }
        } catch (_: Exception) {
            null
        } finally {
            runCatching { retriever.release() }
            runCatching { file.delete() }
        }
    }

    private fun bitmapToDataUrl(source: Bitmap): String? {
        val scale = minOf(1f, MAX_IMAGE_EDGE.toFloat() / maxOf(source.width, source.height).coerceAtLeast(1))
        val bitmap = if (scale < 1f) {
            Bitmap.createScaledBitmap(
                source,
                (source.width * scale).toInt().coerceAtLeast(1),
                (source.height * scale).toInt().coerceAtLeast(1),
                true,
            )
        } else source
        return try {
            var quality = 76
            var encoded: ByteArray
            do {
                val output = ByteArrayOutputStream()
                bitmap.compress(Bitmap.CompressFormat.JPEG, quality, output)
                encoded = output.toByteArray()
                quality -= 8
            } while (encoded.size > MAX_ENCODED_IMAGE_BYTES && quality >= 44)
            if (encoded.isEmpty() || encoded.size > MAX_ENCODED_IMAGE_BYTES) null
            else {
                val base64 = Base64.encodeToString(encoded, Base64.NO_WRAP)
                val dataUrl = "data:image/jpeg;base64," + base64
                dataUrl.takeIf { it.length <= Llm.MAX_IMAGE_DATA_URL }
            }
        } finally {
            if (bitmap !== source) bitmap.recycle()
        }
    }
}
