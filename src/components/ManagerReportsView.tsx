import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Mail,
  Printer,
  RefreshCw,
  Settings2,
} from 'lucide-react';
import { formatCurrency, formatDateTime, sanitizeCsvCell } from '../lib/formatters.ts';
import type { LocationConfig, ManagerReport } from '../types/asset.ts';

interface ManagerReportsViewProps {
  locations: LocationConfig[];
  reports: ManagerReport[];
  selectedLocationId: string;
  onSelectLocationId: (id: string) => void;
  onGenerateReport: (locationId?: string) => Promise<void>;
  onUpdateLocationConfig: (
    locationId: string,
    patch: Partial<LocationConfig>
  ) => Promise<void>;
}

export function ManagerReportsView({
  locations,
  reports,
  selectedLocationId,
  onSelectLocationId,
  onGenerateReport,
  onUpdateLocationConfig,
}: ManagerReportsViewProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [editingManager, setEditingManager] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);

  const activeLocation = useMemo(
    () => locations.find((l) => l.id === selectedLocationId) ?? locations[0],
    [locations, selectedLocationId]
  );

  const activeReport = useMemo(
    () => reports.find((r) => r.locationId === activeLocation?.id) ?? null,
    [reports, activeLocation]
  );

  const [managerNameDraft, setManagerNameDraft] = useState('');
  const [managerEmailDraft, setManagerEmailDraft] = useState('');
  const [cadenceDraft, setCadenceDraft] = useState<LocationConfig['cadence']>('Weekly (Mon 08:00)');

  useEffect(() => {
    if (activeLocation) {
      setManagerNameDraft(activeLocation.managerName);
      setManagerEmailDraft(activeLocation.managerEmail);
      setCadenceDraft(activeLocation.cadence);
      setEditingManager(false);
    }
  }, [activeLocation]);

  const handleRunReports = async (locationId?: string) => {
    setIsGenerating(true);
    try {
      await onGenerateReport(locationId);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveManagerSettings = async () => {
    if (!activeLocation) return;
    await onUpdateLocationConfig(activeLocation.id, {
      managerName: managerNameDraft.trim() || activeLocation.managerName,
      managerEmail: managerEmailDraft.trim() || activeLocation.managerEmail,
      cadence: cadenceDraft,
    });
    setEditingManager(false);
  };

  const handleDownloadLocationCsv = () => {
    if (!activeReport) return;
    const header = [
      'AssetTag',
      'SerialNumber',
      'ModelName',
      'Brand',
      'Category',
      'Department',
      'AssignedTo',
      'InsuredValue',
      'PurchaseCost',
      'Status',
    ].join(';');

    const rows = activeReport.assets.map((a) =>
      [
        a.assetTag,
        a.serialNumber,
        a.modelName,
        a.brand,
        a.category,
        a.department,
        a.assignedTo,
        a.value,
        a.purchaseCost,
        a.status,
      ]
        .map(sanitizeCsvCell)
        .join(';')
    );

    const blob = new Blob([[header, ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeReport.locationName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-manager-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyManagerBrief = async () => {
    if (!activeReport) return;
    const lines = [
      `HARDWARE INVENTORY REPORT — ${activeReport.locationName.toUpperCase()}`,
      `Prepared for: ${activeReport.managerName} (${activeReport.managerEmail})`,
      `Generated: ${formatDateTime(activeReport.generatedAt)}`,
      ``,
      `SUMMARY`,
      `- Total Assets: ${activeReport.summary.totalAssets} (${activeReport.summary.activeAssets} Active, ${activeReport.summary.inStorageAssets ?? 0} In Storage, ${activeReport.summary.inactiveAssets} Inactive, ${activeReport.summary.returnedAssets} Returned)`,
      `- Total Insured Valuation: ${formatCurrency(activeReport.summary.totalInsuredValue)}`,
      `- Original Purchase Cost: ${formatCurrency(activeReport.summary.totalPurchaseCost)}`,
      `- Audit Exceptions: ${activeReport.exceptions.length} (${activeReport.summary.missingTagCount} missing asset tags, ${activeReport.summary.unassignedCount} unassigned custodians)`,
      ``,
      `DEPARTMENT BREAKDOWN`,
      ...activeReport.departmentBreakdown.map(
        (d) =>
          `- ${d.department}: ${d.assetCount} units | Insured ${formatCurrency(d.totalValue)} | Cost ${formatCurrency(d.totalPurchaseCost)}`
      ),
      ``,
      `TOP ACTION ITEMS`,
      ...(activeReport.exceptions.length > 0
        ? activeReport.exceptions
            .slice(0, 10)
            .map(
              (ex) =>
                `- [${ex.severity.toUpperCase()}] ${ex.modelName} (${ex.serialNumber}) — ${ex.issue} (Custodian: ${ex.assignedTo})`
            )
        : ['- No open audit exceptions for this location.']),
    ];

    await navigator.clipboard.writeText(lines.join('\n'));
    setCopiedBrief(true);
    setTimeout(() => setCopiedBrief(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Automated Location Manager Reports
          </h2>
          <p className="text-sm text-slate-500">
            Generate, schedule, and export department-categorized hardware summaries for each office manager.
          </p>
        </div>
        <button
          type="button"
          disabled={isGenerating}
          onClick={() => handleRunReports()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
          Run All Location Reports
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Location Manager Roster & Schedules */}
        <div className="no-print xl:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              Location Managers ({locations.length})
            </span>
            <span className="text-xs text-slate-500">Auto-schedule active</span>
          </div>

          <div className="divide-y divide-slate-100">
            {locations.map((loc) => {
              const rep = reports.find((r) => r.locationId === loc.id);
              const isSelected = activeLocation?.id === loc.id;

              return (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => onSelectLocationId(loc.id)}
                  className={`w-full text-left p-4 transition-colors ${
                    isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {loc.name}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-600 truncate">
                        {loc.managerName} · {loc.managerRole}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-mono font-semibold text-slate-900 tabular-nums">
                        {rep ? `${rep.summary.totalAssets} units` : '—'}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {rep ? formatCurrency(rep.summary.totalInsuredValue) : '—'}
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{loc.cadence}</span>
                    <span>
                      {rep ? `${rep.exceptions.length} audit flags` : 'Pending run'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Executive Manager Report Sheet */}
        <div className="xl:col-span-8">
          {activeLocation && activeReport ? (
            <div className="print-sheet bg-white border border-slate-200 rounded-lg overflow-hidden">
              {/* Report Action Header */}
              <div className="no-print px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span>Recipient: {activeLocation.managerEmail}</span>
                  <span aria-hidden="true">·</span>
                  <span>Cadence: {activeLocation.cadence}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingManager((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    Configure
                  </button>
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() => handleRunReports(activeLocation.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
                    Regenerate
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyManagerBrief}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                  >
                    {copiedBrief ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        Copied Brief
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Brief
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadLocationCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print / PDF
                  </button>
                </div>
              </div>

              {/* Inline Manager Configuration Panel */}
              {editingManager && (
                <div className="no-print px-6 py-4 bg-blue-50/50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Manager Name
                    </label>
                    <input
                      type="text"
                      value={managerNameDraft}
                      onChange={(e) => setManagerNameDraft(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Manager Email
                    </label>
                    <input
                      type="email"
                      value={managerEmailDraft}
                      onChange={(e) => setManagerEmailDraft(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Automation Cadence
                    </label>
                    <select
                      value={cadenceDraft}
                      onChange={(e) =>
                        setCadenceDraft(e.target.value as LocationConfig['cadence'])
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                    >
                      <option value="Weekly (Mon 08:00)">Weekly (Mon 08:00)</option>
                      <option value="Monthly (1st)">Monthly (1st)</option>
                      <option value="On Inventory Change">On Inventory Change</option>
                      <option value="Manual">Manual</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveManagerSettings}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
                    >
                      Save Schedule
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingManager(false)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Report Body */}
              <div className="p-6 space-y-8">
                {/* Report Title Block */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-slate-200">
                  <div>
                    <div className="text-xs font-medium text-slate-500">
                      Location Hardware Inventory & Insurance Report
                    </div>
                    <h3 className="mt-1 text-xl font-semibold text-slate-900">
                      {activeReport.locationName}
                    </h3>
                    <div className="mt-1 text-xs text-slate-600">
                      Location Manager: <span className="font-medium text-slate-900">{activeReport.managerName}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{activeReport.managerRole}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{activeReport.region}</span>
                    </div>
                  </div>
                  <div className="text-left sm:text-right text-xs text-slate-500">
                    <div>Generated {formatDateTime(activeReport.generatedAt)}</div>
                    <div className="mt-0.5 capitalize">
                      Trigger: {activeReport.trigger.replace('_', ' ')}
                    </div>
                  </div>
                </div>

                {/* Valuation Summary Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-6 border-b border-slate-200">
                  <div>
                    <div className="text-xs text-slate-500">Total Hardware</div>
                    <div className="mt-1 text-xl font-mono font-semibold text-slate-900 tabular-nums">
                      {activeReport.summary.totalAssets}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                      {activeReport.summary.activeAssets} Active ·{' '}
                      {activeReport.summary.inStorageAssets ?? 0} In Storage ·{' '}
                      {activeReport.summary.inactiveAssets + activeReport.summary.returnedAssets} Idle/Ret.
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Insured Valuation</div>
                    <div className="mt-1 text-xl font-mono font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(activeReport.summary.totalInsuredValue)}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">Replacement cover</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Original Cost</div>
                    <div className="mt-1 text-xl font-mono font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(activeReport.summary.totalPurchaseCost)}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">Historical CAPEX</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Audit Flags</div>
                    <div
                      className={`mt-1 text-xl font-mono font-semibold tabular-nums ${
                        activeReport.exceptions.length > 0 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {activeReport.exceptions.length}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                      {activeReport.summary.missingTagCount} untagged ·{' '}
                      {activeReport.summary.unassignedCount} unassigned
                    </div>
                  </div>
                </div>

                {/* Department Breakdown Table */}
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 mb-3">
                    Department Categorization Breakdown
                  </h4>
                  {activeReport.departmentBreakdown.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4">
                      No assets currently assigned to this location.
                    </p>
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 rounded-md">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                            <th className="py-2 px-3">Department</th>
                            <th className="py-2 px-3 text-right">Units</th>
                            <th className="py-2 px-3 text-right">Active</th>
                            <th className="py-2 px-3">Category Mix</th>
                            <th className="py-2 px-3 text-right">Insured Value</th>
                            <th className="py-2 px-3 text-right">Purchase Cost</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {activeReport.departmentBreakdown.map((dept) => (
                            <tr key={dept.department}>
                              <td className="py-2 px-3 font-medium text-slate-900">
                                {dept.department}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800">
                                {dept.assetCount}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">
                                {dept.activeCount}
                              </td>
                              <td className="py-2 px-3 text-slate-600">
                                {Object.entries(dept.categories)
                                  .map(([cat, count]) => `${count} ${cat}`)
                                  .join(' · ')}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                                {formatCurrency(dept.totalValue)}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500">
                                {formatCurrency(dept.totalPurchaseCost)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Manager Action Items / Audit Exceptions */}
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 mb-3">
                    Manager Verification & Audit Action Items ({activeReport.exceptions.length})
                  </h4>
                  {activeReport.exceptions.length === 0 ? (
                    <div className="p-4 border border-slate-200 rounded-md text-xs text-emerald-700 bg-emerald-50/40">
                      All hardware units in {activeReport.locationName} have physical asset tags and verified custodians.
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                      {activeReport.exceptions.slice(0, 15).map((ex, index) => (
                        <div
                          key={`${ex.assetId}-${index}`}
                          className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span
                              className={`font-medium ${
                                ex.severity === 'high' ? 'text-rose-700' : 'text-amber-700'
                              }`}
                            >
                              {ex.issue}
                            </span>
                            <span className="text-slate-400"> · </span>
                            <span className="font-medium text-slate-900">{ex.modelName}</span>
                            <span className="text-slate-400"> · </span>
                            <span className="font-mono text-slate-500">{ex.serialNumber}</span>
                          </div>
                          <div className="text-slate-600 shrink-0">
                            Custodian: <span className="font-medium text-slate-900">{ex.assignedTo}</span>
                          </div>
                        </div>
                      ))}
                      {activeReport.exceptions.length > 15 && (
                        <div className="px-3.5 py-2 text-xs text-slate-500 bg-slate-50">
                          + {activeReport.exceptions.length - 15} additional verification items included in CSV export.
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Full Location Asset Schedule */}
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 mb-3">
                    Complete Location Asset Schedule ({activeReport.assets.length})
                  </h4>
                  <div className="overflow-x-auto border border-slate-200 rounded-md">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                          <th className="py-2 px-3">Tag</th>
                          <th className="py-2 px-3">Serial</th>
                          <th className="py-2 px-3">Model</th>
                          <th className="py-2 px-3">Department</th>
                          <th className="py-2 px-3">Custodian</th>
                          <th className="py-2 px-3 text-right">Insured</th>
                          <th className="py-2 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {activeReport.assets.map((asset) => (
                          <tr key={asset.id}>
                            <td className="py-2 px-3 font-mono text-slate-700 tabular-nums">
                              {asset.assetTag || '—'}
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-500 max-w-[140px] truncate tabular-nums">
                              {asset.serialNumber}
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-900 max-w-[180px] truncate">
                              {asset.modelName}
                            </td>
                            <td className="py-2 px-3 text-slate-700">{asset.department}</td>
                            <td className="py-2 px-3 text-slate-700">{asset.assignedTo}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900">
                              {formatCurrency(asset.value)}
                            </td>
                            <td
                              className={`py-2 px-3 font-medium ${
                                asset.status === 'Active'
                                  ? 'text-emerald-700'
                                  : asset.status === 'In Storage'
                                  ? 'text-blue-700'
                                  : asset.status === 'Inactive'
                                  ? 'text-amber-700'
                                  : 'text-rose-700'
                              }`}
                            >
                              {asset.status}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
              <p className="text-sm font-medium text-slate-900">
                No report generated for this location yet.
              </p>
              <button
                type="button"
                onClick={() => handleRunReports(activeLocation?.id)}
                className="mt-4 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                Generate Report Now
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
