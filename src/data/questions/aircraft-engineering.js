export const aircraftEngineeringQuestions = [
  {
    id: 'AE-001',
    subjectId: 'aircraft-engineering',
    topic: 'Structural Stresses',
    reference: 'FAA-H-8083-31A — Aircraft Structures',
    question: 'During level flight, upward aerodynamic lift bends a cantilever aircraft wing upward. Which primary structural stresses act on the upper and lower wing spar caps respectively?',
    choices: [
      'Tension on the upper spar cap and compression on the lower spar cap.',
      'Compression on the upper spar cap and tension on the lower spar cap.',
      'Pure torsion on both upper and lower spar caps.',
      'Pure shear on the upper spar cap and zero load on the lower spar cap.',
    ],
    correctIndex: 1,
    explanation:
      'Bending is a combination of compression and tension. When lift bends a wing upward, the upper surface/spar cap is shortened (in compression) while the lower surface/spar cap is stretched (in tension).',
  },
  {
    id: 'AE-002',
    subjectId: 'aircraft-engineering',
    topic: 'Aerodynamic Stability',
    reference: 'FAA-H-8083-25B — Aerodynamics & Stability',
    question: 'How does loading an aircraft beyond its aft Center of Gravity (CG) limit affect longitudinal stability and stall recovery?',
    choices: [
      'It increases longitudinal stability and makes stall recovery easier.',
      'It decreases longitudinal stability and makes stall recovery more difficult or impossible.',
      'It has no effect on longitudinal stability, only on lateral roll rate.',
      'It increases the required elevator up-force needed to flare during landing.',
    ],
    correctIndex: 1,
    explanation:
      'An excessively aft CG moves closer to (or behind) the neutral point, reducing static longitudinal stability. Pitch control becomes overly sensitive and the nose-down restoring moment during a stall is reduced, making stall recovery hazardous.',
  },
  {
    id: 'AE-003',
    subjectId: 'aircraft-engineering',
    topic: 'Aerospace Metallurgy',
    reference: 'FAA-H-8083-30A — Aircraft Materials',
    question: 'What is the primary purpose of the thin pure aluminum surface layer bonded to Alclad 2024-T3 aircraft sheet metal?',
    choices: [
      'To double the ultimate tensile strength of the core alloy.',
      'To provide sacrificial galvanic corrosion protection to the higher-strength copper-bearing aluminum core.',
      'To make the alloy magnetic for Magnetic Particle Inspection.',
      'To eliminate the need for primer or paint on exterior surfaces.',
    ],
    correctIndex: 1,
    explanation:
      'Alclad sheet consists of a high-strength 2024 (copper-bearing) aluminum core clad with a thin layer of pure aluminum. Pure aluminum is anodic to the core and resists corrosion, sacrificially protecting the core even at small scratches.',
  },
  {
    id: 'AE-004',
    subjectId: 'aircraft-engineering',
    topic: 'Fuselage Design',
    reference: 'FAA-H-8083-31A — Airframe Structures',
    question: 'In a semi-monocoque fuselage structure, how are flight and ground loads carried?',
    choices: [
      'Entirely by an internal welded steel truss, with fabric covering taking zero structural load.',
      'Entirely by a thick outer shell with no internal stringers or longerons.',
      'Shared between the stressed outer skin and internal longitudinal members (stringers/longerons) supported by frames and bulkheads.',
      'Carried solely by the cabin floorboards and wing carry-through bolts.',
    ],
    correctIndex: 2,
    explanation:
      'Semi-monocoque construction distributes flight and bending loads between the stressed skin and internal substructures (longerons, stringers, formers, frames, and bulkheads), offering high strength-to-weight efficiency and damage tolerance.',
  },
  {
    id: 'AE-005',
    subjectId: 'aircraft-engineering',
    topic: 'High-Speed Aerodynamics',
    reference: 'EASA Part-66 Module 8 / FAA Aerodynamics',
    question: 'What is the primary aerodynamic advantage of sweeping the wings backward on high-speed transonic jet transport aircraft?',
    choices: [
      'It lowers the landing stall speed without needing flaps.',
      'It increases the critical Mach number (Mcr) by delaying shock wave formation and compressibility drag rise.',
      'It eliminates induced drag completely at low airspeeds.',
      'It prevents wingtip vortices from forming during takeoff.',
    ],
    correctIndex: 1,
    explanation:
      'Sweeping a wing reduces the effective component of airflow velocity perpendicular to the wing leading edge, thereby increasing the Critical Mach Number (Mcr) and delaying transonic shock-induced drag rise.',
  },
];
