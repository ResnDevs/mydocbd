package health.connectedcare.nativeapp.ui

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody

/**
 * Reads a content:// [uri] into a Retrofit multipart part named [field]. Returns
 * null if the stream can't be opened. Reusable by every upload screen (reports,
 * avatars, logos, signatures).
 */
fun uriToPart(context: Context, uri: Uri, field: String = "file"): MultipartBody.Part? {
    val resolver = context.contentResolver
    val bytes = resolver.openInputStream(uri)?.use { it.readBytes() } ?: return null
    val name = queryName(context, uri) ?: "upload"
    val mime = resolver.getType(uri) ?: "application/octet-stream"
    val body = bytes.toRequestBody(mime.toMediaTypeOrNull())
    return MultipartBody.Part.createFormData(field, name, body)
}

private fun queryName(context: Context, uri: Uri): String? {
    return context.contentResolver.query(uri, null, null, null, null)?.use { c ->
        val idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
        if (idx >= 0 && c.moveToFirst()) c.getString(idx) else null
    }
}
