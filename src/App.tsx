import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  FileSpreadsheet,
  FolderKanban,
  Layers,
  Menu,
  Plus,
  Upload,
  X,
} from 'lucide-react';
import { AssetDrawer } from './components/AssetDrawer.tsx';
import { CsvImportModal } from './components/CsvImportModal.tsx';
import { DepartmentsView } from './components/DepartmentsView.tsx';
import { LocationsView } from './components/LocationsView.tsx';
import { ManagerReportsView } from './components/ManagerReportsView.tsx';
import { OverviewRegister } from './components/OverviewRegister.tsx';
import { formatTimeOnly } from './lib/formatters.ts';
import type {
  Asset,
  AssetStatus,
  AuditLogEntry,
  LocationConfig,
  ManagerReport,
  RegisterSnapshot,
} from './types/asset.ts';

type WorkspaceTab = 'register' | 'departments' | 'locations' | 'reports';

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: typeof Layers;
}> = [
  { id: 'register', label: 'Hardware Register', icon: Layers },
  { id: 'departments', label: 'Departments', icon: FolderKanban },
  { id: 'locations', label: 'Office Locations', icon: Building2 },
  { id: 'reports', label: 'Manager Reports', icon: FileSpreadsheet },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('register');
  const [assets, setAssets] = useState<Asset[]>([]);
  const [locations, setLocations] = useState<LocationConfig[]>([]);
  const [reports, setReports] = useState<ManagerReport[]>([]);
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);
  const [connectedClients, setConnectedClients] = useState(1);
  const [sseState, setSseState] = useState<'connecting' | 'live' | 'reconnecting'>('connecting');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [locationFilter, setLocationFilter] = useState('ALL');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [selectedReportLocId, setSelectedReportLocId] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const hasConnectedOnce = useRef(false);

  const applySnapshot = useCallback((snapshot: RegisterSnapshot) => {
    setAssets(snapshot.assets);
    setLocations(snapshot.locations);
    setReports(snapshot.reports);
    setAuditLog(snapshot.auditLog);
    setConnectedClients(snapshot.connectedClients);
    setSelectedReportLocId((prev) =>
      prev && snapshot.locations.some((l) => l.id === prev)
        ? prev
        : snapshot.locations[0]?.id ?? ''
    );
  }, []);

  const fetchSnapshot = useCallback(async () => {
    try {
      const res = await fetch('/api/snapshot');
      if (!res.ok) throw new Error(`Server returned ${res.status}`);
      const data = (await res.json()) as RegisterSnapshot;
      applySnapshot(data);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to connect to AssetLedger server.'
      );
    } finally {
      setLoading(false);
    }
  }, [applySnapshot]);

  useEffect(() => {
    fetchSnapshot();

    const eventSource = new EventSource('/api/events');

    eventSource.addEventListener('connected', (event) => {
      const data = JSON.parse((event as MessageEvent).data) as { connectedClients: number };
      setConnectedClients(data.connectedClients);
      setSseState('live');
      if (hasConnectedOnce.current) {
        fetchSnapshot();
      }
      hasConnectedOnce.current = true;
    });

    eventSource.addEventListener('presence:update', (event) => {
      const data = JSON.parse((event as MessageEvent).data) as { connectedClients: number };
      setConnectedClients(data.connectedClients);
    });

    eventSource.addEventListener('asset:created', (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as {
        asset: Asset;
        audit: AuditLogEntry;
        locations: LocationConfig[];
        autoReports: ManagerReport[];
      };
      setAssets((prev) => {
        if (prev.some((a) => a.id === payload.asset.id)) return prev;
        return [payload.asset, ...prev];
      });
      setLocations(payload.locations);
      if (payload.audit) {
        setAuditLog((prev) =>
          prev.some((e) => e.id === payload.audit.id) ? prev : [payload.audit, ...prev].slice(0, 100)
        );
      }
      if (payload.autoReports?.length) {
        setReports((prev) => {
          const updatedIds = new Set(payload.autoReports.map((r) => r.locationId));
          return [...payload.autoReports, ...prev.filter((r) => !updatedIds.has(r.locationId))];
        });
      }
    });

    eventSource.addEventListener('asset:updated', (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as {
        asset: Asset;
        audit: AuditLogEntry;
        locations: LocationConfig[];
        autoReports: ManagerReport[];
      };
      setAssets((prev) =>
        prev.map((item) => (item.id === payload.asset.id ? payload.asset : item))
      );
      setLocations(payload.locations);
      if (payload.audit) {
        setAuditLog((prev) =>
          prev.some((e) => e.id === payload.audit.id) ? prev : [payload.audit, ...prev].slice(0, 100)
        );
      }
      if (payload.autoReports?.length) {
        setReports((prev) => {
          const updatedIds = new Set(payload.autoReports.map((r) => r.locationId));
          return [...payload.autoReports, ...prev.filter((r) => !updatedIds.has(r.locationId))];
        });
      }
    });

    eventSource.addEventListener('asset:deleted', (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as {
        id: string;
        audit: AuditLogEntry;
        locations: LocationConfig[];
        autoReports: ManagerReport[];
      };
      setAssets((prev) => prev.filter((item) => item.id !== payload.id));
      setLocations(payload.locations);
      if (payload.audit) {
        setAuditLog((prev) =>
          prev.some((e) => e.id === payload.audit.id) ? prev : [payload.audit, ...prev].slice(0, 100)
        );
      }
      if (payload.autoReports?.length) {
        setReports((prev) => {
          const updatedIds = new Set(payload.autoReports.map((r) => r.locationId));
          return [...payload.autoReports, ...prev.filter((r) => !updatedIds.has(r.locationId))];
        });
      }
    });

    eventSource.addEventListener('assets:imported', (event) => {
      const snapshot = JSON.parse((event as MessageEvent).data) as RegisterSnapshot;
      applySnapshot(snapshot);
    });

    eventSource.addEventListener('location:updated', (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as {
        location: LocationConfig;
        audit: AuditLogEntry;
      };
      setLocations((prev) =>
        prev.map((loc) => (loc.id === payload.location.id ? payload.location : loc))
      );
      if (payload.audit) {
        setAuditLog((prev) =>
          prev.some((e) => e.id === payload.audit.id) ? prev : [payload.audit, ...prev].slice(0, 100)
        );
      }
    });

    eventSource.addEventListener('report:generated', (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as {
        reports: ManagerReport[];
        locations: LocationConfig[];
        audit: AuditLogEntry;
      };
      setReports(payload.reports);
      setLocations(payload.locations);
      if (payload.audit) {
        setAuditLog((prev) =>
          prev.some((e) => e.id === payload.audit.id) ? prev : [payload.audit, ...prev].slice(0, 100)
        );
      }
    });

    eventSource.onerror = () => {
      setSseState('reconnecting');
    };

    return () => {
      eventSource.close();
    };
  }, [applySnapshot, fetchSnapshot]);

  const departmentList = useMemo(() => {
    const set = new Set(assets.map((a) => a.department));
    return Array.from(set).sort();
  }, [assets]);

  const handleSaveAsset = async (data: Partial<Asset>, existingId?: string) => {
    const url = existingId ? `/api/assets/${existingId}` : '/api/assets';
    const method = existingId ? 'PATCH' : 'POST';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = (await res.json()) as { error?: string };
      throw new Error(err.error || 'Failed to save hardware record.');
    }
    const result = (await res.json()) as { snapshot: RegisterSnapshot };
    applySnapshot(result.snapshot);
  };

  const handleDeleteAsset = async (id: string) => {
    const res = await fetch(`/api/assets/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const result = (await res.json()) as { snapshot: RegisterSnapshot };
      applySnapshot(result.snapshot);
    }
  };

  const handleQuickStatusChange = async (asset: Asset, status: AssetStatus) => {
    setAssets((prev) => prev.map((a) => (a.id === asset.id ? { ...a, status } : a)));
    const res = await fetch(`/api/assets/${asset.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const result = (await res.json()) as { snapshot: RegisterSnapshot };
      applySnapshot(result.snapshot);
    }
  };

  const handleImportCsv = async (csvText: string, mode: 'replace' | 'append') => {
    const res = await fetch('/api/import-csv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csvText, mode }),
    });
    if (!res.ok) {
      const err = (await res.json()) as { error?: string };
      throw new Error(err.error || 'CSV import failed.');
    }
    const result = (await res.json()) as { snapshot: RegisterSnapshot };
    applySnapshot(result.snapshot);
  };

  const handleResetSeed = async () => {
    const res = await fetch('/api/reset-seed', { method: 'POST' });
    if (res.ok) {
      const result = (await res.json()) as { snapshot: RegisterSnapshot };
      applySnapshot(result.snapshot);
    }
  };

  const handleGenerateReport = async (locationId?: string) => {
    const res = await fetch('/api/reports/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ locationId }),
    });
    if (res.ok) {
      const result = (await res.json()) as { snapshot: RegisterSnapshot };
      applySnapshot(result.snapshot);
    }
  };

  const handleUpdateLocationConfig = async (
    locationId: string,
    patch: Partial<LocationConfig>
  ) => {
    const res = await fetch(`/api/locations/${locationId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const result = (await res.json()) as { snapshot: RegisterSnapshot };
      applySnapshot(result.snapshot);
    }
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Hardware Register';

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Workspace Sidebar (248px) */}
      <aside
        className={`no-print fixed lg:static inset-y-0 left-0 z-40 w-[248px] shrink-0 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-150 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="h-14 px-5 border-b border-slate-200 flex items-center justify-between">
            <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              AssetLedger
            </span>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden p-1 text-slate-500 hover:text-slate-900"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-blue-700' : 'text-slate-400'
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="px-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setImportModalOpen(true);
                setMobileNavOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-md transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Import CSV Batch</span>
            </button>
          </div>

          {/* Live Audit Feed */}
          <div className="px-4 pt-5 pb-3">
            <div className="text-[11px] font-semibold text-slate-500 mb-2">
              Recent Activity
            </div>
            <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
              {auditLog.slice(0, 6).map((entry) => (
                <div key={entry.id} className="text-[11px] leading-relaxed">
                  <div className="text-slate-700">{entry.summary}</div>
                  <div className="text-slate-400 font-mono tabular-nums">
                    {formatTimeOnly(entry.timestamp)} · {entry.actor}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Real SSE Sync Footer */}
        <div className="p-4 border-t border-slate-200 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                sseState === 'live'
                  ? 'bg-emerald-600'
                  : sseState === 'reconnecting'
                  ? 'bg-amber-600'
                  : 'bg-slate-400'
              }`}
            />
            <span className="font-medium text-slate-800">
              {sseState === 'live'
                ? 'Live sync active'
                : sseState === 'reconnecting'
                ? 'Reconnecting stream'
                : 'Connecting stream'}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {connectedClients} active session{connectedClients === 1 ? '' : 's'} ·{' '}
            {assets.length} records
          </div>
        </div>
      </aside>

      {/* Main Workspace Canvas */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb Left, 1 Primary CTA Right */}
        <header className="no-print h-14 px-4 sm:px-6 bg-white border-b border-slate-200 flex items-center justify-between gap-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500 whitespace-nowrap">Inventory</span>
              <span className="text-slate-300">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingAsset(null);
                setDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Register Asset
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {loading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse"
                  />
                ))}
              </div>
              <div className="h-96 bg-white border border-slate-200 rounded-lg animate-pulse" />
            </div>
          ) : loadError ? (
            <div className="bg-white border border-rose-200 rounded-lg p-6 text-sm text-rose-700">
              <div className="font-semibold">Unable to load asset register</div>
              <p className="mt-1 text-xs">{loadError}</p>
              <button
                type="button"
                onClick={fetchSnapshot}
                className="mt-4 px-4 py-2 text-xs font-medium text-white bg-rose-700 rounded-md hover:bg-rose-800"
              >
                Retry Connection
              </button>
            </div>
          ) : (
            <>
              {activeTab === 'register' && (
                <OverviewRegister
                  assets={assets}
                  locations={locations}
                  selectedLocationFilter={locationFilter}
                  selectedDepartmentFilter={departmentFilter}
                  onLocationFilterChange={setLocationFilter}
                  onDepartmentFilterChange={setDepartmentFilter}
                  onSelectAsset={(asset) => {
                    setEditingAsset(asset);
                    setDrawerOpen(true);
                  }}
                  onQuickStatusChange={handleQuickStatusChange}
                  onOpenImport={() => setImportModalOpen(true)}
                />
              )}

              {activeTab === 'departments' && (
                <DepartmentsView
                  assets={assets}
                  onDrillDownDepartment={(dept) => {
                    setDepartmentFilter(dept);
                    setLocationFilter('ALL');
                    setActiveTab('register');
                  }}
                  onSelectAsset={(asset) => {
                    setEditingAsset(asset);
                    setDrawerOpen(true);
                  }}
                />
              )}

              {activeTab === 'locations' && (
                <LocationsView
                  assets={assets}
                  locations={locations}
                  onViewLocationAssets={(locationName) => {
                    setLocationFilter(locationName);
                    setDepartmentFilter('ALL');
                    setActiveTab('register');
                  }}
                  onViewLocationReport={(locationId) => {
                    setSelectedReportLocId(locationId);
                    setActiveTab('reports');
                  }}
                />
              )}

              {activeTab === 'reports' && (
                <ManagerReportsView
                  locations={locations}
                  reports={reports}
                  selectedLocationId={selectedReportLocId}
                  onSelectLocationId={setSelectedReportLocId}
                  onGenerateReport={handleGenerateReport}
                  onUpdateLocationConfig={handleUpdateLocationConfig}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Asset Detail / Registration Drawer */}
      <AssetDrawer
        isOpen={drawerOpen}
        asset={editingAsset}
        locations={locations}
        departments={departmentList}
        onClose={() => {
          setDrawerOpen(false);
          setEditingAsset(null);
        }}
        onSave={handleSaveAsset}
        onDelete={handleDeleteAsset}
      />

      {/* CSV Import Modal */}
      <CsvImportModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImport={handleImportCsv}
        onResetOriginal={handleResetSeed}
      />
    </div>
  );
}
