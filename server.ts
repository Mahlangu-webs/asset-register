import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  DEFAULT_LOCATIONS,
  normalizeDepartment,
  normalizeLocation,
  parseAssetsCsv,
} from './src/lib/csvParser.ts';
import type {
  Asset,
  AuditLogEntry,
  DepartmentBreakdownItem,
  LocationConfig,
  ManagerReport,
  RegisterSnapshot,
  ReportAuditException,
} from './src/types/asset.ts';

const PORT = 3000;
const ROOT_DIR = process.cwd();
const CSV_PATH = path.resolve(
  ROOT_DIR,
  'public/assets/aistudio/Asset_List_Sent_for_Insurance__1__33ea1832.csv'
);
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const DB_PATH = path.resolve(DATA_DIR, 'register-db.json');

interface DatabaseState {
  assets: Asset[];
  locations: LocationConfig[];
  reports: ManagerReport[];
  auditLog: AuditLogEntry[];
  lastSyncedAt: string;
}

const sseClients = new Set<express.Response>();

function broadcastEvent(event: string, payload: unknown) {
  const data = JSON.stringify(payload);
  for (const client of sseClients) {
    client.write(`event: ${event}\ndata: ${data}\n\n`);
  }
}

function buildManagerReport(
  location: LocationConfig,
  allAssets: Asset[],
  trigger: 'scheduled' | 'manual' | 'inventory_change'
): ManagerReport {
  const locationAssets = allAssets.filter((a) => a.location === location.name);
  const now = new Date().toISOString();

  let activeAssets = 0;
  let inactiveAssets = 0;
  let inStorageAssets = 0;
  let returnedAssets = 0;
  let totalInsuredValue = 0;
  let totalPurchaseCost = 0;
  let missingTagCount = 0;
  let unassignedCount = 0;

  const deptMap = new Map<string, DepartmentBreakdownItem>();
  const catMap = new Map<string, { category: string; count: number; value: number }>();
  const exceptions: ReportAuditException[] = [];

  for (const asset of locationAssets) {
    if (asset.status === 'Active') activeAssets++;
    else if (asset.status === 'Inactive') inactiveAssets++;
    else if (asset.status === 'In Storage') inStorageAssets++;
    else if (asset.status === 'Returned') returnedAssets++;

    totalInsuredValue += asset.value;
    totalPurchaseCost += asset.purchaseCost;

    if (!asset.assetTag) {
      missingTagCount++;
      exceptions.push({
        assetId: asset.id,
        serialNumber: asset.serialNumber,
        assetTag: 'Missing',
        modelName: asset.modelName,
        assignedTo: asset.assignedTo,
        issue: 'Missing physical asset tag',
        severity: 'medium',
      });
    }

    if (asset.assignedTo === 'Unassigned' || asset.assignedTo === 'Storage Pool') {
      if (asset.assignedTo === 'Unassigned') unassignedCount++;
      exceptions.push({
        assetId: asset.id,
        serialNumber: asset.serialNumber,
        assetTag: asset.assetTag || 'None',
        modelName: asset.modelName,
        assignedTo: asset.assignedTo,
        issue:
          asset.assignedTo === 'Unassigned'
            ? 'No assigned custodian'
            : `Idle in storage (${asset.status})`,
        severity: asset.assignedTo === 'Unassigned' ? 'high' : 'medium',
      });
    }

    const existingDept = deptMap.get(asset.department) ?? {
      department: asset.department,
      assetCount: 0,
      activeCount: 0,
      inactiveCount: 0,
      inStorageCount: 0,
      returnedCount: 0,
      totalValue: 0,
      totalPurchaseCost: 0,
      categories: {},
    };

    existingDept.assetCount++;
    if (asset.status === 'Active') existingDept.activeCount++;
    else if (asset.status === 'Inactive') existingDept.inactiveCount++;
    else if (asset.status === 'In Storage') existingDept.inStorageCount++;
    else if (asset.status === 'Returned') existingDept.returnedCount++;
    existingDept.totalValue += asset.value;
    existingDept.totalPurchaseCost += asset.purchaseCost;
    existingDept.categories[asset.category] =
      (existingDept.categories[asset.category] ?? 0) + 1;
    deptMap.set(asset.department, existingDept);

    const existingCat = catMap.get(asset.category) ?? {
      category: asset.category,
      count: 0,
      value: 0,
    };
    existingCat.count++;
    existingCat.value += asset.value;
    catMap.set(asset.category, existingCat);
  }

  const departmentBreakdown = Array.from(deptMap.values()).sort(
    (a, b) => b.totalValue - a.totalValue
  );
  const categoryBreakdown = Array.from(catMap.values()).sort((a, b) => b.count - a.count);

  return {
    id: `rep-${location.id}-${Date.now()}`,
    locationId: location.id,
    locationName: location.name,
    region: location.region,
    managerName: location.managerName,
    managerRole: location.managerRole,
    managerEmail: location.managerEmail,
    generatedAt: now,
    trigger,
    summary: {
      totalAssets: locationAssets.length,
      activeAssets,
      inactiveAssets,
      inStorageAssets,
      returnedAssets,
      totalInsuredValue,
      totalPurchaseCost,
      depreciationAmount: Math.max(0, totalPurchaseCost - totalInsuredValue),
      missingTagCount,
      unassignedCount,
    },
    departmentBreakdown,
    categoryBreakdown,
    exceptions,
    assets: locationAssets,
  };
}

