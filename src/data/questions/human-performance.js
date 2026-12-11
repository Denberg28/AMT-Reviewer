export const humanPerformanceQuestions = [
  {
    id: 'HP-001',
    subjectId: 'human-performance',
    topic: 'The Dirty Dozen',
    reference: 'ICAO Doc 9824 — Human Factors in Maintenance',
    question: 'Which set of factors belongs to Gordon Dupont’s "Dirty Dozen" most common human-factor preconditions for aircraft maintenance errors?',
    choices: [
      'Lack of communication, complacency, distraction, fatigue, and pressure.',
      'Turbulence, wind shear, icing, lightning, and volcanic ash.',
      'Corrosion, metal fatigue, fretting, brinelling, and galling.',
      'Cost overruns, hangar rent, fuel prices, and passenger load factor.',
    ],
    correctIndex: 0,
    explanation:
      'The Dirty Dozen identifies 12 common human factors that contribute to maintenance errors: Lack of Communication, Complacency, Lack of Knowledge, Distraction, Lack of Teamwork, Fatigue, Lack of Resources, Pressure, Lack of Assertiveness, Stress, Lack of Awareness, and Norms.',
  },
  {
    id: 'HP-002',
    subjectId: 'human-performance',
    topic: 'Swiss Cheese Model',
    reference: 'ICAO Safety Management Manual (Doc 9859)',
    question: 'In James Reason’s "Swiss Cheese Model" of accident causation, what are "latent conditions"?',
    choices: [
      'Immediate slips or lapses committed by the technician right before release to service.',
      'Hidden systemic weaknesses (such as poor procedures, inadequate tooling, or chronic understaffing) that lie dormant in an organization until triggered.',
      'Weather phenomena that develop suddenly around an airport.',
      'Unreported structural cracks found during scheduled ultrasonic NDT.',
    ],
    correctIndex: 1,
    explanation:
      'Latent conditions are organizational or system-level flaws (e.g., ambiguous manuals, poor shift scheduling, weak training) that exist long before an incident and align with active failures to penetrate safety defenses.',
  },
  {
    id: 'HP-003',
    subjectId: 'human-performance',
    topic: 'SHELL Model',
    reference: 'ICAO Doc 9683 — Human Factors Training Manual',
    question: 'In the aviation Human Factors SHELL model, what does the "S" (Software) component represent?',
    choices: [
      'Only the flight management computer operating system.',
      'Non-physical operational aspects such as maintenance manuals, checklists, procedures, policies, and regulations.',
      'Soft protective gear worn by technicians in the hangar.',
      'Aircraft cockpit displays and physical switches.',
    ],
    correctIndex: 1,
    explanation:
      'In the SHELL model (Software, Hardware, Environment, Liveware, Liveware), Software refers to the rules, manuals, standard operating procedures (SOPs), job cards, and checklists governing how humans interact with the system.',
  },
  {
    id: 'HP-004',
    subjectId: 'human-performance',
    topic: 'Shift Handover & Communication',
    reference: 'EASA Part-66 Module 9 — Human Factors',
    question: 'What is the most effective practice for preventing maintenance errors during a shift change on an incomplete aircraft task?',
    choices: [
      'Rely purely on a brief verbal summary in the breakroom without written entries.',
      'Conduct both a clear written handover (work-in-progress log/tags) and a face-to-face walkthrough at the aircraft to verify exact task status.',
      'Sign off the unfinished task card in advance so the incoming shift does not lose time.',
      'Leave tools and removed panels unmarked on the wing to remind the next technician.',
    ],
    correctIndex: 1,
    explanation:
      'Incomplete shift handovers are a leading cause of maintenance incidents. Combining accurate written documentation (tagged parts, partial sign-offs, open task cards) with a verbal/physical walkthrough closes communication gaps.',
  },
  {
    id: 'HP-005',
    subjectId: 'human-performance',
    topic: 'Circadian Rhythm & Fatigue',
    reference: 'FAA Aviation Maintenance Technician Human Factors Guide',
    question: 'During which time window is a night-shift maintenance technician typically at the lowest point of circadian alertness (Window of Circadian Low), increasing the risk of slips and omissions?',
    choices: [
      '09:00 to 11:00 local time',
      '14:00 to 16:00 local time',
      '02:00 to 06:00 local time',
      '18:00 to 20:00 local time',
    ],
    correctIndex: 2,
    explanation:
      'The Window of Circadian Low (WOCL) normally falls between 02:00 and 06:00, when core body temperature and cognitive alertness reach their nadir. Extra vigilance, independent inspections, and checklist discipline are vital during these hours.',
  },
];
