import type { z } from 'zod';
import type {
  adminAuditListResponseSchema,
  adminAuditQuerySchema,
  adminBranchSchema,
  adminBranchesListResponseSchema,
  adminCreateBranchRequestSchema,
  adminCreateUserRequestSchema,
  adminOverviewBranchSchema,
  adminOverviewVoidsSchema,
  adminUpdateBranchRequestSchema,
  adminUpdateUserRequestSchema,
  adminUsersListResponseSchema,
  adminUsersQuerySchema,
  epAdm07QuerySchema,
  epAdm07ResponseSchema,
} from './schemas/admin';
import type {
  authGoogleAndroidResponseSchema,
  authGoogleDesktopResponseSchema,
  authGoogleRequestSchema,
  authGoogleResponseSchema,
  authGoogleWebResponseSchema,
  authCodeRequestSchema,
  authCodeVerifyRequestSchema,
  authForgotRequestSchema,
  authOkResponseSchema,
  authPasswordRequestSchema,
  authResetRequestSchema,
  mePasswordRequestSchema,
  meUsernameRequestSchema,
  meUsernameResponseSchema,
  pushTokenDeleteRequestSchema,
  pushTokenRequestSchema,
  healthResponseSchema,
  meResponseSchema,
  publicBranchResponseSchema,
  testSessionAndroidResponseSchema,
  testSessionRequestSchema,
  testSessionResponseSchema,
  testSessionWebResponseSchema,
} from './schemas/auth';
import type {
  apiErrorBodySchema,
  auditEntrySchema,
  branchRefSchema,
  clientKindSchema,
  confirmItemSchema,
  groupMismatchSchema,
  memberStateSchema,
  methodSchema,
  refSchema,
  roleSchema,
  studentGroupSchema,
  studentRefSchema,
  userSchema,
} from './schemas/common';

export type Role = z.infer<typeof roleSchema>;
export type Method = z.infer<typeof methodSchema>;
export type ClientKind = z.infer<typeof clientKindSchema>;
export type Ref = z.infer<typeof refSchema>;
export type StudentRef = z.infer<typeof studentRefSchema>;
export type BranchRef = z.infer<typeof branchRefSchema>;
export type User = z.infer<typeof userSchema>;
export type ConfirmItem = z.infer<typeof confirmItemSchema>;
export type ApiErrorBody = z.infer<typeof apiErrorBodySchema>;
export type AuditEntry = z.infer<typeof auditEntrySchema>;

export type AuthGoogleRequest = z.infer<typeof authGoogleRequestSchema>;
export type AuthGoogleWebResponse = z.infer<typeof authGoogleWebResponseSchema>;
export type AuthGoogleAndroidResponse = z.infer<typeof authGoogleAndroidResponseSchema>;
export type AuthGoogleDesktopResponse = z.infer<typeof authGoogleDesktopResponseSchema>;
export type AuthGoogleResponse = z.infer<typeof authGoogleResponseSchema>;
export type TestSessionRequest = z.infer<typeof testSessionRequestSchema>;
export type TestSessionWebResponse = z.infer<typeof testSessionWebResponseSchema>;
export type TestSessionAndroidResponse = z.infer<typeof testSessionAndroidResponseSchema>;
export type TestSessionResponse = z.infer<typeof testSessionResponseSchema>;
export type MeResponse = z.infer<typeof meResponseSchema>;
export type AuthPasswordRequest = z.input<typeof authPasswordRequestSchema>;
export type AuthForgotRequest = z.input<typeof authForgotRequestSchema>;
export type AuthCodeRequest = z.input<typeof authCodeRequestSchema>;
export type AuthCodeVerifyRequest = z.input<typeof authCodeVerifyRequestSchema>;
export type AuthResetRequest = z.infer<typeof authResetRequestSchema>;
export type AuthOkResponse = z.infer<typeof authOkResponseSchema>;
export type MePasswordRequest = z.infer<typeof mePasswordRequestSchema>;
export type MeUsernameRequest = z.input<typeof meUsernameRequestSchema>;
export type MeUsernameResponse = z.infer<typeof meUsernameResponseSchema>;
export type PushTokenRequest = z.input<typeof pushTokenRequestSchema>;
export type PushTokenDeleteRequest = z.input<typeof pushTokenDeleteRequestSchema>;
export type PublicBranchResponse = z.infer<typeof publicBranchResponseSchema>;
export type HealthResponse = z.infer<typeof healthResponseSchema>;

