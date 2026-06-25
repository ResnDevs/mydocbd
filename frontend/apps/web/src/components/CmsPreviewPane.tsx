type Props = {
  namespace: string;
  locale: 'en' | 'bn';
  keyName: string;
  value: string;
};

type ThemePreviewProps = {
  tokens: Record<string, string>;
};

export function CmsThemePreviewPane({ tokens }: ThemePreviewProps) {
  return (
    <div
      className="cms-preview-default"
      style={{
        padding: 24,
        background: tokens.colorBgSoft ?? 'var(--color-bg-soft)',
        borderRadius: 8,
      }}
    >
      <div className="cms-preview-label">Portal hub preview</div>
      <div
        style={{
          background: tokens.colorPrimaryDark ?? tokens.colorPrimary ?? 'var(--color-primary-dark)',
          color: '#fff',
          padding: '12px 16px',
          borderRadius: 8,
          marginBottom: 12,
          fontSize: 13,
        }}
      >
        Connected Care
      </div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        {[
          { label: 'Doctor', key: 'colorBlue' },
          { label: 'Assistant', key: 'colorMint' },
          { label: 'Patient', key: 'colorPink' },
          { label: 'Admin', key: 'colorYellow' },
        ].map(({ label, key }) => (
          <div
            key={key}
            style={{
              flex: 1,
              padding: '10px 8px',
              borderRadius: 8,
              background: tokens[key] ?? '#ccc',
              color: '#fff',
              fontSize: 11,
              fontWeight: 600,
              textAlign: 'center',
            }}
          >
            {label}
          </div>
        ))}
      </div>
      <p style={{ margin: 0, fontFamily: tokens.fontFamily, color: tokens.colorText ?? 'var(--color-text)' }}>
        Sample body text
      </p>
      <p className="bn" style={{ margin: '8px 0 0', fontFamily: tokens.fontFamilyBn, color: tokens.colorMuted ?? 'var(--color-muted)' }}>
        নমুনা বাংলা পাঠ্য
      </p>
    </div>
  );
}

export function CmsPreviewPane({ namespace, locale, keyName, value }: Props) {
  const shortKey = keyName.replace(`${namespace}.`, '');

  if (namespace === 'patient') {
    return (
      <div className="cms-preview-phone">
        <div className="cms-preview-phone-notch" />
        <div className="cms-preview-phone-body">
          <div className="cms-preview-label">Patient PWA preview</div>
          <div className={`cms-preview-text${locale === 'bn' ? ' bn' : ''}`}>{value || '—'}</div>
          <div className="cms-preview-meta">
            <code>{shortKey}</code>
          </div>
        </div>
      </div>
    );
  }

  if (namespace.startsWith('nav.')) {
    return (
      <div className="cms-preview-sidebar">
        <div className="cms-preview-label">Nav label preview</div>
        <div className="cms-preview-nav-item">
          <span className={`cms-preview-nav-text${locale === 'bn' ? ' bn' : ''}`}>{value || '—'}</span>
        </div>
        <div className="cms-preview-meta">
          <code>{keyName}</code>
        </div>
      </div>
    );
  }

  if (namespace === 'public.landing') {
    return (
      <div className="cms-preview-hero">
        <div className="cms-preview-label">Landing page preview</div>
        <div className={`cms-preview-hero-text${locale === 'bn' ? ' bn' : ''}`}>{value || '—'}</div>
        <div className="cms-preview-meta">
          <code>{shortKey}</code>
        </div>
      </div>
    );
  }

  return (
    <div className="cms-preview-default">
      <div className="cms-preview-label">Live preview</div>
      <div className={`cms-preview-text${locale === 'bn' ? ' bn' : ''}`}>{value || '—'}</div>
      <div className="cms-preview-meta">
        <code>{keyName}</code>
      </div>
    </div>
  );
}
