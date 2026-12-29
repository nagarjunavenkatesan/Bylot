/**
 * Service Regions & Canonical India States Dataset for Bylot
 * Bylot marketplace service is currently active exclusively in Tamil Nadu.
 */

const INDIA_STATES = [
  { code: 'AP', name: 'Andhra Pradesh', type: 'state' },
  { code: 'AR', name: 'Arunachal Pradesh', type: 'state' },
  { code: 'AS', name: 'Assam', type: 'state' },
  { code: 'BR', name: 'Bihar', type: 'state' },
  { code: 'CG', name: 'Chhattisgarh', type: 'state' },
  { code: 'GA', name: 'Goa', type: 'state' },
  { code: 'GJ', name: 'Gujarat', type: 'state' },
  { code: 'HR', name: 'Haryana', type: 'state' },
  { code: 'HP', name: 'Himachal Pradesh', type: 'state' },
  { code: 'JH', name: 'Jharkhand', type: 'state' },
  { code: 'KA', name: 'Karnataka', type: 'state' },
  { code: 'KL', name: 'Kerala', type: 'state' },
  { code: 'MP', name: 'Madhya Pradesh', type: 'state' },
  { code: 'MH', name: 'Maharashtra', type: 'state' },
  { code: 'MN', name: 'Manipur', type: 'state' },
  { code: 'ML', name: 'Meghalaya', type: 'state' },
  { code: 'MZ', name: 'Mizoram', type: 'state' },
  { code: 'NL', name: 'Nagaland', type: 'state' },
  { code: 'OD', name: 'Odisha', type: 'state' },
  { code: 'PB', name: 'Punjab', type: 'state' },
  { code: 'RJ', name: 'Rajasthan', type: 'state' },
  { code: 'SK', name: 'Sikkim', type: 'state' },
  { code: 'TN', name: 'Tamil Nadu', type: 'state' },
  { code: 'TS', name: 'Telangana', type: 'state' },
  { code: 'TR', name: 'Tripura', type: 'state' },
  { code: 'UP', name: 'Uttar Pradesh', type: 'state' },
  { code: 'UK', name: 'Uttarakhand', type: 'state' },
  { code: 'WB', name: 'West Bengal', type: 'state' }
];

const INDIA_UNION_TERRITORIES = [
  { code: 'AN', name: 'Andaman and Nicobar Islands', type: 'union_territory' },
  { code: 'CH', name: 'Chandigarh', type: 'union_territory' },
  { code: 'DN', name: 'Dadra and Nagar Haveli and Daman and Diu', type: 'union_territory' },
  { code: 'DL', name: 'Delhi', type: 'union_territory' },
  { code: 'JK', name: 'Jammu and Kashmir', type: 'union_territory' },
  { code: 'LA', name: 'Ladakh', type: 'union_territory' },
  { code: 'LD', name: 'Lakshadweep', type: 'union_territory' },
  { code: 'PY', name: 'Puducherry', type: 'union_territory' }
];

const ALL_INDIA_REGIONS = [...INDIA_STATES, ...INDIA_UNION_TERRITORIES];

// Active Bylot service region(s) — Tamil Nadu only
const SERVICE_REGIONS = [
  { code: 'TN', name: 'Tamil Nadu', type: 'state' }
];

const SERVICE_STATES = SERVICE_REGIONS;

// Fast normalized lookup for all India regions
const NORM_LOOKUP = new Map();

ALL_INDIA_REGIONS.forEach((region) => {
  const normCode = region.code.trim().toUpperCase();
  const normName = region.name.trim().toLowerCase();
  NORM_LOOKUP.set(normCode, region);
  NORM_LOOKUP.set(normName, region);
  if (region.code === 'TN') NORM_LOOKUP.set('tamilnadu', region);
  if (region.code === 'WB') NORM_LOOKUP.set('westbengal', region);
  if (region.code === 'UP') NORM_LOOKUP.set('uttarpradesh', region);
  if (region.code === 'MP') NORM_LOOKUP.set('madhyapradesh', region);
  if (region.code === 'AP') NORM_LOOKUP.set('andhra', region);
  if (region.code === 'HP') NORM_LOOKUP.set('himachal', region);
  if (region.code === 'DL') NORM_LOOKUP.set('nct of delhi', region);
  if (region.code === 'DN') NORM_LOOKUP.set('daman and diu', region);
  if (region.code === 'JK') NORM_LOOKUP.set('j&k', region);
});

// Active service-only lookup (Tamil Nadu only)
const SERVICE_LOOKUP = new Map();
SERVICE_REGIONS.forEach((region) => {
  SERVICE_LOOKUP.set(region.code.trim().toUpperCase(), region);
  SERVICE_LOOKUP.set(region.name.trim().toLowerCase(), region);
  if (region.code === 'TN') SERVICE_LOOKUP.set('tamilnadu', region);
});

// Curated districts / cities across Tamil Nadu
const DISTRICTS_MAP = {
  TN: [
    'Chennai',
    'Coimbatore',
    'Madurai',
    'Tiruchirappalli',
    'Salem',
    'Tirunelveli',
    'Erode',
    'Vellore',
    'Thanjavur',
    'Dindigul',
    'Thoothukudi',
    'Kanchipuram',
    'Cuddalore',
    'Karur',
    'Namakkal',
    'Tiruppur',
    'Krishnagiri',
    'Kanyakumari',
    'Virudhunagar',
    'Sivaganga',
    'Ramanathapuram',
    'Nagapattinam',
    'Villupuram',
    'Pudukkottai',
    'Theni',
    'Chengalpattu',
    'Tiruvallur',
    'Tiruvannamalai',
    'Ranipet',
    'Dharmapuri',
    'Other'
  ]
};

function isValidStateOrUT(input) {
  if (!input || typeof input !== 'string') return false;
  const clean = input.trim().toLowerCase();
  return NORM_LOOKUP.has(clean) || NORM_LOOKUP.has(input.trim().toUpperCase());
}

function isServiceAvailableState(input) {
  if (!input || typeof input !== 'string') return false;
  const clean = input.trim().toLowerCase();
  return SERVICE_LOOKUP.has(clean) || SERVICE_LOOKUP.has(input.trim().toUpperCase());
}

function resolveCanonicalState(input) {
  if (!input || typeof input !== 'string') return null;
  const clean = input.trim().toLowerCase();
  const found = NORM_LOOKUP.get(clean) || NORM_LOOKUP.get(input.trim().toUpperCase());
  return found ? found.name : null;
}

function resolveServiceState(input) {
  if (!input || typeof input !== 'string') return null;
  const clean = input.trim().toLowerCase();
  const found = SERVICE_LOOKUP.get(clean) || SERVICE_LOOKUP.get(input.trim().toUpperCase());
  return found ? found.name : null;
}

function getRegionDetails(input) {
  if (!input || typeof input !== 'string') return null;
  const clean = input.trim().toLowerCase();
  return SERVICE_LOOKUP.get(clean) || SERVICE_LOOKUP.get(input.trim().toUpperCase()) || null;
}

function getDistrictsForRegion(input) {
  const region = getRegionDetails(input);
  if (!region) return [];
  return DISTRICTS_MAP[region.code] || [];
}

module.exports = {
  INDIA_STATES,
  INDIA_UNION_TERRITORIES,
  ALL_INDIA_REGIONS,
  SERVICE_STATES,
  SERVICE_REGIONS,
  isValidStateOrUT,
  isServiceAvailableState,
  resolveCanonicalState,
  resolveServiceState,
  getRegionDetails,
  getDistrictsForRegion
};
