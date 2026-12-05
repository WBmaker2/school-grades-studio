import type { GradeCurriculumMap, GradeLevel } from '../../types/domain';

const cache = new Map<string, GradeCurriculumMap>();

/**
 * 학년군별 2022 개정 교육과정 성취기준 동적 지연 로드
 */
export async function loadCurriculumForGrade(grade: GradeLevel): Promise<GradeCurriculumMap> {
  const bucket = grade <= 2 ? '12' : grade <= 4 ? '34' : '56';
  const hit = cache.get(bucket);
  if (hit) return hit;

  let loaded: GradeCurriculumMap;
  if (bucket === '12') {
    const mod = await import('./grade12');
    loaded = mod.GRADE_12_CURRICULUM;
  } else if (bucket === '34') {
    const mod = await import('./grade34');
    loaded = mod.GRADE_34_CURRICULUM;
  } else {
    const mod = await import('./grade56');
    loaded = mod.GRADE_56_CURRICULUM;
  }
  cache.set(bucket, loaded);
  return loaded;
}
