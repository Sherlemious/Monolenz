import React from 'react';
import { ConfirmEmailBanner } from '@/app/components/dashboard/ConfirmEmailBanner';
import { AppSidebar } from '@/app/components/dashboard/AppSidebar';

export default function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className='flex h-[100svh] bg-background text-foreground'>
      <AppSidebar />
      <main className='flex flex-1 min-w-0 flex-col overflow-hidden pt-14 md:pt-0'>
        <ConfirmEmailBanner />
        <div className='min-h-0 flex-1'>{children}</div>
      </main>
    </div>
  );
}
