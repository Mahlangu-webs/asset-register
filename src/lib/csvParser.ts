import type { Asset, AssetStatus, LocationConfig } from '../types/asset.ts';

export const DEFAULT_LOCATIONS: LocationConfig[] = [
  {
    id: 'loc-pimms-jhb',
    name: 'PIMMS Group (JHB HQ)',
    region: 'Johannesburg, Gauteng',
    managerName: 'Walt Coetzee',
    managerRole: 'Managing Director',
    managerEmail: 'walt.coetzee@pimms.co.za',
    cadence: 'Weekly (Mon 08:00)',
    autoGenerateEnabled: true,
    lastReportAt: null,
  },
  {
    id: 'loc-pimms-ct',
    name: 'PIMMS Cape Town',
    region: 'Cape Town, Western Cape',
    managerName: 'James',
    managerRole: 'Branch Manager',
    managerEmail: 'james@pimmsct.co.za',
    cadence: 'Weekly (Mon 08:00)',
    autoGenerateEnabled: true,
    lastReportAt: null,
  },
  {
    id: 'loc-stanton',
    name: 'Stanton Office',
    region: 'Johannesburg North',
    managerName: 'Adrian Kleyn',
    managerRole: 'Location Manager',
    managerEmail: 'adrian.kleyn@stanton.co.za',
    cadence: 'Monthly (1st)',
    autoGenerateEnabled: true,
    lastReportAt: null,
  },
  {
    id: 'loc-stanton-dev',
    name: 'Stanton Development',
    region: 'Engineering & R&D Lab',
    managerName: 'David Stievenart',
    managerRole: 'Head of Design & Development',
    managerEmail: 'david@stantondevelopment.co.za',
    cadence: 'Weekly (Mon 08:00)',
    autoGenerateEnabled: true,
    lastReportAt: null,
  },
  {
    id: 'loc-pmg',
    name: 'PMG Executive',
    region: 'Group Head Office',
    managerName: 'Trevor Fritz',
    managerRole: 'Location Manager',
    managerEmail: 'trevor@pimms.co.za',
    cadence: 'Monthly (1st)',
    autoGenerateEnabled: true,
    lastReportAt: null,
  },
  {
    id: 'loc-unassigned',
    name: 'Unassigned / Audit Queue',
    region: 'Pending Location Verification',
    managerName: 'Siyabonga Mahlangu',
    managerRole: 'IT Infrastructure Lead',
    managerEmail: 'siyabongam@pimms.co.za',
    cadence: 'On Inventory Change',
    autoGenerateEnabled: true,
    lastReportAt: null,
  },
];

export function normalizeLocation(rawCompany: string): string {
  const clean = rawCompany.trim();
  if (!clean) return 'Unassigned / Audit Queue';
  const lower = clean.toLowerCase();

  if (lower === 'pimms ct' || lower.includes('cape town')) {
    return 'PIMMS Cape Town';
  }
  if (lower === 'stanton development') {
    return 'Stanton Development';
  }
  if (lower === 'stanton') {
    return 'Stanton Office';
  }
  if (lower === 'pmg') {
    return 'PMG Executive';
  }
  if (lower.startsWith('pimms')) {
    return 'PIMMS Group (JHB HQ)';
  }
  return clean;
}

