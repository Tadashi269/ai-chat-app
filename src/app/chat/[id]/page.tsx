import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ChatView } from "@/components/chat-view";
import { getChatForSession } from "@/lib/chat-store";
import { getSessionIdFromCookies } from "@/lib/session-rsc";

export const dynamic = "force-dynamic";

export default async function ChatPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const sessionId = await getSessionIdFromCookies();

  if (!sessionId) {
    notFound();
  }

  const data = await getChatForSession(id, sessionId);
  if (!data) {
    notFound();
  }

  return (
    <AppShell>
      <ChatView
        chatId={data.chat.id}
        initialMessages={data.messages}
        model={data.chat.model}
      />
    </AppShell>
  );
}
