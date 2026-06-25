import { PageHeader } from '@connected-care/ui';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { usePortalT } from '../../context/PortalI18nContext';
import { FaqList } from '../shared/FaqList';
import { portalFaqs, portalFaqSubtitles } from '../shared/portalFaqContent';

export default function AssistantFaqPage() {
  const t = usePortalT();
  return (
    <AssistantPortal activePage="help" title="Help & FAQ">
      <PageHeader
        title={t('faq.title', 'Help & FAQ')}
        subtitle={t('faq.subtitle', portalFaqSubtitles.assistant)}
      />
      <FaqList items={portalFaqs.assistant} />
    </AssistantPortal>
  );
}
