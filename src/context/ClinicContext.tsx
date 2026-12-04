import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  INITIAL_APPOINTMENTS,
  INITIAL_DOCTOR_ACCOUNTS,
  INITIAL_DOCTORS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PATIENTS,
  INITIAL_RESCHEDULE_REQUESTS,
  INITIAL_ROOMS,
  INITIAL_SLOTS,
  INITIAL_SPECIALTIES,
  INITIAL_STAFF,
} from '../data/seedData';
import {
  addMinutesToTime,
  buildAutoSlotsPreview,
  DEFAULT_BUFFER_MINUTES,
  DEFAULT_SLOT_CAPACITY,
  findDoctorBufferViolation,
  findDoctorOverlapSlot,
  formatDateVN,
  getDefaultRouteForRole,
  isPastDateTime,
  isRouteAllowedForRole,
  MAX_SLOT_CAPACITY,
  timesOverlap,
  validateCapacityBound,
  validateFixedDuration30,
} from '../services/scheduleRules';
import {
  ActiveStatus,
  Appointment,
  AppointmentStatus,
  AppRoute,
  BufferOptionMinutes,
  ClinicRoom,
  Doctor,
  DoctorAccount,
  NotificationItem,
  PatientAccount,
  RescheduleRequest,
  SlotStatus,
  Specialty,
  StaffAccount,
  TimeSlot,
  ToastMessage,
  UserRole,
} from '../types/clinic';

export { timesOverlap };

const STORAGE_KEY = 'medcare_clinic_state_v2';

interface PersistedState {
  isAuthenticated: boolean;
  activeRole: UserRole;
  activeRoute: AppRoute;
  selectedAppointmentId: string;
  currentPatientId: string;
  currentStaffId: string;
  currentDoctorId: string;
  patients: PatientAccount[];
  staffList: StaffAccount[];
  doctorAccounts: DoctorAccount[];
  specialties: Specialty[];
  rooms: ClinicRoom[];
  doctors: Doctor[];
  slots: TimeSlot[];
  appointments: Appointment[];
  rescheduleRequests: RescheduleRequest[];
  notifications: NotificationItem[];
}

function getDefaultState(): PersistedState {
  return {
    isAuthenticated: false,
    activeRole: 'PATIENT',
    activeRoute: 'booking',
    selectedAppointmentId: 'apt-101',
    currentPatientId: 'pat-1',
    currentStaffId: 'staff-1',
    currentDoctorId: 'doc-1',
    patients: INITIAL_PATIENTS,
    staffList: INITIAL_STAFF,
    doctorAccounts: INITIAL_DOCTOR_ACCOUNTS,
    specialties: INITIAL_SPECIALTIES,
    rooms: INITIAL_ROOMS,
    doctors: INITIAL_DOCTORS,
    slots: INITIAL_SLOTS,
    appointments: INITIAL_APPOINTMENTS,
    rescheduleRequests: INITIAL_RESCHEDULE_REQUESTS,
    notifications: INITIAL_NOTIFICATIONS,
  };
}

