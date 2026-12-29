import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';

const LocationContext = createContext(null);

export const PRESET_CITIES = [
    { name: 'Chennai',         latitude: 13.0827, longitude: 80.2707 },
    { name: 'Coimbatore',      latitude: 11.0168, longitude: 76.9558 },
    { name: 'Madurai',         latitude: 9.9252,  longitude: 78.1198 },
    { name: 'Tiruchirappalli', latitude: 10.7905, longitude: 78.7047 },
    { name: 'Salem',           latitude: 11.6643, longitude: 78.1460 },
    { name: 'Tirunelveli',     latitude: 8.7139,  longitude: 77.7567 },
    { name: 'Erode',           latitude: 11.3410, longitude: 77.7172 },
    { name: 'Vellore',         latitude: 12.9165, longitude: 79.1325 },
    { name: 'Thanjavur',       latitude: 10.7870, longitude: 79.1378 },
    { name: 'Thoothukudi',     latitude: 8.7642,  longitude: 78.1348 }
];

function getInitialLocationState() {
    try {
        const savedStatus = localStorage.getItem('bylot_location_status');
        const savedCoords = localStorage.getItem('bylot_coords');
        const savedCity   = localStorage.getItem('bylot_manual_city');

        if (savedStatus === 'granted' && savedCoords) {
            return {
                coords: JSON.parse(savedCoords),
                status: 'granted',
                cityName: 'GPS Location',
                loading: false
            };
        }

        if (savedStatus === 'manual' && savedCoords && savedCity) {
            return {
                coords: JSON.parse(savedCoords),
                status: 'manual',
                cityName: savedCity,
                loading: false
            };
        }

        if (savedStatus === 'denied') {
            return {
                coords: null,
                status: 'denied',
                cityName: '',
                loading: false
            };
        }
    } catch {
        // Fall back to prompt
    }

    return {
        coords: null,
        status: 'prompt',
        cityName: '',
        loading: false
    };
}

export const LocationProvider = ({ children }) => {
    const [locationState, setLocationState] = useState(getInitialLocationState);

    const requestLocation = useCallback(() => {
        setLocationState((prev) => ({ ...prev, loading: true }));

        if (!navigator.geolocation) {
            setLocationState({
                coords: null,
                status: 'denied',
                cityName: '',
                loading: false
            });
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (position) => {
                const newCoords = {
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude
                };
                setLocationState({
                    coords: newCoords,
                    status: 'granted',
                    cityName: 'GPS Location',
                    loading: false
                });
                localStorage.setItem('bylot_location_status', 'granted');
                localStorage.setItem('bylot_coords', JSON.stringify(newCoords));
                localStorage.removeItem('bylot_manual_city');
            },
            () => {
                setLocationState({
                    coords: null,
                    status: 'denied',
                    cityName: '',
                    loading: false
                });
                localStorage.setItem('bylot_location_status', 'denied');
            },
            { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
        );
    }, []);

    const setManualLocation = useCallback((city) => {
        const newCoords = { latitude: city.latitude, longitude: city.longitude };
        setLocationState({
            coords: newCoords,
            status: 'manual',
            cityName: city.name,
            loading: false
        });
        localStorage.setItem('bylot_location_status', 'manual');
        localStorage.setItem('bylot_coords', JSON.stringify(newCoords));
        localStorage.setItem('bylot_manual_city', city.name);
    }, []);

    useEffect(() => {
        const savedStatus = localStorage.getItem('bylot_location_status');
        if (!savedStatus && typeof navigator !== 'undefined' && navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    const newCoords = {
                        latitude: position.coords.latitude,
                        longitude: position.coords.longitude
                    };
                    setLocationState({
                        coords: newCoords,
                        status: 'granted',
                        cityName: 'GPS Location',
                        loading: false
                    });
                    localStorage.setItem('bylot_location_status', 'granted');
                    localStorage.setItem('bylot_coords', JSON.stringify(newCoords));
                    localStorage.removeItem('bylot_manual_city');
                },
                () => {
                    setLocationState({
                        coords: null,
                        status: 'denied',
                        cityName: '',
                        loading: false
                    });
                    localStorage.setItem('bylot_location_status', 'denied');
                },
                { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
            );
        }
    }, []);

    const value = useMemo(() => ({
        coords: locationState.coords,
        status: locationState.status,
        loading: locationState.loading,
        cityName: locationState.cityName,
        requestLocation,
        setManualLocation
    }), [locationState.coords, locationState.status, locationState.loading, locationState.cityName, requestLocation, setManualLocation]);

    return (
        <LocationContext.Provider value={value}>
            {children}
        </LocationContext.Provider>
    );
};

export const useLocation = () => {
    const context = useContext(LocationContext);
    if (!context) throw new Error('useLocation must be used within a LocationProvider');
    return context;
};
