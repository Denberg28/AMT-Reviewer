export const naturalScienceQuestions = [
  {
    id: 'NS-001',
    subjectId: 'natural-science',
    topic: 'Bernoulli’s Principle',
    reference: 'FAA-H-8083-30A — Physics for Aviation',
    question: 'According to Bernoulli’s Principle, as subsonic airflow passes through the narrow throat of a venturi tube, what happens to its velocity and static pressure?',
    choices: [
      'Velocity decreases and static pressure increases.',
      'Velocity increases and static pressure decreases.',
      'Both velocity and static pressure increase proportionally.',
      'Velocity remains constant while static pressure drops to zero.',
    ],
    correctIndex: 1,
    explanation:
      'In steady, incompressible subsonic flow, continuity requires velocity to increase in a constricted section (venturi throat). By Bernoulli’s equation, the rise in dynamic pressure is balanced by a corresponding drop in static pressure.',
  },
  {
    id: 'NS-002',
    subjectId: 'natural-science',
    topic: 'Standard Atmosphere (ISA)',
    reference: 'ICAO Standard Atmosphere / FAA-H-8083-30A',
    question: 'What are the International Standard Atmosphere (ISA) sea-level standard temperature and barometric pressure values?',
    choices: [
      '0°C (32°F) and 29.92 inHg (1013.25 hPa)',
      '15°C (59°F) and 29.92 inHg (1013.25 hPa)',
      '20°C (68°F) and 30.12 inHg (1020.0 hPa)',
      '15°C (59°F) and 28.92 inHg (980.0 hPa)',
    ],
    correctIndex: 1,
    explanation:
      'ISA sea-level standard conditions are defined as 15°C (59°F) and 1013.25 hPa (29.92 inHg), with a standard temperature lapse rate of approximately 2°C per 1,000 ft (6.5°C per km) up to the tropopause.',
  },
  {
    id: 'NS-003',
    subjectId: 'natural-science',
    topic: 'Basic Electricity (Ohm’s Law)',
    reference: 'FAA-H-8083-30A — Aircraft Electricity',
    question: 'A 28-volt DC aircraft landing light circuit has a total resistance of 4 ohms. What is the current flowing through the circuit and the electrical power consumed?',
    choices: [
      '7 amperes and 196 watts',
      '112 amperes and 28 watts',
      '4 amperes and 112 watts',
      '0.14 amperes and 7 watts',
    ],
    correctIndex: 0,
    explanation:
      'Using Ohm’s Law: I = E / R = 28 V / 4 Ω = 7 A. Electrical power is P = E × I = 28 V × 7 A = 196 W.',
  },
  {
    id: 'NS-004',
    subjectId: 'natural-science',
    topic: 'Weight & Balance',
    reference: 'FAA-H-8083-1B — Aircraft Weight & Balance',
    question: 'An aircraft weighing 2,000 lbs has its Center of Gravity (CG) at Station +80 inches. If a 100-lb baggage load is added at Station +122 inches, what is the new CG location?',
    choices: [
      'Station +80.0 inches',
      'Station +82.0 inches',
      'Station +84.2 inches',
      'Station +101.0 inches',
    ],
    correctIndex: 1,
    explanation:
      'Initial moment = 2,000 × 80 = 160,000 lb-in. Added moment = 100 × 122 = 12,200 lb-in. Total moment = 172,200 lb-in; Total weight = 2,100 lbs. New CG = 172,200 / 2,100 = +82.0 inches.',
  },
  {
    id: 'NS-005',
    subjectId: 'natural-science',
    topic: 'Gas Laws & Hydraulics',
    reference: 'FAA-H-8083-30A — Fluid Mechanics',
    question: 'According to Boyle’s Law, if the volume of a fixed mass of nitrogen gas inside a hydraulic accumulator is compressed to half its original volume at constant temperature, its absolute pressure will:',
    choices: [
      'Decrease by half.',
      'Remain unchanged.',
      'Double.',
      'Quadruple.',
    ],
    correctIndex: 2,
    explanation:
      'Boyle’s Law states that at constant temperature, the absolute pressure of a fixed quantity of gas is inversely proportional to its volume (P₁V₁ = P₂V₂). Halving the volume doubles the absolute pressure.',
  },
];
