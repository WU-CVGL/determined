import {
  FilterValue,
  SorterResult,
  TableCurrentDataSource,
  TablePaginationConfig,
} from 'antd/es/table/interface';
import Icon from 'hew/Icon';
import { useModal } from 'hew/Modal';
import { DetError } from 'hew/utils/error';
import { Loadable } from 'hew/utils/loadable';
import _ from 'lodash';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import ActionDropdown, { Triggers } from 'components/ActionDropdown';
import ExperimentActionDropdown from 'components/ExperimentActionDropdown';
import GenericTaskActionDropdown from 'components/GenericTaskActionDropdown';
import Section from 'components/Section';
import InteractiveTable, { ColumnDef, ContextMenuProps } from 'components/Table/InteractiveTable';
import SkeletonTable from 'components/Table/SkeletonTable';
import {
  checkmarkRenderer,
  createOmitableRenderer,
  defaultRowClassName,
  getFullPaginationConfig,
  userRenderer,
} from 'components/Table/Table';
import TaskActionDropdown from 'components/TaskActionDropdown';
import { menuExperiment } from 'components/TaskDashboard/runRows';
import { V1SchedulerTypeToLabel } from 'constants/states';
import useFeature from 'hooks/useFeature';
import {
  GenericTaskActionStateContext,
  useGenericTaskActionState,
} from 'hooks/useGenericTaskActions';
import { useLaunchAgain } from 'hooks/useLaunchAgain';
import usePermissions from 'hooks/usePermissions';
import usePolling from 'hooks/usePolling';
import { useSettings } from 'hooks/useSettings';
import useTaskResourcesEnabled from 'hooks/useTaskResourcesEnabled';
import {
  columns as columnsFunc,
  JobGpus,
  SCHEDULING_VAL_KEY,
  withGpusColumn,
  withStartedColumn,
} from 'pages/JobQueue/JobQueue.table';
import { paths } from 'routes/utils';
import {
  cancelExperiment,
  getExperiments,
  getGenericTasks,
  getJobQ,
  getTask,
  killExperiment,
  killGenericTask,
  killTask,
} from 'services/api';
import * as Api from 'services/api-ts-sdk';
import userStore from 'stores/users';
import {
  CommandState,
  CommandTask,
  CommandType,
  DetailedUser,
  FullJob,
  GenericTask,
  Job,
  JobAction,
  JobState,
  JobType,
  ProjectExperiment,
  ResourcePool,
  TaskItem,
} from 'types';
import handleError, { ErrorLevel, ErrorType } from 'utils/error';
import {
  canManageJob,
  jobTypeToCommandType,
  orderedSchedulers,
  placementLines,
  poolListsJobGpus,
} from 'utils/job';
import { titleHidden } from 'utils/jobPrivacy';
import { useObservable } from 'utils/observable';
import { routeToReactUrl } from 'utils/routes';
import { numericSorter } from 'utils/sort';
import { capitalize } from 'utils/string';
import { getDisplayName } from 'utils/user';

import css from './JobQueue.module.scss';
import settingsConfig, { Settings } from './JobQueue.settings';
import { ACTIVE_SORTS, isActiveSortKey, QUEUE_ORDER, sortJobs } from './JobQueue.sort';
import ManageJobModalComponent from './ManageJob';

interface Props {
  jobState: JobState;
  /**
   * Takes the GPUs of the job whose tiles to highlight, or undefined for none. Given while the
   * topology panel shows GPU tiles; without it, the GPUs are text.
   */
  onHighlight?: (placement?: Api.V1JobPlacement[]) => void;
  rpStats: Api.V1RPQueueStat[];
  selectedRp: ResourcePool;
}

/** The largest limit the API takes, to list all jobs: the master lists 100 for a limit of 0. */
const ALL_JOBS = 2 ** 31 - 1;

/**
 * The task of a shell or command job, as the task action menu takes it:
 * the job has the task's ID, job ID, name, owner, workspace and pool, and the task's record has
 * its state, the state of its latest allocation (the master lists the open allocation first).
 */
