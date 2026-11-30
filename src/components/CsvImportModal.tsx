import { useMemo, useState } from 'react';
import { RotateCcw, Upload, X } from 'lucide-react';
import { parseAssetsCsv } from '../lib/csvParser.ts';
import { formatCurrency } from '../lib/formatters.ts';

interface CsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (csvText: string, mode: 'replace' | 'append') => Promise<void>;
  onResetOriginal: () => Promise<void>;
}

export function CsvImportModal({
  isOpen,
  onClose,
  onImport,
  onResetOriginal,
}: CsvImportModalProps) {
  const [csvText, setCsvText] = useState('');
  const [mode, setMode] = useState<'replace' | 'append'>('append');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewAssets = useMemo(() => {
    if (!csvText.trim()) return [];
    return parseAssetsCsv(csvText);
  }, [csvText]);

  const previewSummary = useMemo(() => {
    const depts = new Set(previewAssets.map((a) => a.department));
    const locs = new Set(previewAssets.map((a) => a.location));
    const value = previewAssets.reduce((sum, a) => sum + a.value, 0);
    return {
      count: previewAssets.length,
      departments: depts.size,
      locations: locs.size,
      value,
    };
  }, [previewAssets]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setError(null);
  };

  const handleCommitImport = async () => {
    if (previewAssets.length === 0) {
      setError('Please upload or paste a valid semicolon- or comma-delimited CSV file.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onImport(csvText, mode);
      setCsvText('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async () => {
    setSubmitting(true);
    try {
      await onResetOriginal();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Import Hardware Inventory CSV
            </h3>
            <p className="text-xs text-slate-500">
              Supports semicolon (;) or comma (,) CSVs and automatically categorizes departments & office locations.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div className="p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md">
              {error}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-slate-50 border border-slate-200 rounded-md">
            <div>
              <div className="text-xs font-medium text-slate-900">
                Upload CSV File
              </div>
              <div className="text-[11px] text-slate-500">
                Columns: AssetTag;SerialNumber;ModelName;Brand;Category;Value;PurchaseCost;Department;Company;AssignedTo;Status
              </div>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5" />
              Choose CSV
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Or Paste CSV Rows
            </label>
            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="AssetTag;SerialNumber;ModelName;Brand;Category;Value;PurchaseCost;Department;Company;AssignedTo;Status"
              className="w-full p-3 text-xs font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </div>

          {previewAssets.length > 0 && (
            <div className="p-4 bg-blue-50/50 border border-blue-200 rounded-md text-xs space-y-2">
              <div className="font-medium text-slate-900">
                Parsed Preview: {previewSummary.count} hardware records · {previewSummary.departments} departments · {previewSummary.locations} locations · {formatCurrency(previewSummary.value)}
              </div>
              <div className="text-slate-600">
                First item: {previewAssets[0].modelName} ({previewAssets[0].serialNumber}) → {previewAssets[0].department} at {previewAssets[0].location}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-200">
            <div className="flex items-center gap-4 text-xs text-slate-700">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="import-mode"
                  checked={mode === 'append'}
                  onChange={() => setMode('append')}
                />
                <span>Merge new serials</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="import-mode"
                  checked={mode === 'replace'}
                  onChange={() => setMode('replace')}
                />
                <span>Replace register</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reload Insurance CSV
              </button>
              <button
                type="button"
                disabled={submitting || previewAssets.length === 0}
                onClick={handleCommitImport}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50"
              >
                {submitting ? 'Importing...' : `Import ${previewAssets.length || ''} Assets`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
