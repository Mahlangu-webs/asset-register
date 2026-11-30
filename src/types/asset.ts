export type AssetStatus = 'Active' | 'Inactive' | 'In Storage' | 'Returned';

export type AssetCategory = 'Laptop' | 'Monitor' | 'Desktop' | 'PC' | 'Other';

export interface Asset {
  id: string;
  assetTag: string;
  serialNumber: string;
  modelName: string;
  brand: string;
  category: string;
  value: number;
  purchaseCost: number;
  department: string;
  rawDepartment: string;
  location: string;
  rawCompany: string;
  assignedTo: string;
  status: AssetStatus;
  updatedAt: string;
  notes?: string;
}

export interface LocationConfig {
  id: string;
  name: string;
  region: string;
  managerName: string;
  managerRole: string;
  managerEmail: string;
  cadence: 'Weekly (Mon 08:00)' | 'Monthly (1st)' | 'On Inventory Change' | 'Manual';
  autoGenerateEnabled: boolean;
  lastReportAt: string | null;
}

export interface DepartmentBreakdownItem {
  department: string;
  assetCount: number;
  activeCount: number;
  inactiveCount: number;
  inStorageCount: number;
  returnedCount: number;
  totalValue: number;
  totalPurchaseCost: number;
  categories: Record<string, number>;
}

export interface ReportAuditException {
  assetId: string;
  serialNumber: string;
  assetTag: string;
  modelName: string;
  assignedTo: string;
  issue: string;
  severity: 'high' | 'medium';
}

export interface ManagerReport {
  id: string;
  locationId: string;
  locationName: string;
  region: string;
  managerName: string;
  managerRole: string;
  managerEmail: string;
  generatedAt: string;
  trigger: 'scheduled' | 'manual' | 'inventory_change';
  summary: {
    totalAssets: number;
    activeAssets: number;
    inactiveAssets: number;
    inStorageAssets: number;
    returnedAssets: number;
    totalInsuredValue: number;
    totalPurchaseCost: number;
    depreciationAmount: number;
    missingTagCount: number;
    unassignedCount: number;
  };
  departmentBreakdown: DepartmentBreakdownItem[];
  categoryBreakdown: Array<{ category: string; count: number; value: number }>;
  exceptions: ReportAuditException[];
  assets: Asset[];
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: 'created' | 'updated' | 'deleted' | 'imported' | 'report_generated' | 'location_updated';
  summary: string;
  actor: string;
  location?: string;
}

export interface RegisterSnapshot {
  assets: Asset[];
  locations: LocationConfig[];
  reports: ManagerReport[];
  auditLog: AuditLogEntry[];
  connectedClients: number;
  lastSyncedAt: string;
}
