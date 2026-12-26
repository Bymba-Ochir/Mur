import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Зурвас ба AI зөвлөх — МӨР',
  description: 'Зар нийтэлсэн хэрэглэгчтэй холбогдох болон тэжээвэр амьтны ерөнхий зөвлөгөө авах хэсэг.',
};

export default function MessagesLayout({ children }: { children: ReactNode }) { return children; }
