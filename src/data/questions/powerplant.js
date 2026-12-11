export const powerplantQuestions = [
  {
    id: 'PP-001',
    subjectId: 'powerplant',
    topic: 'Magneto Ignition Systems',
    reference: 'FAA-H-8083-32A Chapter 4 — Ignition Systems',
    question: 'If the magneto primary ground lead (P-lead) becomes disconnected or broken between the cockpit ignition switch and a reciprocating engine magneto, what is the resulting condition of that magneto?',
    choices: [
      'The magneto is permanently grounded and cannot produce a spark.',
      'The magneto remains "HOT" (live) and capable of firing the engine even when the cockpit switch is turned OFF.',
      'The aircraft battery will immediately short-circuit and discharge.',
      'Ignition timing automatically retards by 25 degrees.',
    ],
    correctIndex: 1,
    explanation:
      'A magneto is self-contained and is turned OFF by grounding its primary circuit through the P-lead. If the P-lead breaks or disconnects, the magneto cannot be grounded and stays live ("hot") whenever the propeller is rotated.',
  },
  {
    id: 'PP-002',
    subjectId: 'powerplant',
    topic: 'Gas Turbine Compressor Stall',
    reference: 'FAA-H-8083-32A Chapter 1 — Turbine Engines',
    question: 'Which design features are commonly used on axial-flow gas turbine engines to prevent compressor stall during low-RPM operation and rapid acceleration?',
    choices: [
      'Carburetor heat valves and fixed-pitch magnetos.',
      'Compressor bleed valves, variable inlet guide vanes (VIGVs), and variable stator vanes (VSVs).',
      'Exhaust thrust reverser blocker doors.',
      'Engine oil coolers and propeller feathering pumps.',
    ],
    correctIndex: 1,
    explanation:
      'Bleed valves vent excess air from intermediate compressor stages during low RPM/acceleration, while VIGVs and VSVs adjust airflow angles of attack onto rotor blades to prevent aerodynamic stall across operating speeds.',
  },
  {
    id: 'PP-003',
    subjectId: 'powerplant',
    topic: 'Constant-Speed Propellers',
    reference: 'FAA-H-8083-32A Chapter 7 — Propellers',
    question: 'On a single-engine constant-speed propeller system, what happens inside the propeller governor during an overspeed condition (RPM above selected setting)?',
    choices: [
      'Governor flyweights move inward, causing the pilot valve to decrease blade pitch angle.',
      'Governor flyweights move outward against speeder spring tension, positioning the pilot valve to direct oil flow to increase blade pitch angle (higher pitch) and lower RPM.',
      'The speeder spring disconnects from the pilot valve to feather the blades instantly.',
      'The propeller governor shuts off fuel to the engine until RPM stabilizes.',
    ],
    correctIndex: 1,
    explanation:
      'During an overspeed, increased centrifugal force pushes the governor flyweights outward, overcoming the speeder spring and lifting the pilot valve to adjust oil flow so blade pitch increases—adding aerodynamic load to bring RPM back down to the selected value.',
  },
  {
    id: 'PP-004',
    subjectId: 'powerplant',
    topic: 'Detonation vs. Pre-Ignition',
    reference: 'FAA-H-8083-32A Chapter 1 — Reciprocating Engines',
    question: 'What distinguishes detonation from normal combustion in a spark-ignition reciprocating aircraft engine?',
    choices: [
      'Detonation is a controlled, steady flame front traveling smoothly across the cylinder.',
      'Detonation is the instantaneous, explosive self-ignition of the remaining unburned fuel-air charge after normal spark ignition, causing severe pressure spikes and rapid CHT rise.',
      'Detonation occurs only during idle power with overly rich fuel mixtures.',
      'Detonation is caused solely by using fuel with an octane rating higher than specified.',
    ],
    correctIndex: 1,
    explanation:
      'Detonation occurs when excessive heat and pressure (e.g., low-octane fuel, overly lean mixture, high manifold pressure/CHT) cause the unburned end-gas to explode instantaneously instead of burning progressively, risking severe piston and cylinder damage.',
  },
  {
    id: 'PP-005',
    subjectId: 'powerplant',
    topic: 'Turbine Engine Starting Abnormalities',
    reference: 'FAA-H-8083-32A Chapter 5 — Turbine Starting',
    question: 'During a gas turbine engine start, how is a "hung start" (false start) primarily identified on cockpit instruments?',
    choices: [
      'Exhaust Gas Temperature (EGT) immediately drops below ambient temperature after light-off.',
      'The engine lights off normally, but core RPM (N2/Ng) fails to accelerate to normal idle speed and stagnates while EGT tends to rise.',
      'Fuel flow drops to zero while N1 accelerates past 100%.',
      'Oil pressure exceeds redline before starter engagement.',
    ],
    correctIndex: 1,
    explanation:
      'In a hung start, combustion occurs after fuel introduction, yet the compressor fails to accelerate smoothly to self-sustaining idle RPM (often due to low starter torque, tailwind, or insufficient fuel/air flow), requiring immediate start termination to prevent overheating.',
  },
];
