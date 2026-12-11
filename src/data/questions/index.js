import { airLawQuestions } from './air-law.js';
import { naturalScienceQuestions } from './natural-science.js';
import { aircraftEngineeringQuestions } from './aircraft-engineering.js';
import { aircraftMaintenanceQuestions } from './aircraft-maintenance.js';
import { humanPerformanceQuestions } from './human-performance.js';
import { airframeQuestions } from './airframe.js';
import { powerplantQuestions } from './powerplant.js';

export const DEFAULT_QUESTIONS = [
  ...airLawQuestions,
  ...naturalScienceQuestions,
  ...aircraftEngineeringQuestions,
  ...aircraftMaintenanceQuestions,
  ...humanPerformanceQuestions,
  ...airframeQuestions,
  ...powerplantQuestions,
];

export const QUESTIONS_BY_SUBJECT_DEFAULT = {
  'air-law': airLawQuestions,
  'natural-science': naturalScienceQuestions,
  'aircraft-engineering': aircraftEngineeringQuestions,
  'aircraft-maintenance': aircraftMaintenanceQuestions,
  'human-performance': humanPerformanceQuestions,
  'airframe': airframeQuestions,
  'powerplant': powerplantQuestions,
};
