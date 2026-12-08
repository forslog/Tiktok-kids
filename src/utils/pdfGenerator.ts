import {
  AssessmentResource,
  CourseResource,
  PdfDocumentResource,
} from '../types';

export interface PdfSectionBlock {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface PdfDocumentSpec {
  title: string;
  subtitle: string;
  badge: string;
  metadataLine: string;
  sections: PdfSectionBlock[];
  footerNote?: string;
}

// WinAnsi / PDFDocEncoding single-byte mapping for French accents & punctuation
const EXTRA_CHAR_MAP: Record<string, string> = {
  '’': "'",
  '‘': "'",
  '“': '"',
  '”': '"',
  '–': '-',
  '—': '-',
  '…': '...',
  '•': '-',
  '→': '->',
  '×': 'x',
  '÷': '/',
  '≤': '<=',
  '≥': '>=',
  '≠': '!=',
  'π': 'pi',
  'ρ': 'rho',
  '²': '^2',
  '³': '^3',
  '\u00A0': ' ',
};

function sanitizePdfText(input: string): string {
  let out = '';
  for (const ch of input) {
    if (EXTRA_CHAR_MAP[ch]) {
      out += EXTRA_CHAR_MAP[ch];
      continue;
    }
    const code = ch.charCodeAt(0);
    if (code >= 32 && code <= 126) {
      out += ch;
    } else if (code >= 160 && code <= 255) {
      // Standard Latin-1 / WinAnsi characters (é, è, à, ç, ê, ô, ù, etc.)
      out += ch;
    } else {
      const ascii = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      out += ascii || ' ';
    }
  }
  return out;
}

function escapePdfLiteral(text: string): string {
  const sanitized = sanitizePdfText(text);
  let escaped = '';
  for (let i = 0; i < sanitized.length; i += 1) {
    const ch = sanitized[i];
    const code = sanitized.charCodeAt(i);
    if (ch === '\\') {
      escaped += '\\\\';
    } else if (ch === '(') {
      escaped += '\\(';
    } else if (ch === ')') {
      escaped += '\\)';
    } else if (code > 126) {
      escaped += `\\${code.toString(8).padStart(3, '0')}`;
    } else {
      escaped += ch;
    }
  }
  return escaped;
}

function wrapTextLines(text: string, maxChars: number): string[] {
  const clean = sanitizePdfText(text).replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      if (word.length <= maxChars) {
        current = word;
      } else {
        for (let i = 0; i < word.length; i += maxChars) {
          lines.push(word.slice(i, i + maxChars));
        }
      }
      continue;
    }
    if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

interface DrawLine {
  text: string;
  font: 'F1' | 'F2';
  size: number;
  indent: number;
  gapAfter: number;
  color: [number, number, number];
}

export function buildPdfBytes(spec: PdfDocumentSpec): Uint8Array {
  const pageWidth = 595;
  const pageHeight = 842;
  const marginLeft = 48;
  const topStartY = 740;
  const bottomMinY = 56;

  const queue: DrawLine[] = [];

  for (const line of wrapTextLines(spec.title, 54)) {
    queue.push({
      text: line,
      font: 'F2',
      size: 16,
      indent: 0,
      gapAfter: 20,
      color: [0.07, 0.09, 0.15],
    });
  }
  for (const line of wrapTextLines(spec.subtitle, 76)) {
    queue.push({
      text: line,
      font: 'F1',
      size: 10.5,
      indent: 0,
      gapAfter: 14,
      color: [0.28, 0.33, 0.41],
    });
  }
  queue.push({
    text: spec.metadataLine,
    font: 'F2',
    size: 9.5,
    indent: 0,
    gapAfter: 22,
    color: [0.88, 0.11, 0.28],
  });

  for (const section of spec.sections) {
    queue.push({
      text: section.heading,
      font: 'F2',
      size: 12.5,
      indent: 0,
      gapAfter: 17,
      color: [0.06, 0.14, 0.32],
    });

    for (const para of section.paragraphs || []) {
      const wrapped = wrapTextLines(para, 82);
      wrapped.forEach((line, idx) => {
        queue.push({
          text: line,
          font: 'F1',
          size: 10.5,
          indent: 0,
          gapAfter: idx === wrapped.length - 1 ? 16 : 13.5,
          color: [0.15, 0.18, 0.24],
        });
      });
    }

    for (const bullet of section.bullets || []) {
      const wrapped = wrapTextLines(bullet, 76);
      wrapped.forEach((line, idx) => {
        queue.push({
          text: idx === 0 ? `- ${line}` : `  ${line}`,
          font: 'F1',
          size: 10,
          indent: 10,
          gapAfter: idx === wrapped.length - 1 ? 14 : 13,
          color: [0.18, 0.22, 0.29],
        });
      });
    }

    queue.push({
      text: '',
      font: 'F1',
      size: 10,
      indent: 0,
      gapAfter: 8,
      color: [0, 0, 0],
    });
  }

  const pagesContent: string[] = [];
  let cursor = 0;

  while (cursor < queue.length || pagesContent.length === 0) {
    const ops: string[] = [];
    const pageNum = pagesContent.length + 1;

    // Header bar
    ops.push('0.07 0.09 0.14 rg');
    ops.push(`0 ${pageHeight - 54} ${pageWidth} 54 re f`);
    ops.push('0.99 0.17 0.33 rg');
    ops.push(`0 ${pageHeight - 57} ${pageWidth} 3 re f`);

    ops.push('BT');
    ops.push('/F2 12 Tf');
    ops.push('1 1 1 rg');
    ops.push(`1 0 0 1 ${marginLeft} ${pageHeight - 33} Tm`);
    ops.push(`(${escapePdfLiteral('KidTok Decouvrir - Espace Educatif')}) Tj`);
    ops.push('/F1 9.5 Tf');
    ops.push('0.15 0.96 0.93 rg');
    ops.push(`1 0 0 1 ${pageWidth - 185} ${pageHeight - 33} Tm`);
    ops.push(`(${escapePdfLiteral(spec.badge.slice(0, 28))}) Tj`);
    ops.push('ET');

    let y = topStartY;
    while (cursor < queue.length) {
      const item = queue[cursor];
      if (y - item.gapAfter < bottomMinY) {
        break;
      }
      if (item.text.trim().length > 0) {
        ops.push('BT');
        ops.push(`/${item.font} ${item.size} Tf`);
        ops.push(`${item.color[0]} ${item.color[1]} ${item.color[2]} rg`);
        ops.push(`1 0 0 1 ${marginLeft + item.indent} ${y.toFixed(1)} Tm`);
        ops.push(`(${escapePdfLiteral(item.text)}) Tj`);
        ops.push('ET');
      }
      y -= item.gapAfter;
      cursor += 1;
    }

    // Footer
    const footer = spec.footerNote || 'KidTok Education - Document pedagogique imprimable';
    ops.push('0.85 0.87 0.90 RG 0.6 w');
    ops.push(`${marginLeft} 40 m ${pageWidth - marginLeft} 40 l S`);
    ops.push('BT');
    ops.push('/F1 8.5 Tf 0.45 0.48 0.54 rg');
    ops.push(`1 0 0 1 ${marginLeft} 26 Tm`);
    ops.push(`(${escapePdfLiteral(footer)}) Tj`);
    ops.push(`1 0 0 1 ${pageWidth - 90} 26 Tm`);
    ops.push(`(${escapePdfLiteral(`Page ${pageNum}`)}) Tj`);
    ops.push('ET');

    pagesContent.push(ops.join('\n'));
    if (cursor >= queue.length) break;
  }

  // Assemble PDF 1.4 objects
  const objects: string[] = [];
  const pageObjectIds: number[] = [];

  // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push(''); // placeholder for Pages
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  for (const stream of pagesContent) {
    const contentObjId = objects.length + 1;
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const pageObjId = objects.length + 1;
    pageObjectIds.push(pageObjId);
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>`,
    );
  }

  objects[1] = `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjectIds.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];

  objects.forEach((body, idx) => {
    offsets.push(pdf.length);
    pdf += `${idx + 1} 0 obj\n${body}\nendobj\n`;
  });

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i += 1) {
    bytes[i] = pdf.charCodeAt(i) & 0xff;
  }
  return bytes;
}

