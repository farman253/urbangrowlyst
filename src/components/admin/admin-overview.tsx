'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import {
  Bot,
  BotMessageSquare,
  CheckCircle2,
  CircleDollarSign,
  FileText,
  GitBranch,
  KeyRound,
  Loader2,
  MessageSquare,
  Palette,
  PlugZap,
  Radio,
  RefreshCw,
  Save,
  Settings2,
  Users,
  UsersRound,
  Workflow,
  Zap,
  type LucideIcon,
} from 'lucide-react';

import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/hooks/use-auth';
import { formatCurrency } from '@/lib/currency';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/dashboard/skeleton';
import { cn } from '@/lib/utils';

interface AdminStats {
  members: number | null;
  contacts: number | null;
  conversations: number | null;
  messages: number | null;
  openDeals: number | null;
  openDealsValue: number | null;
  knowledgeDocs: number | null;
}

interface AiConfigView {
  configured: boolean;
  has_key: boolean;
  provider?: string;
  model?: string;
  base_url?: string | null;
  system_prompt?: string | null;
  is_active?: boolean;
  auto_reply_enabled?: boolean;
  auto_reply_max_per_conversation?: number;
  handoff_agent_id?: string | null;
}

interface WhatsAppView {
  configured: boolean;
  connected: boolean;
}

