export const airLawQuestions = [
  {
    id: 'AL-001',
    subjectId: 'air-law',
    topic: 'Airworthiness Directives',
    reference: 'PCAR Part 5 / 14 CFR Part 39',
    question: 'What is the regulatory status of an Airworthiness Directive (AD) issued by the Civil Aviation Authority for a specific aircraft or component?',
    choices: [
      'It is an advisory recommendation that may be deferred until the next annual overhaul.',
      'It is a legally mandatory rule that must be complied with within the specified compliance time.',
      'It applies only to commercial air transport aircraft operating under an AOC.',
      'It may be waived permanently by a licensed AMT after a satisfactory visual inspection.',
    ],
    correctIndex: 1,
    explanation:
      'Airworthiness Directives (ADs) are legally enforceable regulations issued when an unsafe condition exists in an aircraft, engine, propeller, or appliance. No person may operate the affected product unless all applicable ADs are complied with within the prescribed limits.',
  },
  {
    id: 'AL-002',
    subjectId: 'air-law',
    topic: 'AMT License Privileges',
    reference: 'PCAR Part 2 — Personnel Licensing',
    question: 'Which action may a licensed Aircraft Maintenance Technician (AMT) with an Airframe rating perform regarding a major repair to a primary aircraft structure?',
    choices: [
      'Perform the repair using approved technical data, but return to service requires appropriate inspection authorization or AMO approval per regulations.',
      'Design and approve new structural repair data without Authority or manufacturer concurrence.',
      'Return the aircraft to service using only unapproved field sketches if the pilot concurs.',
      'Perform major repairs on both airframe and turbine powerplants under the Airframe rating alone.',
    ],
    correctIndex: 0,
    explanation:
      'An AMT may perform maintenance and repairs within the scope of their rating using approved technical data (such as the SRM or approved repair schemes), while final approval for return to service after major repairs/alterations requires authorized inspection/AMO certification.',
  },
  {
    id: 'AL-003',
    subjectId: 'air-law',
    topic: 'Certificate of Airworthiness',
    reference: 'PCAR Part 5 — Airworthiness',
    question: 'Which condition immediately renders a Standard Certificate of Airworthiness invalid for flight?',
    choices: [
      'Changing the registered operator address on file with the Authority.',
      'Operating the aircraft without complying with a required scheduled inspection or mandatory AD.',
      'Performing preventive maintenance such as replenishing hydraulic fluid by an authorized person.',
      'Replacing a burned-out navigation light bulb with an identical TSO/PMA-approved part.',
    ],
    correctIndex: 1,
    explanation:
      'A Certificate of Airworthiness remains valid only while the aircraft is maintained in an airworthy condition in accordance with its approved maintenance schedule and all mandatory Airworthiness Directives.',
  },
  {
    id: 'AL-004',
    subjectId: 'air-law',
    topic: 'Maintenance Records',
    reference: 'PCAR Part 5.6 — Maintenance Release',
    question: 'What essential information must be included in an aircraft maintenance logbook entry before returning an aircraft to service?',
    choices: [
      'Only the aircraft tail number and the mechanic’s first name.',
      'Description of work performed (or reference to acceptable data), completion date, signature, license number, and type of license of the approving person.',
      'Only the invoice number and total labor hours expended on the task.',
      'A list of all previous owners and the flight crew schedule for the next 30 days.',
    ],
    correctIndex: 1,
    explanation:
      'Regulations mandate that every maintenance release entry record a clear description of the work performed (or reference to approved data), the date of completion, and the name, signature, license type, and license number of the certifying AMT.',
  },
  {
    id: 'AL-005',
    subjectId: 'air-law',
    topic: 'Approved Technical Data',
    reference: 'PCAR Part 5 / AC 43.13-1B',
    question: 'When performing a major alteration on a certificated aircraft, which source qualifies as Approved Technical Data?',
    choices: [
      'An informal note written by a fellow technician from prior experience.',
      'A Supplemental Type Certificate (STC), Airworthiness Directive, or manufacturer Structural Repair Manual (SRM) approved by the State of Design/Authority.',
      'An unverified online aviation forum guide for similar light aircraft.',
      'A general physics textbook covering aluminum alloys.',
    ],
    correctIndex: 1,
    explanation:
      'Major repairs and alterations must be accomplished using Approved Data, such as STCs, Type Certificate Data Sheets, Airworthiness Directives, Authority-approved manufacturer SRMs, or DER/Authority-approved engineering drawings.',
  },
];
