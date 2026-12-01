import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../context/ToastContext';
import SmartAddressWorkspace from '../components/SmartAddressWorkspace';
import { CustomerAddressesView, CustomerTrackingView } from '../pages/customer/CustomerViews';
import * as domainServices from '../services/domainServices';

vi.mock('../hooks/useRealtimeSocket', () => ({
  useRealtimeSocket: () => ({ connected: true }),
}));

// Lightweight LiveMap stand-in: renders each marker and lets the test simulate a marker drag.
vi.mock('../components/LiveMap', () => ({
  default: ({ markers = [] }) => (
    <div data-testid="mock-live-map">
      {markers.map((m) => (
        <div key={m.id} data-testid={`marker-${m.type}`} data-lat={m.lat} data-lng={m.lng}>
          {m.type}
          {m.draggable && typeof m.onDragEnd === 'function' && (
            <button type="button" onClick={() => m.onDragEnd({ lat: 12.9756, lng: 77.606 })}>
              {`Drag ${m.id}`}
            </button>
          )}
        </div>
      ))}
    </div>
  ),
}));

const originalGeolocation = navigator.geolocation;

function mockGeolocation(impl) {
  const geo = { getCurrentPosition: vi.fn(impl), watchPosition: vi.fn(), clearWatch: vi.fn() };
  Object.defineProperty(global.navigator, 'geolocation', { value: geo, configurable: true });
  return geo;
}

function renderWorkspace(props = {}) {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <SmartAddressWorkspace {...props} />
      </ToastProvider>
    </MemoryRouter>
  );
}

const DELHI_REVERSE = {
  formattedAddress: 'Janpath, Connaught Place, New Delhi, Delhi, 110001, India',
  houseNumber: '',
  streetName: 'Janpath',
  locality: 'Connaught Place',
  landmark: '',
  pincode: '110001',
  city: 'New Delhi',
  district: 'New Delhi',
  state: 'Delhi',
  country: 'India',
  latitude: 28.6315,
  longitude: 77.2167,
};

const PIN_110001 = {
  pincode: '110001',
  city: 'New Delhi',
  district: 'New Delhi',
  state: 'Delhi',
  country: 'India',
  defaultLatitude: 28.625,
  defaultLongitude: 77.219,
  multiplePostOffices: true,
  postOffices: [
    { name: 'Janpath', locality: 'Janpath', city: 'New Delhi', district: 'New Delhi', state: 'Delhi', latitude: 28.625, longitude: 77.219 },
    { name: 'Connaught Place', locality: 'Connaught Place', city: 'New Delhi', district: 'New Delhi', state: 'Delhi', latitude: 28.6315, longitude: 77.2167 },
    { name: 'Sansad Marg', locality: 'Sansad Marg', city: 'New Delhi', district: 'New Delhi', state: 'Delhi', latitude: 28.621, longitude: 77.21 },
  ],
};

const PIN_560034 = {
  pincode: '560034',
  city: 'Bengaluru',
  district: 'Bangalore Urban',
  state: 'Karnataka',
  country: 'India',
  defaultLatitude: 12.9345,
  defaultLongitude: 77.6266,
  multiplePostOffices: false,
  postOffices: [
    { name: 'Koramangala', locality: 'Koramangala', city: 'Bengaluru', district: 'Bangalore Urban', state: 'Karnataka', latitude: 12.9345, longitude: 77.6266 },
  ],
};

const PIN_560001 = {
  pincode: '560001',
  city: 'Bengaluru',
  district: 'Bangalore Urban',
  state: 'Karnataka',
  country: 'India',
  defaultLatitude: 12.9762,
  defaultLongitude: 77.6033,
  multiplePostOffices: false,
  postOffices: [
    { name: 'Bangalore G.P.O.', locality: 'Bangalore G.P.O.', city: 'Bengaluru', district: 'Bangalore Urban', state: 'Karnataka', latitude: 12.9762, longitude: 77.6033 },
  ],
};

