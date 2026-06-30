package health.connectedcare.app.common

object PhoneFormatter {
    /** Bangladesh: produce +8801XXXXXXXXX from 01…, 8801…, or +8801… input. */
    fun normalizeBd(input: String): String {
        val digits = input.filter { it.isDigit() }
        return when {
            digits.startsWith("8801") -> "+$digits"
            digits.startsWith("01") -> "+88$digits"
            digits.startsWith("1") && digits.length == 10 -> "+880$digits"
            else -> if (input.startsWith("+")) input else "+$digits"
        }
    }

    /** True if the contact looks like an email (vs a phone number). Mirrors backend isEmailContact. */
    fun isEmail(contact: String): Boolean = contact.contains("@")
}