export function normalizeDepartment(rawDepartment: string): string {
  const clean = rawDepartment.trim();
  if (!clean || clean === '-' || clean.toLowerCase() === 'pimms ct') {
    return 'Unassigned / General';
  }
  const lower = clean.toLowerCase();

  if (lower === 'production') return 'Production';
  if (lower === 'toolroom') return 'Toolroom';
  if (lower === 'supply chain' || lower === 'inventory clerk') return 'Supply Chain & Inventory';
  if (lower === 'sales') return 'Sales';
  if (lower === 'finance') return 'Finance';
  if (lower === 'human resources' || lower === 'hr manager') return 'Human Resources';
  if (lower === 'sheq' || lower === 'shec' || lower === 'safety officer') return 'SHEQ & Safety';
  if (lower === 'design & development' || lower === 'development') return 'Design & Development';
  if (lower === 'assembly' || lower === 'assembly stores') return 'Assembly & Stores';
  if (lower === 'maitnenance' || lower === 'maintenance') return 'Maintenance';
  if (lower === 'marketing' || lower === 'graphic design' || lower === 'digital') return 'Marketing & Digital';
  if (lower === 'it') return 'IT';
  if (lower === 'reception') return 'Reception';
  if (
    lower === 'executive' ||
    lower === 'ceo' ||
    lower === 'managing director' ||
    lower === 'commercial director' ||
    lower === 'junior chief of staff' ||
    lower === 'management' ||
    lower === 'factory manager'
  ) {
    return 'Executive & Management';
  }

  return clean
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function normalizeStatus(rawStatus: string, rawAssignedTo = ''): AssetStatus {
  const lower = rawStatus.trim().toLowerCase();
  const assignLower = rawAssignedTo.trim().toLowerCase();
  if (lower === 'returned') return 'Returned';
  if (
    lower === 'in storage' ||
    lower === 'in_storage' ||
    lower === 'storage' ||
    assignLower === 'storage' ||
    assignLower === 'stoage'
  ) {
    return 'In Storage';
  }
  if (lower === 'inactive' || lower === 'not active') return 'Inactive';
  return 'Active';
}

export function normalizeAssignedTo(rawAssignedTo: string): string {
  const clean = rawAssignedTo.trim();
  if (!clean || clean === '?') return 'Unassigned';
  const lower = clean.toLowerCase();
  if (lower === 'stoage' || lower === 'storage') return 'Storage Pool';
  if (lower === 'general') return 'General Shared';
  if (lower === 'executive pool') return 'Executive Pool';
  return clean
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function normalizeBrand(rawBrand: string, rawModel: string): string {
  const clean = rawBrand.trim();
  if (!clean || clean.toLowerCase() === 'unknown') {
    const modelLower = rawModel.toLowerCase();
    if (modelLower.includes('latitude') || modelLower.includes('se2426h') || modelLower.includes('vostro')) {
      return 'Dell';
    }
    return 'Unknown';
  }
  if (clean.toLowerCase() === 'mac') return 'Apple';
  return clean;
}

export function normalizeCategory(rawCategory: string): string {
  const clean = rawCategory.trim();
  if (!clean) return 'Other';
  const lower = clean.toLowerCase();
  if (lower === 'pc' || lower === 'desktop') return 'Desktop / PC';
  if (lower === 'laptop') return 'Laptop';
  if (lower === 'monitor') return 'Monitor';
  return clean;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseAssetsCsv(csvText: string): Asset[] {
  const cleanedText = csvText.replace(/^\uFEFF/, '');
  const lines = cleanedText
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0);

  if (lines.length < 2) return [];

  const headerLine = lines[0];
  const semicolonCount = (headerLine.match(/;/g) || []).length;
  const commaCount = (headerLine.match(/,/g) || []).length;
  const delimiter = semicolonCount >= commaCount ? ';' : ',';

  const headers = splitCsvLine(headerLine, delimiter).map((h) => h.toLowerCase().replace(/\s+/g, ''));
  const colIdx = (names: string[]) => headers.findIndex((h) => names.includes(h));

  const iTag = colIdx(['assettag', 'asset_tag', 'tag']);
  const iSerial = colIdx(['serialnumber', 'serial_number', 'serial']);
  const iModel = colIdx(['modelname', 'model_name', 'model']);
  const iBrand = colIdx(['brand', 'manufacturer']);
  const iCat = colIdx(['category', 'type']);
  const iVal = colIdx(['value', 'insuredvalue', 'currentvalue']);
  const iCost = colIdx(['purchasecost', 'purchase_cost', 'cost']);
  const iDept = colIdx(['department', 'dept']);
  const iComp = colIdx(['company', 'location', 'office']);
  const iAssign = colIdx(['assignedto', 'assigned_to', 'custodian', 'user']);
  const iStatus = colIdx(['status', 'state']);

  const now = new Date().toISOString();
  const assets: Asset[] = [];

  for (let r = 1; r < lines.length; r++) {
    const cols = splitCsvLine(lines[r], delimiter);
    if (cols.every((c) => !c)) continue;

    const rawTag = iTag >= 0 ? cols[iTag] ?? '' : '';
    const rawSerial = iSerial >= 0 ? cols[iSerial] ?? '' : '';
    const rawModel = iModel >= 0 ? cols[iModel] ?? '' : '';
    const rawBrand = iBrand >= 0 ? cols[iBrand] ?? '' : '';
    const rawCat = iCat >= 0 ? cols[iCat] ?? '' : '';
    const rawVal = iVal >= 0 ? cols[iVal] ?? '0' : '0';
    const rawCost = iCost >= 0 ? cols[iCost] ?? '0' : '0';
    const rawDept = iDept >= 0 ? cols[iDept] ?? '' : '';
    const rawComp = iComp >= 0 ? cols[iComp] ?? '' : '';
    const rawAssign = iAssign >= 0 ? cols[iAssign] ?? '' : '';
    const rawStatus = iStatus >= 0 ? cols[iStatus] ?? 'Active' : 'Active';

    const numVal = Number.parseFloat(rawVal.replace(/[^0-9.-]/g, '')) || 0;
    const numCost = Number.parseFloat(rawCost.replace(/[^0-9.-]/g, '')) || 0;

    assets.push({
      id: `ast-${r.toString().padStart(3, '0')}-${(rawSerial || rawTag || `row${r}`).replace(/[^a-zA-Z0-9]/g, '').slice(-8).toLowerCase()}`,
      assetTag: rawTag.trim(),
      serialNumber: rawSerial.trim() || `UNSET-${r}`,
      modelName: rawModel.trim() || 'Unspecified Hardware',
      brand: normalizeBrand(rawBrand, rawModel),
      category: normalizeCategory(rawCat),
      value: numVal,
      purchaseCost: numCost,
      department: normalizeDepartment(rawDept),
      rawDepartment: rawDept.trim(),
      location: normalizeLocation(rawComp),
      rawCompany: rawComp.trim(),
      assignedTo: normalizeAssignedTo(rawAssign),
      status: normalizeStatus(rawStatus, rawAssign),
      updatedAt: now,
    });
  }

  return assets;
}