export type AdminBranch = z.infer<typeof adminBranchSchema>;
export type AdminBranchesListResponse = z.infer<typeof adminBranchesListResponseSchema>;
export type AdminCreateBranchRequest = z.infer<typeof adminCreateBranchRequestSchema>;
export type AdminUpdateBranchRequest = z.infer<typeof adminUpdateBranchRequestSchema>;
export type AdminUsersQuery = z.infer<typeof adminUsersQuerySchema>;
export type AdminUsersListResponse = z.infer<typeof adminUsersListResponseSchema>;
export type AdminCreateUserRequest = z.infer<typeof adminCreateUserRequestSchema>;
export type AdminUpdateUserRequest = z.infer<typeof adminUpdateUserRequestSchema>;
export type AdminAuditQuery = z.infer<typeof adminAuditQuerySchema>;
import type {
  classActionSchema,
  classEntryKindSchema,
  classEntrySchema,
  classTypeSchema,
  epCls01ResponseSchema,
  epCls02RequestSchema,
  epCls02ResponseSchema,
  epCls03RequestSchema,
  epCls03ResponseSchema,
} from './schemas/classes';
import type {
  alertLevelSchema,
  alertSchema,
  dashboardExpenseBreakdownItemSchema,
  dashboardTrendItemSchema,
  epDash01QuerySchema,
  epDash01ResponseSchema,
  epDash02ResponseSchema,
  epDash03ResponseSchema,
  monthFiguresSchema,
  nowFiguresSchema,
  previousMonthFiguresSchema,
} from './schemas/dashboard';
import type { filePurposeSchema, fileUploadResponseSchema } from './schemas/files';
import type {
  duesItemSchema,
  duesListResponseSchema,
  duesQuerySchema,
  duesRemindScopeSchema,
  duesTotalsSchema,
  epPay07ResponseSchema,
  epPay08RequestSchema,
  epPay08ResponseSchema,
  epPay09RequestSchema,
  epPay09ResponseSchema,
  epPay10ResponseSchema,
  epPay11RequestSchema,
  epPay11ResponseSchema,
  epPay12QuerySchema,
  epPay12ResponseSchema,
  epPay13QuerySchema,
  epPay13ResponseSchema,
  epPay14ResponseSchema,
  epPay15RequestSchema,
  epPay15ResponseSchema,
  epStu24ResponseSchema,
  pendingCollectionSchema,
  cashHandoverSchema,
  cashWithInstructorSchema,
  collectFeeMethodSchema,
  paymentKindSchema,
  paymentSchema,
  paymentsListResponseSchema,
  paymentsQuerySchema,
  paymentTotalsSchema,
  receiptBranchSchema,
  receiptResponseSchema,
  receiptStudentSchema,
  recordPaymentRequestSchema,
  recordPaymentResponseSchema,
  recordRefundRequestSchema,
  voidPaymentMessageSchema,
  voidPaymentRequestSchema,
  voidPaymentResponseSchema,
} from './schemas/payments';
import type {
  classDefaultsSettingSchema,
  feeReminderSettingSchema,
  testReminderSettingSchema,
  groupsSettingSchema,
  licenceClassItemSchema,
  licenceClassesSettingSchema,
  paymentQrSettingSchema,
  profileSettingSchema,
  reminderItemSchema,
  safetyClassSettingSchema,
  settingKeySchema,
  settingsResponseSchema,
  welcomeSettingSchema,
} from './schemas/settings';
import type {
  createStaffRequestSchema,
  staffDetailResponseSchema,
  staffListItemSchema,
  staffListResponseSchema,
  staffLoginInfoSchema,
  staffQuerySchema,
  staffSchema,
  updateStaffRequestSchema,
  instructorPermissionsSchema,
} from './schemas/staff';
import type {
  archiveStudentRequestSchema,
  deleteStudentRequestSchema,
  bulkCommitRequestSchema,
  bulkCommitResponseSchema,
  bulkValidateRequestSchema,
  bulkValidateResponseSchema,
  classProgressSchema,
  classStatusSchema,
  createStudentRequestSchema,
  createStudentResponseSchema,
  duplicatePhoneConfirmItemSchema,
  estimateSchema,
  importRowSchema,
  importRowStatusSchema,
  initialPaymentRequestSchema,
  learnersPassedRequestSchema,
  learnersPassedResponseSchema,
  messageResultSchema,
  paymentStatusSchema,
  queuedSchema,
  searchQuerySchema,
  searchResponseSchema,
  searchResultItemSchema,
  skipReasonSchema,
  studentCategorySchema,
  studentDetailResponseSchema,
  studentGenderSchema,
  studentHistoryListResponseSchema,
  studentMessagesListResponseSchema,
  studentLiteSchema,
  studentMoneySchema,
  studentListRowSchema,
  studentRowSchema,
  studentSafetySchema,
  studentSchema,
  studentStaffResponseSchema,
  updateStudentResponseSchema,
  studentStageSchema,
  studentStatusSchema,
  studentsListResponseSchema,
  studentsQuerySchema,
  testDateRequestSchema,
  testDateResponseSchema,
  testDateSkipReasonSchema,
  learnersTestDateRequestSchema,
  learnersTestDateResponseSchema,
  updateStudentRequestSchema,
  discountRequestSchema,
  enrolOptionSchema,
  enrolRequestSchema,
  enrolResponseSchema,
  epStu23QuerySchema,
  epStu23ResponseSchema,
  epStu24RequestSchema,
  epStu25RequestSchema,
  epStu25ResponseSchema,
  pendingStudentLiteSchema,
  pendingStudentSchema,
  pendingStudentStatusSchema,
  instructorStageRequestSchema,
  instructorStageResponseSchema,
  pastFoldersResponseSchema,
} from './schemas/students';

export type AdminAuditListResponse = z.infer<typeof adminAuditListResponseSchema>;

