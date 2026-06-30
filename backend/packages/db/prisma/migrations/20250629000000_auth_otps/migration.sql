-- Serverless-safe OTP storage (Vercel / no Redis)
CREATE TABLE IF NOT EXISTS "auth_otps" (
    "contact" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "auth_otps_pkey" PRIMARY KEY ("contact")
);
