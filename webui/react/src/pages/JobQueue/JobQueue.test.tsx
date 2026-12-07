import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DefaultTheme, UIProvider } from 'hew/Theme';
import { ConfirmationProvider } from 'hew/useConfirm';
import { Loaded } from 'hew/utils/loadable';
import { Map } from 'immutable';
import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { BrowserRouter } from 'react-router-dom';

import { ThemeProvider } from 'components/ThemeProvider';
import { SettingsProvider } from 'hooks/useSettingsProvider';
import { DateString } from 'ioTypes';
import {
  getExperiments,
  getGenericTasks,
  getJobQ,
  getShell,
  getShells,
  getTask,
  getTaskServices,
  getUsers,
  updateUserSetting,
} from 'services/api';
import * as Api from 'services/api-ts-sdk';
import userStore from 'stores/users';
import userSettings from 'stores/userSettings';
import {
  BulkExperimentItem,
  CommandResponse,
  CommandState,
  CommandTask,
  CommandType,
  ExperimentPagination,
  FullJob,
  GenericTask,
  GenericTaskPagination,
  GenericTaskState,
  Job,
  JobState,
  JobType,
  JsonObject,
  LimitedJob,
  ResourcePool,
  RunState,
  TaskItem,
} from 'types';
import { routeToReactUrl } from 'utils/routes';
import { isDangerMenuItem, menuLabels } from 'utils/tests/menu';

import JobQueue from './JobQueue';

const OWNER_ID = 7;

const shellJob: FullJob = {
  allocatedSlots: 1,
  entityId: 'shell-1',
  isPreemptible: true,
  jobId: 'job-1',
  name: 'Shell (lively-calm-fox)',
  priority: 42,
  requestedSlots: 1,
  resourcePool: 'default',
  submissionTime: new Date('2026-01-01T00:00:00Z'),
  summary: { jobsAhead: 0, state: JobState.SCHEDULED },
  type: JobType.SHELL,
  userId: OWNER_ID,
  username: 'alice',
  workspaceId: 1,
};

const experimentJob: FullJob = {
  ...shellJob,
  entityId: '12',
  jobId: 'job-2',
  name: 'mnist',
  type: JobType.EXPERIMENT,
};

const genericJob: FullJob = {
  ...shellJob,
  entityId: 'generic-1',
  jobId: 'job-4',
  name: 'eval-sweep',
  type: JobType.GENERIC,
};

/** The experiment of experimentJob, as the experiment list API returns it. */
const listedExperiment: BulkExperimentItem = {
  archived: false,
  hyperparameters: {},
  id: 12,
  jobId: 'job-2',
  labels: [],
  name: 'mnist',
  numTrials: 1,
  parentArchived: false,
  projectId: 1,
  projectName: 'Uncategorized',
  projectOwnerId: 1,
  resourcePool: 'default',
  searcherType: 'single',
  startTime: '2026-01-01T00:00:00Z',
  state: RunState.Running,
  userId: OWNER_ID,
  workspaceId: 1,
  workspaceName: 'Uncategorized',
};

/** The generic task of genericJob, as the generic task list API returns it. */
const listedGenericTask: GenericTask = {
  description: '',
  jobId: 'job-4',
  name: 'eval-sweep',
  noPause: false,
  projectId: 1,
  resourcePool: 'default',
  slots: 1,
  startTime: '2026-01-01T00:00:00Z',
  state: GenericTaskState.Active,
  taskId: 'generic-1',
  userId: OWNER_ID,
  username: 'alice',
  workspaceId: 1,
};

/** The menu of the experiment and of the generic task on the Jobs page, as the user who owns them. */
const EXPERIMENT_MENU = [
  'View Logs',
  'View Resources',
  'View in TensorBoard',
  'Copy Experiment ID',
  'Pause',
  'Edit',
  'Move',
  'Hyperparameter Search',
  'Retain Logs',
  'Stop',
  'Kill',
];
const GENERIC_TASK_MENU = ['View Logs', 'View Resources', 'Copy Task ID', 'Pause', 'Kill'];

/** The menu with Manage Job before the actions that end the run. */
const withManageJob = (menu: string[]) => {
  const end = menu.findIndex((label) => ['Stop', 'Kill'].includes(label));
  return [...menu.slice(0, end), 'Manage Job', ...menu.slice(end)];
};

const runningShell: CommandTask = {
  id: 'shell-1',
  name: 'Shell (lively-calm-fox)',
  resourcePool: 'default',
  startTime: '2026-01-01T00:00:00Z',
  state: CommandState.Running,
  type: CommandType.Shell,
  userId: OWNER_ID,
  workspaceId: 1,
};

/** The task's record (GET /api/v1/tasks/{id}), with the state of its allocation. */
const taskRecord = (taskId: string, state: CommandState = CommandState.Running): TaskItem => ({
  allocations: [{ allocationId: `${taskId}.1`, isReady: true, state, taskId }],
  startTime: '2026-01-01T00:00:00Z',
  taskId,
  taskType: Api.V1TaskType.SHELL,
});

/** The list API's first page of shells: 1000 other shells, none of them on the page. */
const otherShells: CommandTask[] = Array.from({ length: 1000 }, (_, index) => ({
  ...runningShell,
  id: `other-shell-${index}`,
  name: `Shell ${index}`,
}));

/** A promise that the test resolves by hand. */
function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const mocks = vi.hoisted(() => ({
  /** Holds a reply of the list API until the promise it returns resolves. */
  hold: undefined as ((params: { offset?: number; resourcePool?: string }) => unknown) | undefined,
  jobs: [] as unknown[],
}));
/** The runs the list APIs know of: the menus' lookups find them by their IDs. */
const listed = vi.hoisted(() => ({
  experiments: [] as BulkExperimentItem[],
  genericTasks: [] as GenericTask[],
}));
const permissions = vi.hoisted(() => ({ canModify: true }));
/** Whether the master lets the user connect to a task's SSH service, as the task menu reads it. */
const services = vi.hoisted(() => ({ mayConnect: true }));
const launched = vi.hoisted(() => ({ response: undefined as CommandResponse | undefined }));
const features = vi.hoisted(() => ({ flatRuns: true }));

