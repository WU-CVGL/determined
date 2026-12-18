import { DateString } from 'ioTypes';
import { poolAccessErrorMessage } from 'utils/resourcePoolAccess';
import { generateDetApi } from 'utils/service';

import { Taskv1State, V1GpuInfo, V1LaunchWarning } from './api-ts-sdk';
import * as utils from './apiConfig';

const PRIVATE_KEY = '-----BEGIN OPENSSH PRIVATE KEY-----\nsecret-key-material\n-----END';
const PUBLIC_KEY = 'ssh-ed25519 public-key-material';

const shellResponse = () => ({
  config: { description: 'Shell (lively-calm-fox)', resources: { slots: 1 } },
  shell: {
    agentUserGroup: { user: 'root' },
    description: 'Shell (lively-calm-fox)',
    id: 'shell-1',
    jobId: 'job-1',
    privateKey: PRIVATE_KEY,
    publicKey: PUBLIC_KEY,
    resourcePool: 'default',
    startTime: new Date('2026-01-01T00:00:00Z'),
    state: Taskv1State.QUEUED,
    userId: 3,
    username: 'me',
    workspaceId: 9,
  },
  warnings: [V1LaunchWarning.CURRENTSLOTSEXCEEDED],
});

describe('apiConfig', () => {
  describe('getUserIds', () => {
    it('should convert user id strings into user id numbers', () => {
      expect(utils.getUserIds(['123'])).toStrictEqual([123]);
      expect(utils.getUserIds(['456', '789'])).toStrictEqual([456, 789]);
    });

    it('should filter out non-numeric string user ids', () => {
      expect(utils.getUserIds(['abc', '123'])).toStrictEqual([123]);
    });

    it('should return `undefined` when there are no valid user ids', () => {
      expect(utils.getUserIds(['abc', 'def'])).toBeUndefined();
    });
  });

  describe('launchShell', () => {
    it('returns the task, config and warnings without the SSH keys', () => {
      const response = shellResponse();
      const result = utils.launchShell.postProcess(response);

      expect(result.command).toMatchObject({ id: 'shell-1', type: 'shell', workspaceId: 9 });
      expect(result.config).toEqual(response.config);
      expect(result.warnings).toEqual([V1LaunchWarning.CURRENTSLOTSEXCEEDED]);
      const serialized = JSON.stringify(result);
      expect(serialized).not.toContain('secret-key-material');
      expect(serialized).not.toContain('public-key-material');
    });

    it('removes the keys from the raw response object too', () => {
      const response = shellResponse();
      utils.launchShell.postProcess(response);
      expect(response.shell).not.toHaveProperty('privateKey');
      expect(response.shell).not.toHaveProperty('publicKey');
    });
  });

  describe('previewShell', () => {
    it('returns only the merged config, posted to the shell preview', async () => {
      const config = { idle_timeout: '30m', services: { jupyter: {} } };
      const spy = vi
        .spyOn(utils.detApi.Shells, 'previewShell')
        .mockResolvedValue({ config, warnings: [V1LaunchWarning.CURRENTSLOTSEXCEEDED] });
      const params = { config: { services: { jupyter: {} } }, workspaceId: 2 };
      expect(await generateDetApi(utils.previewShell)(params)).toEqual(config);
      expect(spy).toHaveBeenCalledWith(params);
      spy.mockRestore();
    });

    it('returns an empty config when the response has none', () => {
      expect(utils.previewShell.postProcess({ config: undefined, warnings: [] })).toEqual({});
    });
  });

  describe('config getters', () => {
    it('getShellConfig returns only the config of a shell response', () => {
      const response = shellResponse();
      const result = utils.getShellConfig.postProcess(response);
      expect(result).toEqual(response.config);
      expect(JSON.stringify(result)).not.toContain('secret-key-material');
    });
  });
});

