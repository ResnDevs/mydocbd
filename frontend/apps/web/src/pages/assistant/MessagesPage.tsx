import { AssistantPortal } from '../../layouts/AssistantPortal';
import { MessagesInboxPage } from '../shared/MessagesInboxPage';

export default function AssistantMessagesPage() {
  return <MessagesInboxPage portal="assistant" Layout={AssistantPortal} />;
}
