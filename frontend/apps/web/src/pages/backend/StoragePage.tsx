import { useEffect, useState } from 'react';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BackendPortal } from '../../layouts/BackendPortal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { apiFetch } from '../../lib/api';

export default function StoragePage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [form, setForm] = useState({ provider: 'local' as 'local' | 's3' | 'r2', bucket: '', region: '', endpoint: '', accessKey: '', secretKey: '' });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['integrations'],
    queryFn: () =>
      apiFetch<{ storage: { provider: string; bucket: string; region: string; endpoint?: string; configured: boolean } }>('/integrations'),
  });

  useEffect(() => {
    if (data?.storage) {
      setForm((f) => ({
        ...f,
        provider: (data.storage.provider as 'local' | 's3' | 'r2') || 'local',
        bucket: data.storage.bucket,
        region: data.storage.region,
        endpoint: data.storage.endpoint ?? '',
      }));
    }
  }, [data]);

  const save = useMutation({
    mutationFn: () => apiFetch('/integrations/storage', { method: 'PUT', body: JSON.stringify(form) }),
    onSuccess: () => {
      showToast('Storage settings saved');
      qc.invalidateQueries({ queryKey: ['integrations'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Save failed'),
  });

  return (
    <BackendPortal activePage="storage" title="File storage">
      <PageHeader title={t('storage.title', 'File storage')} subtitle={t('storage.subtitle', 'Patient reports and uploads — local disk or S3-compatible bucket')} />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <div style={{ maxWidth: 640 }}>
        <Card>
          <div style={{ padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
              <h3 style={{ margin: 0 }}>{t('common.storageProvider', 'Storage provider')}</h3>
              <Badge variant={data?.storage.configured ? 'success' : 'orange'}>
                {data?.storage.configured ? t('common.configured', 'Configured') : t('common.defaultLocal', 'Default local')}
              </Badge>
            </div>
            <div className="auth-field">
              <label>Provider</label>
              <select className="input" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value as 'local' | 's3' | 'r2' })}>
                <option value="local">Local disk (UPLOAD_DIR)</option>
                <option value="s3">Amazon S3</option>
                <option value="r2">Cloudflare R2</option>
              </select>
            </div>
            {form.provider !== 'local' && (
              <>
                <div className="auth-field"><label>Bucket</label><input className="input" value={form.bucket} onChange={(e) => setForm({ ...form, bucket: e.target.value })} /></div>
                <div className="auth-field"><label>Region</label><input className="input" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} placeholder="ap-south-1" /></div>
                {form.provider === 'r2' && (
                  <div className="auth-field"><label>Endpoint</label><input className="input" value={form.endpoint} onChange={(e) => setForm({ ...form, endpoint: e.target.value })} /></div>
                )}
                <div className="auth-field"><label>Access key</label><input className="input" value={form.accessKey} onChange={(e) => setForm({ ...form, accessKey: e.target.value })} placeholder="Leave blank to keep current" /></div>
                <div className="auth-field"><label>Secret key</label><input className="input" type="password" value={form.secretKey} onChange={(e) => setForm({ ...form, secretKey: e.target.value })} placeholder="Leave blank to keep current" /></div>
              </>
            )}
            <button type="button" className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>
              {save.isPending ? t('common.saving', 'Saving…') : t('common.saveStorageSettings', 'Save storage settings')}
            </button>
          </div>
        </Card>
        </div>
      </PageState>
    </BackendPortal>
  );
}
