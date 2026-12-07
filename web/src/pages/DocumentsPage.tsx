import { useState } from 'react';
import { ResourcePage } from '../components/ResourcePage';
import { resourceConfigs } from './resourceConfigs';
import { HomeownerFormsTab } from './HomeownerFormsTab';

type Tab = 'records' | 'forms';

/** Documents module: existing document records plus downloadable forms. */
export function DocumentsPage() {
  const [tab, setTab] = useState<Tab>('records');

  return (
    <div>
      <div className="page-tabs" role="tablist" aria-label="Documents">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'records'}
          className={`page-tab ${tab === 'records' ? 'active' : ''}`}
          onClick={() => setTab('records')}
        >
          My Documents
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'forms'}
          className={`page-tab ${tab === 'forms' ? 'active' : ''}`}
          onClick={() => setTab('forms')}
        >
          Downloadable Forms
        </button>
      </div>

      {tab === 'records' ? (
        <ResourcePage config={resourceConfigs.documents} />
      ) : (
        <HomeownerFormsTab />
      )}
    </div>
  );
}
