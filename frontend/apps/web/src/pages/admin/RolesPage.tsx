import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Tabs,
  Textarea,
  useModal,
  useToast,
} from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { useStaff } from '../../hooks/clinical';
import {
  type CataloguePermission,
  type RoleSummary,
  useCreateRole,
  useDeleteRole,
  useGrantRole,
  usePatchRole,
  usePermissionCatalogue,
  useRevokeGrant,
  useRole,
  useRoles,
  useUserGrants,
  useUserPermissions,
} from '../../hooks/roles';

/**
 * Roles and access for one facility.
 *
 * Nothing on this page is an authorization control. It hides platform
 * permissions and marks presets read-only because offering them would only
 * produce a refusal, but every rule is enforced by the API -- which refuses to
 * confer platform authority and refuses to let anyone raise their own -- and
 * when it refuses, its reason is what is shown.
 */

type Tab = 'roles' | 'access';
type Filter = 'all' | 'preset' | 'facility';

const errMessage = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/** Platform permissions cannot be conferred by a facility; never offer them. */
const conferrable = (p: CataloguePermission) => !p.key.startsWith('platform:');

function groupByDomain<T extends { domain: string }>(items: T[]) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const list = groups.get(item.domain) ?? [];
    list.push(item);
    groups.set(item.domain, list);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
}

export default function RolesPage({ portal = 'admin' }: { portal?: 'admin' | 'org' }) {
  const t = usePortalT();
  const [searchParams] = useSearchParams();
  const initialUserId = searchParams.get('userId');
  const [tab, setTab] = useState<Tab>(initialUserId ? 'access' : 'roles');
  const Shell = portal === 'org' ? OrgPortal : AdminPortal;

  return (
    <Shell activePage="roles" title="Roles & permissions">
      <PageHeader
        title={t('roles.title', 'Roles & permissions')}
        subtitle={t('roles.subtitle', 'What each role allows, and who holds it')}
      />
      <Tabs
        label={t('roles.tabs', 'Roles and access')}
        value={tab}
        onChange={setTab}
        items={[
          { id: 'roles', label: t('roles.tabRoles', 'Roles') },
          { id: 'access', label: t('roles.tabAccess', 'Staff access') },
        ]}
      />
      <div style={{ marginTop: 16 }}>{tab === 'roles' ? <RolesTab /> : <AccessTab initialUserId={initialUserId} />}</div>
    </Shell>
  );
}

/* ─────────────────────────────── Roles ─────────────────────────────── */

function RolesTab() {
  const t = usePortalT();
  const { data: roles = [], isLoading, error, refetch } = useRoles();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ mode: 'create' | 'edit' | 'clone'; roleId?: string } | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return roles.filter(
      (r) =>
        (filter === 'all' || (filter === 'preset' ? r.preset : !r.preset)) &&
        // Identity presets apply automatically and cannot be granted.
        !r.slug?.startsWith('legacy_') &&
        (!q || r.name.toLowerCase().includes(q) || (r.description ?? '').toLowerCase().includes(q)),
    );
  }, [roles, filter, query]);

  return (
    <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 360px) 1fr', gap: 16, alignItems: 'start' }}>
        <Card>
          <div style={{ padding: 16, display: 'grid', gap: 10 }}>
            <Input
              id="role-search"
              placeholder={t('roles.search', 'Search roles')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={t('roles.search', 'Search roles')}
            />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {(['all', 'preset', 'facility'] as Filter[]).map((f) => (
                <Button key={f} size="sm" variant={filter === f ? 'primary' : 'ghost'} onClick={() => setFilter(f)}>
                  {f === 'all' ? t('roles.filterAll', 'All') : f === 'preset' ? t('roles.filterPreset', 'Presets') : t('roles.filterFacility', 'This facility')}
                </Button>
              ))}
            </div>
            <Button variant="primary" onClick={() => setEditor({ mode: 'create' })}>
              + {t('roles.create', 'New role')}
            </Button>
          </div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: 560, overflowY: 'auto' }}>
            {visible.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setSelected(r.id)}
                  aria-current={selected === r.id}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '10px 16px',
                    border: 0,
                    borderTop: '1px solid var(--color-border)',
                    background: selected === r.id ? 'var(--color-surface-2, rgba(0,0,0,.04))' : 'transparent',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontWeight: 600 }}>{r.name}</span>
                    <Badge variant={r.preset ? 'blue' : 'success'}>{r.preset ? t('roles.preset', 'Preset') : t('roles.facility', 'Facility')}</Badge>
                  </div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {r.permissions} {t('roles.permissions', 'permissions')} · {r.holders} {t('roles.holders', 'holders')}
                    {!r.active && ` · ${t('common.inactive', 'Inactive')}`}
                  </div>
                </button>
              </li>
            ))}
            {visible.length === 0 && (
              <li className="muted" style={{ padding: 16 }}>
                {t('roles.none', 'No roles match.')}
              </li>
            )}
          </ul>
        </Card>

        {selected ? (
          <RoleDetailPanel
            key={selected}
            roleId={selected}
            summary={roles.find((r) => r.id === selected)}
            onEdit={() => setEditor({ mode: 'edit', roleId: selected })}
            onClone={() => setEditor({ mode: 'clone', roleId: selected })}
            onDeleted={() => setSelected(null)}
          />
        ) : (
          <Card>
            <p className="muted" style={{ padding: 24 }}>
              {t('roles.pick', 'Choose a role to see what it allows.')}
            </p>
          </Card>
        )}
      </div>

      {editor && (
        <RoleEditor
          mode={editor.mode}
          roleId={editor.roleId}
          onClose={() => setEditor(null)}
          onSaved={(id) => {
            setEditor(null);
            if (id) setSelected(id);
          }}
        />
      )}
    </PageState>
  );
}

