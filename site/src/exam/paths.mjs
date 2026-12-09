/** License levels, in the order a new operator sits them. */
export const LEVELS = ['technician', 'general', 'extra'];

/** Public paths for the exam-prep section. The sitemap lists these. */
export function examPrepPaths() {
  const paths = [
    '/exam-prep/',
    '/exam-prep/plan/',
    '/exam-prep/formulas/',
    '/exam-prep/sources/',
    '/exam-prep/exam-day/',
  ];
  for (const level of LEVELS) {
    paths.push(
      `/exam-prep/${level}/`,
      `/exam-prep/${level}/study/`,
      `/exam-prep/${level}/read/`,
      `/exam-prep/${level}/exam/`,
    );
  }
  return paths;
}
