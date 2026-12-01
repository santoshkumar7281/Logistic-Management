import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Crosshair,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Save,
  Search,
} from 'lucide-react';
import LiveMap from './LiveMap';
import PhoneCountryInput from './PhoneCountryInput';
import { customerApi } from '../services/domainServices';
import { DEFAULT_COUNTRY_CODE, validateAndFormatPhone } from '../utils/phoneUtils';
import { useToast } from '../context/ToastContext';
import { extractErrorMessage } from '../utils/formatters';

function buildEmptyAddress(label = 'Pickup Location') {
  return {
    label,
    houseNumber: '',
    streetName: '',
    locality: '',
    landmark: '',
    postalCode: '',
    city: '',
    district: '',
    state: '',
    country: 'India',
    latitude: null,
    longitude: null,
    readableAddress: '',
    confirmed: false,
  };
}

function mapGeolocationError(geoError) {
  if (!geoError) {
    return 'Unable to detect current location. You can enter your 6-digit PIN code or address manually.';
  }
  if (geoError.code === 1) {
    return 'Location permission was denied. Allow location access in your browser settings or enter your pickup PIN code manually.';
  }
  if (geoError.code === 2) {
    return 'GPS position is currently unavailable on this device. Please enter your 6-digit PIN code or select your area below.';
  }
  if (geoError.code === 3) {
    return 'Location detection timed out. Click Refresh Location or enter your 6-digit PIN code manually.';
  }
  return geoError.message || 'Unable to retrieve GPS coordinates.';
}

/**
 * Modern GPS Location, India 6-Digit PIN Code Auto-Fill, Address Autocomplete,
 * and Draggable Dual-Marker Map Workspace for Customer Pickup & Destination Management.
 *
 * Privacy & UX Guarantees:
 * - NEVER requests browser GPS on mount; only runs when the customer clicks "Use My Current Location".
 * - NEVER asks the customer to type manual latitude or longitude numbers.
 * - Supports multiple post-office options per 6-digit Indian PIN code while keeping house/street/landmark editable.
 */
