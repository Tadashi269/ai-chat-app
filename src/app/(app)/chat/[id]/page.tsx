import { notFound } from "next/navigation";
import { ChatView } from "@/components/chat-view";
import { getChatForUser } from "@/lib/chat-store";
import { searchConfigured } from "@/lib/search";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ChatPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await requireSession();
  const data = await getChatForUser(id, session.user.id);
  if (!data) {
    notFound();
  }

  return (
    <ChatView
      chatId={data.chat.id}
      initialMessages={data.messages}
      model={data.chat.model}
      canSearch={searchConfigured()}
    />
  );
}
