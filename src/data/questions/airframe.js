export const airframeQuestions = [
  {
    id: 'AF-001',
    subjectId: 'airframe',
    topic: 'Hydraulic Systems & Seals',
    reference: 'FAA-H-8083-31A Chapter 12 — Hydraulic Systems',
    question: 'Which elastomer seal material must be used in an aircraft hydraulic system operating with phosphate-ester fire-resistant fluid (such as Skydrol)?',
    choices: [
      'Buna-N (nitrile) rubber seals',
      'Natural rubber seals',
      'Butyl or Ethylene Propylene Rubber (EPR) seals',
      'Neoprene mineral-oil seals',
    ],
    correctIndex: 2,
    explanation:
      'Phosphate-ester hydraulic fluids (Skydrol) attack Buna-N, neoprene, and natural rubber, causing swelling and failure. Only compatible butyl or ethylene propylene (EPR/EPDM) seals may be installed in phosphate-ester systems.',
  },
  {
    id: 'AF-002',
    subjectId: 'airframe',
    topic: 'Sheet Metal Riveting',
    reference: 'AC 43.13-1B Chapter 4 — Metal Structure & Repair',
    question: 'What are the standard acceptable dimensions for the properly formed shop head (bucked tail) of a solid shank universal-head aircraft rivet of diameter D?',
    choices: [
      'Width of 1.0D and height of 1.0D',
      'Width of 1.5D and height of 0.5D',
      'Width of 2.0D and height of 0.25D',
      'Width of 1.25D and height of 0.75D',
    ],
    correctIndex: 1,
    explanation:
      'Standard aircraft sheet metal practice (AC 43.13-1B) specifies that a properly driven solid rivet shop head should measure approximately 1.5 times the shank diameter (1.5D) in width and 0.5 times the shank diameter (0.5D) in height.',
  },
  {
    id: 'AF-003',
    subjectId: 'airframe',
    topic: 'Landing Gear Shock Struts',
    reference: 'FAA-H-8083-31A Chapter 13 — Landing Gear',
    question: 'Which gas is strictly approved for servicing an aircraft oleo-pneumatic landing gear shock strut, and why must compressed oxygen NEVER be used?',
    choices: [
      'Dry nitrogen (or filtered compressed air per manual); compressed oxygen reacts explosively with hydraulic oil under pressure.',
      'Pure oxygen; nitrogen causes internal seal hardening.',
      'Carbon dioxide; nitrogen leaks past O-rings too rapidly.',
      'Helium only; air causes corrosion of chrome pistons.',
    ],
    correctIndex: 0,
    explanation:
      'Oleo-pneumatic shock struts are serviced with dry nitrogen (or clean dry air if specified by the manufacturer). Compressed oxygen combined with petroleum hydraulic fluid under high pressure creates an extreme fire/explosion hazard.',
  },
  {
    id: 'AF-004',
    subjectId: 'airframe',
    topic: 'Flight Control Rigging',
    reference: 'FAA-H-8083-31A Chapter 2 — Flight Controls',
    question: 'Why must an aircraft maintenance technician consult a rigging tension-temperature chart when adjusting steel flight control cables on an aluminum airframe?',
    choices: [
      'Steel expands faster than aluminum as temperature rises, slackening the cables in hot weather.',
      'Aluminum expands and contracts more than steel with temperature changes, altering cable tension across ambient temperatures.',
      'Control cable tensiometers only work accurately at 0°C.',
      'Cable tension does not vary with temperature; the chart only applies to cable diameter.',
    ],
    correctIndex: 1,
    explanation:
      'Aluminum has a significantly higher coefficient of thermal expansion than carbon/stainless steel. As ambient temperature rises, the aluminum airframe expands more than the steel cables, increasing tension; therefore, rigging tension must be compensated for ambient temperature.',
  },
  {
    id: 'AF-005',
    subjectId: 'airframe',
    topic: 'Cabin Pressurization',
    reference: 'FAA-H-8083-31A Chapter 16 — Cabin Atmosphere',
    question: 'In a typical pressurized transport aircraft, how is cabin pressure primarily regulated during normal flight?',
    choices: [
      'By varying engine compressor bleed RPM continuously to match cabin altitude.',
      'By supplying a relatively constant flow of conditioned air into the cabin and modulating the outflow valve to control the rate of air discharge.',
      'By sealing the cabin completely airtight on the ground prior to takeoff.',
      'By opening and closing the emergency positive pressure relief valve continuously.',
    ],
    correctIndex: 1,
    explanation:
      'Pressurization systems feed a steady supply of conditioned air into the cabin while an automatic outflow valve opens or closes to meter air exiting overboard, maintaining the desired cabin altitude and differential pressure.',
  },
];