export type PaymentKind = z.infer<typeof paymentKindSchema>;
export type Payment = z.infer<typeof paymentSchema>;
export type PaymentTotals = z.infer<typeof paymentTotalsSchema>;
export type PaymentsQuery = z.infer<typeof paymentsQuerySchema>;
export type PaymentsListResponse = z.infer<typeof paymentsListResponseSchema>;
export type RecordPaymentRequest = z.infer<typeof recordPaymentRequestSchema>;
export type RecordPaymentResponse = z.infer<typeof recordPaymentResponseSchema>;
export type RecordRefundRequest = z.infer<typeof recordRefundRequestSchema>;
export type ReceiptBranch = z.infer<typeof receiptBranchSchema>;
export type ReceiptStudent = z.infer<typeof receiptStudentSchema>;
export type ReceiptResponse = z.infer<typeof receiptResponseSchema>;
export type VoidPaymentRequest = z.infer<typeof voidPaymentRequestSchema>;
export type VoidPaymentMessage = z.infer<typeof voidPaymentMessageSchema>;
export type VoidPaymentResponse = z.infer<typeof voidPaymentResponseSchema>;
export type DuesItem = z.infer<typeof duesItemSchema>;
export type DuesTotals = z.infer<typeof duesTotalsSchema>;
export type DuesQuery = z.infer<typeof duesQuerySchema>;
export type DuesListResponse = z.infer<typeof duesListResponseSchema>;
export type EpPay07Response = z.infer<typeof epPay07ResponseSchema>;
export type DuesRemindScope = z.infer<typeof duesRemindScopeSchema>;
export type EpPay08Request = z.infer<typeof epPay08RequestSchema>;
export type EpPay08Response = z.infer<typeof epPay08ResponseSchema>;
export type CollectFeeMethod = z.infer<typeof collectFeeMethodSchema>;
export type EpPay09Request = z.infer<typeof epPay09RequestSchema>;
export type EpPay09Response = z.infer<typeof epPay09ResponseSchema>;
export type CashHandover = z.infer<typeof cashHandoverSchema>;
export type CashWithInstructor = z.infer<typeof cashWithInstructorSchema>;
export type EpPay10Response = z.infer<typeof epPay10ResponseSchema>;
export type EpPay11Request = z.infer<typeof epPay11RequestSchema>;
export type EpPay11Response = z.infer<typeof epPay11ResponseSchema>;
export type EpPay12Query = z.infer<typeof epPay12QuerySchema>;
export type EpPay12Response = z.infer<typeof epPay12ResponseSchema>;
export type PendingCollection = z.infer<typeof pendingCollectionSchema>;
export type EpPay13Query = z.infer<typeof epPay13QuerySchema>;
export type EpPay13Response = z.infer<typeof epPay13ResponseSchema>;
export type EpPay14Response = z.infer<typeof epPay14ResponseSchema>;
export type EpPay15Request = z.infer<typeof epPay15RequestSchema>;
export type EpPay15Response = z.infer<typeof epPay15ResponseSchema>;

export type ClassEntryKind = z.infer<typeof classEntryKindSchema>;
export type ClassAction = z.infer<typeof classActionSchema>;
export type ClassType = z.infer<typeof classTypeSchema>;
export type ClassEntry = z.infer<typeof classEntrySchema>;
export type EpCls01Response = z.infer<typeof epCls01ResponseSchema>;
export type EpCls02Request = z.infer<typeof epCls02RequestSchema>;
export type EpCls02Response = z.infer<typeof epCls02ResponseSchema>;
export type EpCls03Request = z.infer<typeof epCls03RequestSchema>;
export type EpCls03Response = z.infer<typeof epCls03ResponseSchema>;

export type PreviousMonthFigures = z.infer<typeof previousMonthFiguresSchema>;
export type MonthFigures = z.infer<typeof monthFiguresSchema>;
export type NowFigures = z.infer<typeof nowFiguresSchema>;
export type DashboardTrendItem = z.infer<typeof dashboardTrendItemSchema>;
export type DashboardExpenseBreakdownItem = z.infer<typeof dashboardExpenseBreakdownItemSchema>;
export type EpDash01Query = z.infer<typeof epDash01QuerySchema>;
export type EpDash01Response = z.infer<typeof epDash01ResponseSchema>;
export type EpDash02Response = z.infer<typeof epDash02ResponseSchema>;

