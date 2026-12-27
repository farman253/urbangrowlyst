'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import {
  AlertTriangle,
  Bot,
  Building2,
  CircleDollarSign,
  Loader2,
  Mail,
  MessageSquare,
  PlugZap,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  User,
  Users,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';

import { useAuth } from '@/hooks/use-auth';
import { formatCurrency } from '@/lib/currency';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/dashboard/skeleton';
import { cn } from '@/lib/utils';

interface PlatformAccount {
  id: string;
  name: string;
  created_at: string;
  suspended_at: string | null;
  default_currency: string | null;
  owner_email: string | null;
  owner_name: string | null;
  members_count: number;
  contacts_count: number;
  conversations_count: number;
  messages_count: number;
  open_deals_count: number;
  open_deals_value: number | string | null;
  ai_configured: boolean;
  ai_active: boolean;
  ai_auto_reply: boolean;
  ai_model: string | null;
  whatsapp_connected: boolean;
  whatsapp_phone_number_id: string | null;
  last_activity_at: string | null;
}

interface PlatformAdminRow {
  user_id: string;
  created_at: string;
  email: string | null;
  full_name: string | null;
}

type StatusFilter = 'all' | 'active' | 'suspended';

function safeDate(value: string | null | undefined, withTime = false): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: withTime ? 'short' : undefined,
  }).format(date);
}

function SummaryTile({
  icon: Icon,
  label,
  value,
  loading,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  loading: boolean;
}) {
  return (
    <Card size="sm" className="gap-2 px-4">
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Icon className="size-3.5" />
        <span className="truncate">{label}</span>
      </div>
      {loading ? (
        <Skeleton className="h-7 w-16" />
      ) : (
        <p className="text-2xl leading-none font-semibold tracking-tight text-foreground tabular-nums">
          {value}
        </p>
      )}
    </Card>
  );
}