vi.mock('services/api', () => ({
  cancelExperiment: vi.fn(),
  getCommands: vi.fn(() => Promise.resolve([])),
  getExperiments: vi.fn(),
  getGenericTasks: vi.fn(),
  // The jobs in queue order, or the reverse, paged as the master pages them.
  getJobQ: vi.fn(async ({ limit, offset, orderBy, resourcePool }) => {
    const jobs = orderBy === 'ORDER_BY_DESC' ? [...mocks.jobs].reverse() : mocks.jobs;
    const start = offset ?? 0;
    const reply = {
      jobs: jobs.slice(start, start + (limit || 100)),
      pagination: { total: jobs.length },
    };
    await mocks.hold?.({ offset, resourcePool });
    return reply;
  }),

  getJobSharing: vi.fn(() => new Promise(() => undefined)),
  getShell: vi.fn(),
  getShells: vi.fn(() => Promise.resolve([])),
  getTask: vi.fn(),
  getTaskServices: vi.fn(() =>
    Promise.resolve({ services: [{ mayConnect: services.mayConnect, name: 'ssh' }] }),
  ),
  getUsers: vi.fn(() => Promise.resolve({ pagination: {}, users: [] })),
  // The workspaces the experiment menu's Move offers.
  getWorkspaces: vi.fn(() => Promise.resolve({ pagination: {}, workspaces: [] })),
  killExperiment: vi.fn(),
  killGenericTask: vi.fn(),
  killTask: vi.fn(),
  updateUserSetting: vi.fn(() => Promise.resolve()),
}));
vi.mock('hooks/usePermissions', () => {
  // The same functions on every render, as the hook memoizes them. Changing a run takes
  // permissions.canModify; the other checks pass.
  const checks: Record<string, () => boolean> = {};
  const set = new Proxy(checks, {
    get: (target, key) => {
      if (typeof key !== 'string') return undefined;
      target[key] ??= /^can(Modify|Move|Delete)/.test(key)
        ? () => permissions.canModify
        : () => true;
      return target[key];
    },
  });
  return { default: () => set };
});
vi.mock('hooks/useTaskResourcesEnabled', () => ({ default: () => true }));
vi.mock('utils/routes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('utils/routes')>()),
  routeToReactUrl: vi.fn(),
}));
// Every feature switch is on, but flat_runs as the test sets it.
vi.mock('hooks/useFeature', () => ({
  default: () => ({ isOn: (feature: string) => feature !== 'flat_runs' || features.flatRuns }),
}));
// The launch form itself is tested in NtscLaunchModal.test.tsx and useLaunchForm.test.tsx. The
// stand-in is a modal, so it shows only once Launch Again opens it, and its title shows the task.
vi.mock('components/NtscLaunchModal', async () => {
  const { Modal } = await import('hew/Modal');
  const Button = (await import('hew/Button')).default;
  return {
    default: ({
      initialTask,
      onShellLaunched,
    }: {
      initialTask?: CommandTask;
      onShellLaunched?: (response: CommandResponse) => void;
    }) => (
      <Modal title={`Launch form for ${initialTask?.id} (${initialTask?.type})`}>
        <Button onClick={() => launched.response && onShellLaunched?.(launched.response)}>
          Launch
        </Button>
      </Modal>
    ),
  };
});

const pool = (schedulerType: Api.V1SchedulerType, name: string) =>
  ({ name, schedulerType }) as unknown as ResourcePool;

/**
 * The pool of the test's page. Each test has a pool of its own, which tells the page's API calls
 * from a poll left over from a page of an earlier test.
 */
let testPool = '';
let testCount = 0;

const page = (selectedRp: ResourcePool, jobState: JobState) => (
  <UIProvider theme={DefaultTheme.Light}>
    <ThemeProvider>
      <DndProvider backend={HTML5Backend}>
        <SettingsProvider>
          <BrowserRouter>
            <ConfirmationProvider>
              <JobQueue jobState={jobState} rpStats={[]} selectedRp={selectedRp} />
            </ConfirmationProvider>
          </BrowserRouter>
        </SettingsProvider>
      </DndProvider>
    </ThemeProvider>
  </UIProvider>
);

/** Renders the page; rerenderPage renders it again with the same pool. */
const setup = (
  schedulerType: Api.V1SchedulerType = Api.V1SchedulerType.PRIORITY,
  jobState: JobState = JobState.SCHEDULED,
) => {
  const selectedRp = pool(schedulerType, testPool);
  const view = render(page(selectedRp, jobState));
  return { ...view, rerenderPage: () => view.rerender(page(selectedRp, jobState)) };
};

const openRowMenu = async (rowText: string | RegExp) => {
  const row = (await screen.findByText(rowText)).closest('tr');
  if (!row) throw new Error('no row');
  await userEvent.click(within(row).getByRole('button'));
};

/** The menu of the row, opened by a right click. */
const openRowContextMenu = async (rowText: string | RegExp) => {
  const row = (await screen.findByText(rowText)).closest('tr');
  if (!row) throw new Error('no row');
  fireEvent.contextMenu(row);
};

/** The list API's reply with the listed experiments of these IDs. */
const experimentsReply = (ids: number[] = []): ExperimentPagination => {
  const experiments = listed.experiments.filter((item) => ids.includes(item.id));
  return { experiments, pagination: { limit: 0, offset: 0, total: experiments.length } };
};

/** The list API's reply with the listed generic tasks of these IDs. */
const genericTasksReply = (ids: string[] = []): GenericTaskPagination => {
  const tasks = listed.genericTasks.filter((task) => ids.includes(task.taskId));
  return { pagination: { limit: 0, offset: 0, total: tasks.length }, tasks };
};

/** Waits until the page has looked up the runs of its rows, so that they have their menus. */
const waitForRuns = async () => {
  await waitFor(() =>
    expect(
      vi.mocked(getExperiments).mock.calls.length + vi.mocked(getGenericTasks).mock.calls.length,
    ).toBeGreaterThan(0),
  );
  await act(async () => {
    await Promise.allSettled(
      [...vi.mocked(getExperiments).mock.results, ...vi.mocked(getGenericTasks).mock.results].map(
        (result) => result.value,
      ),
    );
  });
};

