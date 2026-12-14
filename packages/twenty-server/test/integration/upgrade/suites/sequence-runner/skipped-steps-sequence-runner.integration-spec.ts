import {
  type IntegrationTestContext,
  createUpgradeSequenceRunnerIntegrationTestModule,
  DEFAULT_OPTIONS,
  makeFastInstance,
  makeSlowInstance,
  makeWorkspace,
  migrationRecordToKey,
  resetSeedSequenceCounter,
  restoreUpgradeMigrations,
  seedInstanceMigration,
  seedWorkspaceMigration,
  setMockActiveWorkspaceIds,
  snapshotUpgradeMigrations,
  testGetExecutedMigrationsInOrder,
  WS_1,
} from 'test/integration/upgrade/utils/upgrade-sequence-runner-integration-test.util';

describe('UpgradeSequenceRunnerService — skipped steps (integration)', () => {
  let context: IntegrationTestContext;
  let savedUpgradeMigrations: Awaited<
    ReturnType<typeof snapshotUpgradeMigrations>
  >;

  beforeAll(async () => {
    context = await createUpgradeSequenceRunnerIntegrationTestModule();
    savedUpgradeMigrations = await snapshotUpgradeMigrations(
      context.dataSource,
    );
  }, 30000);

  afterAll(async () => {
    await restoreUpgradeMigrations(context.dataSource, savedUpgradeMigrations);
    await context.module?.close();
    await context.dataSource?.destroy();
  }, 15000);

  beforeEach(async () => {
    await context.dataSource.query('DELETE FROM core."upgradeMigration"');
    resetSeedSequenceCounter();
    setMockActiveWorkspaceIds([]);
    jest.restoreAllMocks();
  });

  it('should run steps inserted before the cursors, then resume from the original cursors', async () => {
    const sequence = [
      makeFastInstance('Ic1'),
      makeFastInstance('IcInsertedFast'),
      makeSlowInstance('Ic2'),
      makeSlowInstance('IcInsertedSlow'),
      makeWorkspace('WcInserted'),
      makeWorkspace('Wc1'),
      makeWorkspace('Wc2'),
    ];

    setMockActiveWorkspaceIds([WS_1]);

    await seedInstanceMigration(context.dataSource, {
      name: 'Ic1',
      status: 'completed',
      workspaceIds: [WS_1],
    });
    await seedInstanceMigration(context.dataSource, {
      name: 'Ic2',
      status: 'completed',
      workspaceIds: [WS_1],
    });
    await seedWorkspaceMigration(context.dataSource, {
      name: 'Wc1',
      status: 'completed',
      workspaceId: WS_1,
    });

    const report = await context.runner.run({
      sequence,
      options: DEFAULT_OPTIONS,
    });

    expect(report.totalFailures).toBe(0);

    const executed = await testGetExecutedMigrationsInOrder(context.dataSource);

    expect(executed.map(migrationRecordToKey)).toStrictEqual([
      'Ic1:instance:completed:1',
      `Ic1:${WS_1}:completed:1`,
      'Ic2:instance:completed:1',
      `Ic2:${WS_1}:completed:1`,
      `Wc1:${WS_1}:completed:1`,

      'IcInsertedFast:instance:completed:1',
      `IcInsertedFast:${WS_1}:completed:1`,
      'IcInsertedSlow:instance:completed:1',
      `IcInsertedSlow:${WS_1}:completed:1`,
      `WcInserted:${WS_1}:completed:1`,

      // Cursors re-recorded so the run resumes where it left off
      'Ic2:instance:completed:2',
      `Wc1:${WS_1}:completed:2`,

      `Wc2:${WS_1}:completed:1`,
    ]);

    await context.runner.run({ sequence, options: DEFAULT_OPTIONS });

    const executedAfterRerun = await testGetExecutedMigrationsInOrder(
      context.dataSource,
    );

    expect(executedAfterRerun).toHaveLength(executed.length);
  });

  it('should not run skipped steps during a dry run', async () => {
    const sequence = [
      makeFastInstance('Ic1'),
      makeFastInstance('IcInsertedFast'),
      makeSlowInstance('Ic2'),
    ];

    await seedInstanceMigration(context.dataSource, {
      name: 'Ic1',
      status: 'completed',
    });
    await seedInstanceMigration(context.dataSource, {
      name: 'Ic2',
      status: 'completed',
    });

    await context.runner.run({
      sequence,
      options: { ...DEFAULT_OPTIONS, dryRun: true },
    });

    const executed = await testGetExecutedMigrationsInOrder(context.dataSource);

    expect(executed.map(migrationRecordToKey)).toStrictEqual([
      'Ic1:instance:completed:1',
      'Ic2:instance:completed:1',
    ]);
  });
});