function RoleDetailPanel({
  roleId,
  summary,
  onEdit,
  onClone,
  onDeleted,
}: {
  roleId: string;
  summary?: RoleSummary;
  onEdit: () => void;
  onClone: () => void;
  onDeleted: () => void;
}) {
  const t = usePortalT();
  const { data: role, isLoading, error, refetch } = useRole(roleId);
  const { data: catalogue = [] } = usePermissionCatalogue();
  const patchRole = usePatchRole();
  const deleteRole = useDeleteRole();
  const { confirm } = useModal();
  const { showToast } = useToast();
  const sensitive = useMemo(() => new Set(catalogue.filter((p) => p.sensitive).map((p) => p.key)), [catalogue]);

  const toggleActive = async () => {
    if (!role) return;
    const holders = summary?.holders ?? 0;
    if (role.active && holders > 0) {
      const ok = await confirm({
        title: t('roles.deactivateTitle', 'Deactivate this role?'),
        body: t('roles.deactivateBody', `${holders} member(s) of staff hold it and lose its permissions immediately.`),
        confirmLabel: t('roles.deactivate', 'Deactivate'),
      });
      if (!ok) return;
    }
    patchRole.mutate(
      { id: role.id, body: { active: !role.active } },
      {
        onSuccess: () => showToast(role.active ? `${role.name} deactivated` : `${role.name} activated`),
        onError: (e) => showToast(errMessage(e, 'Update failed')),
      },
    );
  };

  const remove = async () => {
    if (!role) return;
    const ok = await confirm({
      title: t('roles.deleteTitle', 'Delete this role?'),
      body: t('roles.deleteBody', 'This cannot be undone.'),
      confirmLabel: t('common.delete', 'Delete'),
    });
    if (!ok) return;
    deleteRole.mutate(role.id, {
      onSuccess: () => {
        showToast(`${role.name} deleted`);
        onDeleted();
      },
      onError: (e) => showToast(errMessage(e, 'Delete failed')),
    });
  };

  return (
    <Card>
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {role && (
          <div style={{ padding: 20, display: 'grid', gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18 }}>{role.name}</h2>
                {role.description && <p className="muted" style={{ margin: '4px 0 0' }}>{role.description}</p>}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'start' }}>
                {role.editable ? (
                  <>
                    <Button size="sm" variant="soft" onClick={onEdit}>{t('common.edit', 'Edit')}</Button>
                    <Button size="sm" variant="ghost" onClick={() => void toggleActive()} disabled={patchRole.isPending}>
                      {role.active ? t('roles.deactivate', 'Deactivate') : t('roles.activate', 'Activate')}
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => void remove()} disabled={deleteRole.isPending}>
                      {t('common.delete', 'Delete')}
                    </Button>
                  </>
                ) : (
                  <Button size="sm" variant="soft" onClick={onClone}>{t('roles.clone', 'Copy as facility role')}</Button>
                )}
              </div>
            </div>
            {!role.editable && (
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                {t('roles.presetNote', 'Presets are shared by every facility and cannot be edited here. Copy one to adapt it.')}
              </p>
            )}
            {groupByDomain(role.permissions).map(([domain, perms]) => (
              <section key={domain}>
                <h3 style={{ margin: '0 0 6px', fontSize: 13, textTransform: 'uppercase', letterSpacing: '.04em' }} className="muted">
                  {domain}
                </h3>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {perms.map((p) => (
                    <Badge key={p.key} variant={sensitive.has(p.key) ? 'orange' : 'blue'}>
                      {p.label}
                      {sensitive.has(p.key) ? ' · sensitive' : ''}
                    </Badge>
                  ))}
                </div>
              </section>
            ))}
            {role.permissions.length === 0 && <p className="muted">{t('roles.empty', 'This role grants nothing.')}</p>}
          </div>
        )}
      </PageState>
    </Card>
  );
}