function seedDatabaseFromCsv(): DatabaseState {
  const csvContent = fs.existsSync(CSV_PATH) ? fs.readFileSync(CSV_PATH, 'utf-8') : '';
  const assets = parseAssetsCsv(csvContent);
  const now = new Date().toISOString();

  const locations = DEFAULT_LOCATIONS.map((loc) => ({ ...loc, lastReportAt: now }));
  const reports = locations.map((loc) => buildManagerReport(loc, assets, 'scheduled'));

  const auditLog: AuditLogEntry[] = [
    {
      id: `aud-${Date.now()}-1`,
      timestamp: now,
      action: 'imported',
      summary: `Imported ${assets.length} hardware assets from Asset_List_Sent_for_Insurance.csv`,
      actor: 'System Seed',
    },
    {
      id: `aud-${Date.now()}-2`,
      timestamp: now,
      action: 'report_generated',
      summary: `Auto-generated initial inventory reports for ${locations.length} location managers`,
      actor: 'Automated Scheduler',
    },
  ];

  return {
    assets,
    locations,
    reports,
    auditLog,
    lastSyncedAt: now,
  };
}

function loadDatabase(): DatabaseState {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as DatabaseState;
      if (Array.isArray(parsed.assets) && Array.isArray(parsed.locations)) {
        let dirty = false;
        const needsStorageMigration = parsed.reports?.some(
          (r) => r.summary && r.summary.inStorageAssets === undefined
        );
        if (needsStorageMigration) {
          parsed.assets = parsed.assets.map((a) =>
            a.assignedTo === 'Storage Pool' && a.status !== 'Returned'
              ? { ...a, status: 'In Storage' }
              : a
          );
          dirty = true;
        }
        const stantonLoc = parsed.locations.find((l) => l.id === 'loc-stanton');
        if (stantonLoc && stantonLoc.managerName === 'Gary Arenson') {
          stantonLoc.managerName = 'Adrian Kleyn';
          stantonLoc.managerRole = 'Location Manager';
          stantonLoc.managerEmail = 'adrian.kleyn@stanton.co.za';
          dirty = true;
        }
        const pmgLoc = parsed.locations.find((l) => l.id === 'loc-pmg');
        if (
          pmgLoc &&
          (pmgLoc.managerName === 'Quentin Du Preez' ||
            pmgLoc.managerEmail !== 'trevor@pimms.co.za')
        ) {
          pmgLoc.managerName = 'Trevor Fritz';
          pmgLoc.managerRole = 'Location Manager';
          pmgLoc.managerEmail = 'trevor@pimms.co.za';
          dirty = true;
        }
        const unassignedLoc = parsed.locations.find((l) => l.id === 'loc-unassigned');
        if (unassignedLoc && unassignedLoc.managerEmail !== 'siyabongam@pimms.co.za') {
          unassignedLoc.managerEmail = 'siyabongam@pimms.co.za';
          dirty = true;
        }
        if (dirty) {
          parsed.reports = parsed.locations.map((loc) =>
            buildManagerReport(loc, parsed.assets, 'scheduled')
          );
          fs.writeFileSync(DB_PATH, JSON.stringify(parsed, null, 2), 'utf-8');
        }
        return parsed;
      }
    } catch {
      // Fall back to clean CSV seed
    }
  }
  const seeded = seedDatabaseFromCsv();
  fs.writeFileSync(DB_PATH, JSON.stringify(seeded, null, 2), 'utf-8');
  return seeded;
}