export function nowFormatted(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function nowTimestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export interface BookAppointmentInput {
  slotId: string;
  patientName: string;
  birthYear: number;
  phone: string;
  reason?: string;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  appointment?: Appointment;
  request?: RescheduleRequest;
}

interface ClinicContextValue {
  isAuthenticated: boolean;
  activeRole: UserRole;
  activeRoute: AppRoute;
  selectedAppointmentId: string;
  currentPatient: PatientAccount;
  currentStaff: StaffAccount;
  currentDoctor: Doctor;
  currentDoctorAccount: DoctorAccount;
  patients: PatientAccount[];
  specialties: Specialty[];
  rooms: ClinicRoom[];
  doctors: Doctor[];
  slots: TimeSlot[];
  appointments: Appointment[];
  rescheduleRequests: RescheduleRequest[];
  pendingRescheduleCount: number;
  notifications: NotificationItem[];
  toasts: ToastMessage[];
  conflictingSlotIds: Set<string>;
  navigate: (route: AppRoute, appointmentId?: string) => void;
  login: (role: UserRole, username: string, password: string) => ActionResult;
  registerPatient: (input: {
    fullName: string;
    birthYear: number;
    phone: string;
    email: string;
    username: string;
    password: string;
  }) => ActionResult;
  logout: () => void;
  switchPortalRole: (role: UserRole, doctorId?: string) => void;
  showToast: (message: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  markAllNotificationsRead: () => void;
  bookAppointment: (input: BookAppointmentInput) => ActionResult;
  rescheduleAppointment: (appointmentId: string, newSlotId: string) => ActionResult;
  cancelAppointment: (appointmentId: string, reason: string, note?: string) => ActionResult;
  updateAppointmentStatus: (appointmentId: string, status: AppointmentStatus) => ActionResult;
  updatePatientProfile: (updates: {
    fullName: string;
    birthYear: number;
    phone: string;
    email: string;
  }) => ActionResult;
  upsertDoctor: (
    doctor: Omit<Doctor, 'id' | 'avatarUrl'> & { id?: string; avatarUrl?: string }
  ) => ActionResult;
  createSlot: (input: {
    doctorId: string;
    date: string;
    startTime: string;
    endTime?: string;
    capacity?: number;
    roomId?: string;
    bufferMinutes?: BufferOptionMinutes;
  }) => ActionResult;
  updateSlot: (
    slotId: string,
    updates: {
      doctorId?: string;
      date?: string;
      startTime?: string;
      endTime?: string;
      capacity: number;
      status?: SlotStatus;
    }
  ) => ActionResult;
  toggleSlotStatus: (slotId: string) => void;
  deleteSlot: (slotId: string) => ActionResult;
  autoGenerateSlots: (input: {
    doctorId: string;
    date: string;
    windowStart: string;
    windowEnd: string;
    bufferMinutes: BufferOptionMinutes;
    capacity: number;
  }) => { ok: boolean; count: number; message: string };
  proposeReschedule: (input: {
    slotId: string;
    proposedDate: string;
    proposedStartTime: string;
    reason: string;
  }) => ActionResult;
  logPatientContactNote: (
    requestId: string,
    appointmentId: string,
    note: string
  ) => ActionResult;
  resolveAffectedPatient: (input: {
    requestId: string;
    appointmentId: string;
    decision: 'AGREED_MOVE' | 'DECLINED_OTHER_SLOT' | 'CANCEL_REQUESTED';
    targetSlotId?: string;
    note?: string;
  }) => ActionResult;
  completeZeroPatientReschedule: (requestId: string) => ActionResult;
  rejectRescheduleRequest: (requestId: string, rejectionReason: string) => ActionResult;
  upsertSpecialty: (input: Omit<Specialty, 'id'> & { id?: string }) => ActionResult;
  toggleSpecialtyStatus: (id: string) => void;
  upsertRoom: (input: Omit<ClinicRoom, 'id'> & { id?: string }) => ActionResult;
  toggleRoomStatus: (id: string) => void;
  resetDemoData: () => void;
}

const ClinicContext = createContext<ClinicContextValue | null>(null);

export const ClinicProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as PersistedState;
        if (
          parsed &&
          Array.isArray(parsed.doctors) &&
          Array.isArray(parsed.slots) &&
          Array.isArray(parsed.rescheduleRequests) &&
          Array.isArray(parsed.doctorAccounts)
        ) {
          return parsed;
        }
      }
    } catch {
      // Ignore storage error
    }
    return getDefaultState();
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  const showToast = (message: string, tone: ToastMessage['tone'] = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const currentPatient = useMemo(
    () => state.patients.find((p) => p.id === state.currentPatientId) ?? state.patients[0],
    [state.patients, state.currentPatientId]
  );

  const currentStaff = useMemo(
    () => state.staffList.find((s) => s.id === state.currentStaffId) ?? state.staffList[0],
    [state.staffList, state.currentStaffId]
  );

  const currentDoctor = useMemo(
    () => state.doctors.find((d) => d.id === state.currentDoctorId) ?? state.doctors[0],
    [state.doctors, state.currentDoctorId]
  );

  const currentDoctorAccount = useMemo(
    () =>
      state.doctorAccounts.find((da) => da.doctorId === currentDoctor.id) ??
      state.doctorAccounts[0],
    [state.doctorAccounts, currentDoctor.id]
  );

  const conflictingSlotIds = useMemo(() => {
    const conflicts = new Set<string>();
    for (let i = 0; i < state.slots.length; i++) {
      for (let j = i + 1; j < state.slots.length; j++) {
        const a = state.slots[i];
        const b = state.slots[j];
        if (
          a.doctorId === b.doctorId &&
          a.date === b.date &&
          timesOverlap(a.startTime, a.endTime, b.startTime, b.endTime)
        ) {
          conflicts.add(a.id);
          conflicts.add(b.id);
        }
      }
    }
    return conflicts;
  }, [state.slots]);

  const pendingRescheduleCount = useMemo(
    () => state.rescheduleRequests.filter((r) => r.status === 'PENDING').length,
    [state.rescheduleRequests]
  );

  const scopedNotifications = useMemo(() => {
    return state.notifications.filter((n) => {
      if (!n.targetRole || n.targetRole === 'ALL') return true;
      if (n.targetRole !== state.activeRole) return false;
      if (state.activeRole === 'DOCTOR' && n.targetDoctorId) {
        return n.targetDoctorId === currentDoctor.id;
      }
      return true;
    });
  }, [state.notifications, state.activeRole, currentDoctor.id]);

  const navigate = (route: AppRoute, appointmentId?: string) => {
    if (!isRouteAllowedForRole(state.activeRole, route)) {
      showToast(
        'Bạn không có quyền truy cập phân hệ chức năng này với vai trò hiện tại.',
        'error'
      );
      setState((prev) => ({
        ...prev,
        activeRoute: getDefaultRouteForRole(prev.activeRole),
      }));
      return;
    }

    setState((prev) => ({
      ...prev,
      activeRoute: route,
      selectedAppointmentId: appointmentId ?? prev.selectedAppointmentId,
    }));
  };

  const login = (role: UserRole, username: string, password: string): ActionResult => {
    const cleanUser = username.trim().toLowerCase();
    if (!cleanUser || !password.trim()) {
      return { ok: false, error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' };
    }

    if (role === 'PATIENT') {
      const found =
        state.patients.find((p) => p.username.toLowerCase() === cleanUser) ??
        (cleanUser === 'leminhtuan92' ? state.patients[0] : undefined);
      if (!found) {
        return {
          ok: false,
          error:
            'Không tìm thấy tài khoản người bệnh. Bạn có thể dùng tài khoản demo: leminhtuan92.',
        };
      }
      setState((prev) => ({
        ...prev,
        isAuthenticated: true,
        activeRole: 'PATIENT',
        activeRoute: 'booking',
        currentPatientId: found.id,
      }));
      showToast(`Chào mừng ${found.fullName} quay trở lại MedCare!`);
      return { ok: true };
    }

    if (role === 'DOCTOR') {
      const foundAcc =
        state.doctorAccounts.find((da) => da.username.toLowerCase() === cleanUser) ??
        (cleanUser === 'bs.nguyenvanan' ? state.doctorAccounts[0] : undefined);
      if (!foundAcc) {
        return {
          ok: false,
          error:
            'Không tìm thấy tài khoản bác sĩ. Hãy thử: bs.nguyenvanan hoặc bs.lananh.',
        };
      }
      const docProfile = state.doctors.find((d) => d.id === foundAcc.doctorId);
      setState((prev) => ({
        ...prev,
        isAuthenticated: true,
        activeRole: 'DOCTOR',
        activeRoute: 'doctor-schedule',
        currentDoctorId: foundAcc.doctorId,
      }));
      showToast(`Đã đăng nhập Cổng Bác sĩ (${docProfile?.fullName || foundAcc.username})`);
      return { ok: true };
    }

    const foundStaff =
      state.staffList.find((s) => s.username.toLowerCase() === cleanUser) ??
      (cleanUser === 'letan.linh' || cleanUser === 'admin' ? state.staffList[0] : undefined);
    if (!foundStaff) {
      return {
        ok: false,
        error:
          'Tài khoản nhân viên không hợp lệ. Vui lòng thử tài khoản demo: letan.linh.',
      };
    }
    setState((prev) => ({
      ...prev,
      isAuthenticated: true,
      activeRole: 'STAFF',
      activeRoute: 'reception',
      currentStaffId: foundStaff.id,
    }));
    showToast(`Đã đăng nhập phân hệ Nhân viên điều phối (${foundStaff.fullName})`);
    return { ok: true };
  };

  const registerPatient: ClinicContextValue['registerPatient'] = (input) => {
    const cleanUser = input.username.trim().toLowerCase();
    if (state.patients.some((p) => p.username.toLowerCase() === cleanUser)) {
      return { ok: false, error: 'Tên đăng nhập này đã tồn tại trên hệ thống.' };
    }
    const nextCodeNum = 10065 + state.patients.length;
    const newPatient: PatientAccount = {
      id: `pat-${Date.now()}`,
      patientCode: `BN-${nextCodeNum}`,
      username: cleanUser,
      password: input.password,
      fullName: input.fullName.trim(),
      birthYear: input.birthYear,
      phone: input.phone.trim(),
      email: input.email.trim(),
      avatarUrl: '',
    };
    setState((prev) => ({
      ...prev,
      patients: [...prev.patients, newPatient],
      isAuthenticated: true,
      activeRole: 'PATIENT',
      activeRoute: 'booking',
      currentPatientId: newPatient.id,
    }));
    showToast(`Đăng ký thành công! Mã bệnh nhân của bạn là ${newPatient.patientCode}.`);
    return { ok: true };
  };

  const logout = () => {
    setState((prev) => ({
      ...prev,
      isAuthenticated: false,
    }));
    showToast('Bạn đã đăng xuất khỏi hệ thống MedCare.', 'info');
  };

  const switchPortalRole = (role: UserRole, doctorId?: string) => {
    setState((prev) => ({
      ...prev,
      isAuthenticated: true,
      activeRole: role,
      activeRoute: getDefaultRouteForRole(role),
      currentDoctorId: doctorId ?? prev.currentDoctorId,
    }));
    showToast(
      role === 'PATIENT'
        ? 'Đã chuyển sang Phân hệ Người bệnh (PATIENT)'
        : role === 'DOCTOR'
          ? 'Đã chuyển sang Phân hệ Bác sĩ (DOCTOR)'
          : 'Đã chuyển sang Phân hệ Nhân viên y tế (STAFF)',
      'info'
    );
  };

  const markAllNotificationsRead = () => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  };

  const bookAppointment = (input: BookAppointmentInput): ActionResult => {
    const slot = state.slots.find((s) => s.id === input.slotId);
    if (!slot) {
      return { ok: false, error: 'Không tìm thấy khung giờ đã chọn.' };
    }
    if (isPastDateTime(slot.date, slot.startTime)) {
      return {
        ok: false,
        error: 'Không thể đặt lịch vào khung giờ đã qua so với thời điểm hiện tại.',
      };
    }
    if (slot.pendingRescheduleRequestId) {
      return {
        ok: false,
        error:
          'Khung giờ này đang tạm ngừng nhận lịch mới do bác sĩ đề xuất điều chỉnh giờ khám.',
      };
    }
    if (slot.status !== 'OPEN') {
      return { ok: false, error: 'Khung giờ này đã bị đóng tiếp nhận.' };
    }
    if (slot.bookedCount >= slot.capacity) {
      return { ok: false, error: 'Khung giờ này đã đạt tối đa sức chứa (ĐÃ ĐẦY).' };
    }
    const doctor = state.doctors.find((d) => d.id === slot.doctorId);
    if (!doctor || doctor.status !== 'ACTIVE') {
      return { ok: false, error: 'Bác sĩ phụ trách hiện đang tạm ngừng tiếp nhận.' };
    }

    const conflicting = state.appointments.find(
      (a) =>
        a.patientId === currentPatient.id &&
        (a.status === 'BOOKED' || a.status === 'ARRIVED') &&
        a.date === slot.date &&
        timesOverlap(a.startTime, a.endTime, slot.startTime, slot.endTime)
    );
    if (conflicting) {
      return {
        ok: false,
        error: `Bạn đã có lịch hẹn ${conflicting.code} trùng khung giờ (${conflicting.startTime} - ${conflicting.endTime}) vào ngày ${formatDateVN(conflicting.date)}. Mỗi người bệnh không được giữ 2 lịch hẹn trùng thời gian.`,
      };
    }

    const nextNumber = 112 + state.appointments.length;
    const newCode = `LH000${nextNumber}`;
    const createdAt = nowFormatted();
    const newAppointment: Appointment = {
      id: `apt-${Date.now()}`,
      code: newCode,
      patientId: currentPatient.id,
      patientCode: currentPatient.patientCode,
      patientName: input.patientName.trim(),
      patientBirthYear: input.birthYear,
      patientPhone: input.phone.trim(),
      patientEmail: currentPatient.email,
      doctorId: doctor.id,
      specialtyId: doctor.specialtyId,
      roomId: slot.roomId,
      slotId: slot.id,
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      status: 'BOOKED',
      reason: input.reason?.trim() || 'Khám chuyên khoa theo lịch hẹn trực tuyến.',
      createdAt,
      auditTrail: [
        {
          id: `ev-${Date.now()}`,
          timestamp: nowTimestamp(),
          actor: `${input.patientName.trim()} (Người bệnh)`,
          action: 'Đặt lịch khám mới',
          detail: `Tạo lịch hẹn ${newCode} với ${doctor.fullName} (${slot.startTime} - ${slot.endTime}, ${formatDateVN(slot.date)}).`,
          tone: 'primary',
        },
      ],
    };

    setState((prev) => ({
      ...prev,
      appointments: [newAppointment, ...prev.appointments],
      selectedAppointmentId: newAppointment.id,
      slots: prev.slots.map((s) =>
        s.id === slot.id ? { ...s, bookedCount: s.bookedCount + 1 } : s
      ),
      notifications: [
        {
          id: `noti-${Date.now()}`,
          title: `Đặt lịch thành công (${newCode})`,
          message: `${doctor.fullName} • ${slot.startTime} - ${slot.endTime} ngày ${formatDateVN(slot.date)}.`,
          time: 'Vừa xong',
          read: false,
          tone: 'success',
          targetRole: 'PATIENT',
          targetRoute: 'appointment-detail',
        },
        ...prev.notifications,
      ],
    }));

    showToast(`Đặt lịch thành công! Mã lịch hẹn: ${newCode}`);
    return { ok: true, appointment: newAppointment };
  };

  const rescheduleAppointment = (appointmentId: string, newSlotId: string): ActionResult => {
    const apt = state.appointments.find((a) => a.id === appointmentId);
    if (!apt) return { ok: false, error: 'Không tìm thấy lịch hẹn.' };
    if (apt.status !== 'BOOKED') {
      return {
        ok: false,
        error: 'Chỉ được đổi lịch đối với lịch hẹn ở trạng thái BOOKED (Đã đặt).',
      };
    }
    if (isPastDateTime(apt.date, apt.startTime)) {
      return {
        ok: false,
        error: 'Không thể đổi lịch hẹn có thời điểm khám đã qua.',
      };
    }

    const newSlot = state.slots.find((s) => s.id === newSlotId);
    if (!newSlot) {
      return { ok: false, error: 'Không tìm thấy khung giờ mới.' };
    }
    if (isPastDateTime(newSlot.date, newSlot.startTime)) {
      return {
        ok: false,
        error: 'Không thể đổi lịch sang thời điểm đã qua.',
      };
    }
    if (newSlot.pendingRescheduleRequestId) {
      return {
        ok: false,
        error: 'Khung giờ này đang tạm ngừng nhận mới do bác sĩ yêu cầu đổi lịch.',
      };
    }
    if (newSlot.status !== 'OPEN' || newSlot.bookedCount >= newSlot.capacity) {
      return { ok: false, error: 'Khung giờ mới không còn chỗ trống khả dụng.' };
    }
    if (newSlot.id === apt.slotId) {
      return { ok: false, error: 'Bạn đang chọn đúng khung giờ hiện tại.' };
    }

    const overlapOther = state.appointments.find(
      (a) =>
        a.id !== apt.id &&
        a.patientId === apt.patientId &&
        (a.status === 'BOOKED' || a.status === 'ARRIVED') &&
        a.date === newSlot.date &&
        timesOverlap(a.startTime, a.endTime, newSlot.startTime, newSlot.endTime)
    );
    if (overlapOther) {
      return {
        ok: false,
        error: `Khung giờ mới trùng với lịch hẹn ${overlapOther.code} (${overlapOther.startTime} - ${overlapOther.endTime}).`,
      };
    }

    const oldRange = `${apt.startTime} - ${apt.endTime} (${formatDateVN(apt.date)})`;
    const newRange = `${newSlot.startTime} - ${newSlot.endTime} (${formatDateVN(newSlot.date)})`;

    setState((prev) => ({
      ...prev,
      slots: prev.slots.map((s) => {
        if (s.id === apt.slotId) return { ...s, bookedCount: Math.max(0, s.bookedCount - 1) };
        if (s.id === newSlot.id) return { ...s, bookedCount: s.bookedCount + 1 };
        return s;
      }),
      appointments: prev.appointments.map((a) =>
        a.id === apt.id
          ? {
              ...a,
              slotId: newSlot.id,
              doctorId: newSlot.doctorId,
              roomId: newSlot.roomId,
              date: newSlot.date,
              startTime: newSlot.startTime,
              endTime: newSlot.endTime,
              auditTrail: [
                ...a.auditTrail,
                {
                  id: `ev-${Date.now()}`,
                  timestamp: nowTimestamp(),
                  actor: `${a.patientName} (Người bệnh)`,
                  action: 'Đổi khung giờ khám',
                  detail: `Chuyển từ ${oldRange} sang ${newRange}. Giữ nguyên mã ${a.code}.`,
                  tone: 'warning',
                },
              ],
            }
          : a
      ),
    }));

    showToast(`Đã đổi lịch hẹn ${apt.code} sang ${newSlot.startTime} - ${newSlot.endTime}`);
    return { ok: true };
  };

  const cancelAppointment = (
    appointmentId: string,
    reason: string,
    note?: string
  ): ActionResult => {
    const apt = state.appointments.find((a) => a.id === appointmentId);
    if (!apt) return { ok: false, error: 'Không tìm thấy lịch hẹn.' };
    if (apt.status !== 'BOOKED') {
      return {
        ok: false,
        error: 'Chỉ được hủy lịch hẹn ở trạng thái BOOKED (Đã đặt).',
      };
    }
    if (isPastDateTime(apt.date, apt.startTime)) {
      return {
        ok: false,
        error: 'Không thể hủy lịch hẹn đã quá thời gian bắt đầu khám.',
      };
    }
    const fullReason = note?.trim() ? `${reason} (${note.trim()})` : reason;

    setState((prev) => ({
      ...prev,
      slots: prev.slots.map((s) =>
        s.id === apt.slotId ? { ...s, bookedCount: Math.max(0, s.bookedCount - 1) } : s
      ),
      appointments: prev.appointments.map((a) =>
        a.id === apt.id
          ? {
              ...a,
              status: 'CANCELLED',
              cancelReason: fullReason,
              auditTrail: [
                ...a.auditTrail,
                {
                  id: `ev-${Date.now()}`,
                  timestamp: nowTimestamp(),
                  actor: `${a.patientName} (Người bệnh)`,
                  action: 'Hủy lịch hẹn (CANCELLED)',
                  detail: `Lý do: ${fullReason}. Hệ thống đã hoàn trả 1 chỗ về khung giờ.`,
                  tone: 'error',
                },
              ],
            }
          : a
      ),
    }));

    showToast(`Đã hủy lịch hẹn ${apt.code} và cập nhật lại số chỗ còn nhận.`, 'info');
    return { ok: true };
  };

  const updateAppointmentStatus = (
    appointmentId: string,
    status: AppointmentStatus
  ): ActionResult => {
    const apt = state.appointments.find((a) => a.id === appointmentId);
    if (!apt) return { ok: false, error: 'Không tìm thấy lịch hẹn.' };

    const actionLabel =
      status === 'ARRIVED'
        ? 'Xác nhận người bệnh đã đến (ARRIVED)'
        : status === 'COMPLETED'
          ? 'Hoàn thành phiên khám (COMPLETED)'
          : `Cập nhật trạng thái (${status})`;

    setState((prev) => ({
      ...prev,
      appointments: prev.appointments.map((a) =>
        a.id === appointmentId
          ? {
              ...a,
              status,
              auditTrail: [
                ...a.auditTrail,
                {
                  id: `ev-${Date.now()}`,
                  timestamp: nowTimestamp(),
                  actor: `${currentStaff.fullName} (Lễ tân / Điều phối)`,
                  action: actionLabel,
                  detail: `Cập nhật trạng thái lịch hẹn ${a.code} thành ${status}.`,
                  tone: 'secondary',
                },
              ],
            }
          : a
      ),
    }));

    showToast(
      status === 'ARRIVED'
        ? `Đã check-in người bệnh ${apt.patientName} (${apt.code})`
        : `Đã hoàn thành khám cho ${apt.patientName} (${apt.code})`
    );
    return { ok: true };
  };

  const updatePatientProfile: ClinicContextValue['updatePatientProfile'] = (updates) => {
    if (!updates.fullName.trim()) {
      return { ok: false, error: 'Họ và tên không được để trống.' };
    }
    if (updates.birthYear < 1900 || updates.birthYear > 2025) {
      return { ok: false, error: 'Năm sinh phải nằm trong khoảng 1900 – 2025.' };
    }
    if (!/^0\d{9}$/.test(updates.phone.replace(/\s+/g, ''))) {
      return { ok: false, error: 'Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng 0.' };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(updates.email.trim())) {
      return { ok: false, error: 'Địa chỉ email không đúng định dạng.' };
    }

    const cleanPhone = updates.phone.replace(/\s+/g, '');
    setState((prev) => ({
      ...prev,
      patients: prev.patients.map((p) =>
        p.id === currentPatient.id
          ? {
              ...p,
              fullName: updates.fullName.trim(),
              birthYear: updates.birthYear,
              phone: cleanPhone,
              email: updates.email.trim(),
            }
          : p
      ),
      appointments: prev.appointments.map((a) =>
        a.patientId === currentPatient.id
          ? {
              ...a,
              patientName: updates.fullName.trim(),
              patientBirthYear: updates.birthYear,
              patientPhone: cleanPhone,
              patientEmail: updates.email.trim(),
            }
          : a
      ),
    }));

    showToast('Đã lưu thay đổi hồ sơ cá nhân thành công!');
    return { ok: true };
  };

  const upsertDoctor: ClinicContextValue['upsertDoctor'] = (input) => {
    if (!input.code.trim() || !input.fullName.trim()) {
      return { ok: false, error: 'Vui lòng nhập mã bác sĩ và họ tên đầy đủ.' };
    }
    if (input.id) {
      setState((prev) => ({
        ...prev,
        doctors: prev.doctors.map((d) =>
          d.id === input.id
            ? {
                ...d,
                code: input.code.trim().toUpperCase(),
                fullName: input.fullName.trim(),
                title: input.title.trim() || d.title,
                specialtyId: input.specialtyId,
                roomId: input.roomId,
                experience: input.experience.trim() || d.experience,
                status: input.status,
              }
            : d
        ),
      }));
      showToast(`Đã cập nhật hồ sơ bác sĩ ${input.fullName}`);
      return { ok: true };
    }

    if (state.doctors.some((d) => d.code.toUpperCase() === input.code.trim().toUpperCase())) {
      return { ok: false, error: `Mã bác sĩ ${input.code.toUpperCase()} đã tồn tại.` };
    }
    const newDoctor: Doctor = {
      id: `doc-${Date.now()}`,
      code: input.code.trim().toUpperCase(),
      fullName: input.fullName.trim(),
      title: input.title.trim() || 'Bác sĩ điều trị',
      specialtyId: input.specialtyId,
      roomId: input.roomId,
      experience: input.experience.trim() || '10 năm kinh nghiệm',
      avatarUrl: input.avatarUrl || '',
      status: input.status,
    };
    setState((prev) => ({ ...prev, doctors: [newDoctor, ...prev.doctors] }));
    showToast(`Đã thêm bác sĩ ${newDoctor.fullName} (${newDoctor.code})`);
    return { ok: true };
  };

  const createSlot: ClinicContextValue['createSlot'] = (input) => {
    const startTime = input.startTime;
    const endTime = input.endTime || addMinutesToTime(startTime, 30);
    const capacity = input.capacity ?? DEFAULT_SLOT_CAPACITY;
    const bufferMinutes = input.bufferMinutes ?? DEFAULT_BUFFER_MINUTES;

    if (isPastDateTime(input.date, startTime)) {
      return {
        ok: false,
        error: 'Không thể tạo khung khám vào thời điểm đã qua so với hiện tại.',
      };
    }

    const durCheck = validateFixedDuration30(startTime, endTime);
    if (!durCheck.ok) {
      return { ok: false, error: durCheck.error };
    }

    const capCheck = validateCapacityBound(capacity, 0);
    if (!capCheck.ok) {
      return { ok: false, error: capCheck.error };
    }

    const doctor = state.doctors.find((d) => d.id === input.doctorId);
    if (!doctor) return { ok: false, error: 'Không tìm thấy bác sĩ phụ trách.' };

    const conflict = findDoctorOverlapSlot(
      state.slots,
      input.doctorId,
      input.date,
      startTime,
      endTime
    );
    if (conflict) {
      return {
        ok: false,
        error: `Phát hiện trùng lịch! ${doctor.fullName} (${doctor.code}) đã có khung giờ ${conflict.startTime} - ${conflict.endTime} trong ngày ${formatDateVN(input.date)}.`,
      };
    }

    const bufferViolation = findDoctorBufferViolation(
      state.slots,
      input.doctorId,
      input.date,
      startTime,
      endTime,
      bufferMinutes
    );
    if (bufferViolation) {
      return {
        ok: false,
        error: `Vi phạm thời gian đệm ${bufferViolation.requiredGap} phút! Khung mới cách khung ${bufferViolation.slot.startTime} - ${bufferViolation.slot.endTime} chỉ ${bufferViolation.actualGap} phút.`,
      };
    }

    const newSlot: TimeSlot = {
      id: `slot-${Date.now()}`,
      doctorId: input.doctorId,
      roomId: input.roomId || doctor.roomId,
      date: input.date,
      startTime,
      endTime,
      capacity,
      bookedCount: 0,
      status: 'OPEN',
      bufferMinutes,
    };
    setState((prev) => ({ ...prev, slots: [newSlot, ...prev.slots] }));
    showToast(
      `Đã tạo khung khám 30 phút (${startTime} - ${endTime}, tối đa ${capacity} BN) cho ${doctor.fullName}`
    );
    return { ok: true };
  };

  const updateSlot: ClinicContextValue['updateSlot'] = (slotId, updates) => {
    const existing = state.slots.find((s) => s.id === slotId);
    if (!existing) return { ok: false, error: 'Không tìm thấy khung khám.' };

    const hasBookedPatients = existing.bookedCount > 0;
    if (hasBookedPatients) {
      const triesCoreEdit =
        (updates.doctorId && updates.doctorId !== existing.doctorId) ||
        (updates.date && updates.date !== existing.date) ||
        (updates.startTime && updates.startTime !== existing.startTime) ||
        (updates.endTime && updates.endTime !== existing.endTime);

      if (triesCoreEdit) {
        return {
          ok: false,
          error:
            'Khung khám đã có bệnh nhân đặt, không được sửa trực tiếp Bác sĩ, Ngày hoặc Giờ. Vui lòng thực hiện qua quy trình Bác sĩ yêu cầu đổi lịch.',
        };
      }
    }

    const nextDoctorId = hasBookedPatients
      ? existing.doctorId
      : updates.doctorId ?? existing.doctorId;
    const nextDate = hasBookedPatients ? existing.date : updates.date ?? existing.date;
    const nextStart = hasBookedPatients
      ? existing.startTime
      : updates.startTime ?? existing.startTime;
    const nextEnd = hasBookedPatients
      ? existing.endTime
      : updates.endTime ?? addMinutesToTime(nextStart, 30);

    if (!hasBookedPatients && isPastDateTime(nextDate, nextStart)) {
      return {
        ok: false,
        error: 'Không thể cập nhật khung khám sang thời điểm đã qua.',
      };
    }

    const durCheck = validateFixedDuration30(nextStart, nextEnd);
    if (!durCheck.ok) {
      return { ok: false, error: durCheck.error };
    }

    const capCheck = validateCapacityBound(updates.capacity, existing.bookedCount);
    if (!capCheck.ok) {
      return { ok: false, error: capCheck.error };
    }

    if (!hasBookedPatients) {
      const conflict = findDoctorOverlapSlot(
        state.slots,
        nextDoctorId,
        nextDate,
        nextStart,
        nextEnd,
        slotId
      );
      if (conflict) {
        return {
          ok: false,
          error: `Trùng lịch với khung ${conflict.startTime} - ${conflict.endTime} của bác sĩ trong ngày ${formatDateVN(nextDate)}.`,
        };
      }

      const bufferViolation = findDoctorBufferViolation(
        state.slots,
        nextDoctorId,
        nextDate,
        nextStart,
        nextEnd,
        existing.bufferMinutes ?? DEFAULT_BUFFER_MINUTES,
        slotId
      );
      if (bufferViolation) {
        return {
          ok: false,
          error: `Vi phạm thời gian đệm ${bufferViolation.requiredGap} phút với khung ${bufferViolation.slot.startTime} - ${bufferViolation.slot.endTime}.`,
        };
      }
    }

    const doc = state.doctors.find((d) => d.id === nextDoctorId);
    const nextRoomId = doc?.roomId || existing.roomId;

    setState((prev) => ({
      ...prev,
      slots: prev.slots.map((s) =>
        s.id === slotId
          ? {
              ...s,
              doctorId: nextDoctorId,
              roomId: nextRoomId,
              date: nextDate,
              startTime: nextStart,
              endTime: nextEnd,
              capacity: updates.capacity,
              status: updates.status ?? s.status,
            }
          : s
      ),
    }));
    showToast('Đã cập nhật cấu hình khung khám thành công!');
    return { ok: true };
  };

  const toggleSlotStatus = (slotId: string) => {
    const target = state.slots.find((s) => s.id === slotId);
    if (!target) return;
    const nextStatus: SlotStatus = target.status === 'OPEN' ? 'CLOSED' : 'OPEN';
    setState((prev) => ({
      ...prev,
      slots: prev.slots.map((s) => (s.id === slotId ? { ...s, status: nextStatus } : s)),
    }));
    showToast(
      nextStatus === 'CLOSED'
        ? `Đã đóng nhận khách cho khung ${target.startTime} - ${target.endTime}`
        : `Đã mở lại tiếp nhận cho khung ${target.startTime} - ${target.endTime}`,
      'info'
    );
  };

  const deleteSlot = (slotId: string): ActionResult => {
    const target = state.slots.find((s) => s.id === slotId);
    if (!target) return { ok: false, error: 'Không tìm thấy khung giờ.' };
    if (target.bookedCount > 0) {
      return {
        ok: false,
        error: `Không thể xóa khung đã có ${target.bookedCount} người bệnh đặt. Bạn có thể chọn Đóng khung.`,
      };
    }
    if (target.pendingRescheduleRequestId) {
      return {
        ok: false,
        error: 'Khung giờ đang gắn với yêu cầu đổi lịch PENDING, không thể xóa.',
      };
    }
    setState((prev) => ({
      ...prev,
      slots: prev.slots.filter((s) => s.id !== slotId),
    }));
    showToast(`Đã xóa khung giờ ${target.startTime} - ${target.endTime}`, 'info');
    return { ok: true };
  };

  const autoGenerateSlots: ClinicContextValue['autoGenerateSlots'] = ({
    doctorId,
    date,
    windowStart,
    windowEnd,
    bufferMinutes,
    capacity,
  }) => {
    const doctor = state.doctors.find((d) => d.id === doctorId);
    if (!doctor) return { ok: false, count: 0, message: 'Bác sĩ không hợp lệ.' };

    const capCheck = validateCapacityBound(capacity, 0);
    if (!capCheck.ok) {
      showToast(capCheck.error || 'Sức chứa không hợp lệ.', 'error');
      return { ok: false, count: 0, message: capCheck.error || 'Sức chứa không hợp lệ.' };
    }

    const preview = buildAutoSlotsPreview({
      slots: state.slots,
      doctorId,
      date,
      windowStart,
      windowEnd,
      bufferMinutes,
    });

    if (preview.windowError) {
      showToast(preview.windowError, 'error');
      return { ok: false, count: 0, message: preview.windowError };
    }

    const validItems = preview.items.filter((i) => i.status === 'VALID');
    if (validItems.length === 0) {
      const msg =
        'Không có khung 30 phút hợp lệ nào được tạo (do thời điểm đã qua, trùng lịch hoặc vi phạm giờ đệm).';
      showToast(msg, 'error');
      return { ok: false, count: 0, message: msg };
    }

    const stamp = Date.now();
    const created: TimeSlot[] = validItems.map((item, idx) => ({
      id: `slot-${stamp}-${idx}`,
      doctorId,
      roomId: doctor.roomId,
      date,
      startTime: item.startTime,
      endTime: item.endTime,
      capacity,
      bookedCount: 0,
      status: 'OPEN',
      bufferMinutes,
    }));

    setState((prev) => ({
      ...prev,
      slots: [...created, ...prev.slots],
    }));

    const successMsg = `Đã phát sinh ${created.length} khung khám 30 phút (đệm ${bufferMinutes}p, tối đa ${capacity} BN/khung) cho ${doctor.fullName}.`;
    showToast(successMsg);
    return { ok: true, count: created.length, message: successMsg };
  };

  // ================= CHỨC NĂNG 1: BÁC SĨ ĐỀ XUẤT ĐỔI LỊCH & NHÂN VIÊN XỬ LÝ =================

  const proposeReschedule: ClinicContextValue['proposeReschedule'] = ({
    slotId,
    proposedDate,
    proposedStartTime,
    reason,
  }) => {
    const slot = state.slots.find((s) => s.id === slotId);
    if (!slot) return { ok: false, error: 'Không tìm thấy khung khám cần đổi.' };

    if (state.activeRole === 'DOCTOR' && slot.doctorId !== currentDoctor.id) {
      return {
        ok: false,
        error: 'Bạn chỉ được phép xem và gửi yêu cầu thay đổi lịch của chính mình.',
      };
    }

    if (slot.pendingRescheduleRequestId) {
      return {
        ok: false,
        error: 'Khung khám này đã có một yêu cầu đổi lịch đang ở trạng thái PENDING.',
      };
    }

    if (isPastDateTime(slot.date, slot.startTime)) {
      return {
        ok: false,
        error: 'Không thể đề xuất thay đổi khung khám đã qua thời điểm bắt đầu.',
      };
    }

    if (!proposedDate || !proposedStartTime) {
      return { ok: false, error: 'Vui lòng chọn ngày và giờ bắt đầu đề xuất.' };
    }

    if (isPastDateTime(proposedDate, proposedStartTime)) {
      return {
        ok: false,
        error: 'Không thể đề xuất chuyển sang thời điểm đã qua so với hiện tại.',
      };
    }

    if (proposedDate === slot.date && proposedStartTime === slot.startTime) {
      return {
        ok: false,
        error: 'Thời gian đề xuất mới phải khác với khung giờ hiện tại.',
      };
    }

    if (!reason.trim()) {
      return { ok: false, error: 'Vui lòng nhập lý do đề xuất thay đổi lịch khám.' };
    }

    const proposedEndTime = addMinutesToTime(proposedStartTime, 30);
    const durCheck = validateFixedDuration30(proposedStartTime, proposedEndTime);
    if (!durCheck.ok) {
      return { ok: false, error: durCheck.error };
    }

    if (slot.bookedCount > MAX_SLOT_CAPACITY) {
      return {
        ok: false,
        error: `Số bệnh nhân hiện tại (${slot.bookedCount}) vượt quá sức chứa tối đa ${MAX_SLOT_CAPACITY}.`,
      };
    }

    const doctor = state.doctors.find((d) => d.id === slot.doctorId);
    const conflict = findDoctorOverlapSlot(
      state.slots,
      slot.doctorId,
      proposedDate,
      proposedStartTime,
      proposedEndTime,
      slot.id
    );
    if (conflict) {
      return {
        ok: false,
        error: `Thời gian đề xuất (${proposedStartTime} - ${proposedEndTime}) bị trùng với khung ${conflict.startTime} - ${conflict.endTime} của bác sĩ.`,
      };
    }

    const bufferViolation = findDoctorBufferViolation(
      state.slots,
      slot.doctorId,
      proposedDate,
      proposedStartTime,
      proposedEndTime,
      DEFAULT_BUFFER_MINUTES,
      slot.id
    );
    if (bufferViolation) {
      return {
        ok: false,
        error: `Thời gian đề xuất vi phạm khoảng đệm ${bufferViolation.requiredGap} phút với khung ${bufferViolation.slot.startTime} - ${bufferViolation.slot.endTime} (chỉ cách ${bufferViolation.actualGap} phút).`,
      };
    }

    const affectedAppointments = state.appointments.filter(
      (a) =>
        a.slotId === slot.id &&
        (a.status === 'BOOKED' || a.status === 'ARRIVED')
    );

    const ts = nowTimestamp();
    const fmt = nowFormatted();
    const reqId = `req-${Date.now()}`;
    const reqCode = `YC-${String(state.rescheduleRequests.length + 1).padStart(3, '0')}`;

    const newRequest: RescheduleRequest = {
      id: reqId,
      code: reqCode,
      doctorId: slot.doctorId,
      sourceSlotId: slot.id,
      oldDate: slot.date,
      oldStartTime: slot.startTime,
      oldEndTime: slot.endTime,
      roomId: slot.roomId,
      proposedDate,
      proposedStartTime,
      proposedEndTime,
      reason: reason.trim(),
      status: 'PENDING',
      createdAt: fmt,
      updatedAt: fmt,
      affectedPatients: affectedAppointments.map((apt) => ({
        appointmentId: apt.id,
        appointmentCode: apt.code,
        patientId: apt.patientId,
        patientCode: apt.patientCode,
        patientName: apt.patientName,
        patientPhone: apt.patientPhone,
        contactStatus: 'NOT_CONTACTED',
      })),
      history: [
        {
          id: `rh-${Date.now()}-1`,
          timestamp: ts,
          actorRole: 'DOCTOR',
          actorName: doctor?.fullName || 'Bác sĩ',
          action: 'Tạo yêu cầu đổi lịch (PENDING)',
          detail: `Đề xuất chuyển khung ${formatDateVN(slot.date)} (${slot.startTime} - ${slot.endTime}) sang ${formatDateVN(proposedDate)} (${proposedStartTime} - ${proposedEndTime}). Lý do: ${reason.trim()}.`,
        },
        {
          id: `rh-${Date.now()}-2`,
          timestamp: ts,
          actorRole: 'SYSTEM',
          actorName: 'Hệ thống MedCare',
          action: 'Tạm ngừng nhận lịch mới tại khung cũ',
          detail: `Giữ nguyên ${affectedAppointments.length} lịch hẹn đã đặt (không tự động dời lịch bệnh nhân) và gửi thông báo tới nhân viên tiếp nhận.`,
        },
      ],
    };

    setState((prev) => ({
      ...prev,
      slots: prev.slots.map((s) =>
        s.id === slot.id ? { ...s, pendingRescheduleRequestId: reqId } : s
      ),
      rescheduleRequests: [newRequest, ...prev.rescheduleRequests],
      notifications: [
        {
          id: `noti-${Date.now()}`,
          title: `Đề xuất đổi lịch mới từ ${doctor?.fullName || 'Bác sĩ'} (${reqCode})`,
          message: `Xin chuyển khung ${slot.startTime} - ${slot.endTime} (${formatDateVN(slot.date)}) sang ${proposedStartTime} - ${proposedEndTime} (${formatDateVN(proposedDate)}). Có ${affectedAppointments.length} bệnh nhân cần liên hệ.`,
          time: 'Vừa xong',
          read: false,
          tone: 'warning',
          targetRole: 'STAFF',
          targetRoute: 'reschedule-requests',
        },
        ...prev.notifications,
      ],
    }));

    showToast(
      `Đã gửi yêu cầu đổi lịch ${reqCode} (PENDING). Khung cũ đã tạm ngừng nhận đặt mới.`
    );
    return { ok: true, request: newRequest };
  };

  const logPatientContactNote: ClinicContextValue['logPatientContactNote'] = (
    requestId,
    appointmentId,
    note
  ) => {
    if (!note.trim()) {
      return { ok: false, error: 'Vui lòng nhập nội dung ghi chú liên hệ.' };
    }
    const req = state.rescheduleRequests.find((r) => r.id === requestId);
    if (!req) return { ok: false, error: 'Không tìm thấy yêu cầu.' };
    const pRow = req.affectedPatients.find((p) => p.appointmentId === appointmentId);
    if (!pRow) return { ok: false, error: 'Không tìm thấy bệnh nhân trong danh sách.' };

    const ts = nowTimestamp();
    const fmt = nowFormatted();
    setState((prev) => ({
      ...prev,
      rescheduleRequests: prev.rescheduleRequests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              updatedAt: fmt,
              affectedPatients: r.affectedPatients.map((p) =>
                p.appointmentId === appointmentId
                  ? {
                      ...p,
                      contactNote: note.trim(),
                      updatedAt: fmt,
                      updatedBy: currentStaff.fullName,
                    }
                  : p
              ),
              history: [
                ...r.history,
                {
                  id: `rh-${Date.now()}`,
                  timestamp: ts,
                  actorRole: 'STAFF',
                  actorName: currentStaff.fullName,
                  action: `Ghi chú liên hệ BN ${pRow.patientName}`,
                  detail: `SĐT ${pRow.patientPhone}: ${note.trim()}`,
                },
              ],
            }
          : r
      ),
    }));
    showToast(`Đã lưu ghi chú liên hệ cho ${pRow.patientName}`, 'info');
    return { ok: true };
  };

  const resolveAffectedPatient: ClinicContextValue['resolveAffectedPatient'] = ({
    requestId,
    appointmentId,
    decision,
    targetSlotId,
    note,
  }) => {
    const req = state.rescheduleRequests.find((r) => r.id === requestId);
    if (!req) return { ok: false, error: 'Không tìm thấy yêu cầu đổi lịch.' };
    if (req.status !== 'PENDING') {
      return { ok: false, error: 'Yêu cầu này đã kết thúc xử lý.' };
    }

    const pRow = req.affectedPatients.find((p) => p.appointmentId === appointmentId);
    if (!pRow) return { ok: false, error: 'Không tìm thấy thông tin bệnh nhân bị ảnh hưởng.' };
    if (pRow.contactStatus !== 'NOT_CONTACTED') {
      return { ok: false, error: 'Bệnh nhân này đã được ghi nhận kết quả xử lý trước đó.' };
    }

    const apt = state.appointments.find((a) => a.id === appointmentId);
    if (!apt) return { ok: false, error: 'Không tìm thấy hồ sơ lịch hẹn.' };

    const sourceSlot = state.slots.find((s) => s.id === req.sourceSlotId);
    const doctor = state.doctors.find((d) => d.id === req.doctorId);

    const ts = nowTimestamp();
    const fmt = nowFormatted();
    const cleanNote = note?.trim();

    let nextSlots = [...state.slots];
    let nextAppointments = [...state.appointments];
    let resolvedSlotId: string | undefined;
    let resolvedSlotSummary: string | undefined;
    let historyAction = '';
    let historyDetail = '';

    if (decision === 'AGREED_MOVE') {
      if (isPastDateTime(req.proposedDate, req.proposedStartTime)) {
        return {
          ok: false,
          error: 'Khung giờ đề xuất đã ở thời điểm quá khứ, không thể chuyển lịch.',
        };
      }

      let proposedSlot = nextSlots.find(
        (s) =>
          s.id !== req.sourceSlotId &&
          s.doctorId === req.doctorId &&
          s.date === req.proposedDate &&
          s.startTime === req.proposedStartTime &&
          s.endTime === req.proposedEndTime
      );

      if (proposedSlot) {
        if (proposedSlot.status !== 'OPEN' || proposedSlot.pendingRescheduleRequestId) {
          return {
            ok: false,
            error: 'Khung giờ đề xuất hiện không mở tiếp nhận.',
          };
        }
        if (proposedSlot.bookedCount >= proposedSlot.capacity) {
          return {
            ok: false,
            error: `Khung giờ đề xuất đã đầy (${proposedSlot.bookedCount}/${proposedSlot.capacity}), không thể chuyển thêm bệnh nhân.`,
          };
        }
      } else {
        const overlap = findDoctorOverlapSlot(
          nextSlots,
          req.doctorId,
          req.proposedDate,
          req.proposedStartTime,
          req.proposedEndTime,
          req.sourceSlotId
        );
        if (overlap) {
          return {
            ok: false,
            error: `Khung đề xuất trùng giờ với khung ${overlap.startTime} - ${overlap.endTime} của bác sĩ.`,
          };
        }
        const bufferViolation = findDoctorBufferViolation(
          nextSlots,
          req.doctorId,
          req.proposedDate,
          req.proposedStartTime,
          req.proposedEndTime,
          DEFAULT_BUFFER_MINUTES,
          req.sourceSlotId
        );
        if (bufferViolation) {
          return {
            ok: false,
            error: `Khung đề xuất vi phạm thời gian đệm ${bufferViolation.requiredGap} phút với khung ${bufferViolation.slot.startTime} - ${bufferViolation.slot.endTime}.`,
          };
        }

        proposedSlot = {
          id: `slot-${Date.now()}`,
          doctorId: req.doctorId,
          roomId: req.roomId,
          date: req.proposedDate,
          startTime: req.proposedStartTime,
          endTime: req.proposedEndTime,
          capacity: DEFAULT_SLOT_CAPACITY,
          bookedCount: 0,
          status: 'OPEN',
          bufferMinutes: DEFAULT_BUFFER_MINUTES,
        };
        nextSlots = [proposedSlot, ...nextSlots];
      }

      const patientOverlap = nextAppointments.find(
        (a) =>
          a.id !== apt.id &&
          a.patientId === apt.patientId &&
          (a.status === 'BOOKED' || a.status === 'ARRIVED') &&
          a.date === proposedSlot!.date &&
          timesOverlap(a.startTime, a.endTime, proposedSlot!.startTime, proposedSlot!.endTime)
      );
      if (patientOverlap) {
        return {
          ok: false,
          error: `Bệnh nhân ${apt.patientName} đã có lịch hẹn ${patientOverlap.code} trùng vào giờ đề xuất (${patientOverlap.startTime} - ${patientOverlap.endTime}). Vui lòng chọn khung khác hoặc hủy theo yêu cầu.`,
        };
      }

      nextSlots = nextSlots.map((s) => {
        if (s.id === req.sourceSlotId) return { ...s, bookedCount: Math.max(0, s.bookedCount - 1) };
        if (s.id === proposedSlot!.id) return { ...s, bookedCount: s.bookedCount + 1 };
        return s;
      });

      nextAppointments = nextAppointments.map((a) =>
        a.id === apt.id
          ? {
              ...a,
              slotId: proposedSlot!.id,
              roomId: proposedSlot!.roomId,
              date: proposedSlot!.date,
              startTime: proposedSlot!.startTime,
              endTime: proposedSlot!.endTime,
              auditTrail: [
                ...a.auditTrail,
                {
                  id: `ev-${Date.now()}`,
                  timestamp: ts,
                  actor: `${currentStaff.fullName} (Nhân viên điều phối)`,
                  action: `Chuyển lịch theo đề xuất BS (${req.code})`,
                  detail: `Đã liên hệ BN (${apt.patientPhone}) đồng ý chuyển từ ${req.oldStartTime}-${req.oldEndTime} (${formatDateVN(req.oldDate)}) sang ${proposedSlot!.startTime}-${proposedSlot!.endTime} (${formatDateVN(proposedSlot!.date)}).${cleanNote ? ` Ghi chú: ${cleanNote}` : ''}`,
                  tone: 'warning',
                },
              ],
            }
          : a
      );

      resolvedSlotId = proposedSlot.id;
      resolvedSlotSummary = `${formatDateVN(proposedSlot.date)} • ${proposedSlot.startTime} - ${proposedSlot.endTime}`;
      historyAction = `BN ${apt.patientName} đồng ý chuyển sang khung đề xuất`;
      historyDetail = `Đã chuyển lịch ${apt.code} (SĐT ${apt.patientPhone}) sang ${resolvedSlotSummary}.${cleanNote ? ` Ghi chú: ${cleanNote}` : ''}`;
    } else if (decision === 'DECLINED_OTHER_SLOT') {
      if (!targetSlotId) {
        return { ok: false, error: 'Vui lòng chọn một khung giờ thay thế khác còn chỗ.' };
      }
      const altSlot = nextSlots.find((s) => s.id === targetSlotId);
      if (!altSlot) {
        return { ok: false, error: 'Không tìm thấy khung giờ thay thế đã chọn.' };
      }
      if (altSlot.id === req.sourceSlotId) {
        return { ok: false, error: 'Không thể chọn lại khung giờ cũ đang đề xuất đổi.' };
      }
      if (isPastDateTime(altSlot.date, altSlot.startTime)) {
        return { ok: false, error: 'Không thể chuyển sang khung giờ đã qua.' };
      }
      if (altSlot.status !== 'OPEN' || altSlot.pendingRescheduleRequestId) {
        return { ok: false, error: 'Khung giờ thay thế hiện không mở tiếp nhận.' };
      }
      if (altSlot.bookedCount >= altSlot.capacity) {
        return {
          ok: false,
          error: `Khung giờ ${altSlot.startTime} - ${altSlot.endTime} đã đủ ${altSlot.capacity} bệnh nhân (ĐÃ ĐẦY).`,
        };
      }

      const patientOverlap = nextAppointments.find(
        (a) =>
          a.id !== apt.id &&
          a.patientId === apt.patientId &&
          (a.status === 'BOOKED' || a.status === 'ARRIVED') &&
          a.date === altSlot.date &&
          timesOverlap(a.startTime, a.endTime, altSlot.startTime, altSlot.endTime)
      );
      if (patientOverlap) {
        return {
          ok: false,
          error: `Bệnh nhân ${apt.patientName} đã có lịch hẹn ${patientOverlap.code} trùng vào khung thay thế này.`,
        };
      }

      const altDoc = state.doctors.find((d) => d.id === altSlot.doctorId);

      nextSlots = nextSlots.map((s) => {
        if (s.id === req.sourceSlotId) return { ...s, bookedCount: Math.max(0, s.bookedCount - 1) };
        if (s.id === altSlot.id) return { ...s, bookedCount: s.bookedCount + 1 };
        return s;
      });

      nextAppointments = nextAppointments.map((a) =>
        a.id === apt.id
          ? {
              ...a,
              slotId: altSlot.id,
              doctorId: altSlot.doctorId,
              specialtyId: altDoc?.specialtyId || a.specialtyId,
              roomId: altSlot.roomId,
              date: altSlot.date,
              startTime: altSlot.startTime,
              endTime: altSlot.endTime,
              auditTrail: [
                ...a.auditTrail,
                {
                  id: `ev-${Date.now()}`,
                  timestamp: ts,
                  actor: `${currentStaff.fullName} (Nhân viên điều phối)`,
                  action: `Chuyển khung thay thế (${req.code})`,
                  detail: `BN không thuận tiện khung đề xuất; đã thống nhất chuyển ${apt.code} sang ${altSlot.startTime}-${altSlot.endTime} (${formatDateVN(altSlot.date)}) với ${altDoc?.fullName || 'Bác sĩ'}.${cleanNote ? ` Ghi chú: ${cleanNote}` : ''}`,
                  tone: 'warning',
                },
              ],
            }
          : a
      );

      resolvedSlotId = altSlot.id;
      resolvedSlotSummary = `${formatDateVN(altSlot.date)} • ${altSlot.startTime} - ${altSlot.endTime} (${altDoc?.code || ''})`;
      historyAction = `BN ${apt.patientName} chuyển sang khung thay thế khác`;
      historyDetail = `Chuyển ${apt.code} (SĐT ${apt.patientPhone}) sang ${resolvedSlotSummary}.${cleanNote ? ` Ghi chú: ${cleanNote}` : ''}`;
    } else {
      // CANCEL_REQUESTED
      const cancelDesc = cleanNote
        ? `Hủy theo yêu cầu bệnh nhân khi đổi lịch (${req.code}): ${cleanNote}`
        : `Bệnh nhân không sắp xếp được lịch mới sau đề xuất đổi giờ (${req.code})`;

      nextSlots = nextSlots.map((s) =>
        s.id === req.sourceSlotId ? { ...s, bookedCount: Math.max(0, s.bookedCount - 1) } : s
      );

      nextAppointments = nextAppointments.map((a) =>
        a.id === apt.id
          ? {
              ...a,
              status: 'CANCELLED',
              cancelReason: cancelDesc,
              auditTrail: [
                ...a.auditTrail,
                {
                  id: `ev-${Date.now()}`,
                  timestamp: ts,
                  actor: `${currentStaff.fullName} (Nhân viên điều phối)`,
                  action: 'Hủy lịch theo yêu cầu bệnh nhân (CANCELLED)',
                  detail: `${cancelDesc}. Hoàn trả 1 chỗ về khung gốc.`,
                  tone: 'error',
                },
              ],
            }
          : a
      );

      resolvedSlotSummary = 'Đã hủy lịch theo yêu cầu';
      historyAction = `BN ${apt.patientName} yêu cầu hủy lịch`;
      historyDetail = `Đã hủy lịch ${apt.code} (SĐT ${apt.patientPhone}) và cập nhật lại chỗ trống.${cleanNote ? ` Ghi chú: ${cleanNote}` : ''}`;
    }

    const updatedAffected = req.affectedPatients.map((p) =>
      p.appointmentId === appointmentId
        ? {
            ...p,
            contactStatus: decision,
            contactNote: cleanNote || p.contactNote,
            resolvedSlotId,
            resolvedSlotSummary,
            updatedAt: fmt,
            updatedBy: currentStaff.fullName,
          }
        : p
    );

    const allResolved = updatedAffected.every((p) => p.contactStatus !== 'NOT_CONTACTED');
    const updatedHistory = [
      ...req.history,
      {
        id: `rh-${Date.now()}`,
        timestamp: ts,
        actorRole: 'STAFF' as const,
        actorName: currentStaff.fullName,
        action: historyAction,
        detail: historyDetail,
      },
      ...(allResolved
        ? [
            {
              id: `rh-${Date.now()}-done`,
              timestamp: ts,
              actorRole: 'SYSTEM' as const,
              actorName: 'Hệ thống MedCare',
              action: 'Hoàn tất yêu cầu đổi lịch (COMPLETED)',
              detail:
                'Toàn bộ bệnh nhân bị ảnh hưởng đã được liên hệ và xử lý xong. Khung cũ đã đóng và gỡ trạng thái chờ.',
            },
          ]
        : []),
    ];

    if (allResolved && sourceSlot) {
      nextSlots = nextSlots.map((s) =>
        s.id === req.sourceSlotId
          ? {
              ...s,
              pendingRescheduleRequestId: undefined,
              status: s.bookedCount === 0 ? 'CLOSED' : s.status,
            }
          : s
      );
    }

    setState((prev) => ({
      ...prev,
      slots: nextSlots,
      appointments: nextAppointments,
      rescheduleRequests: prev.rescheduleRequests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: allResolved ? 'COMPLETED' : 'PENDING',
              updatedAt: fmt,
              affectedPatients: updatedAffected,
              history: updatedHistory,
            }
          : r
      ),
      notifications: allResolved
        ? [
            {
              id: `noti-${Date.now()}`,
              title: `Hoàn tất yêu cầu đổi lịch ${req.code}`,
              message: `Nhân viên ${currentStaff.fullName} đã xử lý xong toàn bộ bệnh nhân cho đề xuất chuyển sang ${req.proposedStartTime} - ${req.proposedEndTime} (${formatDateVN(req.proposedDate)}).`,
              time: 'Vừa xong',
              read: false,
              tone: 'success',
              targetRole: 'DOCTOR',
              targetDoctorId: req.doctorId,
              targetRoute: 'doctor-requests',
            },
            ...prev.notifications,
          ]
        : prev.notifications,
    }));

    showToast(
      allResolved
        ? `Đã xử lý xong toàn bộ bệnh nhân! Yêu cầu ${req.code} chuyển sang COMPLETED.`
        : `Đã cập nhật kết quả liên hệ cho ${apt.patientName} (${doctor?.code || ''}).`
    );
    return { ok: true };
  };

  const completeZeroPatientReschedule: ClinicContextValue['completeZeroPatientReschedule'] = (
    requestId
  ) => {
    const req = state.rescheduleRequests.find((r) => r.id === requestId);
    if (!req) return { ok: false, error: 'Không tìm thấy yêu cầu.' };
    if (req.status !== 'PENDING') {
      return { ok: false, error: 'Yêu cầu không ở trạng thái PENDING.' };
    }
    if (req.affectedPatients.some((p) => p.contactStatus === 'NOT_CONTACTED')) {
      return {
        ok: false,
        error: 'Vẫn còn bệnh nhân chưa được liên hệ xử lý.',
      };
    }

    if (isPastDateTime(req.proposedDate, req.proposedStartTime)) {
      return {
        ok: false,
        error: 'Thời gian đề xuất đã qua, vui lòng từ chối yêu cầu này.',
      };
    }

    let nextSlots = [...state.slots];
    const existingProposed = nextSlots.find(
      (s) =>
        s.id !== req.sourceSlotId &&
        s.doctorId === req.doctorId &&
        s.date === req.proposedDate &&
        s.startTime === req.proposedStartTime &&
        s.endTime === req.proposedEndTime
    );

    if (!existingProposed) {
      const overlap = findDoctorOverlapSlot(
        nextSlots,
        req.doctorId,
        req.proposedDate,
        req.proposedStartTime,
        req.proposedEndTime,
        req.sourceSlotId
      );
      if (overlap) {
        return {
          ok: false,
          error: `Khung đề xuất trùng với khung ${overlap.startTime} - ${overlap.endTime}.`,
        };
      }
      const bufferViolation = findDoctorBufferViolation(
        nextSlots,
        req.doctorId,
        req.proposedDate,
        req.proposedStartTime,
        req.proposedEndTime,
        DEFAULT_BUFFER_MINUTES,
        req.sourceSlotId
      );
      if (bufferViolation) {
        return {
          ok: false,
          error: `Vi phạm thời gian đệm ${bufferViolation.requiredGap} phút với khung ${bufferViolation.slot.startTime} - ${bufferViolation.slot.endTime}.`,
        };
      }

      nextSlots = [
        {
          id: `slot-${Date.now()}`,
          doctorId: req.doctorId,
          roomId: req.roomId,
          date: req.proposedDate,
          startTime: req.proposedStartTime,
          endTime: req.proposedEndTime,
          capacity: DEFAULT_SLOT_CAPACITY,
          bookedCount: 0,
          status: 'OPEN',
          bufferMinutes: DEFAULT_BUFFER_MINUTES,
        },
        ...nextSlots,
      ];
    }

    nextSlots = nextSlots.map((s) =>
      s.id === req.sourceSlotId
        ? { ...s, pendingRescheduleRequestId: undefined, status: 'CLOSED' }
        : s
    );

    const ts = nowTimestamp();
    const fmt = nowFormatted();
    setState((prev) => ({
      ...prev,
      slots: nextSlots,
      rescheduleRequests: prev.rescheduleRequests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'COMPLETED',
              updatedAt: fmt,
              history: [
                ...r.history,
                {
                  id: `rh-${Date.now()}`,
                  timestamp: ts,
                  actorRole: 'STAFF',
                  actorName: currentStaff.fullName,
                  action: 'Phê duyệt & Hoàn tất đổi lịch (COMPLETED)',
                  detail: `Đã đóng khung cũ và mở khung mới ${formatDateVN(req.proposedDate)} (${req.proposedStartTime} - ${req.proposedEndTime}).`,
                },
              ],
            }
          : r
      ),
      notifications: [
        {
          id: `noti-${Date.now()}`,
          title: `Yêu cầu đổi lịch ${req.code} đã hoàn tất`,
          message: `Lịch khám mới ${req.proposedStartTime} - ${req.proposedEndTime} (${formatDateVN(req.proposedDate)}) đã được áp dụng.`,
          time: 'Vừa xong',
          read: false,
          tone: 'success',
          targetRole: 'DOCTOR',
          targetDoctorId: req.doctorId,
          targetRoute: 'doctor-requests',
        },
        ...prev.notifications,
      ],
    }));

    showToast(`Đã hoàn tất yêu cầu đổi lịch ${req.code} (COMPLETED).`);
    return { ok: true };
  };

  const rejectRescheduleRequest: ClinicContextValue['rejectRescheduleRequest'] = (
    requestId,
    rejectionReason
  ) => {
    if (!rejectionReason.trim()) {
      return { ok: false, error: 'Vui lòng nhập lý do từ chối yêu cầu đổi lịch.' };
    }
    const req = state.rescheduleRequests.find((r) => r.id === requestId);
    if (!req) return { ok: false, error: 'Không tìm thấy yêu cầu.' };
    if (req.status !== 'PENDING') {
      return { ok: false, error: 'Chỉ có thể từ chối yêu cầu đang ở trạng thái PENDING.' };
    }
    const alreadyHandledSome = req.affectedPatients.some(
      (p) => p.contactStatus !== 'NOT_CONTACTED'
    );
    if (alreadyHandledSome) {
      return {
        ok: false,
        error:
          'Đã có bệnh nhân được chuyển/hủy trong yêu cầu này nên không thể từ chối toàn bộ yêu cầu.',
      };
    }

    const ts = nowTimestamp();
    const fmt = nowFormatted();
    const cleanReason = rejectionReason.trim();

    setState((prev) => ({
      ...prev,
      slots: prev.slots.map((s) =>
        s.id === req.sourceSlotId ? { ...s, pendingRescheduleRequestId: undefined } : s
      ),
      rescheduleRequests: prev.rescheduleRequests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'REJECTED',
              rejectionReason: cleanReason,
              updatedAt: fmt,
              history: [
                ...r.history,
                {
                  id: `rh-${Date.now()}`,
                  timestamp: ts,
                  actorRole: 'STAFF',
                  actorName: currentStaff.fullName,
                  action: 'Từ chối yêu cầu đổi lịch (REJECTED)',
                  detail: `Lý do: ${cleanReason}. Hệ thống giữ nguyên các lịch đã đặt và mở lại tiếp nhận cho khung cũ.`,
                },
              ],
            }
          : r
      ),
      notifications: [
        {
          id: `noti-${Date.now()}`,
          title: `Yêu cầu đổi lịch ${req.code} bị từ chối`,
          message: `Lý do từ ${currentStaff.fullName}: ${cleanReason}`,
          time: 'Vừa xong',
          read: false,
          tone: 'warning',
          targetRole: 'DOCTOR',
          targetDoctorId: req.doctorId,
          targetRoute: 'doctor-requests',
        },
        ...prev.notifications,
      ],
    }));

    showToast(`Đã từ chối yêu cầu ${req.code} và mở lại khung khám gốc.`, 'info');
    return { ok: true };
  };

  // ================= CHUYÊN KHOA & PHÒNG KHÁM =================

  const upsertSpecialty: ClinicContextValue['upsertSpecialty'] = (input) => {
    const code = input.code.trim().toUpperCase();
    const name = input.name.trim();
    if (!code || !name) {
      return { ok: false, error: 'Mã và tên chuyên khoa không được để trống.' };
    }
    if (input.id) {
      setState((prev) => ({
        ...prev,
        specialties: prev.specialties.map((s) =>
          s.id === input.id
            ? {
                ...s,
                code,
                name,
                description: input.description.trim(),
                icon: input.icon || s.icon,
                status: input.status,
              }
            : s
        ),
      }));
      showToast(`Đã lưu thông tin chuyên khoa: ${name}`);
      return { ok: true };
    }
    if (state.specialties.some((s) => s.code.toUpperCase() === code)) {
      return { ok: false, error: `Mã chuyên khoa ${code} đã tồn tại.` };
    }
    const created: Specialty = {
      id: `spec-${Date.now()}`,
      code,
      name,
      description:
        input.description.trim() ||
        'Chuyên khoa tiếp nhận khám và điều trị tại MedCare.',
      icon: input.icon || 'medical_services',
      status: input.status,
    };
    setState((prev) => ({ ...prev, specialties: [created, ...prev.specialties] }));
    showToast(`Đã thêm chuyên khoa mới: ${name}`);
    return { ok: true };
  };

  const toggleSpecialtyStatus = (id: string) => {
    const target = state.specialties.find((s) => s.id === id);
    if (!target) return;
    const next: ActiveStatus = target.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setState((prev) => ({
      ...prev,
      specialties: prev.specialties.map((s) => (s.id === id ? { ...s, status: next } : s)),
    }));
    showToast(
      `Đã ${next === 'ACTIVE' ? 'kích hoạt' : 'tạm ngừng tiếp nhận'} chuyên khoa: ${target.name}`,
      'info'
    );
  };

  const upsertRoom: ClinicContextValue['upsertRoom'] = (input) => {
    const code = input.code.trim().toUpperCase();
    const name = input.name.trim();
    if (!code || !name) {
      return { ok: false, error: 'Mã và tên phòng khám không được để trống.' };
    }
    if (input.id) {
      setState((prev) => ({
        ...prev,
        rooms: prev.rooms.map((r) =>
          r.id === input.id
            ? { ...r, code, name, location: input.location.trim(), status: input.status }
            : r
        ),
      }));
      showToast(`Đã lưu cấu hình phòng khám: ${code}`);
      return { ok: true };
    }
    if (state.rooms.some((r) => r.code.toUpperCase() === code)) {
      return { ok: false, error: `Mã phòng ${code} đã tồn tại.` };
    }
    const created: ClinicRoom = {
      id: `room-${Date.now()}`,
      code,
      name,
      location: input.location.trim() || 'Tầng 1 • Khu Khám bệnh',
      status: input.status,
    };
    setState((prev) => ({ ...prev, rooms: [created, ...prev.rooms] }));
    showToast(`Đã thêm phòng khám mới: ${code}`);
    return { ok: true };
  };

  const toggleRoomStatus = (id: string) => {
    const target = state.rooms.find((r) => r.id === id);
    if (!target) return;
    const next: ActiveStatus = target.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setState((prev) => ({
      ...prev,
      rooms: prev.rooms.map((r) => (r.id === id ? { ...r, status: next } : r)),
    }));
    showToast(
      `Đã ${next === 'ACTIVE' ? 'mở hoạt động' : 'tạm ngưng'} phòng ${target.code}`,
      'info'
    );
  };

  const resetDemoData = () => {
    const def = getDefaultState();
    setState({
      ...def,
      isAuthenticated: state.isAuthenticated,
      activeRole: state.activeRole,
      activeRoute: state.activeRoute,
    });
    showToast('Đã khôi phục dữ liệu mẫu ban đầu', 'info');
  };

  return (
    <ClinicContext.Provider
      value={{
        isAuthenticated: state.isAuthenticated,
        activeRole: state.activeRole,
        activeRoute: state.activeRoute,
        selectedAppointmentId: state.selectedAppointmentId,
        currentPatient,
        currentStaff,
        currentDoctor,
        currentDoctorAccount,
        patients: state.patients,
        specialties: state.specialties,
        rooms: state.rooms,
        doctors: state.doctors,
        slots: state.slots,
        appointments: state.appointments,
        rescheduleRequests: state.rescheduleRequests,
        pendingRescheduleCount,
        notifications: scopedNotifications,
        toasts,
        conflictingSlotIds,
        navigate,
        login,
        registerPatient,
        logout,
        switchPortalRole,
        showToast,
        dismissToast,
        markAllNotificationsRead,
        bookAppointment,
        rescheduleAppointment,
        cancelAppointment,
        updateAppointmentStatus,
        updatePatientProfile,
        upsertDoctor,
        createSlot,
        updateSlot,
        toggleSlotStatus,
        deleteSlot,
        autoGenerateSlots,
        proposeReschedule,
        logPatientContactNote,
        resolveAffectedPatient,
        completeZeroPatientReschedule,
        rejectRescheduleRequest,
        upsertSpecialty,
        toggleSpecialtyStatus,
        upsertRoom,
        toggleRoomStatus,
        resetDemoData,
      }}
    >
      {children}
    </ClinicContext.Provider>
  );
};

export function useClinic() {
  const ctx = useContext(ClinicContext);
  if (!ctx) throw new Error('useClinic must be used within ClinicProvider');
  return ctx;
}
