package com.mydocbd.feature.auth

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.BrightnessAuto
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.Sms
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import com.mydocbd.data.SessionManager
import com.mydocbd.data.ThemeChoice
import com.mydocbd.designsystem.*
import com.mydocbd.network.ApiResult
import kotlinx.coroutines.launch

/**
 * Sign in and sign up — every route the web login has.
 *
 * The web shows a split screen: a branded panel on the left, the form on the
 * right. A phone has no room for that and the web itself drops the panel under
 * 900px, so the brand becomes a header above the form rather than a column
 * beside it. Everything else is here: password sign-in, SMS code, forgotten
 * password, self-service sign-up, and the profile picker for a number that has
 * more than one account.
 */
@Composable
fun LoginScreen(
    session: SessionManager,
    themeChoice: ThemeChoice = ThemeChoice.SYSTEM,
    onThemeChange: (ThemeChoice) -> Unit = {},
) {
    var step by remember { mutableStateOf<AuthStep>(AuthStep.SignIn) }

    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Column(
            // Inset ONCE, and outside the scroll.
            //
            // safeDrawing already unions the system bars, the cutout AND the IME,
            // so the imePadding() that used to follow it applied the keyboard
            // inset a second time — and because it sat inside verticalScroll it
            // changed the content height, which moved the inset, which changed
            // the height again. That feedback loop never settled: the main thread
            // spun in layout and Android killed the app with an ANR as soon as
            // the keyboard opened.
            Modifier.fillMaxSize()
                // Top inset belongs to the root (see MainActivity); this screen
                // takes the sides, the gesture bar and the keyboard.
                .windowInsetsPadding(
                    WindowInsets.safeDrawing.only(
                        WindowInsetsSides.Horizontal + WindowInsetsSides.Bottom,
                    ),
                )
                .verticalScroll(rememberScrollState())
                .padding(horizontal = CcSpace.s5, vertical = CcSpace.s6),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Column(Modifier.widthIn(max = 460.dp).fillMaxWidth()) {
                Brand()
                Spacer(Modifier.height(CcSpace.s6))

                when (val s = step) {
                    AuthStep.SignIn -> SignInCard(session, onStep = { step = it })
                    is AuthStep.Code -> CodeCard(session, s, onStep = { step = it })
                    is AuthStep.PickAccount -> PickAccountCard(session, s, onStep = { step = it })
                    AuthStep.Forgot -> ForgotCard(session, onStep = { step = it })
                    is AuthStep.Register -> RegisterCard(session, s, onStep = { step = it })
                }

                Spacer(Modifier.height(CcSpace.s6))
                ThemeToggle(themeChoice, onThemeChange)
                Spacer(Modifier.height(CcSpace.s8))
            }
        }
    }
}

/* ── chrome ────────────────────────────────────────────────────────────────── */

@Composable
private fun Brand() {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier.size(48.dp).clip(RoundedCornerShape(CcRadius.card))
                .background(Brush.linearGradient(listOf(Md.accent.primary, CcLight.ColorMint))),
            contentAlignment = Alignment.Center,
        ) {
            Text("M", color = Color.White, fontWeight = FontWeight.Bold, fontSize = CcType.x2xl)
        }
        Spacer(Modifier.width(CcSpace.s3))
        Column {
            Text(
                "MyDocBD",
                fontSize = CcType.x2xl,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface,
            )
            Text(
                "One account · Every portal",
                fontSize = CcType.sm,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
    Spacer(Modifier.height(CcSpace.s5))
    Text(
        "Sign in to your health workspace",
        fontSize = CcType.x2xl,
        fontWeight = FontWeight.Bold,
        color = MaterialTheme.colorScheme.onSurface,
    )
    Spacer(Modifier.height(CcSpace.s2))
    Text(
        "Doctors, patients, assistants and clinic admins use the same login. " +
            "You are routed to the right portal automatically.",
        fontSize = CcType.base,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    Spacer(Modifier.height(CcSpace.s4))
    Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s4)) {
        Assurance(Icons.Filled.Shield, "OTP & password secured")
        Assurance(Icons.Filled.Phone, "Mobile or email")
    }
}

