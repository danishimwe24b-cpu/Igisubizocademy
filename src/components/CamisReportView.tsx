import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Printer, Save } from 'lucide-react';
import {
  CLASSES,
  computeCamisGrade,
  GradeRecord,
  ReportMeta,
  SchoolConfig,
  slugId,
  Student,
  SUBJECTS,
  SubjectConfig,
  SubjectName,
} from '../types';
import { saveReportMeta } from '../services/schoolData';

interface CamisReportViewProps {
  uid: string;
  students: Student[];
  grades: GradeRecord[];
  subjectConfigs: SubjectConfig[];
  reportMeta: ReportMeta[];
  schoolConfig: SchoolConfig;
  availableClasses: string[];
  availableSubjects: string[];
}

interface ComputedSubjectRow {
  subject: SubjectName;
  maxEu: number;
  maxPa: number;
  maxEt: number;
  maxTot: number;
  t1: { eu: number; pa: number; et: number; tot: number; pct: number; gr: string };
  t2: { eu: number; pa: number; et: number; tot: number; pct: number; gr: string };
  annual: { tot: number; max: number; pct: number; gr: string };
}

interface ComputedReportData {
  student: Student;
  rows: ComputedSubjectRow[];
  t1Total: { eu: number; pa: number; et: number; tot: number; max: number; pct: number };
  t2Total: { eu: number; pa: number; et: number; tot: number; max: number; pct: number };
  annualTotal: { tot: number; max: number; pct: number };
  maxTotals: { eu: number; pa: number; et: number; tot: number };
  t1Position: string;
  t2Position: string;
  annualPosition: string;
  meta: ReportMeta;
}

