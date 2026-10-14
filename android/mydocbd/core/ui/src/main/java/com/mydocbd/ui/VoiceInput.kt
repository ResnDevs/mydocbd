package com.mydocbd.ui

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType
import com.mydocbd.designsystem.Md

/**
 * Dictation for the fields a doctor would otherwise type between patients.
 *
 * Uses the platform recogniser rather than sending audio anywhere: on a modern
 * Android it runs on the device, which matters because the thing being dictated
 * is a diagnosis. No language is forced — the recogniser follows the phone's own
 * setting, so a doctor whose keyboard is Bangla dictates in Bangla and one set to
 * English dictates drug names in English, without a toggle to get wrong.
 */
class VoiceState(
    val available: Boolean,
    val listening: Boolean,
    val error: String?,
    val start: () -> Unit,
    val stop: () -> Unit,
)

@Composable
fun rememberVoice(onResult: (String) -> Unit): VoiceState {
    val context = LocalContext.current
    val available = remember { SpeechRecognizer.isRecognitionAvailable(context) }
    var listening by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    val recognizer = remember {
        if (available) SpeechRecognizer.createSpeechRecognizer(context) else null
    }

    DisposableEffect(recognizer) {
        onDispose { recognizer?.destroy() }
    }

    fun begin() {
        val r = recognizer ?: return
        error = null
        r.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) { listening = true }
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() { listening = false }
            override fun onEvent(eventType: Int, params: Bundle?) {}
            override fun onPartialResults(partialResults: Bundle?) {}

            override fun onError(code: Int) {
                listening = false
                // Readable, because a doctor mid-consultation cannot act on "error 7".
                error = when (code) {
                    SpeechRecognizer.ERROR_NO_MATCH,
                    SpeechRecognizer.ERROR_SPEECH_TIMEOUT,
                    -> "Did not catch that. Try again."
                    SpeechRecognizer.ERROR_NETWORK,
                    SpeechRecognizer.ERROR_NETWORK_TIMEOUT,
                    -> "Dictation needs a connection on this phone."
                    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission is off."
                    SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "Still finishing the last phrase."
                    else -> "Dictation did not work."
                }
            }

            override fun onResults(results: Bundle?) {
                listening = false
                results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    ?.firstOrNull()
                    ?.takeIf { it.isNotBlank() }
                    ?.let(onResult)
            }
        })
        r.startListening(
            Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                // Prefer the on-device recogniser where the platform has one.
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S) {
                    putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
                }
            },
        )
    }

    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) begin() else error = "Microphone permission is needed to dictate."
    }

    return VoiceState(
        available = available,
        listening = listening,
        error = error,
        start = {
            if (hasMic(context)) begin() else permission.launch(Manifest.permission.RECORD_AUDIO)
        },
        stop = { recognizer?.stopListening(); listening = false },
    )
}

private fun hasMic(context: Context) =
    ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

/**
 * A text field that can also be dictated.
 *
 * Dictated text is appended, never replacing what is already there, so a second
 * phrase adds to the note instead of wiping the first.
 */
@Composable
fun MdVoiceField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    placeholder: String? = null,
    lines: Int = 1,
) {
    val voice = rememberVoice { spoken ->
        onValueChange(if (value.isBlank()) spoken else "$value $spoken")
    }

    Row(modifier.fillMaxWidth()) {
        MdField(
            label = label,
            value = value,
            onValueChange = onValueChange,
            modifier = Modifier.weight(1f),
            placeholder = placeholder,
            lines = lines,
        )
        if (voice.available) {
            IconButton(onClick = { if (voice.listening) voice.stop() else voice.start() }) {
                if (voice.listening) {
                    CircularProgressIndicator(Modifier.size(20.dp), color = Md.accent.primary, strokeWidth = 2.dp)
                } else {
                    Icon(Icons.Filled.Mic, contentDescription = "Dictate $label", tint = Md.accent.primary)
                }
            }
        }
    }
    if (voice.listening) {
        Text("Listening…", fontSize = CcType.xs, color = Md.accent.primary)
    }
    voice.error?.let {
        Text(it, fontSize = CcType.xs, color = MaterialTheme.colorScheme.error)
    }
}
