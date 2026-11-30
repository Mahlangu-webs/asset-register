import { useMemo } from 'react';
import { ArrowRight, Building2, FileSpreadsheet, UserCheck } from 'lucide-react';
import { formatCurrency, formatDateTime } from '../lib/formatters.ts';
import type { Asset, LocationConfig } from '../types/asset.ts';

interface LocationsViewProps {
  assets: Asset[];
  locations: LocationConfig[];
  onViewLocationAssets: (locationName: string) => void;
  onViewLocationReport: (locationId: string) => void;
}

export function LocationsView({
  assets,
  locations,
  onViewLocationAssets,
  onViewLocationReport,
}: LocationsViewProps) {
  const locationCards = useMemo(() => {
    return locations.map((loc) => {
      const locAssets = assets.filter((a) => a.location === loc.name);
      const totalValue = locAssets.reduce((sum, a) => sum + a.value, 0);
      const totalCost = locAssets.reduce((sum, a) => sum + a.purchaseCost, 0);
      const activeCount = locAssets.filter((a) => a.status === 'Active').length;
      const inStorageCount = locAssets.filter((a) => a.status === 'In Storage').length;
      const inactiveCount = locAssets.filter(
        (a) => a.status === 'Inactive' || a.status === 'Returned'
      ).length;
      const missingTags = locAssets.filter((a) => !a.assetTag).length;

      const deptCounts = new Map<string, number>();
      const catCounts = new Map<string, number>();
      for (const a of locAssets) {
        deptCounts.set(a.department, (deptCounts.get(a.department) ?? 0) + 1);
        catCounts.set(a.category, (catCounts.get(a.category) ?? 0) + 1);
      }

      const topDepartments = Array.from(deptCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4);

      return {
        loc,
        assetCount: locAssets.length,
        activeCount,
        inStorageCount,
        inactiveCount,
        missingTags,
        totalValue,
        totalCost,
        topDepartments,
        categories: Array.from(catCounts.entries()),
      };
    });
  }, [assets, locations]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">
          Office Locations & Branch Custody
        </h2>
        <p className="text-sm text-slate-500">
          Real-time hardware distribution across {locations.length} operational sites and audit queues.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {locationCards.map((item) => (
          <div
            key={item.loc.id}
            className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-5"
          >
            <div>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Building2 className="w-3.5 h-3.5" />
                    <span>{item.loc.region}</span>
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-slate-900">
                    {item.loc.name}
                  </h3>
                </div>
                <div className="text-right">
                  <div className="text-lg font-mono font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(item.totalValue)}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                    Cost {formatCurrency(item.totalCost)}
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-3 gap-4">
                <div>
                  <div className="text-[11px] text-slate-500">Total Hardware</div>
                  <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 tabular-nums">
                    {item.assetCount} units
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Operational Status</div>
                  <div className="mt-0.5 text-xs font-medium text-slate-800 tabular-nums">
                    <span className="text-emerald-700">{item.activeCount} Active</span>
                    {item.inStorageCount > 0 && (
                      <span className="text-blue-700"> · {item.inStorageCount} In Storage</span>
                    )}
                    {item.inactiveCount > 0 && (
                      <span className="text-amber-700"> · {item.inactiveCount} Idle</span>
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Missing Tags</div>
                  <div
                    className={`mt-0.5 text-sm font-mono font-semibold tabular-nums ${
                      item.missingTags > 0 ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {item.missingTags}
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                    <span>Location Manager</span>
                  </span>
                  <span className="font-medium text-slate-900">
                    {item.loc.managerName} · {item.loc.managerRole}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>Hardware Mix</span>
                  <span className="font-mono text-slate-800 tabular-nums">
                    {item.categories.length > 0
                      ? item.categories.map(([c, n]) => `${n} ${c}`).join(' · ')
                      : 'No units'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>Top Departments</span>
                  <span className="text-slate-800 truncate max-w-[260px]">
                    {item.topDepartments.length > 0
                      ? item.topDepartments.map(([d, n]) => `${d} (${n})`).join(', ')
                      : 'None'}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                Report: {item.loc.cadence} · Last run {formatDateTime(item.loc.lastReportAt)}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onViewLocationAssets(item.loc.name)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  View Assets
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onViewLocationReport(item.loc.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Manager Report
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