const EMPTY_STATS: AdminStats = {
  members: null,
  contacts: null,
  conversations: null,
  messages: null,
  openDeals: null,
  openDealsValue: null,
  knowledgeDocs: null,
};

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  loading,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
  loading: boolean;
}) {
  return (
    <Card size="sm" className="gap-2 px-4">
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Icon className="size-3.5" />
        <span className="truncate">{label}</span>
      </div>
      {loading ? (
        <Skeleton className="h-7 w-20" />
      ) : (
        <p className="text-2xl leading-none font-semibold tracking-tight text-foreground tabular-nums">
          {value}
        </p>
      )}
      {hint ? (
        <p className="truncate text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </Card>
  );
}

function StatusDot({ ok }: { ok: boolean }) {
  return (
    <span
      className={cn(
        'inline-block size-2 shrink-0 rounded-full',
        ok ? 'bg-status-good' : 'bg-muted-foreground/40',
      )}
      aria-hidden
    />
  );
}

export function AdminOverview() {
  const t = useTranslations('Admin');
  const { accountId, account, defaultCurrency, refreshProfile } = useAuth();

  const [stats, setStats] = useState<AdminStats>(EMPTY_STATS);
  const [statsLoading, setStatsLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const [ai, setAi] = useState<AiConfigView | null>(null);
  const [aiLoading, setAiLoading] = useState(true);
  const [aiSaving, setAiSaving] = useState<'active' | 'auto' | null>(null);

  const [whatsapp, setWhatsapp] = useState<WhatsAppView>({
    configured: false,
    connected: false,
  });

  const [workspaceName, setWorkspaceName] = useState(account?.name ?? '');
  const [savingName, setSavingName] = useState(false);

  useEffect(() => {
    setWorkspaceName(account?.name ?? '');
  }, [account?.id, account?.name]);

  const load = useCallback(async () => {
    if (!accountId) return;
    setStatsLoading(true);
    setAiLoading(true);
    setFailed(false);
    const supabase = createClient();

    try {
      const [
        membersRes,
        aiRes,
        waRes,
        contactsRes,
        conversationsRes,
        messagesRes,
        dealsRes,
        docsRes,
      ] = await Promise.allSettled([
        fetch('/api/account/members', { cache: 'no-store' }).then((r) =>
          r.ok ? r.json() : Promise.reject(new Error('members failed')),
        ),
        fetch('/api/ai/config', { cache: 'no-store' }).then((r) =>
          r.ok ? r.json() : Promise.reject(new Error('ai config failed')),
        ),
        supabase
          .from('whatsapp_config')
          .select('phone_number_id, status')
          .eq('account_id', accountId)
          .maybeSingle(),
        supabase
          .from('contacts')
          .select('id', { count: 'exact', head: true })
          .eq('account_id', accountId),
        supabase
          .from('conversations')
          .select('id', { count: 'exact', head: true })
          .eq('account_id', accountId),
        supabase.from('messages').select('id', { count: 'exact', head: true }),
        supabase
          .from('deals')
          .select('value')
          .eq('account_id', accountId)
          .eq('status', 'open'),
        supabase
          .from('ai_knowledge_documents')
          .select('id', { count: 'exact', head: true })
          .eq('account_id', accountId),
      ]);

      const members =
        membersRes.status === 'fulfilled' &&
        Array.isArray(membersRes.value?.members)
          ? membersRes.value.members.length
          : null;

      const dealRows =
        dealsRes.status === 'fulfilled' && Array.isArray(dealsRes.value?.data)
          ? (dealsRes.value.data as Array<{ value: number | string | null }>)
          : null;
      const dealsValue = dealRows
        ? dealRows.reduce((sum, d) => sum + (Number(d.value) || 0), 0)
        : null;

      setStats({
        members,
        contacts:
          contactsRes.status === 'fulfilled'
            ? contactsRes.value.count ?? null
            : null,
        conversations:
          conversationsRes.status === 'fulfilled'
            ? conversationsRes.value.count ?? null
            : null,
        messages:
          messagesRes.status === 'fulfilled'
            ? messagesRes.value.count ?? null
            : null,
        openDeals: dealRows ? dealRows.length : null,
        openDealsValue: dealsValue,
        knowledgeDocs:
          docsRes.status === 'fulfilled' ? docsRes.value.count ?? null : null,
      });

      if (aiRes.status === 'fulfilled') {
        const data = aiRes.value as Partial<AiConfigView>;
        setAi(
          data && data.configured
            ? {
                configured: true,
                has_key: Boolean(data.has_key),
                provider: data.provider,
                model: data.model,
                base_url: data.base_url ?? null,
                system_prompt: data.system_prompt ?? null,
                is_active: Boolean(data.is_active),
                auto_reply_enabled: Boolean(data.auto_reply_enabled),
                auto_reply_max_per_conversation:
                  data.auto_reply_max_per_conversation ?? 3,
                handoff_agent_id: data.handoff_agent_id ?? null,
              }
            : { configured: false, has_key: false },
        );
      } else {
        setAi({ configured: false, has_key: false });
      }
      setAiLoading(false);

      if (waRes.status === 'fulfilled' && waRes.value.data) {
        const row = waRes.value.data as {
          phone_number_id: string | null;
          status: string | null;
        };
        setWhatsapp({
          configured: Boolean(row.phone_number_id),
          connected: row.status === 'connected',
        });
      } else {
        setWhatsapp({ configured: false, connected: false });
      }

      if (
        contactsRes.status === 'rejected' &&
        conversationsRes.status === 'rejected' &&
        membersRes.status === 'rejected'
      ) {
        setFailed(true);
      }
    } catch (err) {
      console.error('[AdminOverview] load error:', err);
      setFailed(true);
      setAiLoading(false);
    } finally {
      setStatsLoading(false);
    }
  }, [accountId]);

  useEffect(() => {
    void load();
  }, [load]);

  const aiReady = Boolean(ai?.configured && ai.has_key);

  const toggleAi = async (patch: {
    is_active?: boolean;
    auto_reply_enabled?: boolean;
  }) => {
    if (!ai?.configured || !ai.has_key) return;
    const field = patch.is_active !== undefined ? 'active' : 'auto';
    const next = { ...ai, ...patch };
    setAiSaving(field);
    try {
      const res = await fetch('/api/ai/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: ai.provider,
          model: ai.model,
          base_url:
            ai.provider === 'openai_compatible' ? (ai.base_url ?? '') : null,
          system_prompt: ai.system_prompt ?? null,
          is_active: Boolean(next.is_active),
          auto_reply_enabled: Boolean(next.auto_reply_enabled),
          auto_reply_max_per_conversation:
            ai.auto_reply_max_per_conversation ?? 3,
          handoff_agent_id: ai.handoff_agent_id ?? null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(
          (data as { error?: string }).error ||
            t('overview.status.settingsSaveFailed'),
        );
        return;
      }
      setAi(next);
      toast.success(t('overview.status.settingsSaved'));
    } catch (err) {
      console.error('[AdminOverview] toggle AI error:', err);
      toast.error(t('overview.status.settingsSaveFailed'));
    } finally {
      setAiSaving(null);
    }
  };

  const handleRename = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = workspaceName.trim();
    if (!trimmed) {
      toast.error(t('overview.workspace.nameRequired'));
      return;
    }
    if (trimmed === (account?.name ?? '')) return;
    setSavingName(true);
    try {
      const res = await fetch('/api/account', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(
          (data as { error?: string }).error ||
            t('overview.workspace.saveFailed'),
        );
        return;
      }
      await refreshProfile();
      toast.success(t('overview.workspace.saved'));
    } catch (err) {
      console.error('[AdminOverview] rename error:', err);
      toast.error(t('overview.workspace.saveFailed'));
    } finally {
      setSavingName(false);
    }
  };

  const shortcuts: {
    key: string;
    href: string;
    icon: LucideIcon;
  }[] = [
    { key: 'aiSetup', href: '/agents?tab=setup', icon: Bot },
    { key: 'whatsapp', href: '/settings?tab=whatsapp', icon: PlugZap },
    { key: 'team', href: '/admin?tab=team', icon: UsersRound },
    { key: 'pipelines', href: '/pipelines', icon: GitBranch },
    { key: 'templates', href: '/settings?tab=templates', icon: FileText },
    { key: 'broadcasts', href: '/broadcasts', icon: Radio },
    { key: 'automations', href: '/automations', icon: Zap },
    { key: 'apiKeys', href: '/settings?tab=api', icon: KeyRound },
    { key: 'appearance', href: '/settings?tab=appearance', icon: Palette },
    { key: 'flows', href: '/flows', icon: Workflow },
  ];

  const aiStatusLabel = aiLoading
    ? '…'
    : aiReady
      ? t(ai?.is_active ? 'overview.status.aiActive' : 'overview.status.aiPaused')
      : t('overview.status.aiNotConfigured');

  return (
    <div className="space-y-5">
      {failed ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
          <span>{t('overview.loadFailed')}</span>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" />
            {t('overview.retry')}
          </Button>
        </div>
      ) : null}

      {/* Workspace stats */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <StatCard
          icon={UsersRound}
          label={t('overview.stats.members')}
          value={stats.members == null ? '—' : String(stats.members)}
          loading={statsLoading}
        />
        <StatCard
          icon={Users}
          label={t('overview.stats.contacts')}
          value={stats.contacts == null ? '—' : String(stats.contacts)}
          loading={statsLoading}
        />
        <StatCard
          icon={MessageSquare}
          label={t('overview.stats.conversations')}
          value={
            stats.conversations == null ? '—' : String(stats.conversations)
          }
          loading={statsLoading}
        />
        <StatCard
          icon={BotMessageSquare}
          label={t('overview.stats.messages')}
          value={stats.messages == null ? '—' : String(stats.messages)}
          loading={statsLoading}
        />
        <StatCard
          icon={CircleDollarSign}
          label={t('overview.stats.openDeals')}
          value={stats.openDeals == null ? '—' : String(stats.openDeals)}
          hint={
            stats.openDealsValue && stats.openDealsValue > 0
              ? t('overview.stats.openDealsValue', {
                  value: formatCurrency(stats.openDealsValue, defaultCurrency),
                })
              : t('overview.stats.noValue')
          }
          loading={statsLoading}
        />
        <StatCard
          icon={FileText}
          label={t('overview.stats.knowledgeDocs')}
          value={
            stats.knowledgeDocs == null ? '—' : String(stats.knowledgeDocs)
          }
          hint={t('overview.stats.knowledgeDocsHint')}
          loading={statsLoading}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {/* System status */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-primary" />
              {t('overview.status.title')}
            </CardTitle>
            <CardDescription>{t('overview.status.description')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between gap-4 rounded-lg border border-border px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-3">
                <PlugZap className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {t('overview.status.whatsapp')}
                  </p>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <StatusDot ok={whatsapp.connected} />
                    {!whatsapp.configured
                      ? t('overview.status.whatsappNotConfigured')
                      : whatsapp.connected
                        ? t('overview.status.whatsappConnected')
                        : t('overview.status.whatsappNotConnected')}
                  </p>
                </div>
              </div>
              <Link
                href="/settings?tab=whatsapp"
                className="shrink-0 text-xs font-medium text-primary hover:underline"
              >
                {t('overview.status.manage')}
              </Link>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-lg border border-border px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-3">
                <Bot className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {t('overview.status.aiAssistant')}
                  </p>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <StatusDot ok={Boolean(aiReady && ai?.is_active)} />
                    {aiStatusLabel}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                {aiReady ? (
                  <Switch
                    checked={Boolean(ai?.is_active)}
                    onCheckedChange={(checked) =>
                      void toggleAi({ is_active: checked })
                    }
                    disabled={aiSaving !== null}
                    aria-label={t('overview.status.aiAssistant')}
                  />
                ) : null}
                <Link
                  href="/agents?tab=setup"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {t('overview.status.manage')}
                </Link>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-lg border border-border px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-3">
                <Zap className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {t('overview.status.autoReply')}
                  </p>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <StatusDot
                      ok={Boolean(aiReady && ai?.auto_reply_enabled)}
                    />
                    {ai?.auto_reply_enabled
                      ? t('overview.status.autoReplyOn')
                      : t('overview.status.autoReplyOff')}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                {aiReady ? (
                  <Switch
                    checked={Boolean(ai?.auto_reply_enabled)}
                    onCheckedChange={(checked) =>
                      void toggleAi({ auto_reply_enabled: checked })
                    }
                    disabled={aiSaving !== null || !ai?.is_active}
                    aria-label={t('overview.status.autoReply')}
                  />
                ) : null}
              </div>
            </div>

            {ai?.configured && !ai.has_key ? (
              <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
                {t('overview.status.needsKey')}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-1 pt-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-2">
                <FileText className="h-3.5 w-3.5" />
                {t('overview.status.knowledgeBase')}:{' '}
                {stats.knowledgeDocs == null
                  ? '—'
                  : t('overview.status.knowledgeDocs', {
                      count: stats.knowledgeDocs,
                    })}
              </span>
              {ai?.model ? (
                <span className="truncate">
                  {t('overview.status.model')}: {ai.model}
                </span>
              ) : null}
              <Link
                href="/agents?tab=setup"
                className="font-medium text-primary hover:underline"
              >
                {t('overview.status.openAiSetup')}
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Workspace name */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              {t('overview.workspace.title')}
            </CardTitle>
            <CardDescription>{t('overview.workspace.description')}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRename} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="admin-workspace-name">
                  {t('overview.workspace.nameLabel')}
                </Label>
                <Input
                  id="admin-workspace-name"
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  placeholder={t('overview.workspace.namePlaceholder')}
                  maxLength={80}
                  disabled={savingName}
                />
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={
                  savingName ||
                  !workspaceName.trim() ||
                  workspaceName.trim() === (account?.name ?? '')
                }
              >
                {savingName ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                {savingName
                  ? t('overview.workspace.saving')
                  : t('overview.workspace.save')}
              </Button>
            </form>

            <div className="mt-5 rounded-lg border border-dashed border-border bg-muted/30 p-3 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">
                {t('overview.workspace.quickNoteTitle')}
              </p>
              <p className="mt-1">{t('overview.workspace.quickNoteDesc')}</p>
              <Link
                href="/admin?tab=team"
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'xs' }),
                  'mt-2',
                )}
              >
                <UsersRound className="h-3 w-3" />
                {t('overview.workspace.manageTeam')}
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick links */}
      <Card>
        <CardHeader>
          <CardTitle>{t('overview.shortcuts.title')}</CardTitle>
          <CardDescription>{t('overview.shortcuts.description')}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {shortcuts.map(({ key, href, icon: Icon }) => (
              <Link
                key={key}
                href={href}
                className="group flex flex-col gap-1.5 rounded-lg border border-border bg-background p-3 transition-colors hover:border-primary/40 hover:bg-primary/5"
              >
                <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Icon className="h-4 w-4" />
                  </span>
                  {t(`overview.shortcuts.${key}`)}
                </span>
                <span className="text-xs text-muted-foreground">
                  {t(`overview.shortcuts.${key}Desc`)}
                </span>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
