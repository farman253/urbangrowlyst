'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Bot,
  BarChart3,
  LayoutDashboard,
  Shield,
  UsersRound,
} from 'lucide-react';

import { useAuth } from '@/hooks/use-auth';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { AdminOverview } from '@/components/admin/admin-overview';
import { MembersTab } from '@/components/settings/members-tab';
import { AiConfig } from '@/components/settings/ai-config';
import { AiUsageCard } from '@/components/agents/ai-usage';
import { cn } from '@/lib/utils';

type Tab = 'overview' | 'team' | 'ai' | 'usage';

const VALID_TABS: readonly Tab[] = ['overview', 'team', 'ai', 'usage'];

function parseTab(raw: string | null): Tab {
  return raw && (VALID_TABS as readonly string[]).includes(raw)
    ? (raw as Tab)
    : 'overview';
}

export default function AdminPage() {
  return (
    <Suspense fallback={null}>
      <AdminPageInner />
    </Suspense>
  );
}

function AdminPageInner() {
  const t = useTranslations('Admin');
  const router = useRouter();
  const searchParams = useSearchParams();
  const { profileLoading, canEditSettings, accountRole } = useAuth();

  const tab = parseTab(searchParams.get('tab'));

  const go = (next: string) => {
    const id = parseTab(next);
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', id);
    router.replace(`/admin?${params.toString()}`, { scroll: false });
  };

  if (profileLoading) {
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

  if (!canEditSettings) {
    return (
      <Card className="mx-auto mt-10 max-w-md">
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted">
            <Shield className="h-6 w-6 text-muted-foreground" />
          </div>
          <h1 className="text-lg font-semibold text-foreground">
            {t('access.deniedTitle')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('access.deniedDesc')}
          </p>
          {accountRole ? (
            <p className="text-xs text-muted-foreground">
              {t('access.yourRole', { role: accountRole })}
            </p>
          ) : null}
          <Link
            href="/dashboard"
            className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'mt-2')}
          >
            {t('access.backToDashboard')}
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {t('title')}
            </h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('description')}
          </p>
        </div>
        <Link
          href="/dashboard"
          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'shrink-0')}
        >
          {t('access.backToDashboard')}
        </Link>
      </div>

      <Tabs value={tab} onValueChange={go} className="mt-6">
        <div className="max-w-full overflow-x-auto">
          <TabsList>
            <TabsTrigger value="overview">
              <LayoutDashboard className="mr-1.5 h-4 w-4" />
              {t('tabs.overview')}
            </TabsTrigger>
            <TabsTrigger value="team">
              <UsersRound className="mr-1.5 h-4 w-4" />
              {t('tabs.team')}
            </TabsTrigger>
            <TabsTrigger value="ai">
              <Bot className="mr-1.5 h-4 w-4" />
              {t('tabs.ai')}
            </TabsTrigger>
            <TabsTrigger value="usage">
              <BarChart3 className="mr-1.5 h-4 w-4" />
              {t('tabs.usage')}
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview" className="mt-5">
          <AdminOverview />
        </TabsContent>
        <TabsContent value="team" className="mt-5">
          <MembersTab />
        </TabsContent>
        <TabsContent value="ai" className="mt-5">
          <AiConfig />
        </TabsContent>
        <TabsContent value="usage" className="mt-5">
          <AiUsageCard />
        </TabsContent>
      </Tabs>
    </div>
  );
}