export function createPdfBlobUrl(spec: PdfDocumentSpec): string {
  const bytes = buildPdfBytes(spec);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'application/pdf' });
  return URL.createObjectURL(blob);
}

export function triggerPdfDownload(spec: PdfDocumentSpec, filename: string): void {
  const url = createPdfBlobUrl(spec);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function courseToPdfSpec(course: CourseResource): PdfDocumentSpec {
  return {
    title: course.title,
    subtitle: course.description,
    badge: `Cours - ${course.subject}`,
    metadataLine: `Matiere : ${course.subject} | Niveaux : ${course.schoolLevels.join(', ')} | Duree : ${course.estimatedMinutes} min | ${course.instructor}`,
    sections: course.chapters.map((ch, idx) => ({
      heading: `Chapitre ${idx + 1} : ${ch.title} (${ch.durationMin} min)`,
      paragraphs: [
        ...ch.content,
        ...(ch.exampleBox ? [`Exemple concret (${ch.exampleBox.label}) : ${ch.exampleBox.detail}`] : []),
      ],
      bullets: ch.keyTakeaways.map((k) => `A retenir : ${k}`),
    })),
    footerNote: `Fiche de cours KidTok - ${course.subject}`,
  };
}

export function assessmentToPdfSpec(
  assessment: AssessmentResource,
  includeAnswerKey: boolean,
): PdfDocumentSpec {
  const sections: PdfSectionBlock[] = [
    {
      heading: includeAnswerKey ? 'Corrige officiel et bareme' : 'Enonce du sujet',
      paragraphs: [assessment.description],
      bullets: [
        `Duree conseille : ${assessment.durationMinutes} minutes`,
        `Niveaux : ${assessment.schoolLevels.join(', ')}`,
        `Seuil de reussite : ${assessment.passingScorePct}%`,
      ],
    },
  ];

  assessment.questions.forEach((q, idx) => {
    const bullets: string[] = [];
    if (q.options && q.options.length > 0) {
      q.options.forEach((opt, oIdx) => {
        const letter = String.fromCharCode(65 + oIdx);
        bullets.push(`${letter}) ${opt}`);
      });
    } else if (q.type === 'true_false') {
      bullets.push('A) Vrai', 'B) Faux');
    } else {
      bullets.push('Reponse attendue : ______________________________');
    }

    if (includeAnswerKey) {
      bullets.push(`Reponse correcte : ${q.correctAnswer}`);
      bullets.push(`Explication : ${q.explanation}`);
    }

    sections.push({
      heading: `Question ${idx + 1} (${q.points} pts) - ${q.type === 'qcm' ? 'QCM' : q.type === 'true_false' ? 'Vrai / Faux' : 'Reponse courte'}`,
      paragraphs: [q.prompt],
      bullets,
    });
  });

  return {
    title: includeAnswerKey ? `${assessment.title} — Corrige` : assessment.title,
    subtitle: assessment.subject,
    badge: assessment.kind === 'exam' ? 'Examen PDF' : 'Test PDF',
    metadataLine: `${assessment.kind === 'exam' ? 'Examen' : 'Test interactif'} | ${assessment.schoolLevels.join(', ')} | ${assessment.questions.length} questions`,
    sections,
    footerNote: includeAnswerKey
      ? `Corrige pedagogique KidTok - ${assessment.title}`
      : `Sujet imprimable KidTok - ${assessment.title}`,
  };
}

export function pdfResourceToSpec(docItem: PdfDocumentResource): PdfDocumentSpec {
  return {
    title: docItem.title,
    subtitle: docItem.description,
    badge: docItem.docType,
    metadataLine: `${docItem.docType} | ${docItem.subject} | Niveaux : ${docItem.schoolLevels.join(', ')}`,
    sections: docItem.sections,
    footerNote: `Bibliotheque PDF KidTok - ${docItem.subject}`,
  };
}