function saveDatabase(state: DatabaseState) {
  state.lastSyncedAt = new Date().toISOString();
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_PATH, JSON.stringify(state, null, 2), 'utf-8');
}

function pushAudit(
  state: DatabaseState,
  entry: Omit<AuditLogEntry, 'id' | 'timestamp'>
): AuditLogEntry {
  const full: AuditLogEntry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  state.auditLog = [full, ...state.auditLog].slice(0, 100);
  return full;
}

function refreshLocationReportIfAutomated(
  state: DatabaseState,
  locationNames: string[]
): ManagerReport[] {
  const uniqueNames = Array.from(new Set(locationNames));
  const generated: ManagerReport[] = [];

  for (const locName of uniqueNames) {
    const loc = state.locations.find((l) => l.name === locName);
    if (loc && loc.autoGenerateEnabled && loc.cadence === 'On Inventory Change') {
      const report = buildManagerReport(loc, state.assets, 'inventory_change');
      loc.lastReportAt = report.generatedAt;
      state.reports = [
        report,
        ...state.reports.filter((r) => r.locationId !== loc.id),
      ];
      generated.push(report);
    }
  }
  return generated;
}

function ensureLocationExists(state: DatabaseState, locationName: string) {
  const exists = state.locations.some((l) => l.name === locationName);
  if (!exists && locationName.trim()) {
    state.locations.push({
      id: `loc-${locationName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name: locationName,
      region: 'Branch Office',
      managerName: 'Branch Manager',
      managerRole: 'Location Manager',
      managerEmail: 'manager@company.co.za',
      cadence: 'Weekly (Mon 08:00)',
      autoGenerateEnabled: true,
      lastReportAt: null,
    });
  }
}

async function startServer() {
  let db = loadDatabase();
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  const getSnapshot = (): RegisterSnapshot => ({
    assets: db.assets,
    locations: db.locations,
    reports: db.reports,
    auditLog: db.auditLog,
    connectedClients: sseClients.size,
    lastSyncedAt: db.lastSyncedAt,
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, assets: db.assets.length, clients: sseClients.size });
  });

  app.get('/api/snapshot', (_req, res) => {
    res.json(getSnapshot());
  });

  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    sseClients.add(res);
    res.write(`event: connected\ndata: ${JSON.stringify({ connectedClients: sseClients.size })}\n\n`);
    broadcastEvent('presence:update', { connectedClients: sseClients.size });

    const keepAlive = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
      broadcastEvent('presence:update', { connectedClients: sseClients.size });
    });
  });

  app.post('/api/assets', (req, res) => {
    const body = req.body as Partial<Asset> & { actor?: string };
    const serialNumber = (body.serialNumber ?? '').trim();
    const modelName = (body.modelName ?? '').trim();
    if (!serialNumber || !modelName) {
      res.status(400).json({ error: 'Serial number and model name are required.' });
      return;
    }

    const location = normalizeLocation(body.location ?? 'Unassigned / Audit Queue');
    const department = normalizeDepartment(body.department ?? 'Unassigned / General');
    ensureLocationExists(db, location);

    const now = new Date().toISOString();
    const newAsset: Asset = {
      id: `ast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      assetTag: (body.assetTag ?? '').trim(),
      serialNumber,
      modelName,
      brand: (body.brand ?? 'Unspecified').trim() || 'Unspecified',
      category: (body.category ?? 'Laptop').trim() || 'Laptop',
      value: Number(body.value) || 0,
      purchaseCost: Number(body.purchaseCost) || 0,
      department,
      rawDepartment: department,
      location,
      rawCompany: location,
      assignedTo: (body.assignedTo ?? 'Unassigned').trim() || 'Unassigned',
      status: body.status ?? 'Active',
      updatedAt: now,
      notes: body.notes?.trim() || undefined,
    };

    db.assets = [newAsset, ...db.assets];
    const audit = pushAudit(db, {
      action: 'created',
      summary: `Registered ${newAsset.brand} ${newAsset.modelName} (${newAsset.serialNumber}) at ${newAsset.location}`,
      actor: body.actor || 'Asset Admin',
      location: newAsset.location,
    });
    const autoReports = refreshLocationReportIfAutomated(db, [newAsset.location]);
    saveDatabase(db);

    broadcastEvent('asset:created', {
      asset: newAsset,
      audit,
      locations: db.locations,
      autoReports,
      lastSyncedAt: db.lastSyncedAt,
    });
    res.status(201).json({ asset: newAsset, snapshot: getSnapshot() });
  });

  app.patch('/api/assets/:id', (req, res) => {
    const { id } = req.params;
    const body = req.body as Partial<Asset> & { actor?: string };
    const idx = db.assets.findIndex((a) => a.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Asset not found.' });
      return;
    }

    const prev = db.assets[idx];
    const nextLocation =
      body.location !== undefined ? normalizeLocation(body.location) : prev.location;
    const nextDept =
      body.department !== undefined ? normalizeDepartment(body.department) : prev.department;
    ensureLocationExists(db, nextLocation);

    const updated: Asset = {
      ...prev,
      assetTag: body.assetTag !== undefined ? body.assetTag.trim() : prev.assetTag,
      serialNumber: body.serialNumber !== undefined ? body.serialNumber.trim() : prev.serialNumber,
      modelName: body.modelName !== undefined ? body.modelName.trim() : prev.modelName,
      brand: body.brand !== undefined ? body.brand.trim() : prev.brand,
      category: body.category !== undefined ? body.category.trim() : prev.category,
      value: body.value !== undefined ? Number(body.value) || 0 : prev.value,
      purchaseCost:
        body.purchaseCost !== undefined ? Number(body.purchaseCost) || 0 : prev.purchaseCost,
      department: nextDept,
      location: nextLocation,
      assignedTo:
        body.assignedTo !== undefined ? body.assignedTo.trim() || 'Unassigned' : prev.assignedTo,
      status: body.status ?? prev.status,
      notes: body.notes !== undefined ? body.notes : prev.notes,
      updatedAt: new Date().toISOString(),
    };

    db.assets[idx] = updated;
    const changedLocation = prev.location !== updated.location;
    const summary = changedLocation
      ? `Transferred ${updated.modelName} (${updated.serialNumber}) from ${prev.location} to ${updated.location}`
      : `Updated ${updated.modelName} (${updated.serialNumber}) · ${updated.department} · ${updated.status}`;

    const audit = pushAudit(db, {
      action: 'updated',
      summary,
      actor: body.actor || 'Asset Admin',
      location: updated.location,
    });
    const autoReports = refreshLocationReportIfAutomated(db, [prev.location, updated.location]);
    saveDatabase(db);

    broadcastEvent('asset:updated', {
      asset: updated,
      audit,
      locations: db.locations,
      autoReports,
      lastSyncedAt: db.lastSyncedAt,
    });
    res.json({ asset: updated, snapshot: getSnapshot() });
  });

  app.delete('/api/assets/:id', (req, res) => {
    const { id } = req.params;
    const existing = db.assets.find((a) => a.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Asset not found.' });
      return;
    }

    db.assets = db.assets.filter((a) => a.id !== id);
    const audit = pushAudit(db, {
      action: 'deleted',
      summary: `Removed ${existing.modelName} (${existing.serialNumber}) from ${existing.location}`,
      actor: 'Asset Admin',
      location: existing.location,
    });
    const autoReports = refreshLocationReportIfAutomated(db, [existing.location]);
    saveDatabase(db);

    broadcastEvent('asset:deleted', {
      id,
      audit,
      locations: db.locations,
      autoReports,
      lastSyncedAt: db.lastSyncedAt,
    });
    res.json({ ok: true, snapshot: getSnapshot() });
  });

  app.post('/api/import-csv', (req, res) => {
    const { csvText, mode = 'replace' } = req.body as {
      csvText?: string;
      mode?: 'replace' | 'append';
    };
    if (!csvText || typeof csvText !== 'string') {
      res.status(400).json({ error: 'CSV content is required.' });
      return;
    }

    const parsed = parseAssetsCsv(csvText);
    if (parsed.length === 0) {
      res.status(400).json({ error: 'No valid hardware rows found in CSV.' });
      return;
    }

    if (mode === 'replace') {
      db.assets = parsed;
    } else {
      const existingSerials = new Set(db.assets.map((a) => a.serialNumber.toLowerCase()));
      const fresh = parsed.filter((p) => !existingSerials.has(p.serialNumber.toLowerCase()));
      db.assets = [...fresh, ...db.assets];
    }

    for (const asset of parsed) {
      ensureLocationExists(db, asset.location);
    }

    const reports = db.locations.map((loc) => {
      const rep = buildManagerReport(loc, db.assets, 'inventory_change');
      loc.lastReportAt = rep.generatedAt;
      return rep;
    });
    db.reports = reports;

    pushAudit(db, {
      action: 'imported',
      summary: `Imported ${parsed.length} hardware records (${mode} mode) & refreshed all location manager reports`,
      actor: 'CSV Importer',
    });
    saveDatabase(db);

    const snapshot = getSnapshot();
    broadcastEvent('assets:imported', snapshot);
    res.json({ importedCount: parsed.length, snapshot });
  });

  app.post('/api/reset-seed', (_req, res) => {
    db = seedDatabaseFromCsv();
    saveDatabase(db);
    const snapshot = getSnapshot();
    broadcastEvent('assets:imported', snapshot);
    res.json({ snapshot });
  });

  app.patch('/api/locations/:id', (req, res) => {
    const { id } = req.params;
    const body = req.body as Partial<LocationConfig>;
    const idx = db.locations.findIndex((l) => l.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Location not found.' });
      return;
    }

    db.locations[idx] = {
      ...db.locations[idx],
      managerName: body.managerName ?? db.locations[idx].managerName,
      managerRole: body.managerRole ?? db.locations[idx].managerRole,
      managerEmail: body.managerEmail ?? db.locations[idx].managerEmail,
      cadence: body.cadence ?? db.locations[idx].cadence,
      autoGenerateEnabled:
        body.autoGenerateEnabled !== undefined
          ? body.autoGenerateEnabled
          : db.locations[idx].autoGenerateEnabled,
    };

    const audit = pushAudit(db, {
      action: 'location_updated',
      summary: `Updated manager schedule for ${db.locations[idx].name} (${db.locations[idx].managerName} · ${db.locations[idx].cadence})`,
      actor: 'Asset Admin',
      location: db.locations[idx].name,
    });
    saveDatabase(db);

    broadcastEvent('location:updated', {
      location: db.locations[idx],
      audit,
      lastSyncedAt: db.lastSyncedAt,
    });
    res.json({ location: db.locations[idx], snapshot: getSnapshot() });
  });

  app.post('/api/reports/generate', (req, res) => {
    const { locationId } = req.body as { locationId?: string };
    const targets = locationId
      ? db.locations.filter((l) => l.id === locationId)
      : db.locations;

    if (targets.length === 0) {
      res.status(404).json({ error: 'Target location not found.' });
      return;
    }

    const generated: ManagerReport[] = [];
    for (const loc of targets) {
      const report = buildManagerReport(loc, db.assets, 'manual');
      loc.lastReportAt = report.generatedAt;
      db.reports = [report, ...db.reports.filter((r) => r.locationId !== loc.id)];
      generated.push(report);
    }

    const audit = pushAudit(db, {
      action: 'report_generated',
      summary:
        targets.length === 1
          ? `Generated automated inventory report for ${targets[0].managerName} (${targets[0].name})`
          : `Generated automated inventory reports for all ${targets.length} location managers`,
      actor: 'Report Engine',
      location: targets.length === 1 ? targets[0].name : undefined,
    });
    saveDatabase(db);

    broadcastEvent('report:generated', {
      reports: db.reports,
      locations: db.locations,
      audit,
      lastSyncedAt: db.lastSyncedAt,
    });
    res.json({ generated, snapshot: getSnapshot() });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AssetLedger server running on http://localhost:${PORT}`);
  });
}

startServer();