const commandTaskFromJob = (job: FullJob, type: CommandType, task: TaskItem): CommandTask => ({
  capabilities: job.capabilities,
  id: job.entityId,
  jobId: job.jobId,
  name: titleHidden(job.capabilities) ? undefined : job.name,
  resourcePool: job.resourcePool,
  startTime: task.startTime,
  state: task.allocations[0]?.state ?? CommandState.Queued,
  type,
  userId: job.userId ?? 0,
  workspaceId: job.workspaceId,
});

/** The kinds of jobs whose rows have the menu of their row on the Jobs page. */
type MenuKind = 'command' | 'experiment' | 'generic';

const menuKind = (job: FullJob): MenuKind | undefined => {
  if (jobTypeToCommandType(job.type)) return 'command';
  if (job.type === JobType.EXPERIMENT) return 'experiment';
  if (job.type === JobType.GENERIC) return 'generic';
  return undefined;
};

const noIds = (): Record<MenuKind, Set<string>> => ({
  command: new Set(),
  experiment: new Set(),
  generic: new Set(),
});

/** The entries of `prev` whose IDs are in `ids`: `prev` itself if they all are. */
function keepIds<T>(prev: Record<string, T>, ids: Set<string>): Record<string, T> {
  const kept = _.pickBy(prev, (_value, id) => ids.has(id));
  return _.size(kept) === _.size(prev) ? prev : kept;
}

/** The entries whose IDs are in `ids`: those of the jobs still on the page. */
function onlyIds<T>(ids: Set<string>, entries: [string, T][]): Record<string, T> {
  return Object.fromEntries(entries.filter(([id]) => ids.has(id)));
}

/** `prev` with the loaded entries: `prev` itself if nothing changed. */
function withLoaded<T>(prev: Record<string, T>, loaded: Record<string, T>): Record<string, T> {
  const next = { ...prev, ...loaded };
  return _.isEqual(next, prev) ? prev : next;
}

type RenderMenu = (
  job: Job,
  contextMenu?: Omit<ContextMenuProps<Job>, 'record'>,
) => React.ReactNode;

/**
 * The menu of a row on a right click. The page's menus come from a context, so that the component
 * stays the same and the rows are not mounted again when the menus change.
 */
const RowMenuContext = createContext<RenderMenu | undefined>(undefined);
const RowContextMenu: React.FC<ContextMenuProps<Job>> = ({ record, ...contextMenu }) => {
  const renderMenu = useContext(RowMenuContext);
  return <>{renderMenu ? renderMenu(record, contextMenu) : contextMenu.children}</>;
};