export type StudentCategory = z.infer<typeof studentCategorySchema>;
export type StudentGender = z.infer<typeof studentGenderSchema>;
export type StudentStage = z.infer<typeof studentStageSchema>;
export type StudentStatus = z.infer<typeof studentStatusSchema>;
export type PaymentStatus = z.infer<typeof paymentStatusSchema>;
export type ClassStatus = z.infer<typeof classStatusSchema>;
export type MessageResult = z.infer<typeof messageResultSchema>;
export type SkipReason = z.infer<typeof skipReasonSchema>;
export type StudentMoney = z.infer<typeof studentMoneySchema>;
export type ClassProgress = z.infer<typeof classProgressSchema>;
export type StudentSafety = z.infer<typeof studentSafetySchema>;
export type Student = z.infer<typeof studentSchema>;
export type StudentLite = z.infer<typeof studentLiteSchema>;
export type StudentRow = z.infer<typeof studentRowSchema>;
export type StudentListRow = z.infer<typeof studentListRowSchema>;
export type StudentsQuery = z.infer<typeof studentsQuerySchema>;
export type StudentsListResponse = z.infer<typeof studentsListResponseSchema>;
export type InitialPaymentRequest = z.infer<typeof initialPaymentRequestSchema>;
export type CreateStudentRequest = z.infer<typeof createStudentRequestSchema>;
export type CreateStudentResponse = z.infer<typeof createStudentResponseSchema>;
export type DuplicatePhoneConfirmItem = z.infer<typeof duplicatePhoneConfirmItemSchema>;
export type StudentDetailResponse = z.infer<typeof studentDetailResponseSchema>;
export type UpdateStudentRequest = z.infer<typeof updateStudentRequestSchema>;
export type StudentStaffResponse = z.infer<typeof studentStaffResponseSchema>;
export type UpdateStudentResponse = z.infer<typeof updateStudentResponseSchema>;
export type ArchiveStudentRequest = z.infer<typeof archiveStudentRequestSchema>;
export type DeleteStudentRequest = z.infer<typeof deleteStudentRequestSchema>;
export type SearchQuery = z.infer<typeof searchQuerySchema>;
export type SearchResultItem = z.infer<typeof searchResultItemSchema>;
export type SearchResponse = z.infer<typeof searchResponseSchema>;
export type Estimate = z.infer<typeof estimateSchema>;
export type Queued = z.infer<typeof queuedSchema>;
export type LearnersPassedRequest = z.infer<typeof learnersPassedRequestSchema>;
export type LearnersPassedResponse = z.infer<typeof learnersPassedResponseSchema>;
export type TestDateRequest = z.infer<typeof testDateRequestSchema>;
export type TestDateResponse = z.infer<typeof testDateResponseSchema>;
export type TestDateSkipReason = z.infer<typeof testDateSkipReasonSchema>;
export type LearnersTestDateRequest = z.infer<typeof learnersTestDateRequestSchema>;
export type LearnersTestDateResponse = z.infer<typeof learnersTestDateResponseSchema>;
export type ImportRow = z.infer<typeof importRowSchema>;
export type ImportRowStatus = z.infer<typeof importRowStatusSchema>;
export type BulkValidateRequest = z.infer<typeof bulkValidateRequestSchema>;
export type BulkValidateResponse = z.infer<typeof bulkValidateResponseSchema>;
export type BulkCommitRequest = z.infer<typeof bulkCommitRequestSchema>;
export type BulkCommitResponse = z.infer<typeof bulkCommitResponseSchema>;
export type StudentHistoryListResponse = z.infer<typeof studentHistoryListResponseSchema>;
export type StudentMessagesListResponse = z.infer<typeof studentMessagesListResponseSchema>;

export type SettingKey = z.infer<typeof settingKeySchema>;
export type ProfileSetting = z.infer<typeof profileSettingSchema>;
export type ClassDefaultsSetting = z.infer<typeof classDefaultsSettingSchema>;
export type LicenceClassItem = z.infer<typeof licenceClassItemSchema>;
export type LicenceClassesSetting = z.infer<typeof licenceClassesSettingSchema>;
export type FeeReminderSetting = z.infer<typeof feeReminderSettingSchema>;
export type TestReminderSetting = z.infer<typeof testReminderSettingSchema>;
export type ReminderItem = z.infer<typeof reminderItemSchema>;
export type SafetyClassSetting = z.infer<typeof safetyClassSettingSchema>;
export type WelcomeSetting = z.infer<typeof welcomeSettingSchema>;
export type GroupsSetting = z.infer<typeof groupsSettingSchema>;
export type SettingsResponse = z.infer<typeof settingsResponseSchema>;
export type PaymentQrSetting = z.infer<typeof paymentQrSettingSchema>;
export type SettingValueMap = {
  profile: ProfileSetting;
  class_defaults: ClassDefaultsSetting;
  licence_classes: LicenceClassesSetting;
  fee_reminder: FeeReminderSetting;
  test_reminder: TestReminderSetting;
  safety_class: SafetyClassSetting;
  welcome: WelcomeSetting;
  groups: GroupsSetting;
  payment_qr: PaymentQrSetting;
  vehicles: VehiclesSetting;
  paperwork_kinds: PaperworkKindsSetting;
};

export type Staff = z.infer<typeof staffSchema>;
export type StaffListItem = z.infer<typeof staffListItemSchema>;
export type StaffQuery = z.infer<typeof staffQuerySchema>;
export type StaffListResponse = z.infer<typeof staffListResponseSchema>;
export type CreateStaffRequest = z.infer<typeof createStaffRequestSchema>;
export type UpdateStaffRequest = z.infer<typeof updateStaffRequestSchema>;
export type StaffLoginInfo = z.infer<typeof staffLoginInfoSchema>;
export type StaffDetailResponse = z.infer<typeof staffDetailResponseSchema>;

export type FilePurpose = z.infer<typeof filePurposeSchema>;
export type FileUploadResponse = z.infer<typeof fileUploadResponseSchema>;