function RoleEditor({
  mode,
  roleId,
  onClose,
  onSaved,
}: {
  mode: 'create' | 'edit' | 'clone';
  roleId?: string;
  onClose: () => void;
  onSaved: (id?: string) => void;
}) {
  const t = usePortalT();
  const { data: catalogue = [] } = usePermissionCatalogue();
  const { data: source } = useRole(mode === 'create' ? null : roleId ?? null);
  const createRole = useCreateRole();
  const patchRole = usePatchRole();
  const { showToast } = useToast();

  const [name, setName] = useState<string | null>(null);
  const [description, setDescription] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [domain, setDomain] = useState('');
  const [search, setSearch] = useState('');

  // Seed from the source role once it arrives, without overwriting edits.
  const effName = name ?? (mode === 'edit' ? source?.name ?? '' : mode === 'clone' && source ? `${source.name} (copy)` : '');
  const effDescription = description ?? (mode === 'create' ? '' : source?.description ?? '');
  const effPicked = picked ?? new Set(mode === 'create' ? [] : (source?.permissions ?? []).map((p) => p.key));

  const offered = catalogue.filter(conferrable);
  const domains = [...new Set(offered.map((p) => p.domain))].sort();
  const shown = offered.filter(
    (p) =>
      (!domain || p.domain === domain) &&
      (!search.trim() || `${p.label} ${p.key}`.toLowerCase().includes(search.trim().toLowerCase())),
  );

  const toggle = (key: string) => {
    const next = new Set(effPicked);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setPicked(next);
  };

  const save = () => {
    const body = { name: effName.trim(), description: effDescription.trim() || undefined, permissions: [...effPicked] };
    if (body.name.length < 2) {
      showToast(t('roles.nameRequired', 'Give the role a name of at least two characters.'));
      return;
    }
    if (mode === 'edit' && roleId) {
      patchRole.mutate(
        { id: roleId, body },
        { onSuccess: () => { showToast(`${body.name} saved`); onSaved(roleId); }, onError: (e) => showToast(errMessage(e, 'Save failed')) },
      );
    } else {
      createRole.mutate(body, {
        onSuccess: (res) => { showToast(`${body.name} created`); onSaved(res.id); },
        onError: (e) => showToast(errMessage(e, 'Create failed')),
      });
    }
  };

  const pending = createRole.isPending || patchRole.isPending;
  const title = mode === 'edit' ? t('roles.editTitle', 'Edit role') : mode === 'clone' ? t('roles.cloneTitle', 'Copy role') : t('roles.createTitle', 'New role');

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      subtitle={`${effPicked.size} ${t('roles.selected', 'permissions selected')}`}
      size="xl"
      footer={
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Button variant="ghost" onClick={onClose}>{t('common.cancel', 'Cancel')}</Button>
          <Button variant="primary" onClick={save} disabled={pending}>{pending ? t('common.saving', 'Saving…') : t('common.save', 'Save')}</Button>
        </div>
      }
    >
      <div style={{ display: 'grid', gap: 12 }}>
        <Field label={t('roles.name', 'Name')} required>
          {(p) => <Input {...p} value={effName} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label={t('roles.description', 'Description')}>
          {(p) => <Textarea {...p} rows={2} value={effDescription} onChange={(e) => setDescription(e.target.value)} />}
        </Field>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label={t('roles.module', 'Module')}>
            {(p) => (
              <Select {...p} value={domain} onChange={(e) => setDomain(e.target.value)}>
                <option value="">{t('roles.allModules', 'All modules')}</option>
                {domains.map((d) => <option key={d} value={d}>{d}</option>)}
              </Select>
            )}
          </Field>
          <Field label={t('roles.filter', 'Filter')}>
            {(p) => <Input {...p} placeholder="e.g. invoice" value={search} onChange={(e) => setSearch(e.target.value)} />}
          </Field>
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
          {t('roles.editorNote', 'Platform permissions are not offered: a facility cannot confer them. Sensitive permissions are marked.')}
        </p>
        <div style={{ maxHeight: 380, overflowY: 'auto', display: 'grid', gap: 14 }}>
          {groupByDomain(shown).map(([d, perms]) => (
            <fieldset key={d} style={{ border: 0, margin: 0, padding: 0 }}>
              <legend className="muted" style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 4 }}>{d}</legend>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 4 }}>
                {perms.map((p) => (
                  <label key={p.key} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5, cursor: 'pointer' }}>
                    <input type="checkbox" checked={effPicked.has(p.key)} onChange={() => toggle(p.key)} />
                    <span>
                      {p.label}
                      {p.sensitive && <Badge variant="orange"> sensitive</Badge>}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      </div>
    </Modal>
  );
}

