package com.mydocbd.ui

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.double
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ActionEngineTest {
    private fun obj(raw: String) = Json.parseToJsonElement(raw) as JsonObject

    @Test
    fun `resolveActionPath interpolates flat and nested placeholders`() {
        val row = obj("""{"id":"esc-1","admissionId":"adm-9","patient":{"id":"P-001"}}""")
        assertEquals(
            "observations/escalations/esc-1/acknowledge",
            resolveActionPath("observations/escalations/{id}/acknowledge", row).getOrThrow(),
        )
        assertEquals(
            "admissions/adm-9/observations",
            resolveActionPath("admissions/{admissionId}/observations", row).getOrThrow(),
        )
        assertEquals(
            "patients/P-001/notes",
            resolveActionPath("patients/{patient.id}/notes", row).getOrThrow(),
        )
    }

    @Test
    fun `resolveActionPath fails when placeholder is missing or null`() {
        val row = obj("""{"id":null}""")
        assertTrue(resolveActionPath("hr/leave/{id}/approve", row).isFailure)
        assertTrue(resolveActionPath("admissions/{admissionId}/observations", row).isFailure)
    }

    @Test
    fun `buildActionPayload serializes typed observation fields`() {
        val fields = listOf(
            ActionField.IntField("respiratoryRate", "Respiratory rate", min = 0, max = 80),
            ActionField.IntField("spo2", "SpO2", min = 50, max = 100),
            ActionField.Toggle("onOxygen", "On oxygen"),
            ActionField.IntField("systolicBp", "Systolic BP", min = 30, max = 300),
            ActionField.IntField("heartRate", "Heart rate", min = 10, max = 300),
            ActionField.Choice("consciousness", "Consciousness", listOf("A", "C", "V", "P", "U")),
            ActionField.DecimalField("temperature", "Temperature", min = 25.0, max = 45.0),
        )
        val values = mapOf(
            "respiratoryRate" to "18",
            "spo2" to "97",
            "onOxygen" to "true",
            "systolicBp" to "122",
            "heartRate" to "78",
            "consciousness" to "A",
            "temperature" to "36.8",
        )
        val payload = buildActionPayload(fields, values).getOrThrow()
        assertEquals(18, payload["respiratoryRate"]!!.jsonPrimitive.int)
        assertEquals(97, payload["spo2"]!!.jsonPrimitive.int)
        assertTrue(payload["onOxygen"]!!.jsonPrimitive.boolean)
        assertEquals(122, payload["systolicBp"]!!.jsonPrimitive.int)
        assertEquals(78, payload["heartRate"]!!.jsonPrimitive.int)
        assertEquals("A", payload["consciousness"]!!.jsonPrimitive.content)
        assertEquals(36.8, payload["temperature"]!!.jsonPrimitive.double, 0.001)
    }

    @Test
    fun `buildActionPayload enforces bounds, lengths and omits optional blanks`() {
        val noteField = ActionField.Text("note", "Note", required = false, maxLength = 300)
        val emptyOptional = buildActionPayload(listOf(noteField), mapOf("note" to "   ")).getOrThrow()
        assertNull(emptyOptional["note"])

        val requiredReason = ActionField.Multiline("response", "Response", required = true, minLength = 3)
        assertTrue(buildActionPayload(listOf(requiredReason), mapOf("response" to "ok")).isFailure)
        assertEquals(
            "Reviewed at bedside",
            buildActionPayload(listOf(requiredReason), mapOf("response" to "  Reviewed at bedside  "))
                .getOrThrow()["response"]!!.jsonPrimitive.content,
        )

        val spo2 = ActionField.IntField("spo2", "SpO2", min = 50, max = 100)
        assertTrue(buildActionPayload(listOf(spo2), mapOf("spo2" to "105")).isFailure)
        assertTrue(buildActionPayload(listOf(spo2), mapOf("spo2" to "abc")).isFailure)

        val choice = ActionField.Choice("consciousness", "Consciousness", listOf("A", "C", "V", "P", "U"))
        assertTrue(buildActionPayload(listOf(choice), mapOf("consciousness" to "Z")).isFailure)
    }

    @Test
    fun `whenRow filters ineligible rows`() {
        val pendingOnly = ActionSpec(
            label = "Approve",
            path = "hr/leave/{id}/approve",
            whenRow = { it.firstText("status").equals("pending", ignoreCase = true) },
        )
        assertTrue(pendingOnly.whenRow(obj("""{"id":"1","status":"pending"}""")))
        assertFalse(pendingOnly.whenRow(obj("""{"id":"2","status":"approved"}""")))
    }
}
