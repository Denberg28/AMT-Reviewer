export const SUBJECT_CATEGORIES = [
  {
    id: 'core',
    name: 'Core Subjects',
    subtitle: 'Foundational AMT Licensure Subjects',
    typicalItemsLabel: '30 items per subject',
    typicalTimeLabel: '~1 hour per subject',
    defaultOfficialItems: 30,
    defaultTimeMinutes: 60,
  },
  {
    id: 'rating',
    name: 'Rating Subjects',
    subtitle: 'Specialized Airframe & Powerplant Ratings',
    typicalItemsLabel: '50 items per subject',
    typicalTimeLabel: '~1 to 1.5 hours per subject',
    defaultOfficialItems: 50,
    defaultTimeMinutes: 90,
  },
];

export const SUBJECTS = [
  {
    id: 'air-law',
    name: 'Air Law & Airworthiness',
    shortName: 'Air Law',
    category: 'core',
    officialItemCount: 30,
    officialTimeMinutes: 60,
    timeAllocationLabel: '~1 hour',
    minTimeMinutes: 60,
    maxTimeMinutes: 60,
    description: 'PCAR regulations, AMT privileges and limitations, Airworthiness Directives, certificates, and maintenance documentation.',
  },
  {
    id: 'natural-science',
    name: 'Natural Science & Aircraft General Knowledge',
    shortName: 'Natural Science',
    category: 'core',
    officialItemCount: 30,
    officialTimeMinutes: 60,
    timeAllocationLabel: '~1 hour',
    minTimeMinutes: 60,
    maxTimeMinutes: 60,
    description: 'Aerodynamic fundamentals, ISA atmosphere, basic electricity, weight & balance calculations, and applied physics.',
  },
  {
    id: 'aircraft-engineering',
    name: 'Aircraft Engineering',
    shortName: 'Engineering',
    category: 'core',
    officialItemCount: 30,
    officialTimeMinutes: 60,
    timeAllocationLabel: '~1 hour',
    minTimeMinutes: 60,
    maxTimeMinutes: 60,
    description: 'Structural loads and stresses, flight stability, aerospace metallurgy, semi-monocoque design, and high-speed flight.',
  },
  {
    id: 'aircraft-maintenance',
    name: 'Aircraft Maintenance',
    shortName: 'Maintenance',
    category: 'core',
    officialItemCount: 30,
    officialTimeMinutes: 60,
    timeAllocationLabel: '~1 hour',
    minTimeMinutes: 60,
    maxTimeMinutes: 60,
    description: 'Precision tooling, torque formulas, NDT inspections, safety wiring, corrosion control, and standard fluid lines.',
  },
  {
    id: 'human-performance',
    name: 'Human Performance',
    shortName: 'Human Perf.',
    category: 'core',
    officialItemCount: 30,
    officialTimeMinutes: 60,
    timeAllocationLabel: '~1 hour',
    minTimeMinutes: 60,
    maxTimeMinutes: 60,
    description: 'Dirty Dozen human factors, Swiss Cheese & SHELL models, fatigue and shift handovers, and maintenance error management.',
  },
  {
    id: 'airframe',
    name: 'Airframe',
    shortName: 'Airframe',
    category: 'rating',
    officialItemCount: 50,
    officialTimeMinutes: 90,
    timeAllocationLabel: '~1 to 1.5 hours',
    minTimeMinutes: 60,
    maxTimeMinutes: 90,
    description: 'Hydraulic systems, sheet metal riveting, oleo landing gear struts, flight control rigging, and cabin pressurization.',
  },
  {
    id: 'powerplant',
    name: 'Powerplant',
    shortName: 'Powerplant',
    category: 'rating',
    officialItemCount: 50,
    officialTimeMinutes: 90,
    timeAllocationLabel: '~1 to 1.5 hours',
    minTimeMinutes: 60,
    maxTimeMinutes: 90,
    description: 'Reciprocating and turbine engines, ignition & starting, fuel metering, propellers, lubrication, electrical, and inspection.',
  },
];

export function getSubjectById(id) {
  return SUBJECTS.find((s) => s.id === id) || null;
}

export function resolveSubjectId(input) {
  if (!input) return null;
  const cleaned = String(input).trim().toLowerCase();
  if (!cleaned) return null;
  const exact = SUBJECTS.find(
    (s) =>
      s.id === cleaned ||
      s.name.toLowerCase() === cleaned ||
      s.shortName.toLowerCase() === cleaned
  );
  if (exact) return exact.id;
  // Partial / alias matching for user spreadsheets
  const aliasMap = {
    'air law': 'air-law',
    'airworthiness': 'air-law',
    'natural science': 'natural-science',
    'aircraft general knowledge': 'natural-science',
    'general': 'natural-science',
    'engineering': 'aircraft-engineering',
    'maintenance': 'aircraft-maintenance',
    'human factors': 'human-performance',
    'human performance': 'human-performance',
    'airframe': 'airframe',
    'powerplant': 'powerplant',
  };
  for (const [alias, id] of Object.entries(aliasMap)) {
    if (cleaned.includes(alias)) return id;
  }
  return null;
}

export function getCategoryById(id) {
  return SUBJECT_CATEGORIES.find((c) => c.id === id) || null;
}
