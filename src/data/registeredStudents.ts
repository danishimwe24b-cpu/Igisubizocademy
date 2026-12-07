import { slugId, Student } from '../types';

export interface CsvStudentRow {
  studentId: string;
  studentName: string;
  className: string;
  gender: 'M' | 'F';
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  status: 'active' | 'inactive';
}

export const ATTACHED_REGISTERED_STUDENTS: CsvStudentRow[] = [
  { studentId: '22', studentName: 'Igabe Nollan', className: 'P2B', gender: 'M', parentName: 'Borah Sandra', parentPhone: '0784606113', parentEmail: '', status: 'active' },
  { studentId: '25', studentName: 'Manzi Elise', className: 'P2B', gender: 'M', parentName: 'Beatrice Nyirakaringo', parentPhone: '0792102337', parentEmail: '', status: 'active' },
  { studentId: '23', studentName: 'Mugisha Shema Fred', className: 'P2B', gender: 'M', parentName: 'Ndagijimana Justin', parentPhone: '0788706965', parentEmail: '', status: 'active' },
  { studentId: '24', studentName: 'Serushago Brian', className: 'P2B', gender: 'M', parentName: 'Baraka Dorca', parentPhone: '0781993963', parentEmail: '', status: 'active' },
  { studentId: '29', studentName: 'Berwa Berene', className: 'P4A', gender: 'F', parentName: 'Uwase Amani', parentPhone: '0782070851', parentEmail: '', status: 'active' },
  { studentId: '36', studentName: 'Byishimo Honnore', className: 'P4A', gender: 'F', parentName: 'Toyota Rachel', parentPhone: '0784723610', parentEmail: '', status: 'active' },
  { studentId: '43', studentName: 'Cyiza Eliya', className: 'P4A', gender: 'M', parentName: 'Mwiza Florence', parentPhone: '0789195717', parentEmail: '', status: 'active' },
  { studentId: '33', studentName: 'Cyusa Gratia Bienvenue', className: 'P4A', gender: 'F', parentName: 'Tuyisenge Jeannete', parentPhone: '0789836900', parentEmail: '', status: 'active' },
  { studentId: '34', studentName: 'Gwiza Brave', className: 'P4A', gender: 'M', parentName: 'Masengesho Oliva', parentPhone: '0785419279', parentEmail: '', status: 'active' },
  { studentId: '40', studentName: 'Hirwa Elie', className: 'P4A', gender: 'M', parentName: 'Habiyaremye Patrick', parentPhone: '0788694533', parentEmail: '', status: 'active' },
  { studentId: '17', studentName: 'Ihirwe Jovia', className: 'P4A', gender: 'M', parentName: 'Feza Zaninka', parentPhone: '0789840195', parentEmail: '', status: 'active' },
  { studentId: '26', studentName: 'Ineza Atete Galia', className: 'P4A', gender: 'M', parentName: 'Jean Paul Mugabo', parentPhone: '0783183776', parentEmail: '', status: 'active' },
  { studentId: '27', studentName: 'Ineza Atete Galia', className: 'P4A', gender: 'M', parentName: 'Jean Paul Mugabo', parentPhone: '0783183776', parentEmail: '', status: 'active' },
  { studentId: '32', studentName: 'Ineza Grolia', className: 'P4A', gender: 'F', parentName: 'Gikundiro Divine', parentPhone: '0781979618', parentEmail: '', status: 'active' },
  { studentId: '35', studentName: 'Irasubiza Eva Kazungu', className: 'P4A', gender: 'F', parentName: 'Vumiliya Anwarite', parentPhone: '0791595821', parentEmail: '', status: 'active' },
  { studentId: '28', studentName: 'Isimbi Clear', className: 'P4A', gender: 'F', parentName: 'Nzamukosha Charmante', parentPhone: '0782071001', parentEmail: '', status: 'active' },
  { studentId: '30', studentName: 'Keza Emima', className: 'P4A', gender: 'F', parentName: 'Nyiraremezo Thamari', parentPhone: '0794023830', parentEmail: '', status: 'active' },
  { studentId: '6', studentName: 'Keza Esther', className: 'P4A', gender: 'M', parentName: 'Wimana Dative', parentPhone: '0785525094', parentEmail: '', status: 'active' },
  { studentId: '38', studentName: 'Keza Esther', className: 'P4A', gender: 'F', parentName: 'Uwimana Dancila', parentPhone: '0785541303', parentEmail: '', status: 'active' },
  { studentId: '39', studentName: 'Micomyiza Honnere', className: 'P4A', gender: 'F', parentName: 'Mahoro Justine', parentPhone: '0792539260', parentEmail: '', status: 'active' },
  { studentId: '42', studentName: 'Mwamikazi Fanny', className: 'P4A', gender: 'F', parentName: 'Nyakanyambo Aline', parentPhone: '0782483616', parentEmail: '', status: 'active' },
  { studentId: '47', studentName: 'Nshizirungu Patient', className: 'P4A', gender: 'M', parentName: 'Nyiramugisha Alice', parentPhone: '0790330634', parentEmail: '', status: 'active' },
  { studentId: '37', studentName: 'Nshuti Ethan', className: 'P4A', gender: 'F', parentName: 'Furaha Mahoro', parentPhone: '0783660380', parentEmail: '', status: 'active' },
  { studentId: '44', studentName: 'Ntivuguruzwa Don Franchis', className: 'P4A', gender: 'M', parentName: 'Ntivuguruzwa Daniel', parentPhone: '0783378123', parentEmail: '', status: 'active' },
  { studentId: '31', studentName: 'Nyiramugisha Kevine', className: 'P4A', gender: 'F', parentName: 'Uwamahoro Mediatrice', parentPhone: '0784320565', parentEmail: '', status: 'active' },
  { studentId: '18', studentName: 'Umwiza Fanny', className: 'P4A', gender: 'M', parentName: 'Nzitonda Justin', parentPhone: '0780584046', parentEmail: '', status: 'active' },
  { studentId: '41', studentName: 'Abijuru Prisca', className: 'P4B', gender: 'F', parentName: 'Habiyaremye Patrick', parentPhone: '0788694533', parentEmail: '', status: 'active' },
  { studentId: '11', studentName: 'Ganza Blessing', className: 'P4B', gender: 'M', parentName: 'Nyiramugisha Francine', parentPhone: '0784177301', parentEmail: '', status: 'active' },
  { studentId: '16', studentName: 'Hirwa Maxime', className: 'P4B', gender: 'M', parentName: 'Feza Zaninka', parentPhone: '0789840195', parentEmail: '', status: 'active' },
  { studentId: '4', studentName: 'Hirwa Poulin', className: 'P4B', gender: 'M', parentName: 'Nsengiyumva Joseph', parentPhone: '0788337148/0738311523', parentEmail: '', status: 'active' },
  { studentId: '19', studentName: 'Ikirezi Faith', className: 'P4B', gender: 'M', parentName: 'Nzitonda Justin', parentPhone: '0780584046', parentEmail: '', status: 'active' },
  { studentId: '3', studentName: 'Iranzi Kazungu Herve', className: 'P4B', gender: 'M', parentName: 'Vumiliya Anwarite', parentPhone: '0791595821', parentEmail: '', status: 'active' },
  { studentId: '20', studentName: 'Iriza Ornella', className: 'P4B', gender: 'M', parentName: 'Nyiramwiza Agnes', parentPhone: '0782588830', parentEmail: '', status: 'active' },
  { studentId: '13', studentName: 'Isheja Kendra Gabriela', className: 'P4B', gender: 'M', parentName: 'Ndacyayisenga Pasikaziya', parentPhone: '0784780267', parentEmail: '', status: 'active' },
  { studentId: '21', studentName: 'Isheja Naila', className: 'P4B', gender: 'M', parentName: 'Borah Sandra', parentPhone: '0784606113', parentEmail: '', status: 'active' },
  { studentId: '5', studentName: 'Manzi Fred', className: 'P4B', gender: 'M', parentName: 'Wimana Dative', parentPhone: '0785525094', parentEmail: '', status: 'active' },
  { studentId: '14', studentName: 'Mucyo Pascaline', className: 'P4B', gender: 'M', parentName: 'Ingabire Noela', parentPhone: '0785667951', parentEmail: '', status: 'active' },
  { studentId: '8', studentName: 'Mugabe Amitiya', className: 'P4B', gender: 'M', parentName: 'Mukamana Everine', parentPhone: '0781783335', parentEmail: '', status: 'active' },
  { studentId: '12', studentName: 'Mugisha Steven', className: 'P4B', gender: 'M', parentName: 'Mwamini Olive', parentPhone: '0789062274', parentEmail: '', status: 'active' },
  { studentId: '15', studentName: 'Mugisha Victoire', className: 'P4B', gender: 'M', parentName: 'Mahoro Justine', parentPhone: '0792539260', parentEmail: '', status: 'active' },
  { studentId: '45', studentName: 'Ntivuguruzwa Don Dieu', className: 'P4B', gender: 'M', parentName: 'Ntivuguruzwa Daniel', parentPhone: '0783378123', parentEmail: '', status: 'active' },
  { studentId: '10', studentName: 'Ntwari Emely', className: 'P4B', gender: 'F', parentName: 'Masegesho Oliva', parentPhone: '0785419279', parentEmail: '', status: 'active' },
  { studentId: '46', studentName: 'Rukundo Yves', className: 'P4B', gender: 'M', parentName: 'Nyiramugisha Justine', parentPhone: '0790330659', parentEmail: '', status: 'active' },
  { studentId: '9', studentName: 'Teta Amanda', className: 'P4B', gender: 'F', parentName: 'MUkamusoni Odette', parentPhone: '0788296636', parentEmail: '', status: 'active' },
  { studentId: '7', studentName: 'Umukundwa Jesca', className: 'P4B', gender: 'M', parentName: 'Dusabe Kajibwami', parentPhone: '0790910408', parentEmail: '', status: 'active' },
];