export default function SmartAddressWorkspace({
  onPickupSaved,
  onDestinationSaved,
  compactMode = false,
}) {
  const toast = useToast();

  // --- 1. Pickup / Current Location State ---
  const [pickup, setPickup] = useState(() => buildEmptyAddress('My Pickup Location'));
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [pickupPostOffices, setPickupPostOffices] = useState([]);
  const [loadingPickupPin, setLoadingPickupPin] = useState(false);
  const [pickupPinError, setPickupPinError] = useState('');
  const [savingPickup, setSavingPickup] = useState(false);

  // --- 2. Destination Address State ---
  const [recipientName, setRecipientName] = useState('');
  const [recipientCountryCode, setRecipientCountryCode] = useState(DEFAULT_COUNTRY_CODE);
  const [recipientPhone, setRecipientPhone] = useState('');
  const [destination, setDestination] = useState(() => buildEmptyAddress('Delivery Destination'));
  const [destPostOffices, setDestPostOffices] = useState([]);
  const [loadingDestPin, setLoadingDestPin] = useState(false);
  const [destPinError, setDestPinError] = useState('');
  const [savingDest, setSavingDest] = useState(false);

  // --- 3. Destination Autocomplete Search ---
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [searchingSuggestions, setSearchingSuggestions] = useState(false);
  const searchTimerRef = useRef(null);

  // Active pin adjustment target when clicking on the map ('PICKUP' | 'DESTINATION')
  const [activeMapTarget, setActiveMapTarget] = useState('DESTINATION');

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  // --- Explicit Customer-Initiated Browser Geolocation ("Use My Current Location") ---
  const handleLocateMe = () => {
    setGpsError('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const msg = 'Browser Geolocation API is not supported on this device. Please enter your 6-digit PIN code below.';
      setGpsError(msg);
      toast.error(msg);
      return;
    }

    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        setActiveMapTarget('PICKUP');

        try {
          const rev = await customerApi.reverseGeocode(lat, lng);
          setPickup((prev) => ({
            ...prev,
            houseNumber: rev.houseNumber || prev.houseNumber,
            streetName: rev.streetName || prev.streetName,
            locality: rev.locality || prev.locality,
            landmark: rev.landmark || prev.landmark,
            postalCode: rev.pincode || prev.postalCode,
            city: rev.city || prev.city,
            district: rev.district || prev.district,
            state: rev.state || prev.state,
            country: rev.country || 'India',
            latitude: lat,
            longitude: lng,
            readableAddress: rev.formattedAddress || `${lat}, ${lng}`,
            confirmed: true,
          }));
          toast.success('Current location detected and address populated!');
        } catch {
          setPickup((prev) => ({
            ...prev,
            latitude: lat,
            longitude: lng,
            readableAddress: `Detected GPS Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
            confirmed: true,
          }));
          toast.info('GPS coordinates captured. Please fill or verify street details.');
        } finally {
          setLocatingGps(false);
        }
      },
      (err) => {
        setLocatingGps(false);
        const msg = mapGeolocationError(err);
        setGpsError(msg);
        toast.error(msg);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  };

  // --- Reverse Geocode Helper When Customer Drags Pickup or Destination Marker ---
  const applyMarkerAdjustment = async (target, coords) => {
    const { lat, lng } = coords;
    if (target === 'PICKUP') {
      setPickup((prev) => ({ ...prev, latitude: lat, longitude: lng, confirmed: false }));
      try {
        const rev = await customerApi.reverseGeocode(lat, lng);
        setPickup((prev) => ({
          ...prev,
          locality: rev.locality || prev.locality,
          streetName: rev.streetName || prev.streetName,
          postalCode: rev.pincode || prev.postalCode,
          city: rev.city || prev.city,
          district: rev.district || prev.district,
          state: rev.state || prev.state,
          country: rev.country || prev.country || 'India',
          latitude: lat,
          longitude: lng,
          readableAddress: rev.formattedAddress || prev.readableAddress,
        }));
      } catch {
        // Preserve adjusted coordinates even if reverse lookup is offline
      }
    } else {
      setDestination((prev) => ({ ...prev, latitude: lat, longitude: lng, confirmed: false }));
      try {
        const rev = await customerApi.reverseGeocode(lat, lng);
        setDestination((prev) => ({
          ...prev,
          locality: rev.locality || prev.locality,
          streetName: rev.streetName || prev.streetName,
          postalCode: rev.pincode || prev.postalCode,
          city: rev.city || prev.city,
          district: rev.district || prev.district,
          state: rev.state || prev.state,
          country: rev.country || prev.country || 'India',
          latitude: lat,
          longitude: lng,
          readableAddress: rev.formattedAddress || prev.readableAddress,
        }));
      } catch {
        // Preserve adjusted coordinates
      }
    }
  };

  // --- India 6-Digit PIN Code Lookup (Pickup & Destination) ---
  const triggerPincodeLookup = async (pinDigits, section) => {
    const setPinErr = section === 'PICKUP' ? setPickupPinError : setDestPinError;
    const setLoading = section === 'PICKUP' ? setLoadingPickupPin : setLoadingDestPin;
    const setOffices = section === 'PICKUP' ? setPickupPostOffices : setDestPostOffices;
    const setAddr = section === 'PICKUP' ? setPickup : setDestination;

    setPinErr('');
    if (!/^[1-9]\d{5}$/.test(pinDigits)) {
      setOffices([]);
      if (pinDigits.length === 6) {
        setPinErr('Invalid Indian PIN code. Must be 6 digits starting with 1–9.');
      }
      return;
    }

    setLoading(true);
    try {
      const res = await customerApi.lookupPincode(pinDigits);
      const offices = res.postOffices || [];
      setOffices(offices);
      const primary = offices[0];

      setAddr((prev) => ({
        ...prev,
        postalCode: res.pincode,
        locality: primary?.locality || primary?.name || prev.locality,
        city: res.city || primary?.city || prev.city,
        district: res.district || primary?.district || prev.district,
        state: res.state || primary?.state || prev.state,
        country: res.country || 'India',
        latitude: res.defaultLatitude ?? primary?.latitude ?? prev.latitude,
        longitude: res.defaultLongitude ?? primary?.longitude ?? prev.longitude,
        readableAddress: `${primary?.name || res.city}, ${res.district || res.city}, ${res.state} - ${res.pincode}`,
      }));
    } catch (err) {
      setOffices([]);
      setPinErr(extractErrorMessage(err, `No post office found for PIN code ${pinDigits}.`));
    } finally {
      setLoading(false);
    }
  };

  const handlePinInputChange = (rawVal, section) => {
    const digits = rawVal.replace(/\D/g, '').slice(0, 6);
    if (section === 'PICKUP') {
      setPickup((prev) => ({ ...prev, postalCode: digits }));
      setPickupPinError('');
      if (digits.length === 6) {
        triggerPincodeLookup(digits, 'PICKUP');
      } else {
        setPickupPostOffices([]);
      }
    } else {
      setDestination((prev) => ({ ...prev, postalCode: digits }));
      setDestPinError('');
      if (digits.length === 6) {
        triggerPincodeLookup(digits, 'DESTINATION');
      } else {
        setDestPostOffices([]);
      }
    }
  };

  const handleSelectPostOffice = (poName, section) => {
    const offices = section === 'PICKUP' ? pickupPostOffices : destPostOffices;
    const setAddr = section === 'PICKUP' ? setPickup : setDestination;
    const chosen = offices.find((o) => o.name === poName);
    if (!chosen) return;

    setAddr((prev) => ({
      ...prev,
      locality: chosen.locality || chosen.name,
      city: chosen.city || prev.city,
      district: chosen.district || prev.district,
      state: chosen.state || prev.state,
      latitude: chosen.latitude ?? prev.latitude,
      longitude: chosen.longitude ?? prev.longitude,
      readableAddress: `${chosen.name}, ${chosen.district || chosen.city}, ${chosen.state} - ${prev.postalCode}`,
    }));
  };

  // --- Destination Autocomplete Search ---
  const handleAutocompleteInput = (val) => {
    setSearchQuery(val);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (val.trim().length < 3) {
      setSuggestions([]);
      return;
    }
    searchTimerRef.current = setTimeout(async () => {
      setSearchingSuggestions(true);
      try {
        const list = await customerApi.autocompleteAddress(val.trim(), 'IN');
        setSuggestions(list || []);
      } catch {
        setSuggestions([]);
      } finally {
        setSearchingSuggestions(false);
      }
    }, 320);
  };

  const handlePickSuggestion = (sug) => {
    setSuggestions([]);
    setSearchQuery(sug.displayName || '');
    setActiveMapTarget('DESTINATION');
    setDestination((prev) => ({
      ...prev,
      houseNumber: sug.houseNumber || prev.houseNumber,
      streetName: sug.streetName || prev.streetName,
      locality: sug.locality || prev.locality,
      postalCode: sug.pincode || prev.postalCode,
      city: sug.city || prev.city,
      district: sug.district || prev.district,
      state: sug.state || prev.state,
      country: sug.country || 'India',
      latitude: sug.latitude,
      longitude: sug.longitude,
      readableAddress: sug.displayName,
      confirmed: false,
    }));
  };

  // --- Save Pickup Address ---
  const handleSavePickup = async () => {
    if (!pickup.city.trim() || !pickup.state.trim() || !pickup.postalCode.trim()) {
      toast.warning('Use "Use My Current Location" or enter a valid 6-digit PIN code, city, and state for Pickup.');
      return;
    }
    setSavingPickup(true);
    try {
      const saved = await customerApi.savePickupAddress({
        label: pickup.label || 'Pickup Location',
        houseNumber: pickup.houseNumber,
        streetName: pickup.streetName,
        locality: pickup.locality,
        landmark: pickup.landmark,
        city: pickup.city,
        district: pickup.district,
        state: pickup.state,
        postalCode: pickup.postalCode,
        country: pickup.country || 'India',
        latitude: pickup.latitude,
        longitude: pickup.longitude,
        addressType: 'HOME',
        isDefault: true,
      });
      setPickup((prev) => ({
        ...prev,
        latitude: saved.latitude,
        longitude: saved.longitude,
        readableAddress: `${saved.addressLine}, ${saved.city}, ${saved.state} - ${saved.postalCode}`,
        confirmed: true,
      }));
      toast.success('Pickup address saved and confirmed!');
      if (onPickupSaved) onPickupSaved(saved);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to save pickup address.'));
    } finally {
      setSavingPickup(false);
    }
  };

  // --- Save Destination Address ---
  const handleSaveDestination = async () => {
    if (!recipientName.trim()) {
      toast.warning('Please enter the recipient name for the destination address.');
      return;
    }
    const phoneCheck = validateAndFormatPhone(recipientPhone, recipientCountryCode);
    if (!phoneCheck.valid) {
      toast.warning(phoneCheck.error);
      return;
    }
    if (!destination.city.trim() || !destination.state.trim() || !destination.postalCode.trim()) {
      toast.warning('Please enter a valid 6-digit PIN code, city, and state for the destination.');
      return;
    }

    setSavingDest(true);
    try {
      const saved = await customerApi.saveDestinationAddress({
        label: `Drop – ${recipientName.trim()}`,
        recipientName: recipientName.trim(),
        recipientPhone: phoneCheck.nationalDigits,
        countryCode: recipientCountryCode,
        houseNumber: destination.houseNumber,
        streetName: destination.streetName,
        locality: destination.locality,
        landmark: destination.landmark,
        city: destination.city,
        district: destination.district,
        state: destination.state,
        postalCode: destination.postalCode,
        country: destination.country || 'India',
        latitude: destination.latitude,
        longitude: destination.longitude,
        addressType: 'OTHER',
        isDefault: false,
      });
      setDestination((prev) => ({
        ...prev,
        latitude: saved.latitude,
        longitude: saved.longitude,
        readableAddress: `${saved.addressLine}, ${saved.city}, ${saved.state} - ${saved.postalCode}`,
        confirmed: true,
      }));
      toast.success('Destination address validated and saved!');
      if (onDestinationSaved) {
        onDestinationSaved(saved, {
          recipientName: recipientName.trim(),
          recipientPhone: phoneCheck.e164,
        });
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to validate or save destination address.'));
    } finally {
      setSavingDest(false);
    }
  };

  const mapMarkers = useMemo(() => {
    const list = [];
    if (pickup.latitude != null && pickup.longitude != null) {
      list.push({
        id: 'pickup-pin',
        type: 'PICKUP',
        lat: pickup.latitude,
        lng: pickup.longitude,
        draggable: true,
        onDragEnd: (coords) => applyMarkerAdjustment('PICKUP', coords),
        title: 'Pickup Location (Drag to adjust)',
        subtitle: pickup.readableAddress || `${pickup.locality || ''} ${pickup.city || ''}`.trim(),
        meta: pickup.confirmed ? 'Pickup Confirmed' : 'Drag pin to fine-tune pickup spot',
      });
    }
    if (destination.latitude != null && destination.longitude != null) {
      list.push({
        id: 'dest-pin',
        type: 'DELIVERY',
        lat: destination.latitude,
        lng: destination.longitude,
        draggable: true,
        onDragEnd: (coords) => applyMarkerAdjustment('DESTINATION', coords),
        title: `Destination${recipientName ? `: ${recipientName}` : ''} (Drag to adjust)`,
        subtitle: destination.readableAddress || `${destination.locality || ''} ${destination.city || ''}`.trim(),
        meta: destination.confirmed ? 'Destination Confirmed' : 'Drag red pin to exact building',
      });
    }
    return list;
  }, [pickup, destination, recipientName]);

  const previewPolylines = useMemo(() => {
    if (
      pickup.latitude != null &&
      pickup.longitude != null &&
      destination.latitude != null &&
      destination.longitude != null
    ) {
      return [
        {
          id: 'pickup-dest-line',
          positions: [
            [Number(pickup.latitude), Number(pickup.longitude)],
            [Number(destination.latitude), Number(destination.longitude)],
          ],
          color: '#2563EB',
          dashed: true,
        },
      ];
    }
    return [];
  }, [pickup.latitude, pickup.longitude, destination.latitude, destination.longitude]);

  return (
    <div className="space-y-5 text-xs">
      <div className={`grid grid-cols-1 gap-5 ${compactMode ? '' : 'xl:grid-cols-2'}`}>
        {/* ==================== 1. PICKUP / LOCATE ME SECTION ==================== */}
        <div className="card-surface p-5 space-y-3.5 border-l-4 border-l-emerald-500">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Navigation className="h-4 w-4 text-emerald-600" />
                1. Pickup Location
              </h3>
              <p className="text-[11px] text-slate-500">
                Detect via browser GPS with your permission or auto-fill by 6-digit PIN code
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="locate-me-btn"
                disabled={locatingGps}
                onClick={handleLocateMe}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
              >
                {locatingGps ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Detecting GPS...
                  </>
                ) : (
                  <>
                    <Crosshair className="h-3.5 w-3.5" /> Use My Current Location
                  </>
                )}
              </button>

              {pickup.latitude != null && (
                <button
                  type="button"
                  disabled={locatingGps}
                  onClick={handleLocateMe}
                  title="Refresh detected GPS location"
                  className="btn-secondary py-2 px-2.5 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Refresh Location
                </button>
              )}
            </div>
          </div>

          {gpsError && (
            <div
              role="alert"
              className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900"
            >
              {gpsError}
            </div>
          )}

          {pickup.readableAddress && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 flex items-start justify-between gap-2">
              <div>
                <p className="font-bold text-emerald-900">Detected / Selected Pickup Address</p>
                <p className="text-[11px] text-emerald-800 mt-0.5">{pickup.readableAddress}</p>
              </div>
              {pickup.confirmed && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 shrink-0">
                  <CheckCircle2 className="h-3 w-3" /> Confirmed
                </span>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pickup-pin" className="block font-semibold text-slate-700 mb-1">
                Pickup PIN Code (6-Digit India)
              </label>
              <div className="relative">
                <input
                  id="pickup-pin"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pickup.postalCode}
                  onChange={(e) => handlePinInputChange(e.target.value, 'PICKUP')}
                  placeholder="e.g., 110001"
                  className="input-field font-mono"
                />
                {loadingPickupPin && (
                  <Loader2 className="absolute right-3 top-2.5 h-4 w-4 animate-spin text-blue-600" />
                )}
              </div>
              {pickupPinError && <p className="mt-1 text-[11px] font-medium text-rose-600">{pickupPinError}</p>}
            </div>

            {pickupPostOffices.length > 1 ? (
              <div>
                <label htmlFor="pickup-po-select" className="block font-semibold text-slate-700 mb-1">
                  Post Office / Locality ({pickupPostOffices.length} options)
                </label>
                <select
                  id="pickup-po-select"
                  value={pickup.locality}
                  onChange={(e) => handleSelectPostOffice(e.target.value, 'PICKUP')}
                  className="input-field"
                >
                  {pickupPostOffices.map((po) => (
                    <option key={po.name} value={po.name}>
                      {po.name} ({po.district || po.city})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label htmlFor="pickup-locality" className="block font-semibold text-slate-700 mb-1">
                  Area / Locality
                </label>
                <input
                  id="pickup-locality"
                  type="text"
                  value={pickup.locality}
                  onChange={(e) => setPickup({ ...pickup, locality: e.target.value })}
                  placeholder="Sector / Colony / Locality"
                  className="input-field"
                />
              </div>
            )}

            <div>
              <label htmlFor="pickup-house" className="block font-semibold text-slate-700 mb-1">
                House / Flat / Building No.
              </label>
              <input
                id="pickup-house"
                type="text"
                value={pickup.houseNumber}
                onChange={(e) => setPickup({ ...pickup, houseNumber: e.target.value })}
                placeholder="Flat 402, Tower B"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="pickup-street" className="block font-semibold text-slate-700 mb-1">
                Street / Road Name
              </label>
              <input
                id="pickup-street"
                type="text"
                value={pickup.streetName}
                onChange={(e) => setPickup({ ...pickup, streetName: e.target.value })}
                placeholder="MG Road / Main Street"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="pickup-landmark" className="block font-semibold text-slate-700 mb-1">
                Landmark (Optional)
              </label>
              <input
                id="pickup-landmark"
                type="text"
                value={pickup.landmark}
                onChange={(e) => setPickup({ ...pickup, landmark: e.target.value })}
                placeholder="Near Metro Gate 2"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="pickup-city" className="block font-semibold text-slate-700 mb-1">
                City
              </label>
              <input
                id="pickup-city"
                type="text"
                value={pickup.city}
                onChange={(e) => setPickup({ ...pickup, city: e.target.value })}
                placeholder="City"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="pickup-district" className="block font-semibold text-slate-700 mb-1">
                District
              </label>
              <input
                id="pickup-district"
                type="text"
                value={pickup.district}
                onChange={(e) => setPickup({ ...pickup, district: e.target.value })}
                placeholder="District"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="pickup-state" className="block font-semibold text-slate-700 mb-1">
                State
              </label>
              <input
                id="pickup-state"
                type="text"
                value={pickup.state}
                onChange={(e) => setPickup({ ...pickup, state: e.target.value })}
                placeholder="State"
                className="input-field"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setActiveMapTarget('PICKUP')}
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border ${
                activeMapTarget === 'PICKUP'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 text-slate-600'
              }`}
            >
              <Compass className="inline h-3.5 w-3.5 mr-1" />
              Adjust Pickup Pin on Map
            </button>

            <button
              type="button"
              disabled={savingPickup}
              onClick={handleSavePickup}
              className="btn-primary py-2 px-4 text-xs"
            >
              <Save className="h-3.5 w-3.5" />
              {savingPickup ? 'Saving Pickup...' : 'Confirm & Save Pickup Address'}
            </button>
          </div>
        </div>

        {/* ==================== 2. DESTINATION ADDRESS SECTION ==================== */}
        <div className="card-surface p-5 space-y-3.5 border-l-4 border-l-rose-500">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-rose-600" />
              2. Destination Address
            </h3>
            <p className="text-[11px] text-slate-500">
              Enter 6-digit Indian PIN code for post-office auto-fill, search autocomplete, and confirm on the map
            </p>
          </div>

          {/* Recipient Details (+91 India Default) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="dest-recipient-name" className="block font-semibold text-slate-700 mb-1">
                Recipient Name
              </label>
              <input
                id="dest-recipient-name"
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Recipient full name"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="dest-recipient-phone" className="block font-semibold text-slate-700 mb-1">
                Recipient Mobile Number
              </label>
              <PhoneCountryInput
                id="dest-recipient-phone"
                countryCode={recipientCountryCode}
                onCountryChange={setRecipientCountryCode}
                phone={recipientPhone}
                onPhoneChange={setRecipientPhone}
              />
            </div>
          </div>

          {/* Address Autocomplete Search */}
          <div className="relative">
            <label htmlFor="dest-autocomplete" className="block font-semibold text-slate-700 mb-1">
              Search Address / Area Autocomplete
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                id="dest-autocomplete"
                type="text"
                value={searchQuery}
                onChange={(e) => handleAutocompleteInput(e.target.value)}
                placeholder="Type locality, tech park, or street in India..."
                className="input-field pl-9"
              />
              {searchingSuggestions && (
                <Loader2 className="absolute right-3 top-2.5 h-4 w-4 animate-spin text-blue-600" />
              )}
            </div>

            {suggestions.length > 0 && (
              <ul
                role="listbox"
                aria-label="Destination address suggestions"
                className="absolute z-30 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl"
              >
                {suggestions.map((sug, idx) => (
                  <li key={`${sug.latitude}-${sug.longitude}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => handlePickSuggestion(sug)}
                      className="w-full px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-blue-50"
                    >
                      <p className="font-semibold text-slate-900 truncate">{sug.displayName}</p>
                      <p className="text-[10px] text-slate-500">
                        {[sug.locality, sug.city, sug.state, sug.pincode].filter(Boolean).join(' • ')}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* 6-Digit India PIN Code Auto-Fill + Multiple Post Office Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="dest-pin" className="block font-semibold text-slate-700 mb-1">
                Destination PIN Code (6-Digit India)
              </label>
              <div className="relative">
                <input
                  id="dest-pin"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={destination.postalCode}
                  onChange={(e) => handlePinInputChange(e.target.value, 'DESTINATION')}
                  placeholder="e.g., 560001"
                  className="input-field font-mono"
                />
                {loadingDestPin && (
                  <Loader2 className="absolute right-3 top-2.5 h-4 w-4 animate-spin text-blue-600" />
                )}
              </div>
              {destPinError && (
                <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600">
                  {destPinError}
                </p>
              )}
            </div>

            {destPostOffices.length > 1 ? (
              <div>
                <label htmlFor="dest-po-select" className="block font-semibold text-slate-700 mb-1">
                  Select Post Office / Locality ({destPostOffices.length} found)
                </label>
                <select
                  id="dest-po-select"
                  aria-label="Select Post Office Locality"
                  value={destination.locality}
                  onChange={(e) => handleSelectPostOffice(e.target.value, 'DESTINATION')}
                  className="input-field"
                >
                  {destPostOffices.map((po) => (
                    <option key={po.name} value={po.name}>
                      {po.name} ({po.branchType || 'Post Office'})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label htmlFor="dest-locality" className="block font-semibold text-slate-700 mb-1">
                  Area / Locality
                </label>
                <input
                  id="dest-locality"
                  type="text"
                  value={destination.locality}
                  onChange={(e) => setDestination({ ...destination, locality: e.target.value })}
                  placeholder="Locality / Area"
                  className="input-field"
                />
              </div>
            )}

            <div>
              <label htmlFor="dest-house" className="block font-semibold text-slate-700 mb-1">
                House / Flat / Building No.
              </label>
              <input
                id="dest-house"
                type="text"
                value={destination.houseNumber}
                onChange={(e) => setDestination({ ...destination, houseNumber: e.target.value })}
                placeholder="Enter exact house / flat / plot no."
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="dest-street" className="block font-semibold text-slate-700 mb-1">
                Street Name
              </label>
              <input
                id="dest-street"
                type="text"
                value={destination.streetName}
                onChange={(e) => setDestination({ ...destination, streetName: e.target.value })}
                placeholder="Enter street / cross road"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="dest-landmark" className="block font-semibold text-slate-700 mb-1">
                Landmark
              </label>
              <input
                id="dest-landmark"
                type="text"
                value={destination.landmark}
                onChange={(e) => setDestination({ ...destination, landmark: e.target.value })}
                placeholder="Opposite City Mall / Temple"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="dest-city" className="block font-semibold text-slate-700 mb-1">
                City
              </label>
              <input
                id="dest-city"
                type="text"
                value={destination.city}
                onChange={(e) => setDestination({ ...destination, city: e.target.value })}
                placeholder="City"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="dest-district" className="block font-semibold text-slate-700 mb-1">
                District
              </label>
              <input
                id="dest-district"
                type="text"
                value={destination.district}
                onChange={(e) => setDestination({ ...destination, district: e.target.value })}
                placeholder="District"
                className="input-field"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="dest-state" className="block font-semibold text-slate-700 mb-1">
                  State
                </label>
                <input
                  id="dest-state"
                  type="text"
                  value={destination.state}
                  onChange={(e) => setDestination({ ...destination, state: e.target.value })}
                  placeholder="State"
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="dest-country" className="block font-semibold text-slate-700 mb-1">
                  Country
                </label>
                <input
                  id="dest-country"
                  type="text"
                  value={destination.country}
                  onChange={(e) => setDestination({ ...destination, country: e.target.value })}
                  className="input-field"
                />
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            Note: A PIN code identifies post-office zones—always enter exact house/flat, street, and landmark manually.
          </p>

          {destination.readableAddress && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/60 px-3.5 py-2 flex items-start justify-between gap-2">
              <div>
                <p className="font-bold text-rose-900">Selected Destination Preview</p>
                <p className="text-[11px] text-rose-800">{destination.readableAddress}</p>
              </div>
              {destination.confirmed && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 shrink-0">
                  <CheckCircle2 className="h-3 w-3" /> Confirmed
                </span>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setActiveMapTarget('DESTINATION')}
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border ${
                activeMapTarget === 'DESTINATION'
                  ? 'border-rose-600 bg-rose-50 text-rose-800'
                  : 'border-slate-200 text-slate-600'
              }`}
            >
              <MapPin className="inline h-3.5 w-3.5 mr-1" />
              Adjust Destination Pin on Map
            </button>

            <button
              type="button"
              disabled={savingDest}
              onClick={handleSaveDestination}
              className="btn-primary py-2 px-4 text-xs"
            >
              <Save className="h-3.5 w-3.5" />
              {savingDest ? 'Validating & Saving...' : 'Confirm & Save Destination'}
            </button>
          </div>
        </div>
      </div>

      {/* ==================== 3. INTERACTIVE DUAL-MARKER CONFIRMATION MAP ==================== */}
      <div className="card-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Interactive Pickup (P) &amp; Destination (D) Map
            </h4>
            <p className="text-[11px] text-slate-500">
              Drag the green Pickup (P) or red Destination (D) marker—or click anywhere on the map to place the{' '}
              <strong>{activeMapTarget === 'PICKUP' ? 'Pickup' : 'Destination'}</strong> pin.
            </p>
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-bold text-emerald-800">
              <span className="h-2 w-2 rounded-full bg-emerald-600" /> P = Pickup
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 font-bold text-rose-800">
              <span className="h-2 w-2 rounded-full bg-rose-600" /> D = Destination
            </span>
          </div>
        </div>

        <LiveMap
          markers={mapMarkers}
          polylines={previewPolylines}
          heightClass="h-72"
          onMapClick={(coords) => applyMarkerAdjustment(activeMapTarget, coords)}
        />
      </div>
    </div>
  );
}