function AccountMetric({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="min-w-0 rounded-lg border border-border/70 bg-muted/20 px-2.5 py-2">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
        <Icon className="size-3 shrink-0" />
        <span className="truncate">{label}</span>
      </div>
      <p className="mt-1 text-sm font-semibold text-foreground tabular-nums">
        {value}
      </p>
      {hint ? (
        <p className="truncate text-[11px] text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

function StatusPill({
  ok,
  icon: Icon,
  label,
  warning,
}: {
  ok: boolean;
  icon: LucideIcon;
  label: string;
  warning?: boolean;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium',
        ok
          ? 'border-status-good/30 bg-status-good/10 text-status-good'
          : warning
            ? 'border-amber-500/30 bg-amber-500/10 text-amber-400'
            : 'border-border bg-muted/40 text-muted-foreground',
      )}
    >
      <Icon className="size-3" />
      {label}
    </span>
  );
}

function AccountDetailsRow({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border border-border px-3 py-2">
      <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
        <Icon className="size-3" />
        {label}
      </p>
      <p className="mt-0.5 break-words text-sm text-foreground">{value}</p>
    </div>
  );
}

export function PlatformAccountsPanel() {
  const t = useTranslations('Platform');
  const [accounts, setAccounts] = useState<PlatformAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [suspendTarget, setSuspendTarget] = useState<PlatformAccount | null>(
    null,
  );

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch('/api/platform/accounts', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error('load failed');
      setAccounts(Array.isArray(data?.accounts) ? data.accounts : []);
    } catch (err) {
      console.error('[PlatformAccountsPanel] load error:', err);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const summary = useMemo(() => {
    let active = 0;
    let suspended = 0;
    let contacts = 0;
    for (const a of accounts) {
      if (a.suspended_at) suspended += 1;
      else active += 1;
      contacts += Number(a.contacts_count) || 0;
    }
    return { total: accounts.length, active, suspended, contacts };
  }, [accounts]);

  const visibleAccounts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return accounts.filter((a) => {
      if (statusFilter === 'active' && a.suspended_at) return false;
      if (statusFilter === 'suspended' && !a.suspended_at) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        (a.owner_email ?? '').toLowerCase().includes(q) ||
        (a.owner_name ?? '').toLowerCase().includes(q)
      );
    });
  }, [accounts, query, statusFilter]);

  const detailAccount = detailId
    ? accounts.find((a) => a.id === detailId) ?? null
    : null;

  const openDetails = (account: PlatformAccount) => {
    setDetailId(account.id);
    setRenameValue(account.name);
  };

  const updateStatus = async (
    account: PlatformAccount,
    action: 'suspend' | 'activate',
  ) => {
    setBusyId(account.id);
    try {
      const res = await fetch(`/api/platform/accounts/${account.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(
          (data as { error?: string }).error || t('accounts.actionFailed'),
        );
        return;
      }
      setAccounts((prev) =>
        prev.map((a) =>
          a.id === account.id
            ? {
                ...a,
                suspended_at:
                  (data as { account?: { suspended_at?: string | null } })
                    .account?.suspended_at ??
                  (action === 'suspend' ? new Date().toISOString() : null),
              }
            : a,
        ),
      );
      toast.success(
        action === 'suspend'
          ? t('accounts.suspendSuccess')
          : t('accounts.activateSuccess'),
      );
      setSuspendTarget(null);
    } catch (err) {
      console.error('[PlatformAccountsPanel] status update error:', err);
      toast.error(t('accounts.actionFailed'));
    } finally {
      setBusyId(null);
    }
  };

  const handleRename = async (e: FormEvent) => {
    e.preventDefault();
    if (!detailAccount) return;
    const trimmed = renameValue.trim();
    if (!trimmed) {
      toast.error(t('accounts.renameRequired'));
      return;
    }
    if (trimmed === detailAccount.name) return;
    setRenaming(true);
    try {
      const res = await fetch(`/api/platform/accounts/${detailAccount.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'rename', name: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(
          (data as { error?: string }).error || t('accounts.renameFailed'),
        );
        return;
      }
      const updatedName =
        (data as { account?: { name?: string } }).account?.name ?? trimmed;
      setAccounts((prev) =>
        prev.map((a) =>
          a.id === detailAccount.id ? { ...a, name: updatedName } : a,
        ),
      );
      setRenameValue(updatedName);
      toast.success(t('accounts.renameSuccess'));
    } catch (err) {
      console.error('[PlatformAccountsPanel] rename error:', err);
      toast.error(t('accounts.renameFailed'));
    } finally {
      setRenaming(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryTile
          icon={Building2}
          label={t('accounts.summaryTotal')}
          value={String(summary.total)}
          loading={loading && accounts.length === 0}
        />
        <SummaryTile
          icon={ShieldCheck}
          label={t('accounts.summaryActive')}
          value={String(summary.active)}
          loading={loading && accounts.length === 0}
        />
        <SummaryTile
          icon={ShieldAlert}
          label={t('accounts.summarySuspended')}
          value={String(summary.suspended)}
          loading={loading && accounts.length === 0}
        />
        <SummaryTile
          icon={Users}
          label={t('accounts.summaryContacts')}
          value={String(summary.contacts)}
          loading={loading && accounts.length === 0}
        />
      </div>

      {failed ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
          <span>{t('accounts.loadFailed')}</span>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" />
            {t('common.retry')}
          </Button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('accounts.searchPlaceholder')}
            className="pl-8"
            aria-label={t('common.search')}
          />
        </div>
        <Button
          type="button"
          size="sm"
          variant={statusFilter === 'all' ? 'default' : 'outline'}
          onClick={() => setStatusFilter('all')}
        >
          {t('accounts.filterAll')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={statusFilter === 'active' ? 'default' : 'outline'}
          onClick={() => setStatusFilter('active')}
        >
          {t('accounts.filterActive')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={statusFilter === 'suspended' ? 'default' : 'outline'}
          onClick={() => setStatusFilter('suspended')}
        >
          {t('accounts.filterSuspended')}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCw
            className={cn('h-3.5 w-3.5', loading && 'animate-spin')}
          />
          {t('common.refresh')}
        </Button>
      </div>

      {loading && accounts.length === 0 ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Card key={i} className="p-4">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="mt-2 h-3 w-64" />
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {[0, 1, 2, 3, 4].map((j) => (
                  <Skeleton key={j} className="h-14 w-full" />
                ))}
              </div>
            </Card>
          ))}
        </div>
      ) : visibleAccounts.length === 0 ? (
        <Card className="items-center py-10 text-center">
          <Building2 className="mx-auto h-8 w-8 text-muted-foreground/60" />
          <p className="mt-3 text-sm font-medium text-foreground">
            {t('accounts.emptyTitle')}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t('accounts.emptyDesc')}
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {visibleAccounts.map((a) => {
            const aiLabel = !a.ai_configured
              ? t('accounts.aiOff')
              : a.ai_active
                ? t('accounts.aiActive')
                : t('accounts.aiPaused');
            const dealsValue = Number(a.open_deals_value) || 0;
            const created = safeDate(a.created_at);
            const lastActivity = safeDate(a.last_activity_at, true);
            const busy = busyId === a.id;
            return (
              <Card
                key={a.id}
                className={cn(
                  'p-4',
                  a.suspended_at && 'border-destructive/30 bg-destructive/5',
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Building2 className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {a.name}
                        </p>
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                            a.suspended_at
                              ? 'border-destructive/40 bg-destructive/10 text-destructive'
                              : 'border-status-good/30 bg-status-good/10 text-status-good',
                          )}
                        >
                          {a.suspended_at
                            ? t('accounts.statusSuspended')
                            : t('accounts.statusActive')}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {a.owner_name || t('accounts.owner')}
                        {a.owner_email ? ` · ${a.owner_email}` : ''}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {created
                          ? t('accounts.created', { date: created })
                          : null}
                        {lastActivity
                          ? ` · ${t('accounts.lastActivity', { date: lastActivity })}`
                          : ` · ${t('accounts.never')}`}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openDetails(a)}
                    >
                      {t('accounts.details')}
                    </Button>
                    {a.suspended_at ? (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => void updateStatus(a, 'activate')}
                      >
                        {busy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ShieldCheck className="h-3.5 w-3.5" />
                        )}
                        {t('accounts.activate')}
                      </Button>
                    ) : (
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={busy}
                        onClick={() => setSuspendTarget(a)}
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        {t('accounts.suspend')}
                      </Button>
                    )}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3 sm:grid-cols-3 xl:grid-cols-5">
                  <AccountMetric
                    icon={UsersRound}
                    label={t('accounts.members')}
                    value={String(a.members_count)}
                  />
                  <AccountMetric
                    icon={Users}
                    label={t('accounts.contacts')}
                    value={String(a.contacts_count)}
                  />
                  <AccountMetric
                    icon={MessageSquare}
                    label={t('accounts.conversations')}
                    value={String(a.conversations_count)}
                  />
                  <AccountMetric
                    icon={Bot}
                    label={t('accounts.messages')}
                    value={String(a.messages_count)}
                  />
                  <AccountMetric
                    icon={CircleDollarSign}
                    label={t('accounts.openDeals')}
                    value={String(a.open_deals_count)}
                    hint={
                      dealsValue > 0
                        ? t('accounts.pipelineValue', {
                            value: formatCurrency(
                              dealsValue,
                              a.default_currency ?? undefined,
                            ),
                          })
                        : undefined
                    }
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <StatusPill
                    ok={Boolean(a.ai_configured && a.ai_active)}
                    warning={Boolean(a.ai_configured && !a.ai_active)}
                    icon={Bot}
                    label={aiLabel}
                  />
                  <StatusPill
                    ok={a.whatsapp_connected}
                    icon={PlugZap}
                    label={
                      a.whatsapp_connected
                        ? t('accounts.whatsappConnected')
                        : t('accounts.whatsappDisconnected')
                    }
                  />
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Suspend confirmation */}
      <Dialog
        open={suspendTarget !== null}
        onOpenChange={(open) => {
          if (!open && busyId === null) setSuspendTarget(null);
        }}
      >
        <DialogContent className="bg-popover border-border sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-popover-foreground">
              {t('accounts.suspendTitle', {
                name: suspendTarget?.name ?? '',
              })}
            </DialogTitle>
            <DialogDescription>
              {t('accounts.suspendDesc')}
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            <p className="text-xs text-muted-foreground">
              {suspendTarget?.owner_email ?? suspendTarget?.name}
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setSuspendTarget(null)}
              disabled={busyId !== null}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={busyId !== null}
              onClick={() => {
                if (suspendTarget) void updateStatus(suspendTarget, 'suspend');
              }}
            >
              {busyId !== null ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" />
              )}
              {busyId !== null
                ? t('accounts.suspending')
                : t('accounts.suspendConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Workspace details */}
      <Dialog
        open={detailAccount !== null}
        onOpenChange={(open) => {
          if (!open) setDetailId(null);
        }}
      >
        <DialogContent className="max-h-[88vh] overflow-y-auto bg-popover border-border sm:max-w-2xl">
          {detailAccount ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2 text-popover-foreground">
                  {detailAccount.name}
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                      detailAccount.suspended_at
                        ? 'border-destructive/40 bg-destructive/10 text-destructive'
                        : 'border-status-good/30 bg-status-good/10 text-status-good',
                    )}
                  >
                    {detailAccount.suspended_at
                      ? t('accounts.statusSuspended')
                      : t('accounts.statusActive')}
                  </span>
                </DialogTitle>
                <DialogDescription>
                  {t('accounts.detailDesc')}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div className="grid gap-2 sm:grid-cols-2">
                  <AccountDetailsRow
                    icon={User}
                    label={t('accounts.owner')}
                    value={
                      [detailAccount.owner_name, detailAccount.owner_email]
                        .filter(Boolean)
                        .join(' · ') || '—'
                    }
                  />
                  <AccountDetailsRow
                    icon={Building2}
                    label={t('accounts.accountId')}
                    value={detailAccount.id}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <AccountMetric
                    icon={UsersRound}
                    label={t('accounts.members')}
                    value={String(detailAccount.members_count)}
                  />
                  <AccountMetric
                    icon={Users}
                    label={t('accounts.contacts')}
                    value={String(detailAccount.contacts_count)}
                  />
                  <AccountMetric
                    icon={MessageSquare}
                    label={t('accounts.conversations')}
                    value={String(detailAccount.conversations_count)}
                  />
                  <AccountMetric
                    icon={Bot}
                    label={t('accounts.messages')}
                    value={String(detailAccount.messages_count)}
                  />
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg border border-border p-3">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                      <Bot className="h-3.5 w-3.5 text-primary" />
                      {t('accounts.ai')}
                    </p>
                    <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                      <p className="flex items-center gap-1.5">
                        <StatusPill
                          ok={Boolean(
                            detailAccount.ai_configured &&
                              detailAccount.ai_active,
                          )}
                          warning={Boolean(
                            detailAccount.ai_configured &&
                              !detailAccount.ai_active,
                          )}
                          icon={Bot}
                          label={
                            !detailAccount.ai_configured
                              ? t('accounts.aiOff')
                              : detailAccount.ai_active
                                ? t('accounts.aiActive')
                                : t('accounts.aiPaused')
                          }
                        />
                      </p>
                      <p>
                        {t('accounts.model')}:{' '}
                        <span className="text-foreground">
                          {detailAccount.ai_model ?? t('accounts.notConfigured')}
                        </span>
                      </p>
                      <p>
                        {t('accounts.autoReply')}:{' '}
                        <span className="text-foreground">
                          {detailAccount.ai_auto_reply
                            ? t('accounts.on')
                            : t('accounts.off')}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="rounded-lg border border-border p-3">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                      <PlugZap className="h-3.5 w-3.5 text-primary" />
                      {t('accounts.whatsapp')}
                    </p>
                    <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                      <p className="flex items-center gap-1.5">
                        <StatusPill
                          ok={detailAccount.whatsapp_connected}
                          icon={PlugZap}
                          label={
                            detailAccount.whatsapp_connected
                              ? t('accounts.whatsappConnected')
                              : t('accounts.whatsappDisconnected')
                          }
                        />
                      </p>
                      <p>
                        {t('accounts.phoneNumberId')}:{' '}
                        <span className="break-all text-foreground">
                          {detailAccount.whatsapp_phone_number_id ??
                            t('accounts.notConfigured')}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <AccountDetailsRow
                    icon={CircleDollarSign}
                    label={t('accounts.openDeals')}
                    value={
                      Number(detailAccount.open_deals_value) > 0
                        ? t('accounts.pipelineValue', {
                            value: formatCurrency(
                              Number(detailAccount.open_deals_value) || 0,
                              detailAccount.default_currency ?? undefined,
                            ),
                          })
                        : t('accounts.noValue')
                    }
                  />
                  <AccountDetailsRow
                    icon={ShieldCheck}
                    label={t('accounts.lastActivityLabel')}
                    value={
                      safeDate(detailAccount.last_activity_at, true) ??
                      t('accounts.never')
                    }
                  />
                </div>

                <form
                  onSubmit={handleRename}
                  className="rounded-lg border border-border p-3"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="platform-rename">
                      {t('accounts.renameLabel')}
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        id="platform-rename"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        maxLength={80}
                        disabled={renaming}
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={
                          renaming ||
                          !renameValue.trim() ||
                          renameValue.trim() === detailAccount.name
                        }
                      >
                        {renaming ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : null}
                        {renaming
                          ? t('accounts.renaming')
                          : t('accounts.renameSave')}
                      </Button>
                    </div>
                  </div>
                </form>
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setDetailId(null)}
                >
                  {t('common.close')}
                </Button>
                {detailAccount.suspended_at ? (
                  <Button
                    variant="outline"
                    disabled={busyId === detailAccount.id}
                    onClick={() =>
                      void updateStatus(detailAccount, 'activate')
                    }
                  >
                    {busyId === detailAccount.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    )}
                    {t('accounts.activate')}
                  </Button>
                ) : (
                  <Button
                    variant="destructive"
                    onClick={() => {
                      const target = detailAccount;
                      setDetailId(null);
                      setSuspendTarget(target);
                    }}
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    {t('accounts.suspend')}
                  </Button>
                )}
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function PlatformAdminsPanel() {
  const t = useTranslations('Platform');
  const { user } = useAuth();
  const [admins, setAdmins] = useState<PlatformAdminRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [email, setEmail] = useState('');
  const [adding, setAdding] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<PlatformAdminRow | null>(
    null,
  );
  const [removing, setRemoving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch('/api/platform/admins', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error('load failed');
      setAdmins(Array.isArray(data?.admins) ? data.admins : []);
    } catch (err) {
      console.error('[PlatformAdminsPanel] load error:', err);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const value = email.trim();
    if (!value) return;
    setAdding(true);
    try {
      const res = await fetch('/api/platform/admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(
          (data as { error?: string }).error || t('admins.addFailed'),
        );
        return;
      }
      const added = (data as { admin?: PlatformAdminRow }).admin;
      if (added) {
        setAdmins((prev) => [...prev, added]);
      } else {
        void load();
      }
      setEmail('');
      toast.success(t('admins.addSuccess'));
    } catch (err) {
      console.error('[PlatformAdminsPanel] add error:', err);
      toast.error(t('admins.addFailed'));
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      const res = await fetch(
        `/api/platform/admins/${removeTarget.user_id}`,
        { method: 'DELETE' },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(
          (data as { error?: string }).error || t('admins.removeFailed'),
        );
        return;
      }
      setAdmins((prev) =>
        prev.filter((a) => a.user_id !== removeTarget.user_id),
      );
      toast.success(t('admins.removeSuccess'));
      setRemoveTarget(null);
    } catch (err) {
      console.error('[PlatformAdminsPanel] remove error:', err);
      toast.error(t('admins.removeFailed'));
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="space-y-5">
      {failed ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
          <span>{t('admins.loadFailed')}</span>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" />
            {t('common.retry')}
          </Button>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-primary" />
            {t('admins.addTitle')}
          </CardTitle>
          <CardDescription>{t('admins.addDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleAdd}
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="platform-admin-email">
                {t('admins.emailLabel')}
              </Label>
              <Input
                id="platform-admin-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('admins.emailPlaceholder')}
                disabled={adding}
              />
            </div>
            <Button
              type="submit"
              disabled={adding || !email.trim()}
              className="sm:w-auto"
            >
              {adding ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              {adding ? t('admins.adding') : t('admins.add')}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            {t('tabs.admins')}
          </CardTitle>
          <CardDescription>{t('admins.description')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {loading && admins.length === 0 ? (
            <>
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </>
          ) : admins.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              {t('admins.empty')}
            </p>
          ) : (
            admins.map((admin) => {
              const isSelf = admin.user_id === user?.id;
              const joined = safeDate(admin.created_at);
              return (
                <div
                  key={admin.user_id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Mail className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                        <span className="truncate">
                          {admin.full_name || admin.email || '—'}
                        </span>
                        {isSelf ? (
                          <span className="rounded-full border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                            {t('admins.you')}
                          </span>
                        ) : null}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {admin.email ?? '—'}
                        {joined
                          ? ` · ${t('admins.joined', { date: joined })}`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isSelf}
                    onClick={() => setRemoveTarget(admin)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {t('admins.remove')}
                  </Button>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Dialog
        open={removeTarget !== null}
        onOpenChange={(open) => {
          if (!open && !removing) setRemoveTarget(null);
        }}
      >
        <DialogContent className="bg-popover border-border sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-popover-foreground">
              {t('admins.removeTitle')}
            </DialogTitle>
            <DialogDescription>
              {t('admins.removeDesc', {
                email: removeTarget?.email ?? removeTarget?.full_name ?? '',
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRemoveTarget(null)}
              disabled={removing}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleRemove()}
              disabled={removing}
            >
              {removing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              {removing ? t('admins.removing') : t('admins.removeConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