describe('GPS location, India PIN auto-fill, map adjustment and live delivery tracking', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    Object.defineProperty(global.navigator, 'geolocation', { value: originalGeolocation, configurable: true });
  });

  it('privacy: never requests GPS on mount and shows no manual latitude/longitude inputs', () => {
    const geo = mockGeolocation(() => {});
    const { container } = renderWorkspace();

    expect(geo.getCurrentPosition).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Use My Current Location/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/latitude/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/longitude/i)).not.toBeInTheDocument();
    expect(screen.queryAllByRole('spinbutton')).toHaveLength(0);
    expect(container.querySelector('input[type="number"]')).toBeNull();
  });

  it('Scenario 1: customer clicks Use My Current Location, grants permission, and pickup address is auto-filled', async () => {
    const geo = mockGeolocation((success) =>
      success({ coords: { latitude: 28.6315, longitude: 77.2167, accuracy: 12 } })
    );
    const revSpy = vi.spyOn(domainServices.customerApi, 'reverseGeocode').mockResolvedValue(DELHI_REVERSE);
    const user = userEvent.setup();
    const { container } = renderWorkspace();

    await user.click(screen.getByRole('button', { name: /Use My Current Location/i }));

    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(geo.getCurrentPosition.mock.calls[0][2]).toMatchObject({ enableHighAccuracy: true, timeout: 10000 });
    await waitFor(() => expect(revSpy).toHaveBeenCalledWith(28.6315, 77.2167));

    await waitFor(() => expect(container.querySelector('#pickup-street').value).toBe('Janpath'));
    expect(container.querySelector('#pickup-pin').value).toBe('110001');
    expect(container.querySelector('#pickup-city').value).toBe('New Delhi');
    expect(container.querySelector('#pickup-state').value).toBe('Delhi');
    expect(screen.getByTestId('marker-PICKUP')).toHaveAttribute('data-lat', '28.6315');
    expect(screen.getAllByText(/Connaught Place, New Delhi/i).length).toBeGreaterThan(0);

    // Refresh Location re-runs detection only on explicit click
    await user.click(screen.getByRole('button', { name: /Refresh Location/i }));
    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(2);
  });

  it('Scenario 2: GPS permission denied shows a helpful message and a manual PIN fallback', async () => {
    mockGeolocation((_success, error) => error({ code: 1, message: 'User denied Geolocation' }));
    const revSpy = vi.spyOn(domainServices.customerApi, 'reverseGeocode');
    const user = userEvent.setup();
    renderWorkspace();

    await user.click(screen.getByRole('button', { name: /Use My Current Location/i }));

    expect((await screen.findAllByText(/Location permission was denied/i)).length).toBeGreaterThan(0);
    expect(revSpy).not.toHaveBeenCalled();
    expect(screen.queryByTestId('marker-PICKUP')).not.toBeInTheDocument();
  });

  it('Scenario 3: GPS unavailable and timeout errors are handled', async () => {
    const geo = mockGeolocation((_success, error) => error({ code: 2, message: 'Position unavailable' }));
    const user = userEvent.setup();
    renderWorkspace();

    await user.click(screen.getByRole('button', { name: /Use My Current Location/i }));
    expect((await screen.findAllByText(/GPS position is currently unavailable/i)).length).toBeGreaterThan(0);

    geo.getCurrentPosition.mockImplementation((_success, error) => error({ code: 3, message: 'Timeout expired' }));
    await user.click(screen.getByRole('button', { name: /Use My Current Location/i }));
    expect((await screen.findAllByText(/Location detection timed out/i)).length).toBeGreaterThan(0);
  });

  it('Scenario 4: valid 6-digit PIN auto-fills locality, city, district and state', async () => {
    const pinSpy = vi.spyOn(domainServices.customerApi, 'lookupPincode').mockResolvedValue(PIN_560034);
    const user = userEvent.setup();
    const { container } = renderWorkspace();

    await user.type(container.querySelector('#pickup-pin'), '560034');

    await waitFor(() => expect(pinSpy).toHaveBeenCalledWith('560034'));
    await waitFor(() => expect(container.querySelector('#pickup-city').value).toBe('Bengaluru'));
    expect(container.querySelector('#pickup-district').value).toBe('Bangalore Urban');
    expect(container.querySelector('#pickup-state').value).toBe('Karnataka');
    expect(container.querySelector('#pickup-locality').value).toBe('Koramangala');
    expect(screen.getByTestId('marker-PICKUP')).toHaveAttribute('data-lat', '12.9345');
  });

  it('Scenario 5: invalid PIN codes are rejected without calling the lookup API, and unknown PINs show an error', async () => {
    const pinSpy = vi
      .spyOn(domainServices.customerApi, 'lookupPincode')
      .mockRejectedValue({ response: { status: 404, data: { message: 'No Indian post office or locality found for PIN code 999999.' } } });
    const user = userEvent.setup();
    const { container } = renderWorkspace();
    const destPin = container.querySelector('#dest-pin');

    await user.type(destPin, '012345');
    expect(await screen.findByText(/Invalid Indian PIN code/i)).toBeInTheDocument();
    expect(pinSpy).not.toHaveBeenCalled();

    await user.clear(destPin);
    await user.type(destPin, 'ab12');
    expect(destPin.value).toBe('12');

    await user.clear(destPin);
    await user.type(destPin, '999999');
    await waitFor(() => expect(pinSpy).toHaveBeenCalledWith('999999'));
    expect(await screen.findByText(/No Indian post office or locality found for PIN code 999999/i)).toBeInTheDocument();
  });

  it('Scenario 6: PIN with multiple post offices offers a selector while house, street and landmark stay manual', async () => {
    vi.spyOn(domainServices.customerApi, 'lookupPincode').mockResolvedValue(PIN_110001);
    const user = userEvent.setup();
    const { container } = renderWorkspace();

    await user.type(container.querySelector('#dest-pin'), '110001');

    const select = await screen.findByLabelText('Select Post Office Locality');
    const options = within(select).getAllByRole('option');
    expect(options).toHaveLength(3);
    expect(options.map((o) => o.value)).toEqual(['Janpath', 'Connaught Place', 'Sansad Marg']);

    await user.selectOptions(select, 'Sansad Marg');
    expect(select.value).toBe('Sansad Marg');
    expect(screen.getByTestId('marker-DELIVERY')).toHaveAttribute('data-lat', '28.621');

    // PIN code alone never fills house / street / landmark
    expect(container.querySelector('#dest-house').value).toBe('');
    expect(container.querySelector('#dest-street').value).toBe('');
    expect(container.querySelector('#dest-landmark').value).toBe('');
    await user.type(container.querySelector('#dest-house'), 'Flat 7B');
    expect(container.querySelector('#dest-house').value).toBe('Flat 7B');
  });

  it('Scenarios 7, 8, 9: manual destination entry, marker drag and separate destination save', async () => {
    vi.spyOn(domainServices.customerApi, 'lookupPincode').mockResolvedValue(PIN_560001);
    const revSpy = vi.spyOn(domainServices.customerApi, 'reverseGeocode').mockResolvedValue({
      formattedAddress: 'MG Road, Ashok Nagar, Bengaluru, Karnataka, 560001, India',
      streetName: 'MG Road',
      locality: 'Ashok Nagar',
      pincode: '560001',
      city: 'Bengaluru',
      district: 'Bangalore Urban',
      state: 'Karnataka',
      country: 'India',
      latitude: 12.9756,
      longitude: 77.606,
    });
    const saveDestSpy = vi.spyOn(domainServices.customerApi, 'saveDestinationAddress').mockResolvedValue({
      addressId: 77,
      recipientName: 'Ananya Rao',
      recipientPhone: '+919845012345',
      addressLine: '12, Brigade Towers, MG Road, Ashok Nagar, Near Opp. Trinity Metro',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560001',
      latitude: 12.9756,
      longitude: 77.606,
    });
    const savePickupSpy = vi.spyOn(domainServices.customerApi, 'savePickupAddress');
    const onDestinationSaved = vi.fn();
    const user = userEvent.setup();
    const { container } = renderWorkspace({ onDestinationSaved });

    await user.type(container.querySelector('#dest-recipient-name'), 'Ananya Rao');
    await user.type(container.querySelector('#dest-recipient-phone'), '9845012345');
    await user.type(container.querySelector('#dest-pin'), '560001');
    await waitFor(() => expect(container.querySelector('#dest-city').value).toBe('Bengaluru'));
    await user.type(container.querySelector('#dest-house'), '12, Brigade Towers');
    await user.type(container.querySelector('#dest-street'), 'MG Road');
    await user.type(container.querySelector('#dest-landmark'), 'Opp. Trinity Metro');

    // Scenario 8: drag the destination marker to the exact building
    await user.click(screen.getByRole('button', { name: 'Drag dest-pin' }));
    await waitFor(() => expect(revSpy).toHaveBeenCalledWith(12.9756, 77.606));
    await waitFor(() => expect(screen.getByTestId('marker-DELIVERY')).toHaveAttribute('data-lat', '12.9756'));
    expect(container.querySelector('#dest-house').value).toBe('12, Brigade Towers');

    await user.click(screen.getByRole('button', { name: /Confirm & Save Destination/i }));

    await waitFor(() => expect(saveDestSpy).toHaveBeenCalledTimes(1));
    expect(saveDestSpy.mock.calls[0][0]).toMatchObject({
      recipientName: 'Ananya Rao',
      recipientPhone: '9845012345',
      countryCode: '+91',
      houseNumber: '12, Brigade Towers',
      streetName: 'MG Road',
      landmark: 'Opp. Trinity Metro',
      postalCode: '560001',
      city: 'Bengaluru',
      state: 'Karnataka',
      latitude: 12.9756,
      longitude: 77.606,
    });
    // Destination is saved on its own endpoint, separate from pickup
    expect(savePickupSpy).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(onDestinationSaved).toHaveBeenCalledWith(
        expect.objectContaining({ addressId: 77 }),
        expect.objectContaining({ recipientPhone: '+919845012345' })
      )
    );
  });

  it('address book edit modal uses PIN lookup and a map pin instead of latitude/longitude inputs', async () => {
    mockGeolocation(() => {});
    vi.spyOn(domainServices.customerApi, 'getAddresses').mockResolvedValue([
      {
        addressId: 5,
        label: 'Home',
        addressLine: 'Flat 402, 80 Feet Road, Koramangala',
        houseNumber: 'Flat 402',
        streetName: '80 Feet Road',
        locality: 'Koramangala',
        city: 'Bengaluru',
        district: 'Bangalore Urban',
        state: 'Karnataka',
        postalCode: '560034',
        country: 'India',
        latitude: 12.9345,
        longitude: 77.6266,
        addressType: 'HOME',
        isDefault: true,
      },
    ]);
    const pinSpy = vi.spyOn(domainServices.customerApi, 'lookupPincode').mockResolvedValue(PIN_110001);
    const updateSpy = vi.spyOn(domainServices.customerApi, 'updateAddress').mockResolvedValue({ addressId: 5 });
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <ToastProvider>
          <CustomerAddressesView />
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByRole('button', { name: /Use My Current Location/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit' }));

    expect(screen.queryByText(/GPS Latitude/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/GPS Longitude/i)).not.toBeInTheDocument();
    expect(screen.queryAllByRole('spinbutton')).toHaveLength(0);

    const pinInput = screen.getByLabelText('Edit Address PIN Code');
    await user.clear(pinInput);
    await user.type(pinInput, '110001');
    await waitFor(() => expect(pinSpy).toHaveBeenCalledWith('110001'));
    const poSelect = await screen.findByLabelText('Edit Address Post Office');
    await user.selectOptions(poSelect, 'Connaught Place');

    await user.click(screen.getByRole('button', { name: 'Save Address' }));
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(updateSpy.mock.calls[0][0]).toBe(5);
    expect(updateSpy.mock.calls[0][1]).toMatchObject({
      postalCode: '110001',
      state: 'Delhi',
      locality: 'Connaught Place',
      latitude: 28.6315,
      longitude: 77.2167,
    });
  });

  const baseDetail = {
    shipmentId: 900,
    trackingNumber: 'LT900777',
    priority: 'STANDARD',
    expectedDeliveryDate: '2026-12-01T18:00:00',
    pickupAddress: { addressLine: 'Flat 402, 80 Feet Road', city: 'Bengaluru', latitude: 12.9345, longitude: 77.6266 },
    deliveryAddress: { addressLine: '12, Brigade Towers, MG Road', city: 'Bengaluru', latitude: 12.9756, longitude: 77.606 },
    timeline: [],
  };

  it('Scenario 10/11: owning customer sees the driver pin, route and last-updated time while in transit', async () => {
    vi.spyOn(domainServices.customerApi, 'trackShipment').mockResolvedValue({
      ...baseDetail,
      shipmentStatus: 'IN_TRANSIT',
      assignedDriver: {
        driverName: 'Ravi GPS Driver',
        driverRating: 4.8,
        vehicleRegistration: 'KA01GP4321',
        vehicleModel: 'TVS XL100',
        driverPhone: '+919222200020',
        liveLocationActive: true,
        liveLatitude: 12.955,
        liveLongitude: 77.615,
      },
    });
    const liveSpy = vi.spyOn(domainServices.customerApi, 'getLiveTracking').mockResolvedValue({
      shipmentId: 900,
      trackingNumber: 'LT900777',
      shipmentStatus: 'IN_TRANSIT',
      liveTrackingActive: true,
      driverLatitude: 12.955,
      driverLongitude: 77.615,
      driverLocationUpdatedAt: '2026-11-30T14:30:00Z',
      remainingDistanceKm: 3.4,
    });

    render(
      <MemoryRouter initialEntries={['/customer/tracking?code=LT900777']}>
        <ToastProvider>
          <CustomerTrackingView />
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(liveSpy).toHaveBeenCalledWith(900));
    expect(await screen.findByTestId('marker-DRIVER')).toHaveAttribute('data-lat', '12.955');
    expect(screen.getByTestId('marker-PICKUP')).toBeInTheDocument();
    expect(screen.getByTestId('marker-DELIVERY')).toBeInTheDocument();
    expect(screen.getByText(/Last Updated:/i)).toBeInTheDocument();
    expect(screen.getByText(/3.4 km to destination/i)).toBeInTheDocument();
    expect(screen.getByText(/Active Live Tracking/i)).toBeInTheDocument();
  });

  it('Scenario 12: after delivery the driver pin is removed and tracking shows as ended', async () => {
    vi.spyOn(domainServices.customerApi, 'trackShipment').mockResolvedValue({
      ...baseDetail,
      shipmentStatus: 'DELIVERED',
      assignedDriver: {
        driverName: 'Ravi GPS Driver',
        vehicleRegistration: 'KA01GP4321',
        liveLocationActive: false,
        liveLatitude: null,
        liveLongitude: null,
      },
    });
    vi.spyOn(domainServices.customerApi, 'getLiveTracking').mockResolvedValue({
      shipmentId: 900,
      trackingNumber: 'LT900777',
      shipmentStatus: 'DELIVERED',
      liveTrackingActive: false,
      trackingStoppedReason: 'Delivery completed — live driver location sharing has ended.',
      driverLatitude: null,
      driverLongitude: null,
    });

    render(
      <MemoryRouter initialEntries={['/customer/tracking?code=LT900777']}>
        <ToastProvider>
          <CustomerTrackingView />
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText(/live driver location sharing has ended/i)).toBeInTheDocument();
    expect(screen.queryByTestId('marker-DRIVER')).not.toBeInTheDocument();
    expect(screen.getByText(/Tracking Paused \/ Ended/i)).toBeInTheDocument();
    expect(screen.queryByText(/Last Updated:/i)).not.toBeInTheDocument();
  });
});
