DROP INDEX "chats_user_id_idx";--> statement-breakpoint
DROP INDEX "messages_chat_id_idx";--> statement-breakpoint
CREATE INDEX "chats_user_updated_id_idx" ON "chats" USING btree ("user_id","updated_at","id");--> statement-breakpoint
CREATE INDEX "messages_chat_created_id_idx" ON "messages" USING btree ("chat_id","created_at","id");