function buildReportForClass(
  classStudents: Student[],
  grades: GradeRecord[],
  subjectConfigs: SubjectConfig[],
  reportMeta: ReportMeta[],
  schoolConfig: SchoolConfig,
  uid: string,
  subjectsList: string[],
): ComputedReportData[] {
  const activeSubjects = subjectsList.length > 0 ? subjectsList : [...SUBJECTS];
  const raw = classStudents.map((student) => {
    const rows: ComputedSubjectRow[] = activeSubjects.map((subject) => {
      const cfg1 = subjectConfigs.find(
        (c) =>
          c.className === student.className &&
          c.subject === subject &&
          c.term === 'Term 1',
      );
      const cfg2 = subjectConfigs.find(
        (c) =>
          c.className === student.className &&
          c.subject === subject &&
          c.term === 'Term 2',
      );

      const maxEu = cfg1?.euMax ?? 30;
      const maxPa = cfg1?.paMax ?? 20;
      const maxEt = cfg1?.etMax ?? 50;
      const maxTot = maxEu + maxPa + maxEt;

      const max2Tot =
        (cfg2?.euMax ?? maxEu) + (cfg2?.paMax ?? maxPa) + (cfg2?.etMax ?? maxEt);

      const g1 = grades.find(
        (g) =>
          g.studentId === student.id &&
          g.subject === subject &&
          g.term === 'Term 1',
      );
      const g2 = grades.find(
        (g) =>
          g.studentId === student.id &&
          g.subject === subject &&
          g.term === 'Term 2',
      );

      const t1Eu = g1?.euScore ?? 0;
      const t1Pa = g1?.paScore ?? 0;
      const t1Et = g1?.etScore ?? 0;
      const t1Tot = t1Eu + t1Pa + t1Et;
      const t1Pct = maxTot > 0 ? (t1Tot / maxTot) * 100 : 0;

      const t2Eu = g2?.euScore ?? 0;
      const t2Pa = g2?.paScore ?? 0;
      const t2Et = g2?.etScore ?? 0;
      const t2Tot = t2Eu + t2Pa + t2Et;
      const t2Pct = max2Tot > 0 ? (t2Tot / max2Tot) * 100 : 0;

      const annTot = t1Tot + t2Tot;
      const annMax = maxTot + max2Tot;
      const annPct = annMax > 0 ? (annTot / annMax) * 100 : 0;

      return {
        subject,
        maxEu,
        maxPa,
        maxEt,
        maxTot,
        t1: {
          eu: t1Eu,
          pa: t1Pa,
          et: t1Et,
          tot: t1Tot,
          pct: t1Pct,
          gr: computeCamisGrade(t1Pct).letter,
        },
        t2: {
          eu: t2Eu,
          pa: t2Pa,
          et: t2Et,
          tot: t2Tot,
          pct: t2Pct,
          gr: computeCamisGrade(t2Pct).letter,
        },
        annual: {
          tot: annTot,
          max: annMax,
          pct: annPct,
          gr: computeCamisGrade(annPct).letter,
        },
      };
    });

    const maxTotals = {
      eu: rows.reduce((s, r) => s + r.maxEu, 0),
      pa: rows.reduce((s, r) => s + r.maxPa, 0),
      et: rows.reduce((s, r) => s + r.maxEt, 0),
      tot: rows.reduce((s, r) => s + r.maxTot, 0),
    };

    const t1EuSum = rows.reduce((s, r) => s + r.t1.eu, 0);
    const t1PaSum = rows.reduce((s, r) => s + r.t1.pa, 0);
    const t1EtSum = rows.reduce((s, r) => s + r.t1.et, 0);
    const t1TotSum = rows.reduce((s, r) => s + r.t1.tot, 0);
    const t1Pct = maxTotals.tot > 0 ? (t1TotSum / maxTotals.tot) * 100 : 0;

    const t2EuSum = rows.reduce((s, r) => s + r.t2.eu, 0);
    const t2PaSum = rows.reduce((s, r) => s + r.t2.pa, 0);
    const t2EtSum = rows.reduce((s, r) => s + r.t2.et, 0);
    const t2TotSum = rows.reduce((s, r) => s + r.t2.tot, 0);
    const t2Pct = maxTotals.tot > 0 ? (t2TotSum / maxTotals.tot) * 100 : 0;

    const annTotSum = rows.reduce((s, r) => s + r.annual.tot, 0);
    const annMaxSum = rows.reduce((s, r) => s + r.annual.max, 0);
    const annPct = annMaxSum > 0 ? (annTotSum / annMaxSum) * 100 : 0;

    const existingMeta = reportMeta.find(
      (m) =>
        m.studentId === student.id &&
        m.academicYear === schoolConfig.academicYear,
    );

    const meta: ReportMeta = existingMeta || {
      id: slugId(student.id, schoolConfig.academicYear),
      studentId: student.id,
      academicYear: schoolConfig.academicYear,
      term1Conduct: 36,
      term2Conduct: 36,
      term1Comment: t1Pct >= 70 ? 'Very Good' : t1Pct >= 50 ? 'Good' : 'Needs Improvement',
      term2Comment: t2Pct >= 70 ? 'Very Good' : t2Pct >= 50 ? 'Good' : 'Needs Improvement',
      annualComment: annPct >= 70 ? 'Very Good' : annPct >= 50 ? 'Good' : 'Needs Improvement',
      finalDecision: annPct >= 50 ? 'Promoted' : 'Pending',
      updatedByUid: uid,
    };

    return {
      student,
      rows,
      maxTotals,
      t1Total: {
        eu: t1EuSum,
        pa: t1PaSum,
        et: t1EtSum,
        tot: t1TotSum,
        max: maxTotals.tot,
        pct: t1Pct,
      },
      t2Total: {
        eu: t2EuSum,
        pa: t2PaSum,
        et: t2EtSum,
        tot: t2TotSum,
        max: maxTotals.tot,
        pct: t2Pct,
      },
      annualTotal: {
        tot: annTotSum,
        max: annMaxSum,
        pct: annPct,
      },
      meta,
    };
  });

  const totalStudents = raw.length;
  const rankT1 = [...raw].sort((a, b) => b.t1Total.pct - a.t1Total.pct);
  const rankT2 = [...raw].sort((a, b) => b.t2Total.pct - a.t2Total.pct);
  const rankAnn = [...raw].sort((a, b) => b.annualTotal.pct - a.annualTotal.pct);

  return raw.map((item) => {
    const p1 = rankT1.findIndex((r) => r.student.id === item.student.id) + 1;
    const p2 = rankT2.findIndex((r) => r.student.id === item.student.id) + 1;
    const pA = rankAnn.findIndex((r) => r.student.id === item.student.id) + 1;
    return {
      ...item,
      t1Position: `${p1} out of ${totalStudents}`,
      t2Position: `${p2} out of ${totalStudents}`,
      annualPosition: `${pA} out of ${totalStudents}`,
    };
  });
}

