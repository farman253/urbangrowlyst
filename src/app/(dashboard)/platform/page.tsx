'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Building2, ShieldCheck, ShieldAlert } from 'lucide-react';

import { useAuth } from '@/hooks/use-auth';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  PlatformAccountsPanel,
  PlatformAdminsPanel,
} from '@/components/platform/platform-console';
import { cn } from '@/lib/utils';

type Tab = 'workspaces' | 'admins';

const VALID_TABS: readonly Tab[] = ['workspaces', 'admins'];

function parseTab(raw: string | null): Tab {
  return raw && (VALID_TABS as readonly string[]).includes(raw)
    ? (raw as Tab)
    : 'workspaces';
}

export default function PlatformPage() {
  return (
    <Suspense fallback={null}>
      <PlatformPageInner />
    </Suspense>
  );
}

function PlatformPageInner() {
  const t = useTranslations('Platform');
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    profileLoading,
    platformAdminLoading,
    isPlatformAdmin,
    canEditSettings,
  } = useAuth();

  const tab = parseTab(searchParams.get('tab'));

  const go = (next: string) => {
    const id = parseTab(next);
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', id);
    router.replace(`/platform?${params.toString()}`, { scroll: false });
  };

  if (profileLoading || platformAdminLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="flex flex-col items-center gap-3">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">
            {t('access.loading')}
          </p>
        </div>
      </div>
    );
  }

  if (!isPlatformAdmin) {
    return (
      <Card className="mx-auto mt-10 max-w-md">
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted">
            <ShieldAlert className="h-6 w-6 text-muted-foreground" />
          </div>
          <h1 className="text-lg font-semibold text-foreground">
            {t('access.deniedTitle')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('access.deniedDesc')}
          </p>
          <Link
            href="/dashboard"
            className={cn(
              buttonVariants({ variant: 'outline', size: 'sm' }),
              'mt-2',
            )}
          >
            {t('access.backToDashboard')}
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Building2 className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {t('title')}
            </h1>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {t('description')}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {canEditSettings ? (
            <Link
              href="/admin"
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              {t('access.openAdmin')}
            </Link>
          ) : null}
          <Link
            href="/dashboard"
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            {t('access.backToDashboard')}
          </Link>
        </div>
      </div>

      <Tabs value={tab} onValueChange={go} className="mt-6">
        <div className="max-w-full overflow-x-auto">
          <TabsList>
            <TabsTrigger value="workspaces">
              <Building2 className="mr-1.5 h-4 w-4" />
              {t('tabs.workspaces')}
            </TabsTrigger>
            <TabsTrigger value="admins">
              <ShieldCheck className="mr-1.5 h-4 w-4" />
              {t('tabs.admins')}
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="workspaces" className="mt-5">
          <PlatformAccountsPanel />
        </TabsContent>
        <TabsContent value="admins" className="mt-5">
          <PlatformAdminsPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