describe('requests to the master', () => {
  const okResponse = () =>
    new Response(JSON.stringify({ user: { id: 3, username: 'u3' } }), {
      headers: { 'Content-Type': 'application/json' },
      status: 200,
    });
  let fetchMock: ReturnType<typeof vi.fn<[RequestInfo | URL, RequestInit?], Promise<Response>>>;

  beforeEach(() => {
    fetchMock = vi.fn<[RequestInfo | URL, RequestInit?], Promise<Response>>(() =>
      Promise.resolve(okResponse()),
    );
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const sent = (): { headers: Record<string, string>; init: RequestInit; url: string } => {
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    return { headers: (init.headers ?? {}) as Record<string, string>, init, url };
  };

  it('preserves null GPU specifications returned by the gateway', async () => {
    const gpus: Pick<V1GpuInfo, 'memory' | 'power'>[] = [
      { memory: null, power: null },
      { memory: { total: null }, power: { limit: null, maxLimit: null } },
      {
        power: {
          limit: { sampledAt: '2026-01-01T00:00:00Z' as DateString, watts: 350 },
          maxLimit: null,
        },
      },
    ];
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ agents: [{ gpuTopology: { gpus } }] })),
    );
    const agents = await utils.detApi.Cluster.getAgents(
      undefined,
      undefined,
      undefined,
      undefined,
      false,
      true,
      true,
      true,
    );
    expect(agents.agents?.[0].gpuTopology?.gpus).toEqual(gpus);
  });

  it('requests agents with their slots and without GPU memory or power', async () => {
    const params = async (request: Parameters<typeof utils.getAgents.request>[0]) => {
      fetchMock.mockClear();
      await utils.getAgents.request(request);
      const { url } = sent();
      expect(url).toMatch(/\/api\/v1\/agents\?/);
      return new URL(url, 'http://master').searchParams;
    };

    const polled = await params({});
    expect(polled.get('excludeContainers')).toBe('true');
    expect(polled.has('excludeSlots')).toBe(false);
    expect(polled.has('includeGpuMemory')).toBe(false);
    expect(polled.has('includeGpuPower')).toBe(false);

    const withContainers = await params({ excludeContainers: false });
    expect(withContainers.get('excludeContainers')).toBe('false');
    expect(withContainers.has('excludeSlots')).toBe(false);
    expect(withContainers.has('includeGpuMemory')).toBe(false);
    expect(withContainers.has('includeGpuPower')).toBe(false);
  });

  it('sends no token: the session cookie authenticates the web UI', async () => {
    await utils.getCurrentUser.request({});
    const { headers, url } = sent();
    expect(url).toMatch(/\/api\/v1\/auth\/user$/);
    expect(headers).not.toHaveProperty('Authorization');
  });

  it('sends the current password with a new password', async () => {
    await utils.setUserPassword.request({ oldPassword: 'Old-1', password: 'New-1', userId: 3 });
    const { headers, init, url } = sent();
    expect(url).toMatch(/\/api\/v1\/users\/3\/password$/);
    expect(init.method).toBe('POST');
    // The body is the whole request, not a bare JSON string.
    expect(JSON.parse(init.body as string)).toStrictEqual({
      oldPassword: 'Old-1',
      password: 'New-1',
    });
    // The session cookie authenticates the web UI; it sends no token of its own.
    expect(headers).not.toHaveProperty('Authorization');
  });

  it('sends the current password with a new username', async () => {
    await utils.patchUser.request({
      userId: 3,
      userParams: { oldPassword: 'Old-1', username: 'new-name' },
    });
    const { headers, init, url } = sent();
    expect(url).toMatch(/\/api\/v1\/users\/3$/);
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body as string)).toStrictEqual({
      oldPassword: 'Old-1',
      username: 'new-name',
    });
    expect(headers).not.toHaveProperty('Authorization');
  });

  it('asks the master to keep a token from the URL as the session cookie', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(new Response(null, { status: 204 })));
    await utils.storeSessionToken.request({ token: 'v2.public.tok' });
    const { headers, init, url } = sent();
    expect(url).toMatch(/\/auth\/session-cookie$/);
    expect(init.method).toBe('POST');
    expect(headers).toStrictEqual({ Authorization: 'Bearer v2.public.tok' });

    fetchMock.mockImplementation(() => Promise.resolve(new Response(null, { status: 401 })));
    await expect(utils.storeSessionToken.request({ token: 'bad' })).rejects.toBeInstanceOf(
      Response,
    );
  });

  it('lists resource pool access with the session cookie', async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify({ resource_pools: [] }), { status: 200 })),
    );
    await expect(utils.getResourcePoolAccess.request({})).resolves.toStrictEqual({
      resource_pools: [],
    });
    const { headers, init, url } = sent();
    expect(url).toMatch(/\/api\/v1\/resource-pool-access$/);
    expect(init.method).toBe('GET');
    expect(init.body).toBeUndefined();
    expect(headers).not.toHaveProperty('Authorization');
  });

  it('sends resource pool access changes as JSON to the escaped pool name', async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify({ pool_name: 'a/b' }), { status: 200 })),
    );
    await utils.grantResourcePoolAccess.request({ poolName: 'a/b', usernames: ['x', 'y'] });
    await utils.revokeResourcePoolAccess.request({ poolName: 'gpu a100', usernames: ['x'] });
    await utils.setResourcePoolAccessMode.request({ mode: 'restricted', poolName: 'p?#' });

    const calls = fetchMock.mock.calls as [string, RequestInit][];
    expect(calls.map(([url, init]) => [url.replace(/^.*\/api\/v1/, ''), init.method])).toEqual([
      ['/resource-pool-access/a%2Fb/grant', 'POST'],
      ['/resource-pool-access/gpu%20a100/revoke', 'POST'],
      ['/resource-pool-access/p%3F%23', 'PUT'],
    ]);
    calls.forEach(([, init]) =>
      expect(init.headers).toStrictEqual({ 'Content-Type': 'application/json' }),
    );
    expect(calls.map(([, init]) => init.body)).toEqual([
      '{"usernames":["x","y"]}',
      '{"usernames":["x"]}',
      '{"mode":"restricted"}',
    ]);
  });

  it('rejects with the response when the master refuses a resource pool access change', async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ message: 'unknown users: z' }), { status: 404 }),
      ),
    );
    await expect(
      utils.grantResourcePoolAccess.request({ poolName: 'p', usernames: ['z'] }),
    ).rejects.toBeInstanceOf(Response);

    // The service call keeps the master's message and status for the per-pool results.
    const grant = generateDetApi(utils.grantResourcePoolAccess);
    const error = await grant({ poolName: 'p', usernames: ['z'] }).catch((e: unknown) => e);
    expect(poolAccessErrorMessage(error)).toBe('404 unknown users: z');
  });
});
