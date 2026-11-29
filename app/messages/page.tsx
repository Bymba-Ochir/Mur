import MessagesClient from './MessagesClient';

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { tab } = await searchParams;
  const requestedTab = Array.isArray(tab) ? tab[0] : tab;
  return <MessagesClient initialTab={requestedTab === 'assistant' ? 'assistant' : 'messages'} />;
}
