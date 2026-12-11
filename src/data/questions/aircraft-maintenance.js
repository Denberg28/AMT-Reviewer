export const aircraftMaintenanceQuestions = [
  {
    id: 'AM-001',
    subjectId: 'aircraft-maintenance',
    topic: 'Torque Wrench Calculations',
    reference: 'AC 43.13-1B Chapter 7 — Standard Practices',
    question: 'A fastener requires 120 in-lbs of actual torque. You use a torque wrench with a 10-inch lever length (L) and a 2-inch straight crowfoot extension (E) aligned with the handle. What dial reading should you set on the torque wrench?',
    choices: [
      '100 in-lbs',
      '120 in-lbs',
      '144 in-lbs',
      '96 in-lbs',
    ],
    correctIndex: 0,
    explanation:
      'Using the torque extension formula Tw = Td × L / (L + E): Tw = 120 × 10 / (10 + 2) = 1,200 / 12 = 100 in-lbs. Because the extension increases total lever arm, a lower wrench reading produces the required torque at the fastener.',
  },
  {
    id: 'AM-002',
    subjectId: 'aircraft-maintenance',
    topic: 'Non-Destructive Testing (NDT)',
    reference: 'FAA-H-8083-30A — Inspection Concepts',
    question: 'Which Non-Destructive Testing (NDT) method is NOT suitable for inspecting a non-ferrous 2024-T3 aluminum alloy wing fitting for surface cracks?',
    choices: [
      'Liquid (Dye) Penetrant Inspection',
      'Eddy Current Inspection',
      'Magnetic Particle Inspection',
      'Ultrasonic Inspection',
    ],
    correctIndex: 2,
    explanation:
      'Magnetic Particle Inspection (MPI) requires the inspected material to be ferromagnetic (such as iron, nickel, or cobalt steel alloys). Aluminum alloys are non-magnetic and must be inspected using dye penetrant, eddy current, or ultrasonic methods.',
  },
  {
    id: 'AM-003',
    subjectId: 'aircraft-maintenance',
    topic: 'Safety Wiring',
    reference: 'AC 43.13-1B — Aircraft Hardware & Safetying',
    question: 'When installing lockwire (safety wire) on a pair of standard right-hand threaded hex bolts, how must the wire be routed?',
    choices: [
      'So that any tendency of either bolt to loosen places the wire in tension, pulling the bolts tighter.',
      'So that any tendency of the bolts to tighten puts tension on the wire.',
      'Loosely looped around the bolt shanks with 2 twists per inch to allow vibration absorption.',
      'Routed counter-clockwise on both bolts regardless of thread direction.',
    ],
    correctIndex: 0,
    explanation:
      'Proper safety wiring must always be installed in a positive (tightening) direction so that if a fastener attempts to back out (turn counter-clockwise for right-hand threads), the tension in the lockwire pulls against the adjacent fastener to resist loosening.',
  },
  {
    id: 'AM-004',
    subjectId: 'aircraft-maintenance',
    topic: 'Corrosion Control',
    reference: 'AC 43-4B — Corrosion Control for Aircraft',
    question: 'Which type of corrosion occurs when two dissimilar metals (such as bare aluminum skin and a bare steel fastener) are in direct electrical contact in the presence of an electrolyte like moisture?',
    choices: [
      'Fretting corrosion',
      'Galvanic (dissimilar metal) corrosion',
      'Microbiological corrosion',
      'High-temperature sulfidation',
    ],
    correctIndex: 1,
    explanation:
      'Galvanic corrosion takes place whenever dissimilar metals are electrically coupled in the presence of an electrolyte. The more anodic metal (aluminum) corrodes preferentially unless insulated with primer, sealant, or cadmium plating.',
  },
  {
    id: 'AM-005',
    subjectId: 'aircraft-maintenance',
    topic: 'Fluid Lines & Fittings',
    reference: 'FAA-H-8083-30A — Aircraft Fluid Lines',
    question: 'What is the standard flare angle used on AN and MS flared aviation hydraulic and fuel tubing fittings?',
    choices: [
      '45 degrees',
      '37 degrees',
      '30 degrees',
      '60 degrees',
    ],
    correctIndex: 1,
    explanation:
      'Standard aviation AN/MS flared tube fittings use a 37° flare angle, whereas commercial/automotive SAE fittings use a 45° flare angle. Mixing 37° and 45° fittings causes severe leaks and damaged flare seats.',
  },
];
