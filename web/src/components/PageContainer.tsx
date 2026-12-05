import type { ReactNode } from 'react';

export default function PageContainer({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return <div className={`mx-auto w-full p-4 md:p-6 ${wide ? 'max-w-6xl' : 'max-w-3xl'}`}>{children}</div>;
}
