import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { formatCurrency, sanitizeCsvCell } from '../lib/formatters.ts';
import type { Asset, AssetStatus, LocationConfig } from '../types/asset.ts';

interface OverviewRegisterProps {
  assets: Asset[];
  locations: LocationConfig[];
  selectedLocationFilter: string;
  selectedDepartmentFilter: string;
  onLocationFilterChange: (loc: string) => void;
  onDepartmentFilterChange: (dept: string) => void;
  onSelectAsset: (asset: Asset) => void;
  onQuickStatusChange: (asset: Asset, status: AssetStatus) => Promise<void>;
  onOpenImport: () => void;
}

type SortField =
  | 'assetTag'
  | 'modelName'
  | 'department'
  | 'location'
  | 'assignedTo'
  | 'value'
  | 'purchaseCost'
  | 'status';

export function OverviewRegister({
  assets,
  locations,
  selectedLocationFilter,
  selectedDepartmentFilter,
  onLocationFilterChange,
  onDepartmentFilterChange,
  onSelectAsset,
  onQuickStatusChange,
  onOpenImport,
}: OverviewRegisterProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AssetStatus>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [auditOnly, setAuditOnly] = useState(false);
  const [sortField, setSortField] = useState<SortField>('location');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const departments = useMemo(() => {
    const set = new Set(assets.map((a) => a.department));
    return Array.from(set).sort();
  }, [assets]);

  const categories = useMemo(() => {
    const set = new Set(assets.map((a) => a.category));
    return Array.from(set).sort();
  }, [assets]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assets
      .filter((asset) => {
        if (selectedLocationFilter !== 'ALL' && asset.location !== selectedLocationFilter) {
          return false;
        }
        if (
          selectedDepartmentFilter !== 'ALL' &&
          asset.department !== selectedDepartmentFilter
        ) {
          return false;
        }
        if (statusFilter !== 'ALL' && asset.status !== statusFilter) {
          return false;
        }
        if (categoryFilter !== 'ALL' && asset.category !== categoryFilter) {
          return false;
        }
        if (auditOnly) {
          const hasIssue =
            !asset.assetTag ||
            asset.assignedTo === 'Unassigned' ||
            asset.location === 'Unassigned / Audit Queue' ||
            asset.department === 'Unassigned / General';
          if (!hasIssue) return false;
        }
        if (!q) return true;
        return (
          asset.assetTag.toLowerCase().includes(q) ||
          asset.serialNumber.toLowerCase().includes(q) ||
          asset.modelName.toLowerCase().includes(q) ||
          asset.brand.toLowerCase().includes(q) ||
          asset.assignedTo.toLowerCase().includes(q) ||
          asset.department.toLowerCase().includes(q) ||
          asset.location.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortField === 'value' || sortField === 'purchaseCost') {
          cmp = a[sortField] - b[sortField];
        } else {
          cmp = String(a[sortField]).localeCompare(String(b[sortField]));
        }
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [
    assets,
    searchQuery,
    selectedLocationFilter,
    selectedDepartmentFilter,
    statusFilter,
    categoryFilter,
    auditOnly,
    sortField,
    sortDir,
  ]);

  const metrics = useMemo(() => {
    let totalValue = 0;
    let totalCost = 0;
    let activeCount = 0;
    let exceptionCount = 0;

    for (const a of filteredAssets) {
      totalValue += a.value;
      totalCost += a.purchaseCost;
      if (a.status === 'Active') activeCount++;
      if (
        !a.assetTag ||
        a.assignedTo === 'Unassigned' ||
        a.location === 'Unassigned / Audit Queue'
      ) {
        exceptionCount++;
      }
    }

    return {
      totalCount: filteredAssets.length,
      activeCount,
      totalValue,
      totalCost,
      exceptionCount,
    };
  }, [filteredAssets]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'value' || field === 'purchaseCost' ? 'desc' : 'asc');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-blue-700" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-blue-700" />
    );
  };

  const handleExportFilteredCsv = () => {
    const header = [
      'AssetTag',
      'SerialNumber',
      'ModelName',
      'Brand',
      'Category',
      'Value',
      'PurchaseCost',
      'Department',
      'Location',
      'AssignedTo',
      'Status',
    ].join(';');

    const rows = filteredAssets.map((a) =>
      [
        a.assetTag,
        a.serialNumber,
        a.modelName,
        a.brand,
        a.category,
        a.value,
        a.purchaseCost,
        a.department,
        a.location,
        a.assignedTo,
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
    link.download = `asset-register-export-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const clearAllFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setCategoryFilter('ALL');
    setAuditOnly(false);
    onLocationFilterChange('ALL');
    onDepartmentFilterChange('ALL');
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    statusFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    auditOnly ||
    selectedLocationFilter !== 'ALL' ||
    selectedDepartmentFilter !== 'ALL';

  return (
    <div className="space-y-6">
      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Tracked Hardware</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
              {metrics.totalCount}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {metrics.activeCount} Active
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Insured Valuation</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
              {formatCurrency(metrics.totalValue)}
            </span>
            <span className="text-xs text-slate-500">Current cover</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Original Purchase Cost</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
              {formatCurrency(metrics.totalCost)}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {metrics.totalCost > 0
                ? `${Math.round((metrics.totalValue / metrics.totalCost) * 100)}% retained`
                : '—'}
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Audit Exceptions</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span
              className={`text-2xl font-semibold tracking-tight font-mono tabular-nums ${
                metrics.exceptionCount > 0 ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {metrics.exceptionCount}
            </span>
            <button
              type="button"
              onClick={() => setAuditOnly((v) => !v)}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              {auditOnly ? 'Show all' : 'Filter exceptions'}
            </button>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search serial, asset tag, model, or custodian..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 transition-colors"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by office location"
              value={selectedLocationFilter}
              onChange={(e) => onLocationFilterChange(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-blue-600"
            >
              <option value="ALL">All Locations ({locations.length})</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.name}>
                  {loc.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by department"
              value={selectedDepartmentFilter}
              onChange={(e) => onDepartmentFilterChange(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-blue-600"
            >
              <option value="ALL">All Departments ({departments.length})</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-blue-600"
            >
              <option value="ALL">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              {(['ALL', 'Active', 'In Storage', 'Inactive', 'Returned'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === status
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status === 'ALL' ? 'All' : status}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportFilteredCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
              <span>
                Showing <span className="font-mono font-medium text-slate-900">{filteredAssets.length}</span> of{' '}
                <span className="font-mono">{assets.length}</span> hardware assets
              </span>
              {auditOnly && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 font-medium">Audit exceptions only</span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-blue-700 hover:text-blue-800 font-medium"
            >
              Reset filters
            </button>
          </div>
        )}

        {/* High-Density Inventory Data Grid */}
        {filteredAssets.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-900">
              No hardware assets match your current filters.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Clear active filters or import a new CSV inventory batch.
            </p>
            <div className="mt-4 flex items-center justify-center gap-3">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                >
                  Reset Filters
                </button>
              )}
              <button
                type="button"
                onClick={onOpenImport}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                Import CSV Batch
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('assetTag')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Tag / Serial {renderSortIcon('assetTag')}
                    </button>
                  </th>
                  <th className="py-2.5 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('modelName')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Hardware Model {renderSortIcon('modelName')}
                    </button>
                  </th>
                  <th className="py-2.5 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('location')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Office Location {renderSortIcon('location')}
                    </button>
                  </th>
                  <th className="py-2.5 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('department')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Department {renderSortIcon('department')}
                    </button>
                  </th>
                  <th className="py-2.5 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('assignedTo')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Custodian {renderSortIcon('assignedTo')}
                    </button>
                  </th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('value')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Insured Value {renderSortIcon('value')}
                    </button>
                  </th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('purchaseCost')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Purchase Cost {renderSortIcon('purchaseCost')}
                    </button>
                  </th>
                  <th className="py-2.5 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('status')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Status {renderSortIcon('status')}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredAssets.map((asset) => {
                  const statusTextClass =
                    asset.status === 'Active'
                      ? 'text-emerald-700'
                      : asset.status === 'In Storage'
                      ? 'text-blue-700'
                      : asset.status === 'Inactive'
                      ? 'text-amber-700'
                      : 'text-rose-700';

                  return (
                    <tr
                      key={asset.id}
                      onClick={() => onSelectAsset(asset)}
                      className="hover:bg-slate-50/90 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4 align-top">
                        <div className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                          {asset.assetTag ? (
                            asset.assetTag
                          ) : (
                            <span className="text-amber-700">No Tag</span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 truncate max-w-[175px] tabular-nums">
                          {asset.serialNumber}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 align-top">
                        <div className="text-xs font-medium text-slate-900 max-w-[230px] truncate">
                          {asset.modelName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {asset.brand}
                          <span aria-hidden="true"> · </span>
                          {asset.category}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 align-top text-xs text-slate-700 whitespace-nowrap">
                        <span
                          className={
                            asset.location === 'Unassigned / Audit Queue'
                              ? 'text-amber-700 font-medium'
                              : ''
                          }
                        >
                          {asset.location}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 align-top text-xs text-slate-700 whitespace-nowrap">
                        {asset.department}
                      </td>
                      <td className="py-2.5 px-4 align-top text-xs text-slate-700 whitespace-nowrap">
                        <span
                          className={
                            asset.assignedTo === 'Unassigned'
                              ? 'text-rose-700 font-medium'
                              : ''
                          }
                        >
                          {asset.assignedTo}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 align-top text-right font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(asset.value)}
                      </td>
                      <td className="py-2.5 px-4 align-top text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatCurrency(asset.purchaseCost)}
                      </td>
                      <td
                        className="py-2.5 px-4 align-top whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          aria-label={`Change status for ${asset.serialNumber}`}
                          value={asset.status}
                          onChange={(e) =>
                            onQuickStatusChange(asset, e.target.value as AssetStatus)
                          }
                          className={`text-xs font-medium bg-transparent border border-transparent hover:border-slate-200 rounded px-1.5 py-0.5 focus:outline-none focus:border-blue-600 cursor-pointer ${statusTextClass}`}
                        >
                          <option value="Active">Active</option>
                          <option value="In Storage">In Storage</option>
                          <option value="Inactive">Inactive</option>
                          <option value="Returned">Returned</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
