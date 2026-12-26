import { beforeEach, expect, it, vi } from 'vitest';

const mock = vi.hoisted(() => {
  const update = vi.fn(), done = { error: null };
  const eq: () => unknown = () => Object.assign(Promise.resolve(done), { eq });
  return { update: update.mockImplementation(() => ({ eq })) };
});
vi.mock('../../lib/supabase', () => ({
  supabase: { from: () => ({ update: mock.update }), auth: { getUser: async () => ({ data: { user: { id: 'owner' } }, error: null }) } },
}));
import { updateAdoption } from '../../lib/adoptionService';
import { mapPetRow } from '../../lib/petMapping';
import { updatePet } from '../../lib/petService';
import { updateSittingListing } from '../../lib/sittingService';

beforeEach(() => mock.update.mockClear());

it.each([['pet', updatePet], ['adoption', updateAdoption], ['sitting', updateSittingListing]])(
  'saves an edited %s place without the home number', async (_kind, update) => {
    await update('id', { place: '15-р хороо, 987 тоот' });
    expect(mock.update).toHaveBeenCalledWith(expect.objectContaining({ place: '15-р хороо' }));
    await expect(update('id', { place: '7-р байр' })).rejects.toThrow();
    expect(mock.update).toHaveBeenCalledTimes(1);
  });

it('reads an older listing without its home number', () => {
  expect(mapPetRow({ place: '15-р хороо, 987 тоот' } as never).place).toBe('15-р хороо');
  expect(mapPetRow({ place: '3-р хороо, дэлгүүр' } as never).place).toBe('3-р хороо, дэлгүүр');
});
