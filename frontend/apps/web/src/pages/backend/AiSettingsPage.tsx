import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { usePortalT } from '../../context/PortalI18nContext';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

const MODEL_OPTIONS = [
  'claude-3-5-haiku-20241022',
  'claude-3-5-sonnet-20241022',
  'claude-3-opus-20240229',
  'claude-sonnet-4-20250514',
];

export default function BackendAiSettingsPage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [model, setModel] = useState('claude-3-5-haiku-20241022');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['integrations'],
    queryFn: () =>
      apiFetch<{ ai?: { model: string; configured: boolean } }>('/integrations'),
  });

  useEffect(() => {
    if (data?.ai?.model) setModel(data.ai.model);
  }, [data?.ai?.model]);

  const save = useMutation({
    mutationFn: () => apiFetch('/integrations/ai', { method: 'PUT', body: JSON.stringify({ model }) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['integrations'] });
      showToast('AI model saved');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Save failed'),
  });

  return (
    <BackendPortal activePage="ai" title={t('ai.title', 'AI clinical assistant')}>
      <PageHeader title={t('ai.title', 'AI clinical assistant')} subtitle={t('ai.subtitle', 'Anthropic model used by doctor and patient chat')} />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <Card>
          <div className="card-h"><h3>{t('ai.modelConfig', 'Model configuration')}</h3></div>
          <div style={{ padding: 20, maxWidth: 480 }}>
            <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
              API key: {data?.ai?.configured ? 'ANTHROPIC_API_KEY set' : 'not configured — keyword fallback only'}
            </p>
            <div className="auth-field">
              <label>Anthropic model</label>
              <select className="input" value={model} onChange={(e) => setModel(e.target.value)}>
                {MODEL_OPTIONS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
                {!MODEL_OPTIONS.includes(model) && <option value={model}>{model}</option>}
              </select>
            </div>
            <input
              className="input"
              style={{ marginTop: 8 }}
              placeholder="Or type a custom model ID"
              value={model}
              onChange={(e) => setModel(e.target.value)}
            />
            <button type="button" className="btn btn-primary btn-sm" style={{ marginTop: 12 }} disabled={save.isPending} onClick={() => save.mutate()}>
              {t('ai.saveModel', 'Save model')}
            </button>
          </div>
        </Card>
      </PageState>
    </BackendPortal>
  );
}
