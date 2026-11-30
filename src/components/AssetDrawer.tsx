import { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { formatDateTime } from '../lib/formatters.ts';
import type { Asset, AssetStatus, LocationConfig } from '../types/asset.ts';

interface AssetDrawerProps {
  isOpen: boolean;
  asset: Asset | null;
  locations: LocationConfig[];
  departments: string[];
  onClose: () => void;
  onSave: (data: Partial<Asset>, existingId?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function AssetDrawer({
  isOpen,
  asset,
  locations,
  departments,
  onClose,
  onSave,
  onDelete,
}: AssetDrawerProps) {
  const [assetTag, setAssetTag] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [modelName, setModelName] = useState('');
  const [brand, setBrand] = useState('Dell');
  const [category, setCategory] = useState('Laptop');
  const [value, setValue] = useState('5000');
  const [purchaseCost, setPurchaseCost] = useState('12000');
  const [department, setDepartment] = useState('IT');
  const [location, setLocation] = useState(locations[0]?.name ?? 'PIMMS Group (JHB HQ)');
  const [assignedTo, setAssignedTo] = useState('');
  const [status, setStatus] = useState<AssetStatus>('Active');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (asset) {
      setAssetTag(asset.assetTag);
      setSerialNumber(asset.serialNumber);
      setModelName(asset.modelName);
      setBrand(asset.brand);
      setCategory(asset.category);
      setValue(String(asset.value));
      setPurchaseCost(String(asset.purchaseCost));
      setDepartment(asset.department);
      setLocation(asset.location);
      setAssignedTo(asset.assignedTo);
      setStatus(asset.status);
      setNotes(asset.notes ?? '');
    } else {
      setAssetTag('');
      setSerialNumber('');
      setModelName('');
      setBrand('Dell');
      setCategory('Laptop');
      setValue('5500');
      setPurchaseCost('14000');
      setDepartment(departments[0] ?? 'IT');
      setLocation(locations[0]?.name ?? 'PIMMS Group (JHB HQ)');
      setAssignedTo('');
      setStatus('Active');
      setNotes('');
    }
    setError(null);
  }, [asset, isOpen, locations, departments]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serialNumber.trim() || !modelName.trim()) {
      setError('Serial Number and Model Name are required.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          assetTag: assetTag.trim(),
          serialNumber: serialNumber.trim(),
          modelName: modelName.trim(),
          brand: brand.trim() || 'Unspecified',
          category,
          value: Number(value) || 0,
          purchaseCost: Number(purchaseCost) || 0,
          department,
          location,
          assignedTo: assignedTo.trim() || 'Unassigned',
          status,
          notes: notes.trim() || undefined,
        },
        asset?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save hardware record.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!asset) return;
    setSaving(true);
    try {
      await onDelete(asset.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35">
      <div className="w-full max-w-lg bg-white h-full border-l border-slate-200 flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              {asset ? 'Inspect & Edit Hardware Asset' : 'Register New Hardware Asset'}
            </h3>
            {asset && (
              <p className="text-xs text-slate-500">
                Last updated {formatDateTime(asset.updatedAt)}
                {asset.rawDepartment ? ` · CSV dept: ${asset.rawDepartment}` : ''}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Asset Tag
              </label>
              <input
                type="text"
                value={assetTag}
                onChange={(e) => setAssetTag(e.target.value)}
                placeholder="e.g. AT050416"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Serial Number *
              </label>
              <input
                type="text"
                required
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="e.g. 7SZXQ93"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Model Name *
            </label>
            <input
              type="text"
              required
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              placeholder="e.g. Dell Latitude 5520"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Brand
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              >
                <option value="Laptop">Laptop</option>
                <option value="Monitor">Monitor</option>
                <option value="Desktop / PC">Desktop / PC</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Office Location
              </label>
              <select
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              >
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.name}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Department
              </label>
              <input
                list="department-suggestions"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              />
              <datalist id="department-suggestions">
                {departments.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Assigned Custodian
              </label>
              <input
                type="text"
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                placeholder="Employee or Storage Pool"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Operational Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as AssetStatus)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              >
                <option value="Active">Active</option>
                <option value="In Storage">In Storage</option>
                <option value="Inactive">Inactive</option>
                <option value="Returned">Returned</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Insured Value (ZAR)
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Purchase Cost (ZAR)
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={purchaseCost}
                onChange={(e) => setPurchaseCost(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Audit / Transfer Notes
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional custody transfer remarks or warranty details..."
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
            {asset ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-md transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove Asset
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60"
              >
                {saving ? 'Saving...' : asset ? 'Save Changes' : 'Register Asset'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
