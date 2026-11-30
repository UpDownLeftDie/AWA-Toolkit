import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GM } from '$';
import {
  defaultArtifactSettings,
  type SlotCooldownEntry,
} from '../../src/artifacts/settings';
import {
  BACKUP_SCHEMA_VERSION,
  BACKUP_VALUE_KEYS,
  exportBackup,
  importBackup,
  mergeAchievementCooldowns,
  mergeSlotCooldowns,
  parseBackupPayload,
  pickSlotCooldown,
} from '../../src/storage/backup';

const MEASURED_OLD: SlotCooldownEntry = {
  position: 1,
  changedAt: '2026-08-10T10:00:00.000Z',
};

const MEASURED_NEW: SlotCooldownEntry = {
  position: 1,
  changedAt: '2026-08-10T18:00:00.000Z',
};

const ESTIMATED_NOW: SlotCooldownEntry = {
  position: 1,
  changedAt: '2026-08-10T20:00:00.000Z',
  estimated: true,
};

describe('pickSlotCooldown / mergeSlotCooldowns', () => {
  it('prefers measured over estimated', () => {
    expect(pickSlotCooldown(MEASURED_OLD, ESTIMATED_NOW)).toEqual(MEASURED_OLD);
    expect(pickSlotCooldown(ESTIMATED_NOW, MEASURED_OLD)).toEqual(MEASURED_OLD);
  });

  it('keeps the older changedAt when both are measured', () => {
    expect(pickSlotCooldown(MEASURED_NEW, MEASURED_OLD)).toEqual(MEASURED_OLD);
    expect(pickSlotCooldown(MEASURED_OLD, MEASURED_NEW)).toEqual(MEASURED_OLD);
  });

  it('keeps the older changedAt when both are estimated', () => {
    const olderEstimated: SlotCooldownEntry = {
      position: 2,
      changedAt: '2026-08-10T08:00:00.000Z',
      estimated: true,
    };
    const newerEstimated: SlotCooldownEntry = {
      position: 2,
      changedAt: '2026-08-10T12:00:00.000Z',
      estimated: true,
    };
    expect(pickSlotCooldown(olderEstimated, newerEstimated)).toEqual(
      olderEstimated,
    );
  });

  it('merges per slot position', () => {
    const local: SlotCooldownEntry[] = [
      MEASURED_NEW,
      {
        position: 2,
        changedAt: '2026-08-10T12:00:00.000Z',
        estimated: true,
      },
    ];
    const imported: SlotCooldownEntry[] = [
      MEASURED_OLD,
      {
        position: 2,
        changedAt: '2026-08-10T09:00:00.000Z',
      },
      {
        position: 3,
        changedAt: '2026-08-10T11:00:00.000Z',
      },
    ];
    expect(mergeSlotCooldowns(local, imported)).toEqual([
      MEASURED_OLD,
      {
        position: 2,
        changedAt: '2026-08-10T09:00:00.000Z',
      },
      {
        position: 3,
        changedAt: '2026-08-10T11:00:00.000Z',
      },
    ]);
  });
});

describe('mergeAchievementCooldowns', () => {
  it('keeps later date markers and unions visited paths', () => {
    const merged = mergeAchievementCooldowns(
      {
        visitPagesDate: '2026-08-09',
        watchVisitedPaths: ['/a', '/b'],
        watchListingPage: 2,
      },
      {
        visitPagesDate: '2026-08-10',
        watchVisitedPaths: ['/b', '/c'],
        watchListingPage: 1,
        watchVideosCompletedAt: '2026-08-10T12:00:00.000Z',
      },
    );
    expect(merged.visitPagesDate).toBe('2026-08-10');
    expect(merged.watchVisitedPaths).toEqual(['/a', '/b', '/c']);
    expect(merged.watchListingPage).toBe(2);
    expect(merged.watchVideosCompletedAt).toBe('2026-08-10T12:00:00.000Z');
  });

  it('pairs gallery id with the winning rotation date', () => {
    const merged = mergeAchievementCooldowns(
      {
        borderRotatedDate: '2026-08-09',
        borderGalleryId: 11,
      },
      {
        borderRotatedDate: '2026-08-10',
        borderGalleryId: 22,
      },
    );
    expect(merged.borderRotatedDate).toBe('2026-08-10');
    expect(merged.borderGalleryId).toBe(22);
  });

  it('prefers local pending relay delete when both are set', () => {
    const merged = mergeAchievementCooldowns(
      { relayPendingDeleteId: 'local-id' },
      { relayPendingDeleteId: 'imported-id' },
    );
    expect(merged.relayPendingDeleteId).toBe('local-id');
  });
});