/* ─────────────────────────────── Access ─────────────────────────────── */

function AccessTab({ initialUserId }: { initialUserId?: string | null }) {
  const t = usePortalT();
  const { data: staff = [], isLoading, error, refetch } = useStaff();
  const [userId, setUserId] = useState<string | null>(initialUserId ?? null);

  return (
    <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 320px) 1fr', gap: 16, alignItems: 'start' }}>
        <Card>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: 600, overflowY: 'auto' }}>
            {staff.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setUserId(s.id)}
                  aria-current={userId === s.id}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '10px 16px',
                    border: 0,
                    borderBottom: '1px solid var(--color-border)',
                    background: userId === s.id ? 'var(--color-surface-2, rgba(0,0,0,.04))' : 'transparent',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontWeight: 600 }}>{s.name}</div>
                  <div className="muted" style={{ fontSize: 12 }}>{s.role}</div>
                </button>
              </li>
            ))}
            {staff.length === 0 && <li className="muted" style={{ padding: 16 }}>{t('staff.noStaff', 'No staff yet.')}</li>}
          </ul>
        </Card>
        {userId ? (
          // Keyed so the grant form resets when the person changes: without it,
          // a role picked for one member of staff stayed selected for the next.
          <UserAccess key={userId} userId={userId} />
        ) : (
          <Card>
            <p className="muted" style={{ padding: 24 }}>{t('roles.pickUser', 'Choose a member of staff to see and change their access.')}</p>
          </Card>
        )}
      </div>
    </PageState>
  );
}

