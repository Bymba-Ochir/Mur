import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import PetForm from '../../components/PetForm';
import { DICT, LanguageProvider } from '../../lib/i18n';
import { DISTRICT_COORDS, suggestDistrict } from '../../lib/districtCoords';

vi.mock('../../lib/useAuth', () => ({ useAuth: () => ({ user: { id: 'reporter' }, loading: false }) }));
vi.mock('../../components/Toast', () => ({ useToast: () => vi.fn() }));
vi.mock('../../components/MyPetReportPicker', () => ({ default: () => null }));
vi.mock('../../lib/usePetDraft', () => ({ usePetDraft: () => ({ phase: 'editing' }) }));
vi.mock('../../components/LocationMap', () => ({
  default: ({ districtCenter, onPick }: {
    districtCenter?: [number, number];
    onPick: (p: { lat: number; lng: number }) => void;
  }) => (
    <div data-testid="map" data-center={districtCenter?.join(',')}>
      <button type="button" onClick={() => onPick({ lat: 47.82, lng: 108.3 })}>Pick Baganuur</button>
      <button type="button" onClick={() => onPick({ lat: 47.87, lng: 106.91 })}>Pick Khan-Uul</button>
      <button type="button" onClick={() => onPick({ lat: 45, lng: 90 })}>Outside city</button>
    </div>
  ),
}));

const mn = DICT.mn;
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
function mount(status: 'found' | 'lost' = 'found') {
  render(<LanguageProvider><PetForm status={status} /></LanguageProvider>);
  fireEvent.click(screen.getByRole('radio', { name: mn.type_dog }));
  fireEvent.change(screen.getByLabelText(mn.color_label), { target: { value: 'Шаргал' } });
  click(mn.form_next_plain);
  return screen.getByLabelText(mn.district_label);
}
const original = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
afterEach(() => {
  if (original) Object.defineProperty(navigator, 'geolocation', original);
  else Reflect.deleteProperty(navigator, 'geolocation');
});
function startGPS() {
  let respond!: PositionCallback;
  Object.defineProperty(navigator, 'geolocation', { configurable: true,
    value: { getCurrentPosition: (success: PositionCallback) => { respond = success; } },
  });
  click(mn.locate_btn);
  return () => act(() => respond({ coords: { latitude: 47.92, longitude: 106.965 } } as GeolocationPosition));
}

describe('report district and map', () => {
  it('suggests each district centre and avoids guessing for distant positions', () => {
    for (const [name, point] of Object.entries(DISTRICT_COORDS)) expect(suggestDistrict(...point)).toBe(name);
    expect(suggestDistrict(45, 90)).toBeNull();
  });
  it.each(['lost','found'] as const)('updates a suggested district on successive %s report pins', status => {
    const district = mount(status);
    click(mn.form_next_plain);
    expect(screen.getByText(mn.form_district_required)).toBeVisible();
    expect(screen.queryByTestId('map')).not.toBeInTheDocument();
    click(mn.map_toggle + ' ' + mn.map_optional);
    click('Pick Baganuur');
    expect(district).toHaveValue('Багануур');
    expect(screen.queryByText(mn.form_district_required)).toBeNull();
    click('Pick Khan-Uul');
    expect(district).toHaveValue('Хан-Уул');
    click('Outside city');
    expect(district).toHaveValue('');
    expect(screen.getByText(mn.form_district_unknown)).toBeVisible();
  });
  it('recentres without placing a pin and respects a manual correction until accepted', () => {
    const district = mount();
    fireEvent.change(district, { target: { value: 'Багануур' } });
    expect(screen.queryByTestId('map')).not.toBeInTheDocument();
    click(mn.map_toggle + ' ' + mn.map_optional);
    expect(screen.getByTestId('map')).toHaveAttribute('data-center', '47.82,108.3');
    expect(screen.queryByText(mn.form_remove_pin)).toBeNull();
    click('Pick Khan-Uul');
    expect(district).toHaveValue('Багануур');
    click(mn.form_use_guess);
    expect(district).toHaveValue('Хан-Уул');
    click(mn.form_remove_pin);
    expect(screen.queryByText(mn.form_district_guess)).toBeNull();
    expect(district).toHaveValue('Хан-Уул');
  });
  it('prefills from GPS without overwriting a later map click or manual choice', () => {
    const district = mount();
    const first = startGPS();
    first();
    expect(district).toHaveValue('Баянзүрх');
    const late = startGPS();
    click('Pick Baganuur');
    late();
    expect(district).toHaveValue('Багануур');
    fireEvent.change(district, { target: { value: 'Налайх' } });
    const next = startGPS();
    next();
    expect(district).toHaveValue('Налайх');
    expect(screen.getByRole('button', { name: mn.form_use_guess })).toBeVisible();
  });
});
