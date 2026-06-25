import { Outlet } from 'react-router-dom';
import { AssistantSessionProvider } from '../context/AssistantSessionContext';

/** Shared assistant session for all /desk routes — hooks must run inside this shell. */
export function AssistantDeskLayout() {
  return (
    <AssistantSessionProvider>
      <Outlet />
    </AssistantSessionProvider>
  );
}
