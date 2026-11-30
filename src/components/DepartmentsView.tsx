import { useMemo, useState } from 'react';
import { ArrowRight, FolderKanban } from 'lucide-react';
import { formatCurrency } from '../lib/formatters.ts';
import type { Asset } from '../types/asset.ts';

interface DepartmentsViewProps {
  assets: Asset[];
  onDrillDownDepartment: (department: string) => void;
  onSelectAsset: (asset: Asset) => void;
}

interface DeptGroup {
  department: string;
  assets: Asset[];
  activeCount: number;
  inactiveCount: number;
  inStorageCount: number;
  returnedCount: number;
  totalValue: number;
  totalCost: number;
  locations: Set<string>;
  rawLabels: Set<string>;
  categories: Record<string, number>;
}

export function DepartmentsView({
  assets,
  onDrillDownDepartment,
  onSelectAsset,
}: DepartmentsViewProps) {
  const [selectedDept, setSelectedDept] = useState<string | null>(null);

  const deptGroups = useMemo(() => {
    const map = new Map<string, DeptGroup>();

    for (const asset of assets) {
      const existing = map.get(asset.department) ?? {
        department: asset.department,
        assets: [],
        activeCount: 0,
        inactiveCount: 0,
        inStorageCount: 0,
        returnedCount: 0,
        totalValue: 0,
        totalCost: 0,
        locations: new Set<string>(),
        rawLabels: new Set<string>(),
        categories: {},
      };

      existing.assets.push(asset);
      if (asset.status === 'Active') existing.activeCount++;
      else if (asset.status === 'Inactive') existing.inactiveCount++;
      else if (asset.status === 'In Storage') existing.inStorageCount++;
      else existing.returnedCount++;
      existing.totalValue += asset.value;
      existing.totalCost += asset.purchaseCost;
      existing.locations.add(asset.location);
      if (asset.rawDepartment) existing.rawLabels.add(asset.rawDepartment);
      existing.categories[asset.category] =
        (existing.categories[asset.category] ?? 0) + 1;

      map.set(asset.department, existing);
    }

    return Array.from(map.values()).sort((a, b) => b.totalValue - a.totalValue);
  }, [assets]);

  const activeGroup = useMemo(() => {
    if (!deptGroups.length) return null;
    return deptGroups.find((g) => g.department === selectedDept) ?? deptGroups[0];
  }, [deptGroups, selectedDept]);

  const maxDeptValue = useMemo(
    () => Math.max(1, ...deptGroups.map((g) => g.totalValue)),
    [deptGroups]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Department Categorization & Valuation
          </h2>
          <p className="text-sm text-slate-500">
            Imported CSV labels are normalized into {deptGroups.length} canonical departments across all offices.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Department Summary Table */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              All Departments ({deptGroups.length})
            </span>
            <span className="text-xs text-slate-500">Click any row to inspect hardware</span>
          </div>

          <div className="divide-y divide-slate-100">
            {deptGroups.map((group) => {
              const isSelected = activeGroup?.department === group.department;
              const barWidth = Math.max(4, Math.round((group.totalValue / maxDeptValue) * 100));

              return (
                <button
                  key={group.department}
                  type="button"
                  onClick={() => setSelectedDept(group.department)}
                  className={`w-full text-left px-4 py-3.5 transition-colors flex flex-col gap-2 ${
                    isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-slate-900 truncate">
                          {group.department}
                        </span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs font-mono text-slate-600 tabular-nums">
                          {group.assets.length} assets
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 truncate">
                        {Object.entries(group.categories)
                          .map(([cat, count]) => `${count} ${cat}`)
                          .join(' · ')}
                        <span aria-hidden="true"> · </span>
                        <span>{group.locations.size} office{group.locations.size === 1 ? '' : 's'}</span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(group.totalValue)}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                        Cost {formatCurrency(group.totalCost)}
                      </div>
                    </div>
                  </div>

                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        isSelected ? 'bg-blue-700' : 'bg-slate-400'
                      }`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Selected Department Inspector */}
        {activeGroup && (
          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="p-5 border-b border-slate-200">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <FolderKanban className="w-3.5 h-3.5" />
                    <span>Department Breakdown</span>
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-slate-900">
                    {activeGroup.department}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onDrillDownDepartment(activeGroup.department)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0"
                >
                  Open in Register
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3 pt-4 border-t border-slate-100">
                <div>
                  <div className="text-[11px] text-slate-500">Active / Total</div>
                  <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 tabular-nums">
                    {activeGroup.activeCount} / {activeGroup.assets.length}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Insured Value</div>
                  <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(activeGroup.totalValue)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Purchase Cost</div>
                  <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(activeGroup.totalCost)}
                  </div>
                </div>
              </div>

              {activeGroup.rawLabels.size > 0 && (
                <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
                  <span className="font-medium text-slate-700">CSV source labels mapped: </span>
                  {Array.from(activeGroup.rawLabels).join(' · ')}
                </div>
              )}
            </div>

            <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-100">
              {activeGroup.assets.map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => onSelectAsset(asset)}
                  className="w-full text-left px-5 py-3 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 truncate">
                      {asset.modelName}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 truncate">
                      <span className="font-mono">{asset.serialNumber}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{asset.assignedTo}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{asset.location}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono font-medium text-slate-900 tabular-nums">
                      {formatCurrency(asset.value)}
                    </div>
                    <div
                      className={`text-[11px] font-medium ${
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
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
