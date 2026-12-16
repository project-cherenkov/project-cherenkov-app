ALTER TABLE "companion_settings" ADD COLUMN "ai_banner_dismissed" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "companion_settings" ADD COLUMN "faq_banner_dismissed" boolean DEFAULT false NOT NULL;