import type {
  announceScopeSchema,
  epAdm10ResponseSchema,
  epAdm11RequestSchema,
  epAdm13RequestSchema,
  epAdm14RequestSchema,
  epAdm16RequestSchema,
  epAdm16ResponseSchema,
  epWa01ResponseSchema,
  epWa02ResponseSchema,
  epWa03RequestSchema,
  epWa04RequestSchema,
  epWa04ResponseSchema,
  epWa06QuerySchema,
  epWa06ResponseSchema,
  epWa10RequestSchema,
  epWa10ResponseSchema,
  epWa11RequestSchema,
  epWa11ResponseSchema,
  epWa12QuerySchema,
  gatewayHealthSchema,
  outboxItemSchema,
  outboxStatusSchema,
  outboxTargetTypeSchema,
  senderDesiredSchema,
  senderLinkMethodSchema,
  sendTemplateKindSchema,
  senderSchema,
  senderStatusSchema,
  templateKindSchema,
  waStatusSenderSchema,
  waTemplateSchema,
  epWa13RequestSchema,
  epWa15RequestSchema,
  linkStateSchema,
} from './schemas/wa';
import type {
  epGrp01QuerySchema,
  epGrp01ResponseSchema,
  epGrp02RequestSchema,
  epGrp02ResponseSchema,
  epGrp03ResponseSchema,
  epGrp04RequestSchema,
  epGrp04ResponseSchema,
  epGrp05RequestSchema,
  epGrp05ResponseSchema,
  epGrp11ResponseSchema,
  epGrp08RequestSchema,
  epGrp08ResponseSchema,
  groupGenderSchema,
  groupMemberSchema,
  groupMemberSourceSchema,
  groupSchema,
  groupWaStatusSchema,
  epGrp09RequestSchema,
  epGrp09ResponseSchema,
  epGrp10RequestSchema,
  epGrp10ResponseSchema,
  groupAddErrorSchema,
  groupAddSkipReasonSchema,
  groupPlacementSchema,
  groupStepSchema,
  bringInSkipSchema,
  epGrp12DryRunResponseSchema,
  epGrp12RequestSchema,
  epGrp12ResponseSchema,
  epGrp12RunResponseSchema,
  epGrp13DryRunResponseSchema,
  epGrp13RequestSchema,
  epGrp13ResponseSchema,
  epGrp13RunResponseSchema,
} from './schemas/groups';
import type {
  epGw01RequestSchema,
  epGw01ResponseSchema,
  epGw02RequestSchema,
  epGw02ResponseSchema,
} from './schemas/gateway';
import type {
  attendanceMarkSchema,
  attendanceSchema,
  attendanceStatusSchema,
  epSaf01QuerySchema,
  epSaf01ResponseSchema,
  epSaf02RequestSchema,
  epSaf02ResponseSchema,
  epSaf03ResponseSchema,
  epSaf04RequestSchema,
  epSaf04ResponseSchema,
  epSaf05RequestSchema,
  epSaf05ResponseSchema,
  epSaf06RequestSchema,
  epSaf06ResponseSchema,
  epSaf08RequestSchema,
  epSaf08ResponseSchema,
  epSaf09RequestSchema,
  epSaf09ResponseSchema,
  epSaf10QuerySchema,
  epSaf10ResponseSchema,
  reminderSchema,
  remindersSentItemSchema,
  safetyCandidateSchema,
  safetyClassCountsSchema,
  safetyClassSchema,
  safetyClassStatusSchema,
  safetyLeftOutSchema,
} from './schemas/safety';

export type SenderStatus = z.infer<typeof senderStatusSchema>;
export type SenderDesired = z.infer<typeof senderDesiredSchema>;
export type SenderLinkMethod = z.infer<typeof senderLinkMethodSchema>;
export type Sender = z.infer<typeof senderSchema>;
export type GatewayHealth = z.infer<typeof gatewayHealthSchema>;
export type EpAdm10Response = z.infer<typeof epAdm10ResponseSchema>;
export type EpAdm11Request = z.infer<typeof epAdm11RequestSchema>;
export type EpAdm13Request = z.infer<typeof epAdm13RequestSchema>;
export type EpAdm14Request = z.infer<typeof epAdm14RequestSchema>;
export type EpAdm16Request = z.infer<typeof epAdm16RequestSchema>;
export type EpAdm16Response = z.infer<typeof epAdm16ResponseSchema>;

export type WaTemplateKind = z.infer<typeof templateKindSchema>;
export type OutboxStatus = z.infer<typeof outboxStatusSchema>;
export type OutboxTargetType = z.infer<typeof outboxTargetTypeSchema>;
export type OutboxItem = z.infer<typeof outboxItemSchema>;
export type WaStatusSender = z.infer<typeof waStatusSenderSchema>;
export type EpWa01Response = z.infer<typeof epWa01ResponseSchema>;
export type WaTemplate = z.infer<typeof waTemplateSchema>;
export type EpWa02Response = z.infer<typeof epWa02ResponseSchema>;
export type EpWa03Request = z.infer<typeof epWa03RequestSchema>;
export type EpWa04Request = z.infer<typeof epWa04RequestSchema>;
export type EpWa04Response = z.infer<typeof epWa04ResponseSchema>;
export type EpWa06Query = z.infer<typeof epWa06QuerySchema>;
export type EpWa06Response = z.infer<typeof epWa06ResponseSchema>;
export type AnnounceScope = z.infer<typeof announceScopeSchema>;
export type EpWa10Request = z.infer<typeof epWa10RequestSchema>;
export type EpWa10Response = z.infer<typeof epWa10ResponseSchema>;
export type SendTemplateKind = z.infer<typeof sendTemplateKindSchema>;
export type EpWa11Request = z.infer<typeof epWa11RequestSchema>;
export type EpWa11Response = z.infer<typeof epWa11ResponseSchema>;
export type EpWa12Query = z.infer<typeof epWa12QuerySchema>;