const CamisSheet: React.FC<{
  report: ComputedReportData;
  schoolConfig: SchoolConfig;
}> = ({ report, schoolConfig }) => {
  const { student, rows, maxTotals, t1Total, t2Total, annualTotal, meta } = report;
  const generatedTimestamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const annualConduct = Math.round((meta.term1Conduct + meta.term2Conduct) / 2);

  return (
    <div className="camis-page-break bg-white text-black border border-slate-300 p-5 sm:p-6 text-[11px] leading-tight max-w-[900px] mx-auto">
      {/* Header matching CAMIS layout + Igisubizo Academy Logo */}
      <div className="flex items-start justify-between gap-4 mb-3">
        <div className="flex items-start gap-3">
          <img
            src="/assets/aistudio/z_5b4a2848.png"
            alt="Igisubizo Academy Logo"
            className="h-16 w-16 object-contain shrink-0"
            referrerPolicy="no-referrer"
          />
          <div className="text-[10px] space-y-0.5">
            <p className="font-bold uppercase">REPUBLIC OF RWANDA</p>
            <p className="font-semibold uppercase">MINISTRY OF EDUCATION</p>
            <p>
              Location:{' '}
              {!schoolConfig.district || schoolConfig.district === 'Kigali / Gasabo'
                ? 'Karongi, Rwanda · Kiziba Camp'
                : schoolConfig.district}
            </p>
            <p className="font-bold">School: {schoolConfig.schoolName}</p>
            <p>School Code: {schoolConfig.schoolCode}</p>
            <p>
              E-mail:{' '}
              {!schoolConfig.email || schoolConfig.email === 'info@igisubizoacademy.rw'
                ? 'igisubizoacademy@gmail.com'
                : schoolConfig.email}
            </p>
            <p>
              Phone:{' '}
              {!schoolConfig.phone || schoolConfig.phone === '+250 788 000 000'
                ? '0791242928 / 0783043094'
                : schoolConfig.phone}
            </p>
          </div>
        </div>

        <div className="border-2 border-black px-5 py-2 text-center self-center">
          <p className="font-bold text-xs uppercase tracking-wide">
            STUDENT REPORT CARD
          </p>
          <p className="text-[10px] font-semibold uppercase mt-0.5">
            {student.className.startsWith('S') ? 'SECONDARY LEVEL' : 'PRIMARY LEVEL'}
          </p>
        </div>

        <div className="border border-black p-2 text-[10px] space-y-0.5 min-w-[165px]">
          <p>
            Academic Year: <strong>{schoolConfig.academicYear}</strong>
          </p>
          <p>
            Level: <strong>{student.className.startsWith('S') ? 'SECONDARY' : 'PRIMARY'}</strong>
          </p>
          <p>
            Class: <strong>{student.className}</strong>
          </p>
        </div>
      </div>

      {/* Student Identification Box */}
      <div className="border-2 border-black p-2 mb-3 flex flex-wrap justify-between gap-2 text-[11px]">
        <div>
          <span className="font-semibold">Names: </span>
          <span className="font-bold uppercase">{student.fullName}</span>
        </div>
        <div>
          <span className="font-semibold">Student Unique Identifier: </span>
          <span className="font-mono-nums font-bold">{student.uniqueIdentifier}</span>
        </div>
      </div>

      {/* Main CAMIS Marks Table */}
      <table className="w-full border-collapse border-2 border-black text-[10px] tabular-nums">
        <thead>
          <tr className="bg-slate-100">
            <th rowSpan={2} className="border border-black p-1.5 text-left font-bold">
              SUBJECT
            </th>
            <th colSpan={4} className="border border-black p-1 text-center font-bold">
              MAXIMUM
            </th>
            <th colSpan={6} className="border border-black p-1 text-center font-bold">
              Term 1
            </th>
            <th colSpan={6} className="border border-black p-1 text-center font-bold">
              Term 2
            </th>
            <th colSpan={4} className="border border-black p-1 text-center font-bold">
              Annual Total
            </th>
          </tr>
          <tr className="bg-slate-100 text-center font-semibold">
            <th className="border border-black p-1">EU</th>
            <th className="border border-black p-1">PA</th>
            <th className="border border-black p-1">ET</th>
            <th className="border border-black p-1">TOT</th>
            <th className="border border-black p-1">EU</th>
            <th className="border border-black p-1">PA</th>
            <th className="border border-black p-1">ET</th>
            <th className="border border-black p-1">TOT</th>
            <th className="border border-black p-1">%</th>
            <th className="border border-black p-1">GR</th>
            <th className="border border-black p-1">EU</th>
            <th className="border border-black p-1">PA</th>
            <th className="border border-black p-1">ET</th>
            <th className="border border-black p-1">TOT</th>
            <th className="border border-black p-1">%</th>
            <th className="border border-black p-1">GR</th>
            <th className="border border-black p-1">TOT</th>
            <th className="border border-black p-1">MAX</th>
            <th className="border border-black p-1">%</th>
            <th className="border border-black p-1">GR</th>
          </tr>
          <tr className="text-center text-[9px] bg-slate-50">
            <th className="border border-black p-1 text-left font-semibold">WEIGHT</th>
            <th className="border border-black p-1">25%</th>
            <th className="border border-black p-1">25%</th>
            <th className="border border-black p-1">50%</th>
            <th className="border border-black p-1">100%</th>
            <th className="border border-black p-1">25%</th>
            <th className="border border-black p-1">25%</th>
            <th className="border border-black p-1">50%</th>
            <th className="border border-black p-1">100%</th>
            <th colSpan={2} className="border border-black p-1" />
            <th className="border border-black p-1">25%</th>
            <th className="border border-black p-1">25%</th>
            <th className="border border-black p-1">50%</th>
            <th className="border border-black p-1">100%</th>
            <th colSpan={2} className="border border-black p-1" />
            <th colSpan={4} className="border border-black p-1" />
          </tr>
          <tr className="text-center font-semibold">
            <td className="border border-black p-1 text-left">Conduct</td>
            <td colSpan={4} className="border border-black p-1 text-right">
              40
            </td>
            <td colSpan={6} className="border border-black p-1">
              {meta.term1Conduct}/40
            </td>
            <td colSpan={6} className="border border-black p-1">
              {meta.term2Conduct}/40
            </td>
            <td colSpan={4} className="border border-black p-1">
              {annualConduct}/40
            </td>
          </tr>
        </thead>
        <tbody>
          <tr className="bg-slate-50 font-bold">
            <td colSpan={21} className="border border-black p-1">
              All Subjects
            </td>
          </tr>
          {rows.map((r) => (
            <tr key={r.subject} className="text-center">
              <td className="border border-black p-1.5 text-left font-medium">
                {r.subject}
              </td>
              <td className="border border-black p-1">{r.maxEu}</td>
              <td className="border border-black p-1">{r.maxPa}</td>
              <td className="border border-black p-1">{r.maxEt}</td>
              <td className="border border-black p-1 font-semibold">{r.maxTot}</td>

              <td className="border border-black p-1">{r.t1.eu}</td>
              <td className="border border-black p-1">{r.t1.pa}</td>
              <td className="border border-black p-1">{r.t1.et}</td>
              <td className="border border-black p-1 font-semibold">{r.t1.tot}</td>
              <td className="border border-black p-1">{r.t1.pct.toFixed(1)}%</td>
              <td className="border border-black p-1 font-bold">{r.t1.gr}</td>

              <td className="border border-black p-1">{r.t2.eu}</td>
              <td className="border border-black p-1">{r.t2.pa}</td>
              <td className="border border-black p-1">{r.t2.et}</td>
              <td className="border border-black p-1 font-semibold">{r.t2.tot}</td>
              <td className="border border-black p-1">{r.t2.pct.toFixed(1)}%</td>
              <td className="border border-black p-1 font-bold">{r.t2.gr}</td>

              <td className="border border-black p-1 font-semibold">{r.annual.tot}</td>
              <td className="border border-black p-1">{r.annual.max}</td>
              <td className="border border-black p-1">{r.annual.pct.toFixed(1)}%</td>
              <td className="border border-black p-1 font-bold">{r.annual.gr}</td>
            </tr>
          ))}

          {/* Totals & Summary Rows */}
          <tr className="text-center font-bold bg-slate-50">
            <td className="border border-black p-1.5 text-left">Total</td>
            <td className="border border-black p-1">{maxTotals.eu}</td>
            <td className="border border-black p-1">{maxTotals.pa}</td>
            <td className="border border-black p-1">{maxTotals.et}</td>
            <td className="border border-black p-1">{maxTotals.tot}</td>

            <td className="border border-black p-1">{t1Total.eu}</td>
            <td className="border border-black p-1">{t1Total.pa}</td>
            <td className="border border-black p-1">{t1Total.et}</td>
            <td className="border border-black p-1">{t1Total.tot}</td>
            <td colSpan={2} className="border border-black p-1">
              {t1Total.pct.toFixed(1)}%
            </td>

            <td className="border border-black p-1">{t2Total.eu}</td>
            <td className="border border-black p-1">{t2Total.pa}</td>
            <td className="border border-black p-1">{t2Total.et}</td>
            <td className="border border-black p-1">{t2Total.tot}</td>
            <td colSpan={2} className="border border-black p-1">
              {t2Total.pct.toFixed(1)}%
            </td>

            <td className="border border-black p-1">{annualTotal.tot}</td>
            <td className="border border-black p-1">{annualTotal.max}</td>
            <td colSpan={2} className="border border-black p-1">
              {annualTotal.pct.toFixed(1)}%
            </td>
          </tr>

          <tr className="text-center font-semibold">
            <td colSpan={5} className="border border-black p-1.5 text-left">
              Percentage
            </td>
            <td colSpan={6} className="border border-black p-1.5">
              {t1Total.pct.toFixed(1)}%
            </td>
            <td colSpan={6} className="border border-black p-1.5">
              {t2Total.pct.toFixed(1)}%
            </td>
            <td colSpan={4} className="border border-black p-1.5">
              {annualTotal.pct.toFixed(1)}%
            </td>
          </tr>

          <tr className="text-center font-semibold">
            <td colSpan={5} className="border border-black p-1.5 text-left">
              Position
            </td>
            <td colSpan={6} className="border border-black p-1.5">
              {report.t1Position}
            </td>
            <td colSpan={6} className="border border-black p-1.5">
              {report.t2Position}
            </td>
            <td colSpan={4} className="border border-black p-1.5">
              {report.annualPosition}
            </td>
          </tr>

          <tr className="text-center">
            <td colSpan={5} className="border border-black p-2 text-left font-semibold">
              Comment
            </td>
            <td colSpan={6} className="border border-black p-2">
              {meta.term1Comment || 'Good'}
            </td>
            <td colSpan={6} className="border border-black p-2">
              {meta.term2Comment || 'Very Good'}
            </td>
            <td colSpan={4} className="border border-black p-2">
              {meta.annualComment || 'Very Good'}
            </td>
          </tr>

          <tr>
            <td colSpan={5} className="border border-black p-2 font-semibold">
              Class teacher&apos;s Signature
            </td>
            <td colSpan={6} className="border border-black p-2 h-8" />
            <td colSpan={6} className="border border-black p-2 h-8" />
            <td colSpan={4} className="border border-black p-2 h-8" />
          </tr>

          <tr>
            <td colSpan={5} className="border border-black p-2 font-semibold">
              Parent&apos;s Signature
            </td>
            <td colSpan={6} className="border border-black p-2 h-8" />
            <td colSpan={6} className="border border-black p-2 h-8" />
            <td colSpan={4} className="border border-black p-2 h-8" />
          </tr>
        </tbody>
      </table>

      {/* Grading Scale Table */}
      <table className="w-full border-collapse border-2 border-black mt-3 text-[10px] text-center tabular-nums">
        <tbody>
          <tr>
            <td rowSpan={3} className="border border-black p-1.5 font-bold text-left w-28">
              Grading scale
            </td>
            <td className="border border-black p-1 font-semibold text-left">Final Grade</td>
            <td className="border border-black p-1">100-80</td>
            <td className="border border-black p-1">79-75</td>
            <td className="border border-black p-1">74-70</td>
            <td className="border border-black p-1">69-65</td>
            <td className="border border-black p-1">64-60</td>
            <td className="border border-black p-1">59-50</td>
            <td className="border border-black p-1">49-0</td>
          </tr>
          <tr>
            <td className="border border-black p-1 font-semibold text-left">Letter Grade</td>
            <td className="border border-black p-1 font-bold">A</td>
            <td className="border border-black p-1 font-bold">B</td>
            <td className="border border-black p-1 font-bold">C</td>
            <td className="border border-black p-1 font-bold">D</td>
            <td className="border border-black p-1 font-bold">E</td>
            <td className="border border-black p-1 font-bold">S</td>
            <td className="border border-black p-1 font-bold">F</td>
          </tr>
          <tr>
            <td className="border border-black p-1 font-semibold text-left">Grade Value</td>
            <td className="border border-black p-1">6</td>
            <td className="border border-black p-1">5</td>
            <td className="border border-black p-1">4</td>
            <td className="border border-black p-1">3</td>
            <td className="border border-black p-1">2</td>
            <td className="border border-black p-1">1</td>
            <td className="border border-black p-1">0</td>
          </tr>
        </tbody>
      </table>

      {/* Bottom Final Decision + Abbreviations + Headteacher Signature */}
      <div className="border-2 border-black mt-3 p-2.5 grid grid-cols-3 gap-4 text-[10px]">
        <div>
          <p className="font-bold">Final Decision</p>
          <p className="mt-2 font-bold text-xs uppercase">{meta.finalDecision}</p>
        </div>
        <div>
          <p className="font-bold">Abbreviations</p>
          <p className="mt-1">EU: End of Unit Assessment</p>
          <p>PA: Practical Assessment</p>
          <p>ET: End of Term Assessment</p>
          <p>GR: Letter grade · TOT: Total · MAX: Maximum</p>
        </div>
        <div className="flex flex-col justify-between">
          <div>
            <p className="font-bold uppercase">HEADTEACHER</p>
            <p className="font-semibold">{schoolConfig.headteacher}</p>
          </div>
          <p className="mt-4 text-right font-semibold">Signature</p>
        </div>
      </div>

      <p className="mt-2 text-center text-[9px] text-slate-600 font-mono-nums">
        Generated by CAMIS · {schoolConfig.schoolName} · {generatedTimestamp}
      </p>
    </div>
  );
};

