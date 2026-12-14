/**
 * Shim for `@/lib/teacher-server`. No teacher endpoints in the Lane 1
 * contract yet: every function is an honest deferred error. The
 * teacher store already rolls back optimistic writes and records a
 * load error on rejection; parent classroom/message surfaces show
 * their existing empty/error states. Never fake data.
 */
import { deferred, type FnArgs } from "../lib/api";
/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyArgs = FnArgs<any>;
export interface TeacherWorkspaceAnnouncement {
  id: string;
  text: string;
  at: string;
}
export interface TeacherWorkspaceClassroom {
  id: string;
  name: string;
  gradeLevel: string;
  subject: string;
  joinCode: string;
  studentIds: string[];
  announcements: TeacherWorkspaceAnnouncement[];
  createdAt: string;
}
export interface TeacherWorkspaceStudent {
  id: string;
  name: string;
  classroomId: string;
  joinedAt: string;
}
export interface TeacherWorkspaceLesson {
  id: string;
  classroomId: string | null;
  module: string;
  title: string;
  description: string;
  objective: string;
  instructions: string;
  materials: string;
  questions: string;
  completionRequirements: string;
  unitReward: number;
  dueDate: string;
  createdAt: string;
}
export interface TeacherWorkspaceAssignment {
  id: string;
  classroomId: string;
  title: string;
  description: string;
  instructions: string;
  materials: string;
  rubric: string;
  dueDate: string;
  unitReward: number;
  isCreative: boolean;
  status: string;
  createdAt: string;
}
export interface TeacherWorkspaceSubmission {
  id: string;
  assignmentId: string;
  studentId: string;
  studentName: string;
  body: string;
  status: string;
  feedback: string;
  unitsAwarded: number;
  submittedAt: string;
  reviewedAt: string | null;
}
export interface TeacherWorkspaceConnection {
  id: string;
  classroomId: string;
  classroomName: string;
  childName: string;
  status: string;
  educationalPermissions: boolean;
  unitPermissions: boolean;
  requestedAt: string;
  parentUserId: string | null;
  parentAccountName: string | null;
}
export interface TeacherWorkspaceBroadcast {
  id: string;
  audience: string;
  text: string;
  at: string;
}
export interface TeacherWorkspaceThreadMessage {
  id: string;
  from: string;
  text: string;
  at: string;
}
export interface TeacherWorkspaceThread {
  id: string;
  classroomId: string;
  classroomName: string;
  parentName: string;
  childName: string;
  messages: TeacherWorkspaceThreadMessage[];
  updatedAt: string;
}
export interface TeacherWorkspaceUnitEvent {
  id: string;
  classroomId: string;
  studentId: string;
  studentName: string;
  amount: number;
  note: string;
  at: string;
}
export interface TeacherWorkspaceActivity {
  id: string;
  name: string;
  amount: number;
  hint: string;
}
export interface TeacherWorkspaceData {
  teacherName: string;
  classrooms: TeacherWorkspaceClassroom[];
  students: TeacherWorkspaceStudent[];
  lessons: TeacherWorkspaceLesson[];
  assignments: TeacherWorkspaceAssignment[];
  submissions: TeacherWorkspaceSubmission[];
  connections: TeacherWorkspaceConnection[];
  messages: TeacherWorkspaceBroadcast[];
  threads: TeacherWorkspaceThread[];
  classroomUnitBalances: Record<string, number>;
  unitEvents: TeacherWorkspaceUnitEvent[];
  activities: TeacherWorkspaceActivity[];
}
export interface CurriculumLesson {
  module: string;
  title: string;
  description: string;
  objective: string;
  instructions: string;
  materials: string;
  questions: string;
  completionRequirements: string;
  unitReward: number;
}
export interface CreateLessonInput {
  id: string;
  classroomId?: string | null;
  title: string;
  module?: string;
  description?: string;
  objective?: string;
  instructions?: string;
  materials?: string;
  questions?: string;
  completionRequirements?: string;
  unitReward?: number;
  dueDate?: string;
}
export interface UpdateLessonInput {
  id: string;
  classroomId?: string | null;
  title?: string;
  module?: string;
  description?: string;
  objective?: string;
  instructions?: string;
  materials?: string;
  questions?: string;
  completionRequirements?: string;
  unitReward?: number;
  dueDate?: string;
}
export interface CreateAssignmentInput {
  id: string;
  classroomId: string;
  title: string;
  description?: string;
  instructions?: string;
  materials?: string;
  rubric?: string;
  dueDate?: string;
  unitReward?: number;
  isCreative?: boolean;
}
export interface UpdateAssignmentInput {
  id: string;
  title?: string;
  description?: string;
  instructions?: string;
  materials?: string;
  rubric?: string;
  dueDate?: string;
  unitReward?: number;
  isCreative?: boolean;
}
export interface ParentClassroomConnection {
  id: string;
  classroomId: string;
  classroomName: string;
  teacherName: string;
  childName: string;
  status: string;
  requestedAt: string;
}
export interface ParentThread {
  id: string;
  parentName: string;
  childName: string;
  classroomName: string;
  teacherName: string;
  updatedAt: string;
  messages: { id: string; sender: string; body: string; at: string }[];
}
export interface ChalkboardStroke {
  seq: number;
  color: string;
  size: number;
  eraser: boolean;
  points: [number, number][];
}
export interface LiveChalkboardSession {
  id: string;
  classroomId: string;
  teacherName: string;
  title: string;
  startedAt: string;
}
export interface RaisedHand {
  id: string;
  studentId: string;
  studentName: string;
  raisedAt: string;
  position: number;
}
export interface QuickPoll {
  id: string;
  question: string;
  options: string[];
  isOpen: boolean;
  createdAt: string;
  totalResponses: number;
  counts: number[];
  myChoice: number | null;
}
export interface LibraryItem {
  id: string;
  kind: "material" | "note" | "link";
  title: string;
  refId: string | null;
  body: string | null;
  createdAt: string;
}
export interface LibraryFolder {
  id: string;
  name: string;
  items: LibraryItem[];
  createdAt: string;
}
export interface LibraryFile {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export const CURRICULUM: any[] = [];
export const loadTeacherWorkspace = async (_args?: AnyArgs): Promise<TeacherWorkspaceData> => deferred("Teacher workspace");
export const createClassroom = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const regenClassroomJoinCode = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const postAnnouncement = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const addClassroomStudent = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const removeClassroomStudent = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const importClassroomRoster = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const enrollStudentByCode = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const createLesson = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const updateLesson = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const deleteLesson = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const createAssignment = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const updateAssignment = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const closeAssignment = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const deleteAssignment = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const logAssignmentSubmission = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const reviewAssignmentSubmission = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const awardClassroomUnits = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const requestClassroomConnection = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const setClassroomConnectionStatus = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const setClassroomConnectionPermissions = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const startFamilyThread = async (_args?: AnyArgs): Promise<any> => deferred("Family messages");
export const sendThreadMessage = async (_args?: AnyArgs): Promise<any> => deferred("Family messages");
export const createEarningActivity = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const updateEarningActivity = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const deleteEarningActivity = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const setTeacherName = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const requestTeacherVerification = async (_args?: AnyArgs): Promise<any> => deferred("Teacher verification");
export const joinClassroomByCode = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const listMyClassroomConnections = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const listParentThreads = async (_args?: AnyArgs): Promise<any> => deferred("Family messages");
export const startParentThread = async (_args?: AnyArgs): Promise<any> => deferred("Family messages");
export const getMyUnreadMessageCount = async (_args?: AnyArgs): Promise<any> => deferred("Family messages");
export const markThreadRead = async (_args?: AnyArgs): Promise<any> => deferred("Family messages");
export const sendParentThreadMessage = async (_args?: AnyArgs): Promise<any> => deferred("Family messages");
export const startChalkboardSession = async (_args?: AnyArgs): Promise<any> => deferred("Live chalkboard");
export const endChalkboardSession = async (_args?: AnyArgs): Promise<any> => deferred("Live chalkboard");
export const pushChalkboardStrokes = async (_args?: AnyArgs): Promise<any> => deferred("Live chalkboard");
export const getLiveChalkboardSession = async (_args?: AnyArgs): Promise<any> => deferred("Live chalkboard");
export const getChalkboardStrokes = async (_args?: AnyArgs): Promise<any> => deferred("Live chalkboard");
export const clearChalkboardSession = async (_args?: AnyArgs): Promise<any> => deferred("Live chalkboard");
export const raiseHand = async (_args?: AnyArgs): Promise<any> => deferred("Live chalkboard");
export const lowerHand = async (_args?: AnyArgs): Promise<any> => deferred("Live chalkboard");
export const getRaisedHands = async (_args?: AnyArgs): Promise<any> => deferred("Live chalkboard");
export const callOnStudent = async (_args?: AnyArgs): Promise<any> => deferred("Classroom features");
export const getMyHandStatus = async (_args?: AnyArgs): Promise<any> => deferred("Live chalkboard");
export const createQuickPoll = async (_args?: AnyArgs): Promise<any> => deferred("Live chalkboard");
export const closeQuickPoll = async (_args?: AnyArgs): Promise<any> => deferred("Live chalkboard");
export const getOpenPoll = async (_args?: AnyArgs): Promise<any> => deferred("Live chalkboard");
export const answerPoll = async (_args?: AnyArgs): Promise<any> => deferred("Live chalkboard");
export const listLibrary = async (_args?: AnyArgs): Promise<{ folders: LibraryFolder[] }> => deferred("Teacher library");
export const createFolder = async (_args?: AnyArgs): Promise<any> => deferred("Teacher library");
export const renameFolder = async (_args?: AnyArgs): Promise<any> => deferred("Teacher library");
export const deleteFolder = async (_args?: AnyArgs): Promise<any> => deferred("Teacher library");
export const addLibraryItem = async (_args?: AnyArgs): Promise<any> => deferred("Teacher library");
export const removeLibraryItem = async (_args?: AnyArgs): Promise<any> => deferred("Teacher library");
export const getFileUploadUrl = async (_args?: AnyArgs): Promise<any> => deferred("Teacher library");
export const confirmFileUpload = async (_args?: AnyArgs): Promise<any> => deferred("Teacher library");
export const listLibraryFiles = async (_args?: AnyArgs): Promise<any> => deferred("Teacher library");
export const getFileDownloadUrl = async (_args?: AnyArgs): Promise<any> => deferred("Teacher library");
export const deleteLibraryFile = async (_args?: AnyArgs): Promise<any> => deferred("Teacher library");
