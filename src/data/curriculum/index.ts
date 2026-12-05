import type { GradeCurriculumMap, GradeLevel } from '../../types/domain';
import { GRADE_12_CURRICULUM } from './grade12';
import { GRADE_34_CURRICULUM } from './grade34';
import { GRADE_56_CURRICULUM } from './grade56';

export const CURRICULUM_STANDARDS: Record<GradeLevel, GradeCurriculumMap> = {
  1: GRADE_12_CURRICULUM,
  2: GRADE_12_CURRICULUM,
  3: GRADE_34_CURRICULUM,
  4: GRADE_34_CURRICULUM,
  5: GRADE_56_CURRICULUM,
  6: GRADE_56_CURRICULUM,
};