describe('parseBackupPayload', () => {
  it('accepts schemaVersion 1 and keeps only allowlisted keys', () => {
    const backup = parseBackupPayload({
      schemaVersion: BACKUP_SCHEMA_VERSION,
      appVersion: '2.8.0',
      exportedAt: '2026-08-10T12:00:00.000Z',
      values: {
        artifactOptimizerSettings: { preferScraped: true },
        twitchHelixAuth: { accessToken: 'secret' },
        artifactOptimizerNotifyLog: { fired: [] },
        artifactSnapshot: { owned: [] },
        filterSettings: { higherTier: 'hide' },
      },
    });
    expect(backup.values).toEqual({
      artifactOptimizerSettings: { preferScraped: true },
      filterSettings: { higherTier: 'hide' },
    });
    expect(backup.values).not.toHaveProperty('twitchHelixAuth');
    expect(backup.values).not.toHaveProperty('artifactOptimizerNotifyLog');
    expect(backup.values).not.toHaveProperty('artifactSnapshot');
  });

  it('rejects unsupported schema versions', () => {
    expect(() =>
      parseBackupPayload({
        schemaVersion: 99,
        values: {},
      }),
    ).toThrow(/Unsupported backup schemaVersion/);
  });
});

describe('exportBackup / importBackup', () => {
  beforeEach(() => {
    vi.mocked(GM.getValue).mockImplementation(async (key: string) => {
      if (key === 'artifactOptimizerSettings') {
        return JSON.stringify({
          ...defaultArtifactSettings,
          slotCooldowns: [MEASURED_OLD],
          allowAccountActions: true,
        });
      }
      if (key === 'achievementSettings') {
        return JSON.stringify({
          runAutomatically: true,
          automations: { visitPages: true },
        });
      }
      if (key === 'achievementCooldowns') {
        return JSON.stringify({ visitPagesDate: '2026-08-09' });
      }
      if (key === 'filterSettings') {
        return JSON.stringify({ higherTier: 'dim', autoSyncTier: false });
      }
      if (key === 'ucfReadingMode') {
        return true;
      }
      if (key === 'ucfClassicTables') {
        return false;
      }
      return undefined;
    });
  });

  it('exports only allowlisted keys (no auth, notify log, or snapshots)', async () => {
    const backup = await exportBackup({
      appVersion: '2.8.0',
      now: new Date('2026-08-10T12:00:00.000Z'),
    });
    expect(backup.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(backup.appVersion).toBe('2.8.0');
    expect(Object.keys(backup.values).sort()).toEqual(
      [...BACKUP_VALUE_KEYS].sort(),
    );
    expect(backup.values).not.toHaveProperty('twitchHelixAuth');
    expect(backup.values).not.toHaveProperty('artifactOptimizerNotifyLog');
    expect(backup.values).not.toHaveProperty('artifactSnapshot');
    expect(backup.values).not.toHaveProperty('artifactSiteState');
    expect(
      (
        backup.values.artifactOptimizerSettings as {
          slotCooldowns: SlotCooldownEntry[];
        }
      ).slotCooldowns,
    ).toEqual([MEASURED_OLD]);
  });

  it('imports settings and merges slot cooldowns with local', async () => {
    const setCalls: Array<{ key: string; value: string }> = [];
    vi.mocked(GM.setValue).mockImplementation(async (key, value) => {
      setCalls.push({ key, value: String(value) });
    });

    const result = await importBackup({
      schemaVersion: BACKUP_SCHEMA_VERSION,
      appVersion: '2.8.0',
      exportedAt: '2026-08-10T12:00:00.000Z',
      values: {
        artifactOptimizerSettings: {
          ...defaultArtifactSettings,
          pendingVaultPurchaseArp: 500,
          slotCooldowns: [MEASURED_NEW],
        },
        achievementCooldowns: {
          visitPagesDate: '2026-08-10',
          watchVisitedPaths: ['/x'],
        },
        filterSettings: { higherTier: 'hide' },
        ucfReadingMode: false,
      },
    });

    expect(result.appliedKeys).toEqual(
      expect.arrayContaining([
        'artifactOptimizerSettings',
        'achievementCooldowns',
        'filterSettings',
        'ucfReadingMode',
      ]),
    );

    const artifactWrite = setCalls.find(
      (call) => call.key === 'artifactOptimizerSettings',
    );
    expect(artifactWrite).toBeDefined();
    const savedArtifacts = JSON.parse(artifactWrite!.value) as {
      pendingVaultPurchaseArp: number;
      slotCooldowns: SlotCooldownEntry[];
    };
    // Older measured local timer wins over newer imported measured.
    expect(savedArtifacts.slotCooldowns).toEqual([MEASURED_OLD]);
    expect(savedArtifacts.pendingVaultPurchaseArp).toBe(500);

    const cooldownWrite = setCalls.find(
      (call) => call.key === 'achievementCooldowns',
    );
    expect(cooldownWrite).toBeDefined();
    const savedCooldowns = JSON.parse(cooldownWrite!.value) as {
      visitPagesDate: string;
      watchVisitedPaths: string[];
    };
    expect(savedCooldowns.visitPagesDate).toBe('2026-08-10');
    expect(savedCooldowns.watchVisitedPaths).toEqual(['/x']);

    expect(
      setCalls.some(
        (call) =>
          call.key === 'twitchHelixAuth' ||
          call.key === 'artifactOptimizerNotifyLog',
      ),
    ).toBe(false);
  });
});
