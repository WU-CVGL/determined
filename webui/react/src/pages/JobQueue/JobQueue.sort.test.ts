import fixture from 'fixtures/jobsSortOrder.json';
import { DateString } from 'ioTypes';
import { FullJob, Job, JobState, JobType } from 'types';

import { sortJobs } from './JobQueue.sort';

/*
 * The text cases of the Jobs page's shared fixture, which the master's tests check against Postgres
 * and Go: the Active tab orders names and users as the Jobs page does. Its ties keep the queue
 * order instead of the fixture's newest start first, so the texts are compared, not the rows.
 */

interface FixtureRow {
  id: string;
  name: string;
  owner: string | null;
}

const rows = fixture.rows as FixtureRow[];
const orders = fixture.orders as Record<string, { ascend: string[]; descend: string[] }>;
const rowOf = (job: Job): FixtureRow => rows.find((row) => row.id === job.jobId) as FixtureRow;

/** A job of each row, in queue order as the fixture lists the rows. */
const jobs: FullJob[] = rows.map((row, index) => ({
  allocatedSlots: 1,
  entityId: String(100 + index),
  isPreemptible: true,
  jobId: row.id,
  name: row.name,
  priority: 42,
  requestedSlots: 1,
  resourcePool: 'default',
  submissionTime: new Date('2026-01-01T00:00:00Z'),
  summary: { jobsAhead: index, state: JobState.SCHEDULED },
  type: JobType.EXPERIMENT,
  userId: index,
  username: row.owner ?? '',
  workspaceId: 1,
}));

/** The name the page sorts a user by; none for a row without an owner. */
const ownerName = (job: Job) => rowOf(job).owner ?? undefined;

const COLUMNS = [
  { column: 'name', fixtureKey: 'name', text: (job: Job) => rowOf(job).name },
  { column: 'user', fixtureKey: 'owner', text: ownerName },
];

describe.each(['started', 'submitted'])('%s time ordering', (column) => {
  it('keeps microsecond precision, equal values in queue order and missing/invalid values last', () => {
    const values = [
      '2026-01-01T00:00:00.000002Z',
      '2026-01-01T00:00:00.000001Z',
      '2026-01-01T00:00:00.000002Z',
      undefined,
      new Date(NaN),
    ];
    const rows = values.map(
      (value, index): FullJob => ({
        ...jobs[index],
        allocationStartTime:
          column === 'started' ? (value as DateString | Date | undefined) : undefined,
        jobId: String(index),
        submissionTime: column === 'submitted' ? (value as DateString | Date) : new Date(0),
      }),
    );
    expect(sortJobs(rows, column, false, () => undefined).map((row) => row.jobId)).toEqual([
      '1',
      '0',
      '2',
      '3',
      '4',
    ]);
    expect(sortJobs(rows, column, true, () => undefined).map((row) => row.jobId)).toEqual([
      '0',
      '2',
      '1',
      '3',
      '4',
    ]);
  });
});

describe('sortJobs on the text cases of the shared fixture', () => {
  describe.each(COLUMNS)('by $column', ({ column, fixtureKey, text }) => {
    it.each(['ascend', 'descend'] as const)(
      'orders the texts %sing as the Jobs page does, a missing one last',
      (direction) => {
        const sorted = sortJobs(jobs, column, direction === 'descend', ownerName);
        const expected = orders[fixtureKey][direction].map((id) =>
          text(jobs.find((job) => job.jobId === id) as Job),
        );
        expect(sorted.map(text)).toEqual(expected);
      },
    );

    it.each([false, true])('keeps the queue order of equal texts (descending: %s)', (desc) => {
      expect.hasAssertions();
      const sorted = sortJobs(jobs, column, desc, ownerName);
      sorted.slice(1).forEach((job, i) => {
        if (text(job) !== text(sorted[i])) return;
        expect(job.summary.jobsAhead).toBeGreaterThan(sorted[i].summary.jobsAhead);
      });
    });
  });
});

describe('jobs whose title is not shared', () => {
  const hidden = {
    manageSharing: false,
    viewConfig: false,
    viewLogs: false,
    viewResources: false,
    viewTitle: false,
  };
  // As the master lists them: an empty name and the capabilities.
  const hiddenJobs: FullJob[] = [
    { ...jobs[0], capabilities: hidden, jobId: 'hidden-a', name: '' },
    { ...jobs[1], capabilities: hidden, jobId: 'hidden-b', name: '' },
  ];

  it.each([false, true])('sort last by name, in queue order (descending: %s)', (desc) => {
    const visible = jobs.slice(2, 5);
    const sorted = sortJobs([...hiddenJobs, ...visible], 'name', desc, ownerName);
    expect(sorted.slice(-2).map((job) => job.jobId)).toEqual(['hidden-a', 'hidden-b']);
  });
});
