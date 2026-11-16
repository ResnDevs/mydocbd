import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import { getPickedBranch, setPickedBranch } from '../lib/branch';

interface Mine {
  restricted: boolean;
  branches: Array<{ id: string; name: string; isDefault: boolean }>;
}

/**
 * Which branch the console is looking at. Hidden for a clinic with one branch.
 * Changing it refetches everything on screen, because every list on the server
 * reads the same header.
 */
export function BranchSwitcher() {
  const qc = useQueryClient();
  const [picked, setPicked] = useState<string | null>(() => getPickedBranch());
  const { data } = useQuery({
    queryKey: ['branches', 'mine'],
    queryFn: () => apiFetch<Mine>('/branches/mine', { headers: { 'x-branch-id': '' } }),
    staleTime: 5 * 60_000,
  });

  // A stored branch the person no longer works at would make every list 404.
  useEffect(() => {
    if (data && picked && !data.branches.some((b) => b.id === picked)) {
      setPickedBranch(null);
      setPicked(null);
      void qc.invalidateQueries();
    }
  }, [data, picked, qc]);

  if (!data || data.branches.length < 2) return null;

  const change = (value: string) => {
    const next = value || null;
    setPickedBranch(next);
    setPicked(next);
    void qc.invalidateQueries();
  };

  return (
    <label className="branch-switcher" title="Branch">
      <select className="input" value={picked ?? ''} onChange={(e) => change(e.target.value)} aria-label="Branch">
        <option value="">{data.restricted ? 'All my branches' : 'All branches'}</option>
        {data.branches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </label>
  );
}
