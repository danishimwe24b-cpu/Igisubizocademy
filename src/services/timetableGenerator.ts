import {
  DAYS_OF_WEEK,
  slugId,
  SUBJECTS,
  SubjectName,
  Teacher,
  TimetableSlot,
} from '../types';

export interface AutoTimetableConfig {
  targetClasses: string[];
  subjects?: string[];
  startTime: string; // e.g. "08:00"
  periodMinutes: number; // e.g. 45
  periodsPerDay: number; // e.g. 5
  breakAfterPeriod: number; // e.g. 2
  breakMinutes: number; // e.g. 20
}

function addMinutesToTime(hhmm: string, mins: number): string {
  const [hStr, mStr] = hhmm.split(':');
  const total = Number(hStr) * 60 + Number(mStr) + mins;
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function buildDailyPeriods(
  config: AutoTimetableConfig,
): Array<{ startTime: string; endTime: string }> {
  const periods: Array<{ startTime: string; endTime: string }> = [];
  let cursor = config.startTime;

  for (let p = 1; p <= config.periodsPerDay; p++) {
    const startTime = cursor;
    const endTime = addMinutesToTime(startTime, config.periodMinutes);
    periods.push({ startTime, endTime });
    cursor = endTime;
    if (p === config.breakAfterPeriod && config.breakMinutes > 0) {
      cursor = addMinutesToTime(cursor, config.breakMinutes);
    }
  }
  return periods;
}

export function generateConflictFreeTimetable(
  config: AutoTimetableConfig,
  teachers: Teacher[],
  existingSlots: TimetableSlot[],
  replaceClasses: boolean,
  uid: string,
): TimetableSlot[] {
  const activeTeachers = teachers.filter((t) => t.status === 'active');
  if (activeTeachers.length === 0 || config.targetClasses.length === 0) {
    return [];
  }

  const dailyPeriods = buildDailyPeriods(config);
  const generated: TimetableSlot[] = [];

  // Track teacher busy slots (day|startTime -> Set<teacherId>)
  const busyMap = new Map<string, Set<string>>();
  for (const s of existingSlots) {
    if (replaceClasses && config.targetClasses.includes(s.className)) {
      continue;
    }
    const key = `${s.dayOfWeek}|${s.startTime}`;
    if (!busyMap.has(key)) busyMap.set(key, new Set());
    busyMap.get(key)!.add(s.teacherId);
  }

  const activeSubjects =
    config.subjects && config.subjects.length > 0 ? config.subjects : [...SUBJECTS];

  for (let dIdx = 0; dIdx < DAYS_OF_WEEK.length; dIdx++) {
    const day = DAYS_OF_WEEK[dIdx];
    for (let pIdx = 0; pIdx < dailyPeriods.length; pIdx++) {
      const { startTime, endTime } = dailyPeriods[pIdx];
      const busyKey = `${day}|${startTime}`;
      if (!busyMap.has(busyKey)) busyMap.set(busyKey, new Set());
      const busyTeachers = busyMap.get(busyKey)!;

      for (let cIdx = 0; cIdx < config.targetClasses.length; cIdx++) {
        const cls = config.targetClasses[cIdx];
        const subject: SubjectName =
          activeSubjects[(dIdx + pIdx + cIdx) % activeSubjects.length];

        // 1. Try teacher assigned to BOTH class and subject who is free
        let chosen = activeTeachers.find(
          (t) =>
            !busyTeachers.has(t.id) &&
            t.assignedClasses.includes(cls) &&
            t.assignedSubjects.includes(subject),
        );

        // 2. Try teacher assigned to subject who is free
        if (!chosen) {
          chosen = activeTeachers.find(
            (t) =>
              !busyTeachers.has(t.id) && t.assignedSubjects.includes(subject),
          );
        }

        // 3. Try any free teacher
        if (!chosen) {
          chosen = activeTeachers.find((t) => !busyTeachers.has(t.id));
        }

        // 4. Fallback to first teacher if all busy
        if (!chosen) {
          chosen = activeTeachers[(cIdx + pIdx) % activeTeachers.length];
        }

        busyTeachers.add(chosen.id);

        generated.push({
          id: slugId('tt_auto', day, cls, startTime),
          dayOfWeek: day,
          startTime,
          endTime,
          className: cls,
          subject,
          teacherId: chosen.id,
          teacherName: chosen.fullName,
          room: `Room ${cls}`,
          createdBy: uid,
        });
      }
    }
  }

  return generated;
}
