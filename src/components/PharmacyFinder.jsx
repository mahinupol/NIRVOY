import React, { useState, useEffect } from 'react';
import { MapPin, Phone, Clock, ShoppingCart, CheckCircle2, Navigation, Sparkles } from 'lucide-react';
import { PHARMACIES } from '../data/pharmacyData';
import { BANGLADESHI_MEDICINES } from '../data/medicinesData';
import confetti from 'canvas-confetti';

export default function PharmacyFinder() {
  const [selectedMedicine, setSelectedMedicine] = useState('Napa Extra');
  const [selectedArea, setSelectedArea] = useState('All');
  const [radiusKm, setRadiusKm] = useState(20);
  const [userCoords, setUserCoords] = useState(null);
  const [locationError, setLocationError] = useState('');
  const [livePharmacies, setLivePharmacies] = useState([]);
  const [loadingLive, setLoadingLive] = useState(false);
  const [orderModal, setOrderModal] = useState(null);
  const [orderConfirmed, setOrderConfirmed] = useState(false);

  const areaCoords = {
    'Dhanmondi, Dhaka': { lat: 23.7461, lng: 90.3742 },
    'Gulshan, Dhaka': { lat: 23.7925, lng: 90.4078 },
    'Mirpur, Dhaka': { lat: 23.8223, lng: 90.3654 },
    'Uttara, Dhaka': { lat: 23.8759, lng: 90.3795 }
  };

  const getDistanceKm = (lat1, lon1, lat2, lon2) => {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const handleUseMyLocation = () => {
    setLocationError('');
    if (!navigator.geolocation) {
      setLocationError('Geolocation not supported by browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        setLocationError('Location permission denied. Allow location in browser.');
      }
    );
  };

  const mapQuery = userCoords
    ? `${userCoords.lat},${userCoords.lng}`
    : `pharmacy in ${selectedArea === 'All' ? 'Dhaka, Bangladesh' : selectedArea}`;
  const mapEmbedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
  const googleMapsDirectUrl = userCoords
    ? `https://www.google.com/maps/search/pharmacy/@${userCoords.lat},${userCoords.lng},15z`
    : `https://www.google.com/maps/search/${encodeURIComponent(mapQuery)}`;

  const areas = ['All', 'Dhanmondi, Dhaka', 'Gulshan, Dhaka', 'Mirpur, Dhaka', 'Uttara, Dhaka'];

  useEffect(() => {
    const center = userCoords || (selectedArea !== 'All' ? areaCoords[selectedArea] : { lat: 23.8103, lng: 90.4125 });
    if (!center) return;

    const radiusMeters = radiusKm === 'All' ? 50000 : Number(radiusKm) * 1000;
    const query = `[out:json][timeout:15];(node["amenity"="pharmacy"](around:${radiusMeters},${center.lat},${center.lng});way["amenity"="pharmacy"](around:${radiusMeters},${center.lat},${center.lng}););out center 30;`;

    let cancelled = false;
    setLoadingLive(true);

    const fetchOverpass = async () => {
      const endpoints = [
        `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`,
        `https://overpass.kumi.systems/api/interpreter?data=${encodeURIComponent(query)}`
      ];
      for (const url of endpoints) {
        try {
          const res = await fetch(url);
          if (!res.ok) continue;
          const data = await res.json();
          if (data && Array.isArray(data.elements)) return data;
        } catch {
          // try next mirror
        }
      }
      return null;
    };

    fetchOverpass()
      .then(data => {
        if (cancelled) return;
        if (!data) {
          setLoadingLive(false);
          return;
        }
        const items = (data.elements || [])
          .map((el, idx) => {
            const tags = el.tags || {};
            const lat = el.lat ?? el.center?.lat;
            const lng = el.lon ?? el.center?.lon;
            if (!lat || !lng) return null;
            const dist = getDistanceKm(center.lat, center.lng, lat, lng);
            return {
              id: `osm-${el.id || idx}`,
              name: tags.name || tags['name:en'] || tags['name:bn'] || 'Local Pharmacy',
              area: tags['addr:suburb'] || tags['addr:street'] || (selectedArea === 'All' ? 'Nearby' : selectedArea),
              address: [tags['addr:housenumber'], tags['addr:street'], tags['addr:suburb'], tags['addr:city']].filter(Boolean).join(', ') || 'See on Google Maps',
              phone: tags.phone || tags['contact:phone'] || '',
              website: tags.website || tags['contact:website'] || '',
              open24Hours: tags.opening_hours === '24/7',
              lat,
              lng,
              computedDist: dist,
              distance: `${dist.toFixed(1)} km`,
              stock: {}
            };
          })
          .filter(Boolean)
          .sort((a, b) => a.computedDist - b.computedDist);

        setLivePharmacies(items);
        setLoadingLive(false);
      })
      .catch(() => {
        if (!cancelled) setLoadingLive(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userCoords, selectedArea, radiusKm]);

  const baseList = livePharmacies.length > 0 ? livePharmacies : PHARMACIES;
  const filteredPharmacies = baseList.filter(ph => {
    if (livePharmacies.length === 0 && selectedArea !== 'All' && ph.area !== selectedArea) return false;
    return true;
  })
    .map(ph => {
      if (ph.computedDist !== undefined) return ph;
      if (!userCoords) return ph;
      const coords = ph.lat && ph.lng ? { lat: ph.lat, lng: ph.lng } : areaCoords[ph.area];
      const computedDist = coords ? getDistanceKm(userCoords.lat, userCoords.lng, coords.lat, coords.lng) : null;
      return {
        ...ph,
        computedDist,
        distance: computedDist !== null ? `${computedDist.toFixed(1)} km` : ph.distance
      };
    })
    .filter(ph => {
      if (!userCoords || radiusKm === 'All') return true;
      return ph.computedDist === null || ph.computedDist <= Number(radiusKm);
    })
    .sort((a, b) => (a.computedDist ?? 999) - (b.computedDist ?? 999));

  const handleOrder = (pharmacy, medName, medData) => {
    setOrderModal({ pharmacy, medName, medData });
    setOrderConfirmed(false);
  };

  const handleConfirmOrder = () => {
    setOrderConfirmed(true);
    confetti({
      particleCount: 50,
      spread: 60,
      origin: { y: 0.6 }
    });
    setTimeout(() => {
      setOrderModal(null);
      setOrderConfirmed(false);
    }, 2000);
  };

  return (
    <div style={{ padding: '8px 0 36px' }}>
      <div className="container-max">
        {/* Module Header */}
        <div style={{ textAlign: 'center', marginBottom: '20px' }}>
          <h2 style={{ fontSize: '1.6rem', color: '#0f172a', marginBottom: '4px', letterSpacing: '-0.02em' }}>
            নিকটস্থ ফার্মেসি ও ঔষধ স্টক (Pharmacy Finder)
          </h2>
          <p style={{ color: '#64748b', fontSize: '0.88rem', maxWidth: '540px', margin: '0 auto' }}>
            নিকটস্থ ফার্মেসিতে প্রেসক্রিপশনের ঔষধের প্রাপ্যতা ও বিকল্প জেনেরিক ঔষধের তথ্য।
          </p>
        </div>

        {/* Filter Controls Bar */}
        <div className="clean-card" style={{
          padding: '16px 20px',
          background: '#ffffff',
          borderRadius: '14px',
          marginBottom: '20px',
          display: 'flex',
          gap: '14px',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', flex: 1 }}>
            <div>
              <label style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '3px' }}>
                Area / Location (এলাকা):
              </label>
              <select
                value={selectedArea}
                onChange={(e) => setSelectedArea(e.target.value)}
                style={{
                  padding: '7px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.82rem',
                  color: '#0f172a',
                  background: '#f8fafc',
                  cursor: 'pointer'
                }}
              >
                {areas.map(a => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '3px' }}>
                Range (দূরত্ব):
              </label>
              <select
                value={radiusKm}
                onChange={(e) => setRadiusKm(e.target.value === 'All' ? 'All' : Number(e.target.value))}
                style={{
                  padding: '7px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  color: '#0f172a',
                  background: '#f8fafc',
                  cursor: 'pointer'
                }}
              >
                <option value={5}>Within 5 KM</option>
                <option value={10}>Within 10 KM</option>
                <option value={20}>Within 20 KM</option>
                <option value={50}>Within 50 KM</option>
                <option value="All">All Distances</option>
              </select>
            </div>
          </div>

          <div style={{
            background: '#f0fdf4',
            border: '1px solid #bbf7d0',
            padding: '6px 12px',
            borderRadius: '999px',
            fontSize: '0.78rem',
            color: '#166534',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '5px'
          }}>
            <Navigation size={14} color="#059669" />
            <span>{radiusKm === 'All' ? 'Live GPS Radar • All' : `Live GPS Radar • Within ${radiusKm} KM`}</span>
          </div>
        </div>

        {/* Compact Google Map for Nearby Pharmacies */}
        <div className="clean-card" style={{
          background: '#ffffff',
          borderRadius: '14px',
          padding: '12px',
          marginBottom: '20px',
          border: '1px solid #e2e8f0'
        }}>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '8px',
            flexWrap: 'wrap',
            gap: '8px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>
              <MapPin size={16} color="#059669" />
              <span>Nearby Pharmacies Map ({userCoords ? 'My Location' : (selectedArea === 'All' ? 'Dhaka' : selectedArea)})</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <a
                href={googleMapsDirectUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  padding: '5px 10px',
                  borderRadius: '8px',
                  border: '1px solid #bbf7d0',
                  background: '#f0fdf4',
                  color: '#166534',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  textDecoration: 'none'
                }}
              >
                Open in Google Maps ↗
              </a>
              <button
                type="button"
                onClick={handleUseMyLocation}
                style={{
                  padding: '5px 10px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#f8fafc',
                  color: '#0f172a',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <Navigation size={13} color="#059669" />
                <span>Use My Location</span>
              </button>
            </div>
          </div>
          {locationError && (
            <div style={{ fontSize: '0.75rem', color: '#dc2626', marginBottom: '6px' }}>
              {locationError}
            </div>
          )}
          <iframe
            title="Nearby Pharmacies Google Map"
            src={mapEmbedUrl}
            style={{
              width: '100%',
              height: '260px',
              border: 0,
              borderRadius: '10px',
              display: 'block'
            }}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>

        {/* Pharmacy Cards Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
          {filteredPharmacies.map(pharmacy => {
            const medStock = pharmacy.inventory[selectedMedicine] || { status: 'out_of_stock', stock: 'Out of Stock', price: 0 };
            const isAvailable = medStock.status === 'available';
            const isLow = medStock.status === 'low';

            return (
              <div
                key={pharmacy.id}
                className="clean-card"
                style={{
                  padding: '18px',
                  background: '#ffffff',
                  borderRadius: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between'
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '6px' }}>
                    <h3 style={{ fontSize: '1.05rem', color: '#0f172a', margin: 0, fontWeight: 700 }}>
                      {pharmacy.name}
                    </h3>
                    <span style={{
                      background: '#fef3c7',
                      color: '#b45309',
                      padding: '2px 6px',
                      borderRadius: '999px',
                      fontSize: '0.72rem',
                      fontWeight: 700
                    }}>
                      ★ {pharmacy.rating}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.75rem', color: '#64748b', marginBottom: '3px' }}>
                    <MapPin size={13} color="#0284c7" />
                    <span>{pharmacy.address} ({pharmacy.distanceKm} km away)</span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.75rem', color: '#64748b', marginBottom: '12px' }}>
                    <Clock size={13} color="#059669" />
                    <span>{pharmacy.openHours}</span>
                  </div>

                  {/* Stock Status Box */}
                  <div style={{
                    background: isAvailable ? '#f0fdf4' : isLow ? '#fefce8' : '#fef2f2',
                    border: '1px solid',
                    borderColor: isAvailable ? '#bbf7d0' : isLow ? '#fef08a' : '#fecaca',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    marginBottom: '12px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                      <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0f172a' }}>{selectedMedicine}</span>
                      <span style={{
                        background: isAvailable ? '#059669' : isLow ? '#d97706' : '#e11d48',
                        color: '#ffffff',
                        padding: '1px 6px',
                        borderRadius: '999px',
                        fontSize: '0.68rem',
                        fontWeight: 700
                      }}>
                        {isAvailable ? '✓ In Stock' : isLow ? '⚠️ Low Stock' : '✕ Out of Stock'}
                      </span>
                    </div>

                    <div style={{ fontSize: '0.75rem', color: '#475569' }}>
                      Stock: <strong>{medStock.stock}</strong> • Price: <strong>৳ {medStock.price}</strong> / unit
                    </div>

                    {medStock.substitute && (
                      <div style={{
                        marginTop: '6px',
                        paddingTop: '6px',
                        borderTop: '1px dashed #cbd5e1',
                        fontSize: '0.73rem',
                        color: '#0369a1',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}>
                        <Sparkles size={12} />
                        <span>Generic Substitute: <strong>{medStock.substitute} (একই কার্যকারিতা)</strong></span>
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
                  <a
                    href={`tel:${pharmacy.phone}`}
                    className="btn-outline"
                    style={{ flex: 1, padding: '7px 10px', fontSize: '0.78rem', textAlign: 'center' }}
                  >
                    <Phone size={13} />
                    <span>Call Store</span>
                  </a>

                  <button
                    onClick={() => handleOrder(pharmacy, selectedMedicine, medStock)}
                    disabled={!isAvailable && !isLow}
                    className="btn-primary"
                    style={{
                      flex: 1.2,
                      padding: '7px 10px',
                      fontSize: '0.78rem',
                      opacity: (!isAvailable && !isLow) ? 0.5 : 1,
                      cursor: (!isAvailable && !isLow) ? 'not-allowed' : 'pointer'
                    }}
                  >
                    <ShoppingCart size={13} />
                    <span>Order Delivery</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Modal */}
        {orderModal && (
          <div style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '20px'
          }}>
            <div className="clean-card" style={{
              background: '#ffffff',
              maxWidth: '420px',
              width: '100%',
              padding: '24px',
              borderRadius: '16px',
              textAlign: 'center'
            }}>
              {!orderConfirmed ? (
                <>
                  <div style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    background: '#e0f2fe',
                    color: '#0284c7',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 12px'
                  }}>
                    <ShoppingCart size={24} />
                  </div>
                  <h3 style={{ fontSize: '1.15rem', color: '#0f172a', marginBottom: '6px', fontWeight: 700 }}>
                    Confirm Home Delivery Order
                  </h3>
                  <p style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: '14px' }}>
                    Requesting delivery for <strong>{orderModal.medName}</strong> from <strong>{orderModal.pharmacy.name}</strong>.
                  </p>

                  <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '10px', textAlign: 'left', fontSize: '0.8rem', marginBottom: '16px' }}>
                    <div>Medicine: <strong>{orderModal.medName}</strong></div>
                    <div>Price: <strong>৳ {orderModal.medData.price}</strong></div>
                    <div>Delivery Fee: <strong>৳ 40</strong> (Est: 30 minutes)</div>
                  </div>

                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button
                      onClick={() => setOrderModal(null)}
                      className="btn-outline"
                      style={{ flex: 1 }}
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleConfirmOrder}
                      className="btn-primary"
                      style={{ flex: 1 }}
                    >
                      Confirm Order
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    background: '#dcfce7',
                    color: '#15803d',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 12px'
                  }}>
                    <CheckCircle2 size={28} />
                  </div>
                  <h3 style={{ fontSize: '1.15rem', color: '#15803d', marginBottom: '6px', fontWeight: 700 }}>
                    Order Placed Successfully! 🎉
                  </h3>
                  <p style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    Pharmacy delivery rider is on the way.
                  </p>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