export const CamisReportView: React.FC<CamisReportViewProps> = ({
  uid,
  students,
  grades,
  subjectConfigs,
  reportMeta,
  schoolConfig,
  availableClasses: propAvailableClasses,
  availableSubjects,
}) => {
  const activeStudents = useMemo(
    () => students.filter((s) => s.status === 'active'),
    [students],
  );

  const availableClasses = useMemo(() => {
    const set = Array.from(
      new Set([...propAvailableClasses, ...activeStudents.map((s) => s.className)]),
    );
    return set.length > 0 ? set : [...CLASSES.slice(3, 9)];
  }, [propAvailableClasses, activeStudents]);

  const [selectedClass, setSelectedClass] = useState<string>(
    availableClasses[0] || 'P4A',
  );
  const classStudents = useMemo(
    () => activeStudents.filter((s) => s.className === selectedClass),
    [activeStudents, selectedClass],
  );
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    classStudents[0]?.id || '',
  );
  const [printMode, setPrintMode] = useState<'single' | 'class' | 'school'>('single');
  const [notice, setNotice] = useState<string | null>(null);
  const singleReportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!availableClasses.includes(selectedClass) && availableClasses[0]) {
      setSelectedClass(availableClasses[0]);
    }
  }, [availableClasses, selectedClass]);

  useEffect(() => {
    if (
      classStudents.length > 0 &&
      !classStudents.some((s) => s.id === selectedStudentId)
    ) {
      setSelectedStudentId(classStudents[0].id);
    }
  }, [classStudents, selectedStudentId]);

  const allSchoolReports = useMemo(() => {
    const groups: ComputedReportData[] = [];
    for (const cls of availableClasses) {
      const clsStudents = activeStudents.filter((s) => s.className === cls);
      if (clsStudents.length > 0) {
        groups.push(
          ...buildReportForClass(
            clsStudents,
            grades,
            subjectConfigs,
            reportMeta,
            schoolConfig,
            uid,
            availableSubjects,
          ),
        );
      }
    }
    return groups;
  }, [
    availableClasses,
    activeStudents,
    grades,
    subjectConfigs,
    reportMeta,
    schoolConfig,
    uid,
    availableSubjects,
  ]);

  const classReports = useMemo(
    () => allSchoolReports.filter((r) => r.student.className === selectedClass),
    [allSchoolReports, selectedClass],
  );

  const singleReport = useMemo(
    () =>
      classReports.find((r) => r.student.id === selectedStudentId) ||
      classReports[0] ||
      null,
    [classReports, selectedStudentId],
  );

  // Editable conduct & remarks for selected single student
  const [conductT1, setConductT1] = useState<number>(36);
  const [conductT2, setConductT2] = useState<number>(36);
  const [commentT1, setCommentT1] = useState<string>('Good');
  const [commentT2, setCommentT2] = useState<string>('Very Good');
  const [commentAnn, setCommentAnn] = useState<string>('Very Good');
  const [finalDecision, setFinalDecision] = useState<'Promoted' | 'Repeat' | 'Pending'>('Promoted');

  useEffect(() => {
    if (singleReport) {
      setConductT1(singleReport.meta.term1Conduct);
      setConductT2(singleReport.meta.term2Conduct);
      setCommentT1(singleReport.meta.term1Comment || 'Good');
      setCommentT2(singleReport.meta.term2Comment || 'Very Good');
      setCommentAnn(singleReport.meta.annualComment || 'Very Good');
      setFinalDecision(singleReport.meta.finalDecision);
    }
  }, [singleReport]);

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleReport) return;
    await saveReportMeta({
      id: slugId(singleReport.student.id, schoolConfig.academicYear),
      studentId: singleReport.student.id,
      academicYear: schoolConfig.academicYear,
      term1Conduct: Math.min(40, Math.max(0, Number(conductT1) || 0)),
      term2Conduct: Math.min(40, Math.max(0, Number(conductT2) || 0)),
      term1Comment: commentT1,
      term2Comment: commentT2,
      annualComment: commentAnn,
      finalDecision,
      updatedByUid: uid,
    });
    setNotice(`Saved conduct & final decision for ${singleReport.student.fullName}.`);
    setTimeout(() => setNotice(null), 4000);
  };

  const triggerPrint = (mode: 'single' | 'class' | 'school') => {
    setPrintMode(mode);
    setTimeout(() => {
      window.print();
    }, 120);
  };

  const handleDownloadSingle = () => {
    if (!singleReport || !singleReportRef.current) return;
    const htmlContent = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>CAMIS Report Card - ${singleReport.student.fullName}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 16px; color: #000; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #000; padding: 4px; }
    .text-center { text-align: center; }
    .text-left { text-align: left; }
    .text-right { text-align: right; }
    .font-bold { font-weight: bold; }
  </style>
</head>
<body>
${singleReportRef.current.innerHTML}
<script>window.onload = function(){ /* Ready to view or print as PDF */ };</script>
</body>
</html>`;
    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `CAMIS_Report_${singleReport.student.className}_${singleReport.student.fullName.replace(/\s+/g, '_')}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const reportsToRender =
    printMode === 'school'
      ? allSchoolReports
      : printMode === 'class'
        ? classReports
        : singleReport
          ? [singleReport]
          : [];

  return (
    <div className="space-y-6">
      {/* Control Toolbar */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              CAMIS Report Card Generation
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Official CAMIS format with Igisubizo Academy crest · Print or download single, per-class, or entire-school semester report cards
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
            >
              {availableClasses.map((c) => (
                <option key={c} value={c}>
                  Class {c}
                </option>
              ))}
            </select>

            <select
              value={selectedStudentId}
              onChange={(e) => {
                setSelectedStudentId(e.target.value);
                setPrintMode('single');
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 min-w-[190px]"
            >
              {classStudents.length === 0 ? (
                <option value="">No students in {selectedClass}</option>
              ) : (
                classStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {/* 4 Action Buttons: Print 1, Download 1, Print Class, Print Whole School */}
        <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-slate-100">
          <button
            type="button"
            disabled={!singleReport}
            onClick={() => triggerPrint('single')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print One Student
          </button>

          <button
            type="button"
            disabled={!singleReport}
            onClick={handleDownloadSingle}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download One
          </button>

          <button
            type="button"
            disabled={classReports.length === 0}
            onClick={() => triggerPrint('class')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print All in Class {selectedClass} ({classReports.length})
          </button>

          <button
            type="button"
            disabled={allSchoolReports.length === 0}
            onClick={() => triggerPrint('school')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-800 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Entire School ({allSchoolReports.length})
          </button>
        </div>

        {/* Conduct & Final Decision Editor for Selected Student */}
        {singleReport && (
          <form
            onSubmit={handleSaveMeta}
            className="pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-6 gap-3 items-end"
          >
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Term 1 Conduct (/40)
              </label>
              <input
                type="number"
                min={0}
                max={40}
                value={conductT1}
                onChange={(e) => setConductT1(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Term 2 Conduct (/40)
              </label>
              <input
                type="number"
                min={0}
                max={40}
                value={conductT2}
                onChange={(e) => setConductT2(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Term 1 Comment
              </label>
              <input
                type="text"
                value={commentT1}
                onChange={(e) => setCommentT1(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Term 2 Comment
              </label>
              <input
                type="text"
                value={commentT2}
                onChange={(e) => setCommentT2(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Final Decision
              </label>
              <select
                value={finalDecision}
                onChange={(e) =>
                  setFinalDecision(
                    e.target.value as 'Promoted' | 'Repeat' | 'Pending',
                  )
                }
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="Promoted">Promoted</option>
                <option value="Repeat">Repeat</option>
                <option value="Pending">Pending</option>
              </select>
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Save Remarks
            </button>
          </form>
        )}

        {notice && (
          <p className="text-xs font-semibold text-emerald-800">{notice}</p>
        )}
      </div>

      {/* Rendered CAMIS Report Cards (Print container + Live Preview) */}
      {reportsToRender.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Add active students and grades in the Administration Room / Teacher Portal to generate CAMIS report cards.
        </div>
      ) : (
        <div className="print-only-container space-y-8">
          {reportsToRender.map((rep, idx) => (
            <div
              key={rep.student.id}
              ref={idx === 0 ? singleReportRef : undefined}
            >
              <CamisSheet report={rep} schoolConfig={schoolConfig} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