/** Waits until the page has looked up the tasks of its rows, so that they have the task menu. */
const waitForShells = async () => {
  await waitFor(() => expect(getTask).toHaveBeenCalled());
  await act(async () => {
    await Promise.allSettled(vi.mocked(getTask).mock.results.map((result) => result.value));
  });
};

const jan = (day: number) => new Date(`2026-01-0${day}T00:00:00Z`);

/** An experiment job, the given number of jobs into the queue. */
const queued = (index: number, fields: Partial<FullJob>): FullJob => ({
  ...experimentJob,
  entityId: `${100 + index}`,
  jobId: `q${index}`,
  summary: { jobsAhead: index, state: JobState.SCHEDULED },
  ...fields,
});

/** A job the user may not see: without its name, owner and submission time. */
const limitedJob = (index: number, slots: number): LimitedJob => ({
  allocatedSlots: slots,
  isPreemptible: true,
  jobId: `q${index}`,
  requestedSlots: slots,
  resourcePool: 'default',
  summary: { jobsAhead: index, state: JobState.SCHEDULED },
  type: JobType.EXPERIMENT,
  workspaceId: 1,
});

/** Active jobs in queue order, with equal values (q0 and q4) and a job without most values. */
const activeJobs: Job[] = [
  queued(0, {
    allocatedSlots: 2,
    allocationStartTime: '2026-02-01T00:00:00.000002Z' as DateString,
    name: 'beta',
    requestedSlots: 2,
    submissionTime: jan(3),
    username: 'bob',
  }),
  queued(1, {
    allocatedSlots: 8,
    allocationStartTime: '2026-02-01T00:00:00.000001Z' as DateString,
    name: 'Alpha',
    requestedSlots: 8,
    submissionTime: jan(1),
    username: 'carol',
  }),
  limitedJob(2, 4),
  queued(3, {
    allocatedSlots: 1,
    allocationStartTime: '2026-02-01T00:00:00.000003Z' as DateString,
    name: 'alpha_2',
    requestedSlots: 1,
    submissionTime: jan(2),
    username: 'Alice',
  }),
  queued(4, {
    allocatedSlots: 2,
    allocationStartTime: '2026-02-01T00:00:00.000002Z' as DateString,
    name: 'beta',
    requestedSlots: 2,
    submissionTime: jan(3),
    username: 'bob',
  }),
  queued(5, {
    allocatedSlots: 1,
    name: 'alpha2',
    requestedSlots: 1,
    submissionTime: jan(4),
    username: 'alice',
  }),
];

const QUEUE_ORDER = ['q0', 'q1', 'q2', 'q3', 'q4', 'q5'];

/* Twelve jobs, named in the reverse of the queue order: q0 is "n11", q11 is "n00". */
const TWELVE_JOBS = Array.from({ length: 12 }, (_, index) =>
  queued(index, { name: `n${String(11 - index).padStart(2, '0')}` }),
);
const QUEUE_ORDER_12 = TWELVE_JOBS.map((job) => job.jobId);
const BY_NAME = [...QUEUE_ORDER_12].reverse();

/** The job IDs of the rows, from the top. */
const rowOrder = () =>
  Array.from(document.querySelectorAll('tbody tr[data-row-key]')).map((row) =>
    row.getAttribute('data-row-key'),
  );

/** The job ID and the initials of the user avatar of each row, from the top. */
const rowAvatars = () =>
  Array.from(document.querySelectorAll('tbody tr[data-row-key]')).map((row) => [
    row.getAttribute('data-row-key'),
    row.querySelector('#avatar')?.textContent ?? null,
  ]);

const settingsPath = (jobState: JobState) => `job-queue-${jobState}`;

/** Loaded user settings, with these settings stored for the tab. */
const storeSettings = (jobState: JobState, settings: JsonObject = {}) =>
  userSettings._forUseSettingsOnly().set(Loaded(Map({ [settingsPath(jobState)]: settings })));

/** The last value of this tab's setting that the page sent to the master. */
const saved = (jobState: JobState, key: string): unknown => {
  const value = vi
    .mocked(updateUserSetting)
    .mock.calls.flatMap(([params]) => params.settings ?? [])
    .filter((setting) => setting.storagePath === settingsPath(jobState) && setting.key === key)
    .at(-1)?.value;
  return value === undefined ? undefined : JSON.parse(value);
};

/** The page's requests of the jobs in its pool. */
const listings = () =>
  vi
    .mocked(getJobQ)
    .mock.calls.map(([params]) => params)
    .filter((params) => params.resourcePool === testPool);

const lastListing = () => listings().at(-1);

/** The largest limit the API takes, which the Active tab asks for to sort all its jobs. */
const ALL_JOBS = 2 ** 31 - 1;

const clickHeader = (title: string) => userEvent.click(screen.getByTestId(title));

/** The header cell of the column with this title, which carries the column's sort state. */
const header = (title: string) => screen.getByTestId(title).closest('th');