@Composable
private fun Assurance(icon: androidx.compose.ui.graphics.vector.ImageVector, text: String) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
        Icon(icon, contentDescription = null, tint = Md.accent.primary, modifier = Modifier.size(16.dp))
        Text(text, fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun AuthCard(
    title: String,
    subtitle: String,
    onBack: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(CcRadius.card))
            .background(MaterialTheme.colorScheme.surface)
            .padding(CcSpace.s5),
        verticalArrangement = Arrangement.spacedBy(CcSpace.s3),
    ) {
        onBack?.let {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.clip(RoundedCornerShape(CcRadius.btn))
                    .clickable(onClick = it)
                    .padding(vertical = CcSpace.s1, horizontal = CcSpace.s1),
            ) {
                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = null, tint = Md.accent.primary, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(CcSpace.s1))
                Text("Back", color = Md.accent.primary, fontSize = CcType.sm, fontWeight = FontWeight.Medium)
            }
        }
        Text(title, fontSize = CcType.xl, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
        Text(subtitle, fontSize = CcType.base, color = MaterialTheme.colorScheme.onSurfaceVariant)
        content()
    }
}

@Composable
private fun ErrorText(message: String?) {
    message?.let {
        Text(it, color = MaterialTheme.colorScheme.error, fontSize = CcType.sm, fontWeight = FontWeight.Medium)
    }
}

@Composable
private fun InfoBanner(text: String) {
    val dark = Md.isDark
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(CcRadius.card))
            .background(if (dark) CcDark.TintBlue else CcLight.TintBlue).padding(CcSpace.s3),
    ) {
        Text(
            text,
            color = if (dark) CcDark.ColorSkyText else CcLight.ColorSkyText,
            fontSize = CcType.sm,
            fontWeight = FontWeight.Medium,
        )
    }
}

