import { notFound } from "next/navigation";
import { ChatView } from "@/components/chat-view";
import { getChatForUser } from "@/lib/chat-store";
import { getUsageCount } from "@/lib/usage";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ChatPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, session] = await Promise.all([params, requireSession()]);
  const [data, used] = await Promise.all([
    getChatForUser(id, session.user.id, null),
    getUsageCount(session.user.id),
  ]);
  if (!data) {
    notFound();
  }

  return (
    <ChatView
      key={data.chat.id}
      initialUsed={used}
      initialCursor={data.nextCursor}
      plan={session.user.plan === "pro" ? "pro" : "free"}
      chatId={data.chat.id}
      initialMessages={data.messages}
      model={data.chat.model}
    />
  );
}