describe('JobQueue', () => {
  beforeEach(() => {
    testPool = `pool-${++testCount}`;
    userStore.reset();
    userStore.updateCurrentUser({ id: OWNER_ID, isActive: true, isAdmin: false, username: 'a' });
    // No settings from an earlier test, in the store or in the URL.
    userSettings.reset();
    window.history.replaceState(null, '', '/');
    mocks.jobs = [shellJob];
    mocks.hold = undefined;
    permissions.canModify = true;
    services.mayConnect = true;
    features.flatRuns = true;
    launched.response = {
      command: { ...runningShell, id: 'shell-2', state: CommandState.Queued },
      warnings: [],
    };
    vi.mocked(getShells).mockResolvedValue(otherShells);
    vi.mocked(getTask).mockImplementation(({ taskId }) => Promise.resolve(taskRecord(taskId)));
    listed.experiments = [listedExperiment];
    listed.genericTasks = [listedGenericTask];
    vi.mocked(getExperiments).mockImplementation(({ experimentIdFilter }) =>
      Promise.resolve(experimentsReply(experimentIdFilter?.incl)),
    );
    vi.mocked(getGenericTasks).mockImplementation(({ taskIds }) =>
      Promise.resolve(genericTasksReply(taskIds)),
    );
  });

  afterEach(() => {
    // Unmounted first: a page still mounted would call the cleared mocks with its next rows.
    cleanup();
    vi.clearAllMocks();
  });

  it('sends a request a poll for the jobs of the tab, and one for the experiments among them', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      mocks.jobs = [experimentJob];
      setup();
      await screen.findByText('mnist');
      const listing = {
        limit: 10,
        offset: 0,
        orderBy: 'ORDER_BY_ASC',
        resourcePool: testPool,
        states: [JobState.SCHEDULED],
      };
      const lookup = { experimentIdFilter: { incl: [12] }, limit: 1 };
      await waitFor(() => expect(listings()).toEqual([listing]));
      await waitFor(() => expect(vi.mocked(getExperiments).mock.calls).toEqual([[lookup]]));

      await act(() => vi.advanceTimersByTimeAsync(5000));
      await waitFor(() => expect(listings()).toHaveLength(2));
      await act(() => vi.advanceTimersByTimeAsync(100));
      expect(listings()).toEqual([listing, listing]);
      expect(vi.mocked(getExperiments).mock.calls).toEqual([[lookup], [lookup]]);
      expect(getGenericTasks).not.toHaveBeenCalled();
      expect(getTask).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('names a task job by its name and short task ID', async () => {
    setup();
    await waitForShells();
    expect(await screen.findByText('Shell (lively-calm-fox) (shell)')).toBeInTheDocument();
    expect(screen.queryByText('Shell shell')).not.toBeInTheDocument();
  });

  it('opens the task page of a task job by its ID from its name', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    try {
      mocks.jobs = [
        shellJob,
        {
          ...shellJob,
          entityId: 'cmd-1',
          jobId: 'job-3',
          name: 'Command',
          type: JobType.COMMAND,
        },
      ];
      setup();
      await waitForShells();
      await userEvent.click(await screen.findByText('Shell (lively-calm-fox) (shell)'));
      expect(open).toHaveBeenCalledWith('/tasks/shell-1/interactive', 'shell-1', '');
      await userEvent.click(screen.getByText('Command (cmd)'));
      expect(open).toHaveBeenCalledWith('/tasks/cmd-1/interactive', 'cmd-1', '');
    } finally {
      open.mockRestore();
    }
  });

  it('gives an active shell the full task menu, in the Tasks page order', async () => {
    setup();
    await waitForShells();
    await openRowMenu('Shell (lively-calm-fox) (shell)');
    await waitFor(() =>
      expect(menuLabels()).toEqual([
        'View Logs',
        'View Resources',
        'Copy Task ID',
        'Connect via CLI',
        'Open Terminal',
        'Launch Again',
        'Manage Job',
        'Kill',
      ]),
    );
    expect(isDangerMenuItem('Kill')).toBe(true);
    expect(isDangerMenuItem('Manage Job')).toBe(false);
  });

  it('leaves out Manage Job where the scheduler cannot manage the task', async () => {
    setup(Api.V1SchedulerType.KUBERNETES);
    await waitForShells();
    await openRowMenu('Shell (lively-calm-fox) (shell)');
    await screen.findByText('Copy Task ID');
    expect(menuLabels()).not.toContain('Manage Job');
    expect(menuLabels().at(-1)).toBe('Kill');
  });

  it('leaves out Connect via CLI, Manage Job and Kill on another user’s task', async () => {
    permissions.canModify = false;
    services.mayConnect = false;
    mocks.jobs = [{ ...shellJob, userId: OWNER_ID + 1 }];
    setup();
    await waitForShells();
    await openRowMenu('Shell (lively-calm-fox) (shell)');
    await screen.findByText('Copy Task ID');
    await waitFor(() => expect(getTaskServices).toHaveBeenCalledWith({ taskId: 'shell-1' }));
    expect(menuLabels()).toEqual(['View Logs', 'View Resources', 'Copy Task ID']);
  });

  it('leaves out Manage Job and Kill in the job menu where the user cannot control the job', async () => {
    permissions.canModify = false;
    mocks.jobs = [experimentJob];
    vi.mocked(getExperiments).mockReturnValue(deferred<ExperimentPagination>().promise);
    setup();
    await openRowMenu('mnist');
    await screen.findByText('View Resources');
    expect(menuLabels()).toEqual(['View Resources']);
  });

  it('opens the launch form from Launch Again and shows the launch result', async () => {
    setup();
    await waitForShells();
    expect(screen.queryByText(/^Launch form for/)).not.toBeInTheDocument();
    await openRowMenu('Shell (lively-calm-fox) (shell)');
    await userEvent.click(await screen.findByText('Launch Again'));
    // The form opens with the task's type selected.
    expect(await screen.findByText('Launch form for shell-1 (shell)')).toBeInTheDocument();
    const fetches = vi.mocked(getJobQ).mock.calls.length;
    await userEvent.click(screen.getByRole('button', { name: 'Launch' }));
    expect(await screen.findByText('Interactive Task Launched')).toBeInTheDocument();
    // The list is fetched again, so the new shell shows up.
    await waitFor(() => expect(vi.mocked(getJobQ).mock.calls.length).toBeGreaterThan(fetches));
  });

  it('gives an experiment the job menu, in the same order, until it is looked up', async () => {
    mocks.jobs = [experimentJob];
    vi.mocked(getExperiments).mockReturnValue(deferred<ExperimentPagination>().promise);
    setup();
    await openRowMenu('mnist');
    await screen.findByText('Manage Job');
    // Experiments have no View Logs in the job menu.
    expect(menuLabels()).toEqual(['View Resources', 'Manage Job', 'Cancel', 'Kill']);
    expect(getTask).not.toHaveBeenCalled();
  });

  it('calls an experiment’s ID a search ID with flat runs on, also once the switch changes', async () => {
    mocks.jobs = [experimentJob];
    const { rerenderPage } = setup();
    // Once the row has its menu: a right-click menu of another kind mounts the row again.
    await waitForRuns();
    await userEvent.hover(await screen.findByText('(12)'));
    expect(await screen.findByText('Search ID')).toBeInTheDocument();

    features.flatRuns = false;
    rerenderPage();
    expect(await screen.findByText('Experiment ID')).toBeInTheDocument();
    expect(screen.queryByText('Search ID')).not.toBeInTheDocument();
  });

  it('shows Kill in red in an experiment’s job menu, and Cancel not', async () => {
    mocks.jobs = [experimentJob];
    vi.mocked(getExperiments).mockReturnValue(deferred<ExperimentPagination>().promise);
    setup();
    await openRowMenu('mnist');
    await screen.findByText('Manage Job');
    expect(isDangerMenuItem('Kill')).toBe(true);
    expect(isDangerMenuItem('Cancel')).toBe(false);
  });
  describe('the task menu of a task job', () => {
    it('looks the task up by its ID, also when the list API does not return it', async () => {
      setup();
      await waitForShells();
      await openRowMenu('Shell (lively-calm-fox) (shell)');
      await screen.findByText('Copy Task ID');
      expect(getTask).toHaveBeenCalledWith({ taskId: 'shell-1' });
      await waitFor(() =>
        expect(menuLabels()).toEqual([
          'View Logs',
          'View Resources',
          'Copy Task ID',
          'Connect via CLI',
          'Open Terminal',
          'Launch Again',
          'Manage Job',
          'Kill',
        ]),
      );
      // Neither the list nor the shell API, which returns the owner's key.
      expect(getShells).not.toHaveBeenCalled();
      expect(getShell).not.toHaveBeenCalled();
    });

    it('offers Sharing where the master lets the user manage it, as the Jobs page does', async () => {
      mocks.jobs = [
        {
          ...shellJob,
          capabilities: {
            manageSharing: true,
            viewConfig: true,
            viewLogs: true,
            viewTitle: true,
          },
        },
      ];
      setup();
      await waitForShells();
      await openRowMenu('Shell (lively-calm-fox) (shell)');
      await waitFor(() => expect(menuLabels()).toContain('Connect via CLI'));
      expect(menuLabels().slice(0, 4)).toEqual([
        'View Logs',
        'View Resources',
        'Copy Task ID',
        'Sharing',
      ]);
    });

    it('takes the task state from its record: no Connect via CLI once the shell has ended', async () => {
      vi.mocked(getTask).mockResolvedValue(taskRecord('shell-1', CommandState.Terminated));
      setup();
      await waitForShells();
      await openRowMenu('Shell (lively-calm-fox) (shell)');
      await screen.findByText('Copy Task ID');
      expect(menuLabels()).not.toContain('Connect via CLI');
      expect(menuLabels()).not.toContain('Open Terminal');
      expect(getTaskServices).not.toHaveBeenCalled();
    });

    it('offers Connect via CLI before the shell runs, which the CLI waits for', async () => {
      vi.mocked(getTask).mockResolvedValue(taskRecord('shell-1', CommandState.Pulling));
      setup();
      await waitForShells();
      await openRowMenu('Shell (lively-calm-fox) (shell)');
      await waitFor(() => expect(menuLabels()).toContain('Connect via CLI'));
    });

    it('shows the jobs while the lookup runs, with the job menu until it is done', async () => {
      const lookup = deferred<TaskItem>();
      vi.mocked(getTask).mockReturnValue(lookup.promise);
      setup();
      await openRowMenu('Shell (lively-calm-fox) (shell)');
      await screen.findByText('Manage Job');
      expect(menuLabels()).toEqual(['View Logs', 'View Resources', 'Manage Job', 'Kill']);
      await act(async () => {
        lookup.resolve(taskRecord('shell-1'));
        await lookup.promise;
      });
      await openRowMenu('Shell (lively-calm-fox) (shell)');
      expect(await screen.findByText('Copy Task ID')).toBeInTheDocument();
    });

    it('opens the logs from the job menu by the task ID, without the task name', async () => {
      vi.mocked(getTask).mockReturnValue(deferred<TaskItem>().promise);
      setup();
      await openRowMenu('Shell (lively-calm-fox) (shell)');
      await userEvent.click(await screen.findByText('View Logs'));
      expect(routeToReactUrl).toHaveBeenCalledWith('/shell/shell-1/logs');
    });

    it('keeps the task menu of a row when the lookup of another row fails', async () => {
      const failingJob: FullJob = {
        ...shellJob,
        entityId: 'shell-2',
        jobId: 'job-3',
        name: 'Shell (quiet-brave-owl)',
      };
      mocks.jobs = [shellJob, failingJob];
      vi.mocked(getTask).mockImplementation(({ taskId }) =>
        taskId === 'shell-2'
          ? Promise.reject(new Error('task lookup failed'))
          : Promise.resolve(taskRecord(taskId)),
      );
      setup();
      await waitForShells();
      expect(getTask).toHaveBeenCalledWith({ taskId: 'shell-2' });

      await openRowMenu('Shell (lively-calm-fox) (shell)');
      await waitFor(() => expect(menuLabels()).toContain('Connect via CLI'));

      // The failed row keeps the job menu, which opens as a second menu.
      await openRowMenu('Shell (quiet-brave-owl) (shell)');
      await waitFor(() => expect(screen.getAllByRole('menu')).toHaveLength(2));
      const jobMenu = screen.getAllByRole('menu')[1];
      expect(
        within(jobMenu)
          .getAllByRole('menuitem')
          .map((item) => item.textContent),
      ).toEqual(['View Logs', 'View Resources', 'Manage Job', 'Kill']);
    });
  });

  describe('the menus of experiments and generic tasks', () => {
    beforeEach(() => {
      mocks.jobs = [experimentJob, genericJob];
    });

    it('are the menus of their rows on the Jobs page, with Manage Job before the actions that end the run', async () => {
      setup();
      await waitForRuns();
      await openRowMenu('mnist');
      await waitFor(() => expect(menuLabels()).toEqual(withManageJob(EXPERIMENT_MENU)));
      expect(isDangerMenuItem('Kill')).toBe(true);
      expect(isDangerMenuItem('Manage Job')).toBe(false);
      await userEvent.keyboard('{Escape}');

      await openRowMenu(/^eval-sweep/);
      await waitFor(() =>
        expect(screen.getAllByRole('menu').at(-1)).toHaveTextContent('Copy Task ID'),
      );
      const menu = screen.getAllByRole('menu').at(-1) as HTMLElement;
      expect(
        within(menu)
          .getAllByRole('menuitem')
          .map((item) => item.textContent),
      ).toEqual(withManageJob(GENERIC_TASK_MENU));
    });

    it('open on a right click on the row, as on the Jobs page', async () => {
      setup();
      await waitForRuns();
      await openRowContextMenu('mnist');
      await waitFor(() => expect(menuLabels()).toEqual(withManageJob(EXPERIMENT_MENU)));
    });

    it.each([
      ['an experiment', 'mnist'],
      ['a generic task', /^eval-sweep/],
    ])('open Manage Job of %s', async (_, rowText) => {
      setup();
      await waitForRuns();
      await openRowMenu(rowText);
      await userEvent.click(await screen.findByText('Manage Job'));
      expect(await screen.findByText(/^Manage Job job-/)).toBeInTheDocument();
    });

    it('look up the experiments in one request and the generic tasks in another, by their IDs', async () => {
      const secondExperiment: FullJob = {
        ...experimentJob,
        entityId: '13',
        jobId: 'job-5',
        name: 'cifar',
      };
      const secondGenericTask: FullJob = {
        ...genericJob,
        entityId: 'generic-2',
        jobId: 'job-6',
        name: 'eval-other',
      };
      mocks.jobs = [experimentJob, genericJob, secondExperiment, secondGenericTask];
      setup();
      await waitForRuns();
      expect(getExperiments).toHaveBeenCalledTimes(1);
      expect(getExperiments).toHaveBeenCalledWith({
        experimentIdFilter: { incl: [12, 13] },
        limit: 2,
      });
      expect(getGenericTasks).toHaveBeenCalledTimes(1);
      expect(getGenericTasks).toHaveBeenCalledWith({
        limit: 2,
        taskIds: ['generic-1', 'generic-2'],
      });
      expect(getTask).not.toHaveBeenCalled();
    });

    it('look up no kind that is not on the page', async () => {
      mocks.jobs = [shellJob];
      setup();
      await waitForShells();
      expect(getExperiments).not.toHaveBeenCalled();
      expect(getGenericTasks).not.toHaveBeenCalled();
    });

    it('show the job menu, in the same order, until the lookup is done', async () => {
      const experimentLookup = deferred<ExperimentPagination>();
      const genericLookup = deferred<GenericTaskPagination>();
      vi.mocked(getExperiments).mockReturnValue(experimentLookup.promise);
      vi.mocked(getGenericTasks).mockReturnValue(genericLookup.promise);
      setup();
      await openRowMenu('mnist');
      await screen.findByText('Manage Job');
      expect(menuLabels()).toEqual(['View Resources', 'Manage Job', 'Cancel', 'Kill']);
      await userEvent.keyboard('{Escape}');
      await openRowMenu(/^eval-sweep/);
      await waitFor(() => expect(screen.getAllByRole('menu')).toHaveLength(2));
      expect(
        within(screen.getAllByRole('menu')[1])
          .getAllByRole('menuitem')
          .map((item) => item.textContent),
      ).toEqual(['View Logs', 'View Resources', 'Manage Job', 'Kill']);

      await act(async () => {
        experimentLookup.resolve(experimentsReply([12]));
        genericLookup.resolve(genericTasksReply(['generic-1']));
        await Promise.all([experimentLookup.promise, genericLookup.promise]);
      });
      await openRowMenu('mnist');
      await waitFor(() => expect(menuLabels()).toEqual(withManageJob(EXPERIMENT_MENU)));
      await userEvent.keyboard('{Escape}');
      await openRowMenu(/^eval-sweep/);
      await waitFor(() => expect(menuLabels()).toEqual(withManageJob(GENERIC_TASK_MENU)));
    });

    it('send no second lookup of a row while its first one runs', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const lookup = deferred<ExperimentPagination>();
        vi.mocked(getExperiments).mockReturnValue(lookup.promise);
        setup();
        await screen.findByText('mnist');
        await waitFor(() => expect(getExperiments).toHaveBeenCalledTimes(1));
        await act(() => vi.advanceTimersByTimeAsync(5000));
        await waitFor(() => expect(listings()).toHaveLength(2));
        await act(() => vi.advanceTimersByTimeAsync(100));
        expect(getExperiments).toHaveBeenCalledTimes(1);
        // The generic task, whose lookups are done, is looked up again.
        expect(getGenericTasks).toHaveBeenCalledTimes(2);
      } finally {
        vi.useRealTimers();
      }
    });

    it('keep the menu of the generic task when the lookup of the experiments fails', async () => {
      vi.mocked(getExperiments).mockRejectedValue(new Error('experiment lookup failed'));
      setup();
      await waitForRuns();

      await openRowMenu(/^eval-sweep/);
      await waitFor(() => expect(menuLabels()).toEqual(withManageJob(GENERIC_TASK_MENU)));
      await userEvent.keyboard('{Escape}');

      // The experiment keeps the job menu, which opens as a second menu.
      await openRowMenu('mnist');
      await waitFor(() => expect(screen.getAllByRole('menu')).toHaveLength(2));
      expect(
        within(screen.getAllByRole('menu')[1])
          .getAllByRole('menuitem')
          .map((item) => item.textContent),
      ).toEqual(['View Resources', 'Manage Job', 'Cancel', 'Kill']);
    });

    it('leave out Manage Job and the changes of the run where the user cannot control it', async () => {
      permissions.canModify = false;
      setup();
      await waitForRuns();
      await openRowMenu('mnist');
      await waitFor(() =>
        expect(menuLabels()).toEqual([
          'View Logs',
          'View Resources',
          'View in TensorBoard',
          'Copy Experiment ID',
          'Hyperparameter Search',
        ]),
      );
    });

    it('leave out Manage Job where the scheduler cannot manage the job', async () => {
      mocks.jobs = [genericJob];
      setup(Api.V1SchedulerType.KUBERNETES);
      await waitForRuns();
      await openRowMenu(/^eval-sweep/);
      await waitFor(() => expect(menuLabels()).toEqual(GENERIC_TASK_MENU));
    });
  });

  describe('the column sorts of the Active tab', () => {
    beforeEach(() => {
      mocks.jobs = activeJobs;
      storeSettings(JobState.SCHEDULED);
    });

    it('opens in queue order, a page at a time', async () => {
      setup();
      await waitFor(() => expect(rowOrder()).toEqual(QUEUE_ORDER));
      expect(header('#')).toHaveAttribute('aria-sort', 'ascending');
      expect(lastListing()).toMatchObject({ limit: 10, offset: 0, orderBy: 'ORDER_BY_ASC' });
    });

    it.each([
      {
        ascending: ['q1', 'q5', 'q3', 'q0', 'q4', 'q2'],
        descending: ['q0', 'q4', 'q3', 'q5', 'q1', 'q2'],
        firstClick: 'ascending',
        title: 'Job Name',
      },
      {
        ascending: ['q3', 'q5', 'q0', 'q4', 'q1', 'q2'],
        descending: ['q1', 'q0', 'q4', 'q5', 'q3', 'q2'],
        firstClick: 'ascending',
        title: 'User',
      },
      {
        ascending: ['q3', 'q5', 'q0', 'q4', 'q2', 'q1'],
        descending: ['q1', 'q2', 'q0', 'q4', 'q3', 'q5'],
        firstClick: 'descending',
        title: 'Slots',
      },
      {
        ascending: ['q1', 'q3', 'q0', 'q4', 'q5', 'q2'],
        descending: ['q5', 'q0', 'q4', 'q3', 'q1', 'q2'],
        firstClick: 'descending',
        title: 'Submitted',
      },
      {
        ascending: ['q1', 'q0', 'q4', 'q3', 'q2', 'q5'],
        descending: ['q3', 'q0', 'q4', 'q1', 'q2', 'q5'],
        firstClick: 'descending',
        title: 'Started',
      },
    ])(
      'sorts by $title both ways, with missing values last and ties in queue order, then goes back to the queue order',
      async ({ ascending, descending, firstClick, title }) => {
        const [first, second] =
          firstClick === 'ascending' ? [ascending, descending] : [descending, ascending];
        const secondClick = firstClick === 'ascending' ? 'descending' : 'ascending';
        setup();
        await waitFor(() => expect(rowOrder()).toEqual(QUEUE_ORDER));

        await clickHeader(title);
        await waitFor(() => expect(rowOrder()).toEqual(first));
        expect(header(title)).toHaveAttribute('aria-sort', firstClick);
        expect(header('#')).not.toHaveAttribute('aria-sort');
        // All jobs of the tab, in queue order, for the browser to sort.
        await waitFor(() =>
          expect(lastListing()).toMatchObject({
            limit: ALL_JOBS,
            offset: 0,
            orderBy: 'ORDER_BY_ASC',
          }),
        );

        await clickHeader(title);
        await waitFor(() => expect(rowOrder()).toEqual(second));
        expect(header(title)).toHaveAttribute('aria-sort', secondClick);

        await clickHeader(title);
        await waitFor(() => expect(rowOrder()).toEqual(QUEUE_ORDER));
        expect(header(title)).not.toHaveAttribute('aria-sort');
        expect(header('#')).toHaveAttribute('aria-sort', 'ascending');
        await waitFor(() =>
          expect(lastListing()).toMatchObject({ limit: 10, offset: 0, orderBy: 'ORDER_BY_ASC' }),
        );
      },
    );

    it('sorts users by the name their avatar shows', async () => {
      vi.mocked(getUsers).mockResolvedValue({
        pagination: {},
        users: [
          {
            displayName: 'Aaron',
            id: OWNER_ID + 1,
            isActive: true,
            isAdmin: false,
            username: 'carol',
          },
        ],
      });
      userStore.fetchUsers();
      mocks.jobs = activeJobs.map((job) =>
        job.jobId === 'q1' ? { ...job, userId: OWNER_ID + 1 } : job,
      );
      setup();
      await waitFor(() => expect(rowOrder()).toEqual(QUEUE_ORDER));
      // carol, shown as Aaron, comes first.
      await clickHeader('User');
      await waitFor(() => expect(rowOrder()).toEqual(['q1', 'q3', 'q5', 'q0', 'q4', 'q2']));
      await clickHeader('User');
      await waitFor(() => expect(rowOrder()).toEqual(['q0', 'q4', 'q5', 'q3', 'q1', 'q2']));
    });

    it('shows the names it sorts users by once the users load', async () => {
      const usersReply = deferred<Awaited<ReturnType<typeof getUsers>>>();
      vi.mocked(getUsers).mockReturnValue(usersReply.promise);
      userStore.fetchUsers();
      storeSettings(JobState.SCHEDULED, { sortDesc: false, sortKey: 'user' });
      mocks.jobs = activeJobs.map((job) =>
        job.jobId === 'q1' ? { ...job, userId: OWNER_ID + 1 } : job,
      );
      setup();
      // By username until the users load: carol after bob.
      await waitFor(() =>
        expect(rowAvatars()).toEqual([
          ['q3', 'A'],
          ['q5', 'A'],
          ['q0', 'B'],
          ['q4', 'B'],
          ['q1', 'C'],
          ['q2', null],
        ]),
      );

      await act(async () => {
        usersReply.resolve({
          pagination: {},
          users: [
            {
              displayName: 'Aaron Zed',
              id: OWNER_ID + 1,
              isActive: true,
              isAdmin: false,
              username: 'carol',
            },
          ],
        });
        await usersReply.promise;
      });
      // carol, shown as Aaron Zed, comes first.
      await waitFor(() =>
        expect(rowAvatars()).toEqual([
          ['q1', 'AZ'],
          ['q3', 'A'],
          ['q5', 'A'],
          ['q0', 'B'],
          ['q4', 'B'],
          ['q2', null],
        ]),
      );
    });

    it('goes back to the queue order without a queue position column', async () => {
      setup(Api.V1SchedulerType.FAIRSHARE);
      await waitFor(() => expect(rowOrder()).toEqual(QUEUE_ORDER));
      expect(header('Preemptible')).not.toHaveAttribute('aria-sort');
      for (let click = 0; click < 3; click++) await clickHeader('Job Name');
      await waitFor(() => expect(saved(JobState.SCHEDULED, 'sortKey')).toBe('jobsAhead'));
      await waitFor(() => expect(rowOrder()).toEqual(QUEUE_ORDER));
      expect(header('Job Name')).not.toHaveAttribute('aria-sort');
    });

    it('sorts all jobs of the tab, not the page, and starts a new sort on the first page', async () => {
      mocks.jobs = TWELVE_JOBS;
      storeSettings(JobState.SCHEDULED, { tableOffset: 10 });
      setup();
      await waitFor(() => expect(rowOrder()).toEqual(['q10', 'q11']));

      await clickHeader('Job Name');
      await waitFor(() => expect(rowOrder()).toEqual(BY_NAME.slice(0, 10)));
      await waitFor(() => expect(saved(JobState.SCHEDULED, 'tableOffset')).toBe(0));

      // The jobs are all here: a page click fetches none.
      const fetched = listings().length;
      await userEvent.click(screen.getByTitle('2'));
      await waitFor(() => expect(rowOrder()).toEqual(['q1', 'q0']));
      expect(saved(JobState.SCHEDULED, 'sortKey')).toBe('name');
      await waitFor(() => expect(saved(JobState.SCHEDULED, 'tableOffset')).toBe(10));
      expect(listings()).toHaveLength(fetched);
    });

    it('drops the reply of a fetch that a newer one replaced', async () => {
      mocks.jobs = TWELVE_JOBS;
      setup();
      await waitFor(() => expect(rowOrder()).toEqual(QUEUE_ORDER_12.slice(0, 10)));

      // The second page of the queue order arrives after the list of the sort that replaced it.
      const secondPage = deferred<void>();
      mocks.hold = ({ offset, resourcePool }) =>
        resourcePool === testPool && offset === 10 ? secondPage.promise : undefined;
      await userEvent.click(screen.getByTitle('2'));
      await waitFor(() => expect(lastListing()).toMatchObject({ limit: 10, offset: 10 }));
      await clickHeader('Job Name');
      await waitFor(() => expect(rowOrder()).toEqual(BY_NAME.slice(0, 10)));

      await act(async () => {
        secondPage.resolve();
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      expect(rowOrder()).toEqual(BY_NAME.slice(0, 10));
      expect(screen.getByTitle('2')).toBeInTheDocument();
    });

    it('keeps the sort for the next visit', async () => {
      const { unmount } = setup();
      await waitFor(() => expect(rowOrder()).toEqual(QUEUE_ORDER));
      await clickHeader('Slots');
      await waitFor(() => expect(rowOrder()).toEqual(['q1', 'q2', 'q0', 'q4', 'q3', 'q5']));
      await waitFor(() => expect(saved(JobState.SCHEDULED, 'sortKey')).toBe('slots'));
      expect(saved(JobState.SCHEDULED, 'sortDesc')).toBe(true);
      unmount();

      // Not from the URL: from the stored settings.
      window.history.replaceState(null, '', '/');
      setup();
      await waitFor(() => expect(rowOrder()).toEqual(['q1', 'q2', 'q0', 'q4', 'q3', 'q5']));
      expect(header('Slots')).toHaveAttribute('aria-sort', 'descending');
    });
  });

  describe('the Queued tab', () => {
    const queuedJobs = activeJobs.map((job) => ({
      ...job,
      summary: { ...job.summary, state: JobState.QUEUED },
    }));

    beforeEach(() => {
      mocks.jobs = queuedJobs;
    });

    it('has no column sorts', async () => {
      storeSettings(JobState.QUEUED);
      setup(Api.V1SchedulerType.PRIORITY, JobState.QUEUED);
      await waitFor(() => expect(rowOrder()).toEqual(QUEUE_ORDER));
      for (const title of ['Job Name', 'User', 'Slots', 'Submitted', 'State', 'Type', 'Priority']) {
        await clickHeader(title);
        expect(header(title)).not.toHaveAttribute('aria-sort');
      }
      expect(rowOrder()).toEqual(QUEUE_ORDER);
      expect(saved(JobState.QUEUED, 'sortKey')).toBeUndefined();
      expect(listings().every((params) => params.limit !== ALL_JOBS)).toBe(true);
    });

    it('shows the queue order for a sort key of the Active tab', async () => {
      storeSettings(JobState.QUEUED, { sortDesc: true, sortKey: 'name' });
      setup(Api.V1SchedulerType.PRIORITY, JobState.QUEUED);
      await waitFor(() => expect(rowOrder()).toEqual(QUEUE_ORDER));
      expect(lastListing()).toMatchObject({ limit: 10, offset: 0, orderBy: 'ORDER_BY_ASC' });
      expect(header('#')).toHaveAttribute('aria-sort', 'ascending');
    });

    it('still reverses the queue from the queue position column', async () => {
      storeSettings(JobState.QUEUED);
      setup(Api.V1SchedulerType.PRIORITY, JobState.QUEUED);
      await waitFor(() => expect(rowOrder()).toEqual(QUEUE_ORDER));
      await clickHeader('#');
      await waitFor(() =>
        expect(lastListing()).toMatchObject({ limit: 10, offset: 0, orderBy: 'ORDER_BY_DESC' }),
      );
      await waitFor(() => expect(rowOrder()).toEqual([...QUEUE_ORDER].reverse()));
      expect(header('#')).toHaveAttribute('aria-sort', 'descending');
    });
  });
});
