-- Fixed-window counters shared by every Worker isolate. Keys are hashed, so no
-- IP address or email is stored.
CREATE TABLE "rate_limits" (
    "key" VARCHAR(64) NOT NULL,
    "count" INTEGER NOT NULL,
    "reset_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rate_limits_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "idx_rate_limits_reset_at" ON "rate_limits"("reset_at");