export function csvRowsToStudents(
  rows: CsvStudentRow[],
  uid: string,
  defaultMonthlyFee: number,
  registeredMonth: string,
): Student[] {
  return rows.map((row) => ({
    id: slugId('stu', row.className, row.studentId),
    fullName: row.studentName,
    uniqueIdentifier: row.studentId,
    className: row.className,
    gender: row.gender,
    parentName: row.parentName,
    parentPhone: row.parentPhone,
    parentEmail: row.parentEmail,
    monthlyFee: defaultMonthlyFee,
    registeredMonth,
    status: row.status,
    createdBy: uid,
  }));
}

export function parseStudentCsv(text: string): CsvStudentRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const idxId = header.indexOf('student_id');
  const idxName = header.indexOf('student_name');
  const idxGrade = header.indexOf('grade');
  const idxGender = header.indexOf('gender');
  const idxParent = header.indexOf('parent_name');
  const idxPhone = header.indexOf('parent_phone');
  const idxEmail = header.indexOf('parent_email');
  const idxStatus = header.indexOf('status');

  const out: CsvStudentRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const studentName = idxName >= 0 ? cols[idxName] || '' : '';
    const studentId = idxId >= 0 ? cols[idxId] || String(i) : String(i);
    const className = idxGrade >= 0 ? cols[idxGrade] || 'P4A' : 'P4A';
    if (!studentName) continue;
    const rawGender = (idxGender >= 0 ? cols[idxGender] : 'M').toLowerCase();
    const rawStatus = (idxStatus >= 0 ? cols[idxStatus] : 'active').toLowerCase();

    out.push({
      studentId,
      studentName,
      className,
      gender: rawGender.startsWith('f') ? 'F' : 'M',
      parentName: idxParent >= 0 ? cols[idxParent] || '' : '',
      parentPhone: idxPhone >= 0 ? cols[idxPhone] || '' : '',
      parentEmail: idxEmail >= 0 ? cols[idxEmail] || '' : '',
      status: rawStatus === 'inactive' ? 'inactive' : 'active',
    });
  }
  return out;
}
