import { PageHeader } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { usePortalT } from '../../context/PortalI18nContext';
import { FaqList } from '../shared/FaqList';
import { portalFaqs, portalFaqSubtitles } from '../shared/portalFaqContent';

export default function BackendFaqPage() {
  const t = usePortalT();
  return (
    <BackendPortal activePage="help" title="Help & FAQ">
      <PageHeader
        title={t('faq.title', 'Help & FAQ')}
        subtitle={t('faq.subtitle', portalFaqSubtitles.backend)}
      />
      <FaqList items={portalFaqs.backend} />
    </BackendPortal>
  );
}
