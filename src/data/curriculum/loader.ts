import type {
  CustomCurriculumEntry,
  GradeCurriculumMap,
  GradeLevel,
} from '../../types/domain';

const cache = new Map<'12' | '34' | '56', GradeCurriculumMap>();

export function getGradeGroup(grade: GradeLevel): '12' | '34' | '56' {
  return grade <= 2 ? '12' : grade <= 4 ? '34' : '56';
}

/**
 * 학년군별 2022 개정 교육과정 전체 성취기준 동적 지연 로드
 */
export async function loadCurriculumForGrade(
  grade: GradeLevel,
  customEntries: CustomCurriculumEntry[] = [],
): Promise<GradeCurriculumMap> {
  const bucket = getGradeGroup(grade);
  let base = cache.get(bucket);
  if (!base) {
    if (bucket === '12') {
      const mod = await import('./2022/grade12.json');
      base = mod.default as GradeCurriculumMap;
    } else if (bucket === '34') {
      const mod = await import('./2022/grade34.json');
      base = mod.default as GradeCurriculumMap;
    } else {
      const mod = await import('./2022/grade56.json');
      base = mod.default as GradeCurriculumMap;
    }
    cache.set(bucket, base);
  }

  const relevantCustom = customEntries.filter((c) => c.gradeGroup === bucket);
  if (relevantCustom.length === 0) return base;

  const merged: GradeCurriculumMap = {};
  for (const [subj, list] of Object.entries(base)) {
    merged[subj] = [...list];
  }
  for (const entry of relevantCustom) {
    const subj = entry.subject.trim() || '학교자율';
    if (!merged[subj]) merged[subj] = [];
    merged[subj] = [{ ...entry.standard, isCustom: true }, ...merged[subj]];
  }
  return merged;
}
