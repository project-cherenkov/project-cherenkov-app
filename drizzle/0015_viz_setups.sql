CREATE TABLE "viz_setups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"engine" text NOT NULL,
	"name" text NOT NULL,
	"config" jsonb NOT NULL,
	"size_bytes" integer NOT NULL,
	"share_token" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "viz_setups_name_check" CHECK (char_length("viz_setups"."name") between 1 and 60),
	CONSTRAINT "viz_setups_size_check" CHECK ("viz_setups"."size_bytes" between 2 and 8192),
	CONSTRAINT "viz_setups_config_check" CHECK (jsonb_typeof("viz_setups"."config") = 'object')
);
--> statement-breakpoint
ALTER TABLE "viz_setups" ADD CONSTRAINT "viz_setups_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "viz_setups_user_updated_idx" ON "viz_setups" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "viz_setups_share_token_idx" ON "viz_setups" USING btree ("share_token");