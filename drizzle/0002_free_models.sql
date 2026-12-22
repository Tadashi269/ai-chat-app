ALTER TABLE "chats" ALTER COLUMN "model" SET DEFAULT 'openrouter/free';--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "default_model" SET DEFAULT 'openrouter/free';--> statement-breakpoint
UPDATE "chats" SET "model" = 'openrouter/free' WHERE "model" <> 'openrouter/free';--> statement-breakpoint
UPDATE "user" SET "default_model" = 'openrouter/free' WHERE "default_model" <> 'openrouter/free';