export type GroupGender = z.infer<typeof groupGenderSchema>;
export type GroupWaStatus = z.infer<typeof groupWaStatusSchema>;
export type GroupMemberSource = z.infer<typeof groupMemberSourceSchema>;
export type Group = z.infer<typeof groupSchema>;
export type GroupMember = z.infer<typeof groupMemberSchema>;
export type EpGrp01Query = z.infer<typeof epGrp01QuerySchema>;
export type EpGrp01Response = z.infer<typeof epGrp01ResponseSchema>;
export type EpGrp02Request = z.infer<typeof epGrp02RequestSchema>;
export type EpGrp02Response = z.infer<typeof epGrp02ResponseSchema>;
export type EpGrp03Response = z.infer<typeof epGrp03ResponseSchema>;
export type EpGrp04Request = z.infer<typeof epGrp04RequestSchema>;
export type EpGrp04Response = z.infer<typeof epGrp04ResponseSchema>;
export type EpGrp05Request = z.infer<typeof epGrp05RequestSchema>;
export type EpGrp05Response = z.infer<typeof epGrp05ResponseSchema>;
export type EpGrp11Response = z.infer<typeof epGrp11ResponseSchema>;
export type EpGrp08Request = z.infer<typeof epGrp08RequestSchema>;
export type EpGrp08Response = z.infer<typeof epGrp08ResponseSchema>;

export type EpGw01Request = z.infer<typeof epGw01RequestSchema>;
export type EpGw01Response = z.infer<typeof epGw01ResponseSchema>;
export type EpGw02Request = z.infer<typeof epGw02RequestSchema>;
export type EpGw02Response = z.infer<typeof epGw02ResponseSchema>;

export type Reminder = z.infer<typeof reminderSchema>;
export type SafetyClassStatus = z.infer<typeof safetyClassStatusSchema>;
export type SafetyClassCounts = z.infer<typeof safetyClassCountsSchema>;
export type SafetyClass = z.infer<typeof safetyClassSchema>;
export type AttendanceStatus = z.infer<typeof attendanceStatusSchema>;
export type Attendance = z.infer<typeof attendanceSchema>;
export type SafetyLeftOut = z.infer<typeof safetyLeftOutSchema>;
export type EpSaf01Query = z.infer<typeof epSaf01QuerySchema>;
export type EpSaf01Response = z.infer<typeof epSaf01ResponseSchema>;
export type EpSaf02Request = z.infer<typeof epSaf02RequestSchema>;
export type EpSaf02Response = z.infer<typeof epSaf02ResponseSchema>;
export type RemindersSentItem = z.infer<typeof remindersSentItemSchema>;
export type EpSaf03Response = z.infer<typeof epSaf03ResponseSchema>;
export type EpSaf04Request = z.infer<typeof epSaf04RequestSchema>;
export type EpSaf04Response = z.infer<typeof epSaf04ResponseSchema>;
export type EpSaf05Request = z.infer<typeof epSaf05RequestSchema>;
export type EpSaf05Response = z.infer<typeof epSaf05ResponseSchema>;
export type EpSaf06Request = z.infer<typeof epSaf06RequestSchema>;
export type EpSaf06Response = z.infer<typeof epSaf06ResponseSchema>;
export type AttendanceMark = z.infer<typeof attendanceMarkSchema>;
export type EpSaf08Request = z.infer<typeof epSaf08RequestSchema>;
export type EpSaf08Response = z.infer<typeof epSaf08ResponseSchema>;
export type EpSaf09Request = z.infer<typeof epSaf09RequestSchema>;
export type EpSaf09Response = z.infer<typeof epSaf09ResponseSchema>;
export type SafetyCandidate = z.infer<typeof safetyCandidateSchema>;
export type EpSaf10Query = z.infer<typeof epSaf10QuerySchema>;
export type EpSaf10Response = z.infer<typeof epSaf10ResponseSchema>;

import type {
  categorySchema,
  categorySystemKeySchema,
  epTxn01QuerySchema,
  epTxn01ResponseSchema,
  epTxn02RequestSchema,
  epTxn02ResponseSchema,
  epTxn03RequestSchema,
  epTxn03ResponseSchema,
  epTxn04RequestSchema,
  epTxn04ResponseSchema,
  epTxn05QuerySchema,
  epTxn05ResponseSchema,
  epTxn06RequestSchema,
  epTxn07RequestSchema,
  epTxn08ResponseSchema,
  salaryKindSchema,
  transactionLinkSchema,
  transactionSchema,
  transactionTotalsSchema,
  txnTypeSchema,
  vehicleItemSchema,
} from './schemas/money';

