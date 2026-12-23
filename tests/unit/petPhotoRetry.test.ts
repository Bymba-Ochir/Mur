import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPetReport } from '../../lib/petService';
import { idempotentFileName } from '../../lib/idempotency';
import type { PetReportInput } from '../../lib/types';

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), list: vi.fn(), upload: vi.fn() }));
vi.mock('../../lib/apiClient', () => ({ authenticatedFetch: vi.fn().mockResolvedValue({}) }));
vi.mock('../../lib/supabase', () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: 'owner' } } }) },
    rpc: mocks.rpc,
    storage: { from: () => ({
      list: mocks.list, upload: mocks.upload,
      getPublicUrl: (path: string) => ({ data: { publicUrl: 'http://127.0.0.1:54321/' + path } }),
    }) },
  },
}));

const key = '1559ea31-1e08-402a-aad4-0c42b44d954d';
const files = ['one', 'two', 'three', 'four'].map(value => new File([value], 'test.jpg', { type: 'image/jpeg' }));
const report: PetReportInput = {
  status: 'found', type: 'Муур', name: '', breed: '', color: 'Хар', district: 'Баянзүрх', place: 'Талбай',
  phone: '', phoneHidden: true, photoFiles: files,
};
const objects = files.map((file, index) => ({
  name: idempotentFileName(key, index, file.name), metadata: { size: file.size },
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.upload.mockResolvedValue({ error: null });
  mocks.rpc.mockResolvedValue({ data: key, error: null });
});
afterEach(() => { vi.useRealTimers(); });

it('performs no storage lookup for a new report or a retry without photos', async () => {
  await createPetReport(report, undefined, key);
  expect(mocks.upload).toHaveBeenCalledTimes(4);
  await createPetReport({ ...report, photoFiles: [] }, undefined, key, { retry: true });
  expect(mocks.list).not.toHaveBeenCalled();
  expect(mocks.upload).toHaveBeenCalledTimes(4);
});

it('only resends the missing photo and publishes all URLs in the original order', async () => {
  mocks.list.mockResolvedValueOnce({ data: [objects[3], objects[0], objects[2]], error: null });
  const progress = vi.fn();
  await createPetReport(report, progress, key, { retry: true });
  expect(mocks.list).toHaveBeenCalledWith('owner/found', { search: key, limit: 4 }, { signal: expect.anything() });
  expect(mocks.upload).toHaveBeenCalledTimes(1);
  expect(mocks.upload).toHaveBeenCalledWith('owner/found/' + objects[1].name, files[1]);
  expect(progress.mock.calls).toEqual([[0,4], [1,4], [2,4], [3,4], [4,4]]);
  expect(mocks.rpc).toHaveBeenCalledWith('publish_pet_report', expect.objectContaining({
    target_id: key, target_urls: objects.map(item => 'http://127.0.0.1:54321/owner/found/' + item.name),
  }));
});

it('does not skip an unrelated name, a different size or missing metadata', async () => {
  mocks.list.mockResolvedValueOnce({ data: [
    { ...objects[0], name: 'other.jpg' },
    { ...objects[1], metadata: { size: 999 } },
    { name: objects[2].name },
    objects[3],
  ] });
  await createPetReport(report, undefined, key, { retry: true });
  expect(mocks.upload.mock.calls.map(call => call[0])).toEqual(objects.slice(0, 3).map(row => 'owner/found/' + row.name));
});

it('still publishes when the original reply was lost but every photo is saved', async () => {
  mocks.list.mockResolvedValueOnce({ data: objects });
  await createPetReport(report, undefined, key, { retry: true });
  expect(mocks.upload).not.toHaveBeenCalled();
  expect(mocks.rpc).toHaveBeenCalledTimes(1);
});

it('falls back to non-overwriting uploads when a storage lookup times out', async () => {
  vi.useFakeTimers();
  mocks.list.mockImplementationOnce((_path, _options, { signal }) =>
    new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('timeout')))));
  const retry = createPetReport(report, undefined, key, { retry: true });
  await vi.advanceTimersByTimeAsync(2500);
  await expect(retry).resolves.toBe(key);
  expect(mocks.upload).toHaveBeenCalledTimes(4);
  expect(mocks.upload.mock.calls.every(call => call.length === 2)).toBe(true);
});