function UserAccess({ userId }: { userId: string }) {
  const t = usePortalT();
  const { data: grants, isLoading, error, refetch } = useUserGrants(userId);
  const { data: effective } = useUserPermissions(userId);
  const { data: roles = [] } = useRoles();
  const { data: catalogue = [] } = usePermissionCatalogue();
  const grant = useGrantRole();
  const revoke = useRevokeGrant();
  const { confirm } = useModal();
  const { showToast } = useToast();
  const [roleId, setRoleId] = useState('');
  const [reason, setReason] = useState('');
  const [expiresAt, setExpiresAt] = useState('');

  const grantable = roles.filter((r) => r.active && !r.slug?.startsWith('legacy_'));
  const labels = useMemo(() => new Map(catalogue.map((p) => [p.key, p])), [catalogue]);

  const submit = async () => {
    const role = grantable.find((r) => r.id === roleId);
    if (!role) return;
    const ok = await confirm({
      title: t('roles.grantTitle', 'Grant this role?'),
      body: `${role.name} → ${grants?.user.name ?? ''}. ${role.permissions} permission(s), effective immediately.`,
      confirmLabel: t('roles.grant', 'Grant'),
    });
    if (!ok) return;
    grant.mutate(
      {
        userId,
        roleId,
        reason: reason.trim() || undefined,
        // The date input yields a local calendar day; send end of that day.
        expiresAt: expiresAt ? new Date(`${expiresAt}T23:59:59`).toISOString() : undefined,
      },
      {
        onSuccess: () => {
          showToast(`${role.name} granted`);
          setRoleId('');
          setReason('');
          setExpiresAt('');
        },
        // A refusal -- platform authority, or raising one's own -- arrives here
        // with the server's reason, which is the useful thing to show.
        onError: (e) => showToast(errMessage(e, 'Grant refused')),
      },
    );
  };

  const remove = async (grantId: string, roleName: string) => {
    const ok = await confirm({
      title: t('roles.revokeTitle', 'Revoke this role?'),
      body: `${roleName} — effective immediately.`,
      confirmLabel: t('roles.revoke', 'Revoke'),
    });
    if (!ok) return;
    revoke.mutate({ userId, grantId }, {
      onSuccess: () => showToast(`${roleName} revoked`),
      onError: (e) => showToast(errMessage(e, 'Revoke failed')),
    });
  };

  const scopedKeys = new Set(Object.keys(effective?.scoped ?? {}));

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Card>
        <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
          {grants && (
            <div style={{ padding: 20, display: 'grid', gap: 14 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18 }}>{grants.user.name}</h2>
                <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
                  {t('roles.identity', 'Identity role')}: {grants.user.role} — {t('roles.identityNote', 'applies automatically')}
                </p>
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--color-border)', textAlign: 'left' }}>
                    <th style={{ padding: '8px 0' }}>{t('roles.role', 'Role')}</th>
                    <th>{t('roles.scope', 'Scope')}</th>
                    <th>{t('roles.expires', 'Expires')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {grants.grants.map((g) => (
                    <tr key={g.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                      <td style={{ padding: '8px 0' }}>
                        {g.role.name}
                        {g.reason && <div className="muted" style={{ fontSize: 12 }}>{g.reason}</div>}
                      </td>
                      <td>{g.ward?.name ?? g.department?.name ?? t('roles.wholeFacility', 'Whole facility')}</td>
                      <td>
                        {g.expiresAt ? new Date(g.expiresAt).toLocaleDateString() : '—'}
                        {g.expired && <Badge variant="orange"> {t('roles.expired', 'expired')}</Badge>}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <Button size="sm" variant="ghost" onClick={() => void remove(g.id, g.role.name)} disabled={revoke.isPending}>
                          {t('roles.revoke', 'Revoke')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {grants.grants.length === 0 && (
                    <tr><td colSpan={4} className="muted" style={{ padding: '10px 0' }}>{t('roles.noGrants', 'No roles granted beyond the identity role.')}</td></tr>
                  )}
                </tbody>
              </table>
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12, alignItems: 'end' }}>
                <Field label={t('roles.grantRole', 'Grant a role')}>
                  {(p) => (
                    <Select {...p} value={roleId} onChange={(e) => setRoleId(e.target.value)}>
                      <option value="">{t('roles.chooseRole', 'Choose a role…')}</option>
                      {grantable.map((r) => (
                        <option key={r.id} value={r.id}>{r.name}{r.preset ? '' : ' (facility)'}</option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label={t('roles.expiresOptional', 'Expires (optional)')}>
                  {(p) => <Input {...p} type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />}
                </Field>
              </div>
              <Field label={t('roles.reason', 'Reason')} hint={t('roles.reasonHint', 'Recorded in the audit trail.')}>
                {(p) => <Input {...p} value={reason} onChange={(e) => setReason(e.target.value)} />}
              </Field>
              <div>
                <Button variant="primary" onClick={() => void submit()} disabled={!roleId || grant.isPending}>
                  {grant.isPending ? t('common.saving', 'Saving…') : t('roles.grant', 'Grant')}
                </Button>
              </div>
            </div>
          )}
        </PageState>
      </Card>

      {effective && (
        <Card>
          <div style={{ padding: 20, display: 'grid', gap: 12 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>
              {t('roles.effective', 'What they can actually do')} ({effective.permissions.length})
            </h3>
            <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
              {t('roles.effectiveNote', 'Identity role plus every unexpired grant. Ward- or department-limited permissions are marked.')}
            </p>
            {groupByDomain(
              effective.permissions.map((key) => ({ key, domain: labels.get(key)?.domain ?? 'Other', label: labels.get(key)?.label ?? key })),
            ).map(([domain, perms]) => (
              <section key={domain}>
                <h4 className="muted" style={{ margin: '0 0 6px', fontSize: 12, textTransform: 'uppercase', letterSpacing: '.04em' }}>{domain}</h4>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {perms.map((p) => (
                    <Badge key={p.key} variant={scopedKeys.has(p.key) ? 'orange' : 'blue'}>
                      {p.label}
                      {scopedKeys.has(p.key) ? ' · limited' : ''}
                    </Badge>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