export type TxnType = z.infer<typeof txnTypeSchema>;
export type CategorySystemKey = z.infer<typeof categorySystemKeySchema>;
export type SalaryKind = z.infer<typeof salaryKindSchema>;
export type Category = z.infer<typeof categorySchema>;
export type Transaction = z.infer<typeof transactionSchema>;
export type TransactionLink = z.infer<typeof transactionLinkSchema>;
export type TransactionTotals = z.infer<typeof transactionTotalsSchema>;
export type EpTxn01Query = z.infer<typeof epTxn01QuerySchema>;
export type EpTxn01Response = z.infer<typeof epTxn01ResponseSchema>;
export type EpTxn02Request = z.infer<typeof epTxn02RequestSchema>;
export type EpTxn02Response = z.infer<typeof epTxn02ResponseSchema>;
export type EpTxn03Request = z.infer<typeof epTxn03RequestSchema>;
export type EpTxn03Response = z.infer<typeof epTxn03ResponseSchema>;
export type EpTxn04Request = z.infer<typeof epTxn04RequestSchema>;
export type EpTxn04Response = z.infer<typeof epTxn04ResponseSchema>;
export type EpTxn05Query = z.infer<typeof epTxn05QuerySchema>;
export type EpTxn05Response = z.infer<typeof epTxn05ResponseSchema>;
export type EpTxn06Request = z.infer<typeof epTxn06RequestSchema>;
export type EpTxn07Request = z.infer<typeof epTxn07RequestSchema>;
export type VehicleItem = z.infer<typeof vehicleItemSchema>;
export type EpTxn08Response = z.infer<typeof epTxn08ResponseSchema>;

import type {
  epStf05QuerySchema,
  epStf05ResponseSchema,
  epStf06RequestSchema,
  epStf07RequestSchema,
  epStf07ResponseSchema,
  epStf08QuerySchema,
  epStf08ResponseSchema,
  salaryMonthSchema,
  salaryOverviewItemSchema,
  salaryTotalsSchema,
} from './schemas/salary';
import type {
  epRep01QuerySchema,
  epRep01ResponseSchema,
  reportCellValueSchema,
  reportColumnSchema,
  reportColumnTypeSchema,
  reportKindSchema,
  reportRowSchema,
} from './schemas/reports';
import type { epAud01QuerySchema, epAud01ResponseSchema } from './schemas/audit';

export type AlertLevel = z.infer<typeof alertLevelSchema>;
export type Alert = z.infer<typeof alertSchema>;
export type EpDash03Response = z.infer<typeof epDash03ResponseSchema>;

export type EpAdm07Query = z.infer<typeof epAdm07QuerySchema>;
export type AdminOverviewBranch = z.infer<typeof adminOverviewBranchSchema>;
export type AdminOverviewVoids = z.infer<typeof adminOverviewVoidsSchema>;
export type EpAdm07Response = z.infer<typeof epAdm07ResponseSchema>;

export type SalaryMonth = z.infer<typeof salaryMonthSchema>;
export type EpStf05Query = z.infer<typeof epStf05QuerySchema>;
export type EpStf05Response = z.infer<typeof epStf05ResponseSchema>;
export type EpStf06Request = z.infer<typeof epStf06RequestSchema>;
export type EpStf07Request = z.infer<typeof epStf07RequestSchema>;
export type EpStf07Response = z.infer<typeof epStf07ResponseSchema>;
export type EpStf08Query = z.infer<typeof epStf08QuerySchema>;
export type SalaryOverviewItem = z.infer<typeof salaryOverviewItemSchema>;
export type SalaryTotals = z.infer<typeof salaryTotalsSchema>;
export type EpStf08Response = z.infer<typeof epStf08ResponseSchema>;

export type ReportKind = z.infer<typeof reportKindSchema>;
export type ReportColumnType = z.infer<typeof reportColumnTypeSchema>;
export type ReportColumn = z.infer<typeof reportColumnSchema>;
export type ReportCellValue = z.infer<typeof reportCellValueSchema>;
export type ReportRow = z.infer<typeof reportRowSchema>;
export type EpRep01Query = z.infer<typeof epRep01QuerySchema>;
export type EpRep01Response = z.infer<typeof epRep01ResponseSchema>;

export type EpAud01Query = z.infer<typeof epAud01QuerySchema>;
export type EpAud01Response = z.infer<typeof epAud01ResponseSchema>;

// Stage F20 (D-090 to D-097)
export type PastFoldersResponse = z.infer<typeof pastFoldersResponseSchema>;
export type DiscountRequest = z.infer<typeof discountRequestSchema>;
export type InstructorStageRequest = z.infer<typeof instructorStageRequestSchema>;
export type InstructorStageResponse = z.infer<typeof instructorStageResponseSchema>;
export type EnrolRequest = z.infer<typeof enrolRequestSchema>;
export type EnrolResponse = z.infer<typeof enrolResponseSchema>;
// D-136: students added by instructors wait for approval.
export type InstructorEnrolForm = EnrolRequest;
export type PendingStudentLite = z.infer<typeof pendingStudentLiteSchema>;
export type PendingStudentStatus = z.infer<typeof pendingStudentStatusSchema>;
export type PendingStudent = z.infer<typeof pendingStudentSchema>;
export type EpStu23Query = z.infer<typeof epStu23QuerySchema>;
export type EpStu23Response = z.infer<typeof epStu23ResponseSchema>;
export type EpStu24Request = z.infer<typeof epStu24RequestSchema>;
export type EpStu24Response = z.infer<typeof epStu24ResponseSchema>;
export type EpStu25Request = z.infer<typeof epStu25RequestSchema>;
export type EpStu25Response = z.infer<typeof epStu25ResponseSchema>;
export type EnrolOption = z.infer<typeof enrolOptionSchema>;
export type InstructorPermissions = z.infer<typeof instructorPermissionsSchema>;
export type EpGrp09Request = z.infer<typeof epGrp09RequestSchema>;
export type EpGrp09Response = z.infer<typeof epGrp09ResponseSchema>;
export type EpWa13Request = z.infer<typeof epWa13RequestSchema>;
export type EpWa15Request = z.infer<typeof epWa15RequestSchema>;
export type LinkState = z.infer<typeof linkStateSchema>;