const JobQueue: React.FC<Props> = ({ rpStats, selectedRp, jobState, onHighlight }) => {
  const resourcesEnabled = useTaskResourcesEnabled();
  const { canModifyExperiment, canModifyWorkspaceNSC } = usePermissions();
  const loadableUsers = useObservable(useMemo(() => userStore.getUsers(), []));
  const users = useMemo(() => Loadable.getOrElse([], loadableUsers), [loadableUsers]);
  const [managingJob, setManagingJob] = useState<Job>();
  const [jobs, setJobs] = useState<Job[]>([]);
  // What the menus of the jobs on the page take, by the job's task or experiment ID: the task of
  // a shell or command, the experiment, and the generic task.
  const [commandTasks, setCommandTasks] = useState<Record<string, CommandTask>>({});
  const [experiments, setExperiments] = useState<Record<string, ProjectExperiment>>({});
  const [genericTasks, setGenericTasks] = useState<Record<string, GenericTask>>({});
  // The IDs on the page, and those being looked up: one lookup per row at a time.
  const pageIds = useRef(noIds());
  const lookups = useRef(noIds());
  const genericTaskActionState = useGenericTaskActionState();
  const isMounted = useRef(true);
  const [total, setTotal] = useState(0);
  const [canceler] = useState(new AbortController());
  const [pageState, setPageState] = useState<{ isLoading: boolean }>({ isLoading: true });
  const manageJobModal = useModal(ManageJobModalComponent);
  const pageRef = useRef<HTMLElement>(null);
  const f_flat_runs = useFeature().isOn('flat_runs');

  const defaultColumns = useMemo(() => columnsFunc(f_flat_runs), [f_flat_runs]);

  useEffect(() => {
    if (managingJob) {
      manageJobModal.open();
    }
  }, [managingJob, manageJobModal]);
  const { isLoading, settings, updateSettings } = useSettings<Settings>(
    useMemo(() => settingsConfig(jobState), [jobState]),
  );
  const settingsColumns = useMemo(() => [...settings.columns], [settings.columns]);

  const isJobOrderAvailable = orderedSchedulers.has(selectedRp.schedulerType);

  // The Active tab sorts all its jobs in the browser by a column. Without a column sort both tabs
  // show the queue order, also for a sort key the tab has no column for, such as from a link.
  const hasColumnSorts = jobState === JobState.SCHEDULED;
  const sortedInBrowser = hasColumnSorts && isActiveSortKey(settings.sortKey);
  const knownSortKey = sortedInBrowser || settings.sortKey === QUEUE_ORDER.sortKey;
  const sortKey = knownSortKey ? settings.sortKey : QUEUE_ORDER.sortKey;
  const sortDesc = knownSortKey ? settings.sortDesc : QUEUE_ORDER.sortDesc;
  // A sort in the browser fetches all jobs and pages them here, so a page click fetches nothing.
  const fetchLimit = sortedInBrowser ? ALL_JOBS : settings.tableLimit;
  const fetchOffset = sortedInBrowser ? 0 : settings.tableOffset;
  // The page the table shows, for the check that a sorted list still reaches it.
  const tableOffset = useRef(settings.tableOffset);
  useEffect(() => {
    tableOffset.current = settings.tableOffset;
  }, [settings.tableOffset]);
  // The latest fetch of the jobs: a reply to an earlier one, for another sort or page, is stale.
  const latestFetch = useRef(0);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  /**
   * Each job on the page gets the menu of its row on the Jobs page, which needs more than the job
   * has. On every poll the jobs on the page are looked up, but those whose last lookup is still
   * running, and the jobs table does not wait for the lookups:
   * - A shell or command by its task's record (GET /api/v1/tasks/{id}), for the task's state, one
   *   request per job. The record has no credentials. The shell API returns the shell's private
   *   key to its owner or an admin, and logs an admin's read, so it is not polled for a menu.
   * - The experiments in one request, and the generic tasks in another, by their IDs, from the
   *   list APIs the Jobs page lists them with.
   * A failed lookup leaves the other rows alone; a failed list request leaves the rows of its kind
   * alone. A job not loaded yet, or whose lookup failed, keeps the job menu; a failed refresh keeps
   * the copy loaded before. Jobs that left the page are forgotten.
   */
  const refreshRowMenus = useCallback((jobs: Job[]) => {
    const onPage = noIds();
    const commandJobs: { job: FullJob; type: CommandType }[] = [];
    jobs.forEach((job) => {
      if (!('entityId' in job) || !job.entityId) return;
      const kind = menuKind(job);
      if (!kind) return;
      onPage[kind].add(job.entityId);
      const type = jobTypeToCommandType(job.type);
      if (type) commandJobs.push({ job, type });
    });
    pageIds.current = onPage;
    // Forget the jobs that left the page.
    setCommandTasks((prev) => keepIds(prev, onPage.command));
    setExperiments((prev) => keepIds(prev, onPage.experiment));
    setGenericTasks((prev) => keepIds(prev, onPage.generic));

    /** The IDs of this kind to look up now, marked as being looked up until `done`. */
    const startLookups = (kind: MenuKind, ids: Iterable<string>) => {
      const started = [...ids].filter((id) => !lookups.current[kind].has(id));
      started.forEach((id) => lookups.current[kind].add(id));
      return {
        done: () => started.forEach((id) => lookups.current[kind].delete(id)),
        ids: started,
      };
    };
    const onLookupError = (publicSubject: string) => (e: unknown) =>
      handleError(e, { publicSubject, silent: true, type: ErrorType.Api });

    commandJobs.forEach(({ job, type }) => {
      const lookup = startLookups('command', [job.entityId]);
      if (lookup.ids.length === 0) return;
      const id = job.entityId;
      getTask({ taskId: id })
        .then((item) => {
          if (!item || !isMounted.current) return;
          const loaded = onlyIds(pageIds.current.command, [
            [id, commandTaskFromJob(job, type, item)],
          ]);
          setCommandTasks((prev) => withLoaded(prev, loaded));
        })
        .catch(onLookupError('Unable to fetch task.'))
        .finally(lookup.done);
    });

    const experimentLookup = startLookups('experiment', onPage.experiment);
    if (experimentLookup.ids.length > 0) {
      const ids = experimentLookup.ids;
      getExperiments({ experimentIdFilter: { incl: ids.map(Number) }, limit: ids.length })
        .then(({ experiments }) => {
          if (!isMounted.current) return;
          const loaded = onlyIds(
            pageIds.current.experiment,
            experiments.map((item) => [String(item.id), menuExperiment(item)]),
          );
          setExperiments((prev) => withLoaded(prev, loaded));
        })
        .catch(onLookupError('Unable to fetch experiments.'))
        .finally(experimentLookup.done);
    }

    const genericLookup = startLookups('generic', onPage.generic);
    if (genericLookup.ids.length > 0) {
      const ids = genericLookup.ids;
      getGenericTasks({ limit: ids.length, taskIds: ids })
        .then(({ tasks }) => {
          if (!isMounted.current) return;
          const loaded = onlyIds(
            pageIds.current.generic,
            tasks.map((task) => [task.taskId, task]),
          );
          setGenericTasks((prev) => withLoaded(prev, loaded));
        })
        .catch(onLookupError('Unable to fetch generic tasks.'))
        .finally(genericLookup.done);
    }
  }, []);

  const fetchJobsTable = useCallback(async () => {
    const fetchId = ++latestFetch.current;
    try {
      const orderBy = !sortedInBrowser && sortDesc ? 'ORDER_BY_DESC' : 'ORDER_BY_ASC';
      const jobs = await getJobQ(
        {
          limit: fetchLimit,
          offset: fetchOffset,
          orderBy,
          resourcePool: selectedRp.name,
          states: jobState ? [jobState] : undefined,
        },
        { signal: canceler.signal },
      );
      if (fetchId !== latestFetch.current) return;

      const newJobs = jobState ? jobs.jobs.filter((j) => j.summary.state === jobState) : jobs.jobs;
      setJobs(newJobs);
      if (sortedInBrowser) {
        setTotal(newJobs.length);
        if (tableOffset.current > 0 && tableOffset.current >= newJobs.length) {
          updateSettings({ tableOffset: 0 });
        }
      } else if (jobs.pagination.total !== undefined) {
        setTotal(jobs.pagination.total);
      }
    } catch (e) {
      if (fetchId !== latestFetch.current) return;
      if ((e as DetError)?.publicMessage === 'offset out of bounds' && fetchOffset !== 0) {
        updateSettings({ tableOffset: 0 });
        return;
      }
      handleError(e, {
        level: ErrorLevel.Error,
        publicSubject: 'Unable to fetch job queue and stats.',
        silent: false,
        type: ErrorType.Server,
      });
    } finally {
      if (fetchId === latestFetch.current) setPageState((cur) => ({ ...cur, isLoading: false }));
    }
  }, [
    canceler.signal,
    fetchLimit,
    fetchOffset,
    selectedRp.name,
    jobState,
    updateSettings,
    sortedInBrowser,
    sortDesc,
  ]);

  usePolling(fetchJobsTable, { rerunOnNewFn: true });

  // The jobs on the page. A column sort orders all jobs of the tab; jobs with equal values keep
  // their queue order. Users sort by the name their avatar shows.
  const pageJobs = useMemo(() => {
    if (!sortedInBrowser) return jobs;
    const ownerName = (job: Job) => {
      if (!('username' in job)) return undefined;
      const user = users.find((u) => u.id === job.userId);
      return user ? getDisplayName(user) : job.username;
    };
    const { tableLimit, tableOffset } = settings;
    return sortJobs(jobs, sortKey, sortDesc, ownerName).slice(
      tableOffset,
      tableOffset + tableLimit,
    );
  }, [jobs, settings, sortDesc, sortKey, sortedInBrowser, users]);

  useEffect(() => refreshRowMenus(pageJobs), [pageJobs, refreshRowMenus]);

  /**
   * In place of InteractiveTable's own change handler, which the props it passes on to the table
   * override: a third click on a sorted column goes back to the queue order, and a new sort starts
   * on the first page.
   */
  const handleTableChange = useCallback(
    (
      pagination: TablePaginationConfig,
      _filters: Record<string, FilterValue | null>,
      sorter: SorterResult<Job> | SorterResult<Job>[],
      { action }: TableCurrentDataSource<Job>,
    ) => {
      const tableLimit = pagination.pageSize ?? settings.tableLimit;
      const updates: Partial<Settings> = {
        tableLimit,
        tableOffset: ((pagination.current ?? 1) - 1) * tableLimit,
      };
      if (action === 'sort' && !Array.isArray(sorter)) {
        const key = String(sorter.columnKey);
        const sortable = key === QUEUE_ORDER.sortKey || (hasColumnSorts && isActiveSortKey(key));
        const sort =
          sorter.order && sortable
            ? { sortDesc: sorter.order === 'descend', sortKey: key }
            : QUEUE_ORDER;
        if (sort.sortKey !== settings.sortKey || sort.sortDesc !== settings.sortDesc) {
          Object.assign(updates, sort, { tableOffset: 0 });
        }
      }
      updateSettings(updates);
    },
    [hasColumnSorts, settings, updateSettings],
  );

  const { launchAgain, launchAgainModals } = useLaunchAgain({ onLaunched: fetchJobsTable });

  const canControlJob = useCallback(
    (job: FullJob) =>
      job.type === JobType.EXPERIMENT
        ? canModifyExperiment({ userId: job.userId, workspace: { id: job.workspaceId } })
        : canModifyWorkspaceNSC({ userId: job.userId, workspace: { id: job.workspaceId } }),
    [canModifyExperiment, canModifyWorkspaceNSC],
  );

  // Whether to offer Manage Job, in the job menu and the task menu alike.
  const canManage = useCallback(
    (job: FullJob) => canControlJob(job) && canManageJob(job, selectedRp),
    [canControlJob, selectedRp],
  );

  const dropDownOnTrigger = useCallback(
    (job: Job) => {
      if (!('entityId' in job) || !job.entityId) return {};
      const triggers: Triggers<JobAction> = {};
      const commandType = jobTypeToCommandType(job.type);
      const canControl = canControlJob(job);

      if (commandType) {
        if (canControl) {
          triggers[JobAction.Kill] = () => killTask({ id: job.entityId, type: commandType });
        }
        triggers[JobAction.ViewLog] = () => {
          routeToReactUrl(paths.taskLogs({ id: job.entityId, type: commandType }));
        };
      }

      if (job.type === JobType.GENERIC) {
        if (canControl) {
          triggers[JobAction.Kill] = () => killGenericTask({ taskId: job.entityId });
        }
        triggers[JobAction.ViewLog] = () => {
          routeToReactUrl(paths.genericTaskDetails(job.entityId, 'logs'));
        };
      }

      // if job is an experiment type add action to kill it
      if (job.type === JobType.EXPERIMENT && canControl) {
        triggers[JobAction.Cancel] = async () => {
          await cancelExperiment({ experimentId: parseInt(job.entityId, 10) });
        };
        triggers[JobAction.Kill] = async () => {
          await killExperiment({ experimentId: parseInt(job.entityId, 10) });
        };
      }

      if (resourcesEnabled) {
        if (job.type === JobType.EXPERIMENT) {
          triggers[JobAction.ViewResources] = () =>
            routeToReactUrl(paths.experimentResources(job.entityId));
        } else if (commandType || job.type === JobType.GENERIC) {
          triggers[JobAction.ViewResources] = () =>
            routeToReactUrl(paths.taskResources(job.entityId));
        }
      }

      if (canManage(job)) {
        triggers[JobAction.ManageJob] = () => setManagingJob(job);
      }

      Object.keys(triggers).forEach((key) => {
        const action = key as JobAction;
        const fn = triggers[action];
        if (!fn) return;
        triggers[action] = async () => {
          await fn();
          await fetchJobsTable();
        };
      });
      return triggers;
    },
    [fetchJobsTable, resourcesEnabled, canControlJob, canManage],
  );

  /**
   * The menu of a row, as its row on the Jobs page has it, with Manage Job where the user may
   * manage the job. Until the job is looked up, or if its lookup failed, the job menu, in the same
   * order. With `contextMenu`, the menu of a right click on the row.
   */
  const renderMenu: RenderMenu = useCallback(
    (job, contextMenu) => {
      const children = contextMenu?.children;
      if (!('entityId' in job) || !job.entityId) return children;
      const onManageJob = canManage(job) ? () => setManagingJob(job) : undefined;
      const kind = menuKind(job);
      const task = kind === 'command' ? commandTasks[job.entityId] : undefined;
      if (task) {
        return (
          <TaskActionDropdown
            task={task}
            onComplete={fetchJobsTable}
            onLaunchAgain={launchAgain}
            onManageJob={onManageJob}>
            {children}
          </TaskActionDropdown>
        );
      }
      const experiment = kind === 'experiment' ? experiments[job.entityId] : undefined;
      if (experiment) {
        return (
          <ExperimentActionDropdown
            experiment={experiment}
            isContextMenu={!!contextMenu}
            onComplete={fetchJobsTable}
            onManageJob={onManageJob}
            onVisibleChange={contextMenu?.onVisibleChange}>
            {children}
          </ExperimentActionDropdown>
        );
      }
      const genericTask = kind === 'generic' ? genericTasks[job.entityId] : undefined;
      if (genericTask) {
        return (
          <GenericTaskActionDropdown
            task={genericTask}
            onComplete={fetchJobsTable}
            onManageJob={onManageJob}>
            {children}
          </GenericTaskActionDropdown>
        );
      }
      const triggers = dropDownOnTrigger(job);
      // Without actions, the job menu is a disabled button, which a right click does not open.
      if (contextMenu && _.isEmpty(triggers)) return children;
      return (
        <ActionDropdown<JobAction>
          actionOrder={[
            JobAction.ViewLog,
            JobAction.ViewResources,
            JobAction.ManageJob,
            JobAction.Cancel,
            JobAction.Kill,
          ]}
          confirmations={{
            [JobAction.Cancel]: { cancelText: 'Abort', onError: handleError },
            [JobAction.Kill]: { danger: true, onError: handleError },
          }}
          danger={{ [JobAction.Kill]: true }}
          id={job.name}
          isContextMenu={!!contextMenu}
          kind="job"
          onError={handleError}
          onTrigger={triggers}>
          {children}
        </ActionDropdown>
      );
    },
    [
      canManage,
      commandTasks,
      dropDownOnTrigger,
      experiments,
      fetchJobsTable,
      genericTasks,
      launchAgain,
    ],
  );

  const onModalClose = useCallback(() => {
    setManagingJob(undefined);
    fetchJobsTable();
  }, [fetchJobsTable]);

  useEffect(() => {
    if (!managingJob) return;
    const job = jobs.find((j) => j.jobId === managingJob.jobId);
    if (!job) {
      setManagingJob(undefined);
    } else if (!_.isEqual(job, managingJob)) {
      setManagingJob(job);
    }
  }, [jobs, managingJob]);

  useEffect(() => {
    const col = defaultColumns.find(({ key }) => key === SCHEDULING_VAL_KEY);
    if (col) {
      const replaceIndex = settingsColumns.findIndex((column) =>
        ['priority', 'weight', 'resourcePool'].includes(column),
      );
      const newColumns = [...settingsColumns];
      if (replaceIndex !== -1) newColumns[replaceIndex] = col.dataIndex;
      if (!_.isEqual(newColumns, settings.columns)) updateSettings({ columns: newColumns });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.columns, settingsColumns]);

  /*
   * Both tabs list Started after Submitted. The Active tab of an agent pool with GPU slots also
   * lists the GPUs each job holds, after Slots. Once stored settings load, insert these columns
   * with their widths; a pool without GPU placement skips that stored column.
   */
  const showGpus = jobState === JobState.SCHEDULED && poolListsJobGpus(selectedRp);
  const layoutUpdate = useMemo(() => {
    if (isLoading) return undefined;
    const layout = { columns: settings.columns, columnWidths: settings.columnWidths };
    const withStarted = withStartedColumn(layout);
    const update = showGpus ? withGpusColumn(withStarted) : withStarted;
    return _.isEqual(update, layout) ? undefined : update;
  }, [isLoading, settings.columnWidths, settings.columns, showGpus]);
  useEffect(() => {
    if (layoutUpdate) updateSettings(layoutUpdate);
  }, [layoutUpdate, updateSettings]);

  /*
   * The job whose tiles the topology panel highlights. The highlight follows the job across polls
   * and clears once the job leaves the list or holds no GPU, the panel shows no GPU tiles, or the
   * tab closes.
   */
  const [highlightedJobId, setHighlightedJobId] = useState<string>();
  const toggleHighlight = useCallback(
    (jobId: string) => setHighlightedJobId((cur) => (cur === jobId ? undefined : jobId)),
    [],
  );
  const highlightedPlacement = useMemo(() => {
    if (!showGpus || !onHighlight || !highlightedJobId) return undefined;
    const job = jobs.find((j) => j.jobId === highlightedJobId);
    const placement = job && 'entityId' in job ? job.placement : undefined;
    return placementLines(placement).length > 0 ? placement : undefined;
  }, [highlightedJobId, jobs, onHighlight, showGpus]);
  useEffect(() => {
    if (highlightedJobId && !highlightedPlacement) setHighlightedJobId(undefined);
  }, [highlightedJobId, highlightedPlacement]);
  useEffect(() => {
    onHighlight?.(highlightedPlacement);
  }, [highlightedPlacement, onHighlight]);
  useEffect(() => () => onHighlight?.(undefined), [onHighlight]);

  const columns = useMemo(() => {
    return defaultColumns
      .filter((col) => col.key !== 'gpus' || showGpus)
      .map<ColumnDef<Job>>((col) => {
        switch (col.key) {
          case 'actions':
            return {
              ...col,
              render: createOmitableRenderer<Job, FullJob>(
                'entityId',
                (_, record) => <div>{renderMenu(record)}</div>,
                null,
              ),
            };
          case SCHEDULING_VAL_KEY: {
            if (!settingsColumns) return col;

            switch (selectedRp.schedulerType) {
              case Api.V1SchedulerType.SLURM:
                return {
                  ...col,
                  dataIndex: 'resourcePool',
                  title: 'Partition',
                };
              case Api.V1SchedulerType.PBS:
                return {
                  ...col,
                  dataIndex: 'resourcePool',
                  title: 'Queue',
                };
              case Api.V1SchedulerType.PRIORITY:
              case Api.V1SchedulerType.KUBERNETES:
                return {
                  ...col,
                  dataIndex: 'priority',
                  title: 'Priority',
                };
              case Api.V1SchedulerType.FAIRSHARE:
                return {
                  ...col,
                  align: 'right',
                  dataIndex: 'weight',
                  title: 'Weight',
                };
              case Api.V1SchedulerType.UNSPECIFIED:
              case Api.V1SchedulerType.ROUNDROBIN:
                return col;
            }
          }
          case 'jobsAhead':
            if (!isJobOrderAvailable) {
              return {
                ...col,
                render: (_, record) => (
                  <div className={`${css.centerVertically} ${css.centerHorizontally}`}>
                    {checkmarkRenderer(record.isPreemptible)}
                  </div>
                ),
                title: 'Preemptible',
              };
            } else {
              return {
                ...col,
                render: (_: unknown, record) => (
                  <div className={css.centerVertically}>
                    {record.summary.jobsAhead}
                    {!record.isPreemptible && <Icon name="lock" title="Not Preemptible" />}
                  </div>
                ),
                sorter: (a, b) => numericSorter(a.summary.jobsAhead, b.summary.jobsAhead),
                title: '#',
              };
            }
          case 'gpus':
            return {
              ...col,
              render: createOmitableRenderer<Job, FullJob>('entityId', (_, record) => (
                <JobGpus
                  job={record}
                  pressed={record.jobId === highlightedJobId}
                  onToggle={onHighlight && toggleHighlight}
                />
              )),
            };
          case 'user':
            return {
              ...col,
              render: createOmitableRenderer<Job, FullJob>('entityId', (_, r) => {
                let user = users.find((u) => u.id === r.userId);
                if (!user) {
                  // This is an external user. Create a new DetailedUser instance.
                  const externalUser: DetailedUser = {
                    // external users do not have a user id. Indicate that with a value of -1.
                    id: -1,
                    isActive: true,
                    isAdmin: false,
                    username: r.username,
                  };
                  user = externalUser;
                }
                return userRenderer(user);
              }),
            };
          default:
            return col;
        }
      })
      .map<ColumnDef<Job>>((column) => {
        const key = String(column.key);
        return {
          ...column,
          ...(hasColumnSorts && isActiveSortKey(key)
            ? { sortDirections: ACTIVE_SORTS[key].directions, sorter: true }
            : {}),
          sortOrder: key === sortKey ? (sortDesc ? 'descend' : 'ascend') : null,
        };
      });
  }, [
    defaultColumns,
    isJobOrderAvailable,
    renderMenu,
    settingsColumns,
    hasColumnSorts,
    sortKey,
    sortDesc,
    selectedRp.schedulerType,
    showGpus,
    highlightedJobId,
    onHighlight,
    toggleHighlight,
    users,
  ]);

  // table title using selectedRp and schedulerType from list of resource pools
  const tableTitle = useMemo(() => {
    if (!selectedRp) return '';
    const schedulerType = V1SchedulerTypeToLabel[selectedRp.schedulerType];
    return (
      <div>
        {`${capitalize(selectedRp.name)} (${schedulerType.toLowerCase()}) `}
        <Icon name="info" title={`Job Queue for resource pool "${selectedRp.name}"`} />
      </div>
    );
  }, [selectedRp]);

  return (
    <div className={css.base} id="jobs">
      <Section hideTitle={!!selectedRp} title={tableTitle}>
        {settings ? (
          <GenericTaskActionStateContext.Provider value={genericTaskActionState}>
            <RowMenuContext.Provider value={renderMenu}>
              <InteractiveTable<Job, Settings>
                columns={columns}
                containerRef={pageRef}
                ContextMenu={RowContextMenu}
                dataSource={pageJobs}
                loading={pageState.isLoading}
                pagination={getFullPaginationConfig(
                  {
                    limit: settings.tableLimit,
                    offset: settings.tableOffset,
                  },
                  total,
                )}
                rowClassName={defaultRowClassName({ clickable: false })}
                rowKey="jobId"
                scroll={{ x: 1000 }}
                settings={settings}
                showSorterTooltip={false}
                size="small"
                updateSettings={updateSettings}
                onChange={handleTableChange}
              />
            </RowMenuContext.Provider>
          </GenericTaskActionStateContext.Provider>
        ) : (
          <SkeletonTable columns={columns.length} />
        )}
      </Section>
      {!!managingJob && (
        <manageJobModal.Component
          initialPool={selectedRp.name}
          job={managingJob}
          rpStats={rpStats}
          schedulerType={selectedRp.schedulerType}
          onFinish={onModalClose}
        />
      )}
      {launchAgainModals}
    </div>
  );
};

export default JobQueue;