@Composable
private fun PrimaryButton(text: String, onClick: () -> Unit, enabled: Boolean = true, busy: Boolean = false) {
    Button(
        onClick = onClick,
        enabled = enabled && !busy,
        modifier = Modifier.fillMaxWidth().height(52.dp),
        colors = ButtonDefaults.buttonColors(containerColor = Md.accent.primary),
    ) {
        if (busy) CircularProgressIndicator(Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
        else Text(text, fontSize = CcType.md, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun LinkText(text: String, onClick: () -> Unit) {
    Text(
        text,
        color = Md.accent.primary,
        fontSize = CcType.base,
        fontWeight = FontWeight.SemiBold,
        modifier = Modifier.clickable(onClick = onClick),
    )
}

@Composable
private fun ContactField(value: String, onChange: (String) -> Unit, enabled: Boolean = true) {
    OutlinedTextField(
        value = value,
        onValueChange = onChange,
        label = { Text("Mobile number or email") },
        placeholder = { Text("01XXXXXXXXX") },
        leadingIcon = { Icon(Icons.Filled.Phone, contentDescription = null) },
        singleLine = true,
        enabled = enabled,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
        modifier = Modifier.fillMaxWidth(),
    )
}

@Composable
private fun PasswordField(value: String, onChange: (String) -> Unit, label: String = "Password") {
    var show by remember { mutableStateOf(false) }
    OutlinedTextField(
        value = value,
        onValueChange = onChange,
        label = { Text(label) },
        leadingIcon = { Icon(Icons.Filled.Lock, contentDescription = null) },
        trailingIcon = {
            IconButton(onClick = { show = !show }) {
                Icon(
                    if (show) Icons.Filled.VisibilityOff else Icons.Filled.Visibility,
                    contentDescription = if (show) "Hide password" else "Show password",
                )
            }
        },
        singleLine = true,
        visualTransformation = if (show) VisualTransformation.None else PasswordVisualTransformation(),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
        modifier = Modifier.fillMaxWidth(),
    )
}

@Composable
private fun ThemeToggle(choice: ThemeChoice, onChange: (ThemeChoice) -> Unit) {
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        ThemeChoice.entries.forEach { c ->
            val on = c == choice
            TextButton(onClick = { onChange(c) }) {
                Icon(
                    when (c) {
                        ThemeChoice.LIGHT -> Icons.Filled.LightMode
                        ThemeChoice.DARK -> Icons.Filled.DarkMode
                        ThemeChoice.SYSTEM -> Icons.Filled.BrightnessAuto
                    },
                    contentDescription = null,
                    tint = if (on) Md.accent.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(16.dp),
                )
                Spacer(Modifier.width(CcSpace.s1))
                Text(
                    when (c) {
                        ThemeChoice.LIGHT -> "Light"
                        ThemeChoice.DARK -> "Dark"
                        ThemeChoice.SYSTEM -> "System"
                    },
                    fontSize = CcType.sm,
                    color = if (on) Md.accent.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                    fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal,
                )
            }
        }
    }
}

/* ── step 1: password sign-in ──────────────────────────────────────────────── */

@Composable
private fun SignInCard(session: SessionManager, onStep: (AuthStep) -> Unit) {
    var contact by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    fun signIn() {
        if (contact.isBlank() || password.isBlank()) {
            error = "Enter your mobile or email and your password."
            return
        }
        error = null; busy = true
        scope.launch {
            when (val r = session.login(contact, password)) {
                is ApiResult.Ok -> Unit // state flips; this screen unmounts.
                is ApiResult.Failure -> {
                    // One phone can hold a doctor and a patient profile. The server
                    // refuses to guess, and so does this — it asks.
                    val accounts = parseAccounts(r.body)
                    if (r.code == "MULTIPLE_ACCOUNTS" && accounts.isNotEmpty()) {
                        onStep(AuthStep.PickAccount(contact.trim(), password, accounts))
                    } else {
                        error = r.message
                    }
                    busy = false
                }
            }
        }
    }

    fun sendCode() {
        if (contact.isBlank()) { error = "Enter your mobile number first."; return }
        error = null; busy = true
        scope.launch {
            session.auth.sendOtp(contact).fold(
                onSuccess = { onStep(AuthStep.Code(contact.trim(), debugOtpOf(it), forSignUp = false)) },
                onFailure = { error = it.message },
            )
            busy = false
        }
    }

    fun startSignUp() {
        if (contact.isBlank()) { error = "Enter the mobile number you want to register."; return }
        error = null; busy = true
        scope.launch {
            session.auth.registerSendOtp(contact).fold(
                onSuccess = { onStep(AuthStep.Code(contact.trim(), debugOtpOf(it), forSignUp = true)) },
                onFailure = { error = it.message },
            )
            busy = false
        }
    }

    AuthCard("Sign in", "Enter your mobile number or email and password.") {
        ContactField(contact, { contact = it; error = null }, enabled = !busy)
        PasswordField(password, { password = it; error = null })
        LinkText("Forgot password?") { onStep(AuthStep.Forgot) }
        ErrorText(error)
        PrimaryButton("Sign in", ::signIn, busy = busy)

        Row(verticalAlignment = Alignment.CenterVertically) {
            HorizontalDivider(Modifier.weight(1f), color = MaterialTheme.colorScheme.outline)
            Text("  or  ", fontSize = CcType.sm, color = MaterialTheme.colorScheme.onSurfaceVariant)
            HorizontalDivider(Modifier.weight(1f), color = MaterialTheme.colorScheme.outline)
        }

        OutlinedButton(
            onClick = ::sendCode,
            enabled = !busy,
            modifier = Modifier.fillMaxWidth().height(52.dp),
        ) {
            Icon(Icons.Filled.Sms, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(CcSpace.s2))
            Text("Sign in with SMS code", fontSize = CcType.base)
        }

        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("New here? ", fontSize = CcType.base, color = MaterialTheme.colorScheme.onSurfaceVariant)
            LinkText("Create account", ::startSignUp)
        }
    }
}

/* ── step 2: the six-digit code ────────────────────────────────────────────── */

@Composable
private fun CodeCard(session: SessionManager, step: AuthStep.Code, onStep: (AuthStep) -> Unit) {
    var code by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    fun submit() {
        if (code.length != 6) { error = "The code is six digits."; return }
        error = null; busy = true
        scope.launch {
            if (step.forSignUp) {
                session.auth.registerVerifyOtp(step.contact, code).fold(
                    onSuccess = { payload ->
                        val token = signupTokenOf(payload)
                        if (token == null) error = "That code was accepted but no sign-up token came back."
                        else onStep(AuthStep.Register(step.contact, token))
                    },
                    onFailure = { error = it.message },
                )
            } else {
                session.auth.verifyOtp(step.contact, code).fold(
                    onSuccess = { payload -> session.adopt(payload).onFailure { error = it.message } },
                    onFailure = { e ->
                        val accounts = parseAccounts((e as? com.mydocbd.data.AuthException)?.body)
                        if (accounts.isNotEmpty()) {
                            onStep(AuthStep.PickAccount(step.contact, null, accounts))
                        } else {
                            error = e.message
                        }
                    },
                )
            }
            busy = false
        }
    }

    AuthCard(
        if (step.forSignUp) "Verify your number" else "Enter your code",
        "We sent a six-digit code to ${step.contact}.",
        onBack = { onStep(AuthStep.SignIn) },
    ) {
        // Only present while the SMS gateway is in demo mode; the server decides.
        step.hint?.let { InfoBanner("SMS is in demo mode on this server, so the code is $it") }
        OutlinedTextField(
            value = code,
            onValueChange = { code = it.filter(Char::isDigit).take(6); error = null },
            label = { Text("Six-digit code") },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword, imeAction = ImeAction.Done),
            modifier = Modifier.fillMaxWidth(),
        )
        ErrorText(error)
        PrimaryButton(if (step.forSignUp) "Verify" else "Sign in", ::submit, enabled = code.length == 6, busy = busy)
    }
}

/* ── step 3: which profile ─────────────────────────────────────────────────── */

@Composable
private fun PickAccountCard(session: SessionManager, step: AuthStep.PickAccount, onStep: (AuthStep) -> Unit) {
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    AuthCard(
        "Which profile?",
        "This number has more than one account. Pick the one to open.",
        onBack = { onStep(AuthStep.SignIn) },
    ) {
        step.accounts.forEach { account ->
            OutlinedButton(
                onClick = {
                    error = null; busy = true
                    scope.launch {
                        if (step.password != null) {
                            when (val r = session.login(step.contact, step.password, userId = account.userId)) {
                                is ApiResult.Ok -> Unit
                                is ApiResult.Failure -> { error = r.message; busy = false }
                            }
                        } else {
                            error = "Ask for a new code and pick this profile again."
                            busy = false
                        }
                    }
                },
                enabled = !busy,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(Modifier.fillMaxWidth().padding(vertical = CcSpace.s2)) {
                    Text(
                        account.name.ifBlank { account.label },
                        fontWeight = FontWeight.SemiBold,
                        fontSize = CcType.base,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                    Text(
                        listOf(roleLabel(account.role), account.organizationName)
                            .filter { it.isNotBlank() }.joinToString(" · "),
                        fontSize = CcType.sm,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
        ErrorText(error)
    }
}

/* ── forgotten password ────────────────────────────────────────────────────── */

@Composable
private fun ForgotCard(session: SessionManager, onStep: (AuthStep) -> Unit) {
    var contact by remember { mutableStateOf("") }
    var sent by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    AuthCard(
        "Reset your password",
        "We send a reset link to the mobile or email on the account.",
        onBack = { onStep(AuthStep.SignIn) },
    ) {
        if (sent) {
            // Deliberately does not say whether the account exists: the endpoint
            // is unauthenticated, and a definite answer turns it into a way to
            // test which mobile numbers are registered.
            InfoBanner("If that account exists, a reset link is on its way. Open it to choose a new password.")
        } else {
            ContactField(contact, { contact = it; error = null }, enabled = !busy)
            ErrorText(error)
            PrimaryButton(
                "Send reset link",
                {
                    if (contact.isBlank()) { error = "Enter your mobile or email."; return@PrimaryButton }
                    error = null; busy = true
                    scope.launch {
                        session.auth.forgotPassword(contact).fold(
                            onSuccess = { sent = true },
                            onFailure = { error = it.message },
                        )
                        busy = false
                    }
                },
                busy = busy,
            )
        }
    }
}

/* ── sign-up ───────────────────────────────────────────────────────────────── */

private val SEXES = listOf("M", "F")
private val BLOODS = listOf("A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-")

@Composable
private fun RegisterCard(session: SessionManager, step: AuthStep.Register, onStep: (AuthStep) -> Unit) {
    var name by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var age by remember { mutableStateOf("") }
    var sex by remember { mutableStateOf("M") }
    var blood by remember { mutableStateOf("O+") }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    val isEmail = step.contact.contains("@")

    AuthCard(
        "Create your account",
        "${step.contact} is verified. A few details and you are in.",
        onBack = { onStep(AuthStep.SignIn) },
    ) {
        OutlinedTextField(
            value = name,
            onValueChange = { name = it; error = null },
            label = { Text("Full name") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s3)) {
            OutlinedTextField(
                value = age,
                onValueChange = { age = it.filter(Char::isDigit).take(3); error = null },
                label = { Text("Age") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                modifier = Modifier.weight(1f),
            )
            Column(Modifier.weight(1f)) {
                Text("Sex", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                    SEXES.forEach { s ->
                        FilterChip(
                            selected = sex == s,
                            onClick = { sex = s },
                            label = { Text(if (s == "M") "Male" else "Female", fontSize = CcType.sm) },
                        )
                    }
                }
            }
        }
        Text("Blood group", fontSize = CcType.xs, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Row(
            Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(CcSpace.s2),
        ) {
            BLOODS.forEach { b ->
                FilterChip(selected = blood == b, onClick = { blood = b }, label = { Text(b, fontSize = CcType.sm) })
            }
        }
        PasswordField(password, { password = it; error = null }, label = "Choose a password")
        Text(
            "At least six characters.",
            fontSize = CcType.xs,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        ErrorText(error)
        PrimaryButton(
            "Create account",
            {
                val years = age.toIntOrNull()
                when {
                    name.trim().length < 2 -> error = "Enter your full name."
                    years == null || years < 1 || years > 120 -> error = "Enter an age between 1 and 120."
                    password.length < 6 -> error = "Use at least six characters."
                    else -> {
                        error = null; busy = true
                        scope.launch {
                            session.auth.registerPatient(
                                signupToken = step.signupToken,
                                name = name,
                                password = password,
                                age = years,
                                sex = sex,
                                blood = blood,
                                phone = if (isEmail) null else step.contact,
                                email = if (isEmail) step.contact else null,
                            ).fold(
                                onSuccess = { payload -> session.adopt(payload).onFailure { error = it.message } },
                                onFailure = { error = it.message },
                            )
                            busy = false
                        }
                    }
                }
            },
            busy = busy,
        )
        Text(
            "This creates a patient account. Doctor and assistant accounts are " +
                "opened by a clinic, because they need a chamber behind them.",
            fontSize = CcType.xs,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}