// Stage F21 (D-103)
export type GroupStep = z.infer<typeof groupStepSchema>;
export type GroupPlacement = z.infer<typeof groupPlacementSchema>;
export type GroupAddError = z.infer<typeof groupAddErrorSchema>;
export type GroupAddSkipReason = z.infer<typeof groupAddSkipReasonSchema>;
export type EpGrp10Request = z.infer<typeof epGrp10RequestSchema>;
export type EpGrp10Response = z.infer<typeof epGrp10ResponseSchema>;

// Stage F30 / backend stage B16 (D-129)
export type MemberState = z.infer<typeof memberStateSchema>;
export type StudentGroup = z.infer<typeof studentGroupSchema>;
export type GroupMismatch = z.infer<typeof groupMismatchSchema>;
export type BringInSkip = z.infer<typeof bringInSkipSchema>;
export type EpGrp12Request = z.infer<typeof epGrp12RequestSchema>;
export type EpGrp12DryRunResponse = z.infer<typeof epGrp12DryRunResponseSchema>;
export type EpGrp12RunResponse = z.infer<typeof epGrp12RunResponseSchema>;
export type EpGrp12Response = z.infer<typeof epGrp12ResponseSchema>;
export type EpGrp13Request = z.infer<typeof epGrp13RequestSchema>;
export type EpGrp13DryRunResponse = z.infer<typeof epGrp13DryRunResponseSchema>;
export type EpGrp13RunResponse = z.infer<typeof epGrp13RunResponseSchema>;
export type EpGrp13Response = z.infer<typeof epGrp13ResponseSchema>;

// Stage F23 (D-108 to D-110)
import type {
  epVeh01ResponseSchema,
  epVeh02QuerySchema,
  epVeh02ResponseSchema,
  epVeh03RequestSchema,
  epVeh03ResponseSchema,
  epVeh04RequestSchema,
  epVeh04ResponseSchema,
  fuelSchema,
  vehicleLogByDriverSchema,
  vehicleLogByVehicleSchema,
  vehicleLogSchema,
  vehicleLogTotalsSchema,
  vehicleLogVehicleSchema,
  vehicleRefSchema,
  vehicleSchema,
  vehiclesSettingSchema,
} from './schemas/vehicle-log';
import type {
  epJob01QuerySchema,
  epJob01ResponseSchema,
  epJob02RequestSchema,
  epJob04RequestSchema,
  epJob04ResponseSchema,
  epJob05RequestSchema,
  epJob06RequestSchema,
  jobDetailResponseSchema,
  jobPaymentResponseSchema,
  jobSchema,
  jobStatusSchema,
  jobTotalsSchema,
  paperworkKindSchema,
  paperworkKindsSettingSchema,
} from './schemas/jobs';

export type Fuel = z.infer<typeof fuelSchema>;
export type Vehicle = z.infer<typeof vehicleSchema>;
export type VehiclesSetting = z.infer<typeof vehiclesSettingSchema>;
export type VehicleRef = z.infer<typeof vehicleRefSchema>;
export type VehicleLog = z.infer<typeof vehicleLogSchema>;
export type VehicleLogTotals = z.infer<typeof vehicleLogTotalsSchema>;
export type VehicleLogVehicle = z.infer<typeof vehicleLogVehicleSchema>;
export type VehicleLogByVehicle = z.infer<typeof vehicleLogByVehicleSchema>;
export type VehicleLogByDriver = z.infer<typeof vehicleLogByDriverSchema>;
export type EpVeh01Response = z.infer<typeof epVeh01ResponseSchema>;
export type EpVeh02Query = z.infer<typeof epVeh02QuerySchema>;
export type EpVeh02Response = z.infer<typeof epVeh02ResponseSchema>;
export type EpVeh03Request = z.input<typeof epVeh03RequestSchema>;
export type EpVeh03Response = z.infer<typeof epVeh03ResponseSchema>;
export type EpVeh04Request = z.infer<typeof epVeh04RequestSchema>;
export type EpVeh04Response = z.infer<typeof epVeh04ResponseSchema>;

export type PaperworkKind = z.infer<typeof paperworkKindSchema>;
export type PaperworkKindsSetting = z.infer<typeof paperworkKindsSettingSchema>;
export type JobStatus = z.infer<typeof jobStatusSchema>;
export type Job = z.infer<typeof jobSchema>;
export type JobTotals = z.infer<typeof jobTotalsSchema>;
export type EpJob01Query = z.infer<typeof epJob01QuerySchema>;
export type EpJob01Response = z.infer<typeof epJob01ResponseSchema>;
export type EpJob02Request = z.input<typeof epJob02RequestSchema>;
export type JobDetailResponse = z.infer<typeof jobDetailResponseSchema>;
export type EpJob04Request = z.input<typeof epJob04RequestSchema>;
export type EpJob04Response = z.infer<typeof epJob04ResponseSchema>;
export type EpJob05Request = z.infer<typeof epJob05RequestSchema>;
export type JobPaymentResponse = z.infer<typeof jobPaymentResponseSchema>;
export type EpJob06Request = z.infer<typeof epJob06RequestSchema>;
