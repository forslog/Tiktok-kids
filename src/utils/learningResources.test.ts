import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DISCOVER_ASSESSMENTS,
  DISCOVER_COURSES,
  DISCOVER_PDFS,
  gradeAssessment,
  isQuestionCorrect,
  matchesSchoolLevel,
} from '../data/learningResources';
import {
  assessmentToPdfSpec,
  buildPdfBytes,
  courseToPdfSpec,
  pdfResourceToSpec,
} from './pdfGenerator';

test('gradeAssessment computes exact score, percentage, and /20 grade with accent tolerance', () => {
  const exam = DISCOVER_ASSESSMENTS.find((a) => a.id === 'exam-brevet-sciences');
  assert.ok(exam);

  const result = gradeAssessment(exam, {
    'q-br-1': '10 cm',
    'q-br-2': '0,8 g/cm³',
    'q-br-3': 'Faux',
    'q-br-4': 'hypotenuse', // without accent
    'q-br-5': 'Il appelle tourner()',
  });

  assert.equal(result.passed, true);
  assert.equal(result.pct, 100);
  assert.equal(result.gradeOutOf20, 20);
  assert.equal(result.correctCount, 5);
});

test('isQuestionCorrect rejects empty or wrong answers', () => {
  const q = DISCOVER_ASSESSMENTS[0].questions[0];
  assert.equal(isQuestionCorrect(q, ''), false);
  assert.equal(isQuestionCorrect(q, '6 planètes'), false);
  assert.equal(isQuestionCorrect(q, '8 planètes'), true);
});

test('matchesSchoolLevel matches target school level properly', () => {
  const cmCourse = DISCOVER_COURSES.find((c) => c.id === 'course-solar-system');
  assert.ok(cmCourse);
  assert.equal(matchesSchoolLevel(cmCourse.schoolLevels, 'CM1'), true);
  assert.equal(matchesSchoolLevel(cmCourse.schoolLevels, 'Terminale'), false);
});

test('buildPdfBytes outputs valid PDF 1.4 header, pages, and EOF trailer for courses, exams, and PDF sheets', () => {
  const coursePdf = buildPdfBytes(courseToPdfSpec(DISCOVER_COURSES[0]));
  const courseStr = new TextDecoder('latin1').decode(coursePdf);
  assert.ok(courseStr.startsWith('%PDF-1.4\n'));
  assert.ok(courseStr.includes('%%EOF'));
  assert.ok(courseStr.includes('/Type /Page'));

  const examPdf = buildPdfBytes(assessmentToPdfSpec(DISCOVER_ASSESSMENTS[0], true));
  const examStr = new TextDecoder('latin1').decode(examPdf);
  assert.ok(examStr.startsWith('%PDF-1.4\n'));
  assert.ok(examStr.includes('%%EOF'));

  const sheetPdf = buildPdfBytes(pdfResourceToSpec(DISCOVER_PDFS[0]));
  const sheetStr = new TextDecoder('latin1').decode(sheetPdf);
  assert.ok(sheetStr.startsWith('%PDF-1.4\n'));
  assert.ok(sheetStr.includes('%%EOF'));
});
