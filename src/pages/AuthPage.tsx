import React, { useState } from 'react';
import { useClinic } from '../context/ClinicContext';
import { UserRole } from '../types/clinic';

export const AuthPage: React.FC = () => {
  const { login, registerPatient } = useClinic();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<UserRole>('PATIENT');
  const [username, setUsername] = useState('leminhtuan92');
  const [password, setPassword] = useState('123456');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Register fields
  const [regName, setRegName] = useState('');
  const [regBirthYear, setRegBirthYear] = useState('1995');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');

  const handleRoleChange = (nextRole: UserRole, presetUsername?: string) => {
    setRole(nextRole);
    setErrorMsg('');
    if (nextRole === 'PATIENT') {
      setUsername(presetUsername || 'leminhtuan92');
      setPassword('123456');
    } else if (nextRole === 'DOCTOR') {
      setUsername(presetUsername || 'bs.nguyenvanan');
      setPassword('123456');
    } else {
      setUsername(presetUsername || 'letan.linh');
      setPassword('123456');
    }
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const res = login(role, username, password);
    if (!res.ok) {
      setErrorMsg(res.error || 'Đăng nhập thất bại.');
    }
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const year = parseInt(regBirthYear, 10);
    if (!regName.trim() || !regPhone.trim() || !regEmail.trim() || !regUsername.trim()) {
      setErrorMsg('Vui lòng điền đầy đủ thông tin bắt buộc.');
      return;
    }
    if (Number.isNaN(year) || year < 1900 || year > 2025) {
      setErrorMsg('Năm sinh không hợp lệ (1900 – 2025).');
      return;
    }
    if (!/^0\d{9}$/.test(regPhone.replace(/\s+/g, ''))) {
      setErrorMsg('Số điện thoại phải gồm 10 chữ số (ví dụ: 0912345678).');
      return;
    }
    if (regPassword.length < 4) {
      setErrorMsg('Mật khẩu cần ít nhất 4 ký tự.');
      return;
    }
    if (regPassword !== regConfirm) {
      setErrorMsg('Mật khẩu xác nhận không trùng khớp.');
      return;
    }
    const res = registerPatient({
      fullName: regName,
      birthYear: year,
      phone: regPhone.replace(/\s+/g, ''),
      email: regEmail,
      username: regUsername,
      password: regPassword,
    });
    if (!res.ok) {
      setErrorMsg(res.error || 'Đăng ký không thành công.');
    }
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col p-space-md lg:p-space-xl">
      {/* Top-Left Logo */}
      <div className="flex items-center gap-space-sm self-start mb-space-lg">
        <div className="w-11 h-11 rounded-xl bg-primary text-on-primary flex items-center justify-center shadow-sm">
          <span className="material-symbols-outlined text-[26px]">local_hospital</span>
        </div>
        <div className="flex flex-col">
          <span className="font-headline-sm text-headline-sm text-on-surface font-bold tracking-tight">
            MedCare
          </span>
          <span className="font-label-sm text-label-sm text-on-surface-variant">
            Hệ thống Y tế Thông minh
          </span>
        </div>
      </div>

      {/* Centered Auth Card */}
      <div className="w-full max-w-xl m-auto bg-surface-container-lowest rounded-2xl shadow-lg p-space-lg lg:p-space-xl flex flex-col justify-center">
        {/* Mode Tabs */}
          <div className="flex items-center gap-2 p-1 rounded-xl bg-surface-container-low mb-space-lg">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
              }}
              className={`flex-1 py-2.5 px-4 rounded-lg font-label-lg text-label-lg transition-all ${
                mode === 'login'
                  ? 'bg-surface-container-lowest text-primary font-bold shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg('');
              }}
              className={`flex-1 py-2.5 px-4 rounded-lg font-label-lg text-label-lg transition-all ${
                mode === 'register'
                  ? 'bg-surface-container-lowest text-primary font-bold shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Đăng ký tài khoản mới
            </button>
          </div>

          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="flex flex-col gap-space-md">
              <div>
                <h2 className="font-headline-md text-headline-md text-on-surface">
                  Đăng nhập hệ thống MedCare
                </h2>
                <p className="font-body-md text-body-md text-on-surface-variant mt-1">
                  Chọn vai trò sử dụng để truy cập đúng phân hệ chức năng của bạn.
                </p>
              </div>

              {/* 3-Role Segmented Control */}
              <div className="flex flex-col gap-1.5">
                <label className="font-label-md text-label-md font-semibold text-on-surface">
                  Vai trò truy cập (Phân quyền)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-space-sm">
                  <button
                    type="button"
                    onClick={() => handleRoleChange('PATIENT')}
                    className={`p-3 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                      role === 'PATIENT'
                        ? 'bg-primary-fixed/30 border-primary text-primary ring-1 ring-primary'
                        : 'bg-surface-container-low border-transparent text-on-surface-variant hover:bg-surface-container'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[22px] shrink-0">
                      personal_injury
                    </span>
                    <div className="min-w-0">
                      <p className="font-label-lg text-label-lg font-bold truncate">
                        Người bệnh
                      </p>
                      <p className="font-label-sm text-label-sm opacity-80">PATIENT</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleRoleChange('DOCTOR')}
                    className={`p-3 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                      role === 'DOCTOR'
                        ? 'bg-emerald-50 border-emerald-600 text-emerald-800 ring-1 ring-emerald-600'
                        : 'bg-surface-container-low border-transparent text-on-surface-variant hover:bg-surface-container'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[22px] shrink-0">
                      stethoscope
                    </span>
                    <div className="min-w-0">
                      <p className="font-label-lg text-label-lg font-bold truncate">
                        Bác sĩ
                      </p>
                      <p className="font-label-sm text-label-sm opacity-80">DOCTOR</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleRoleChange('STAFF')}
                    className={`p-3 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                      role === 'STAFF'
                        ? 'bg-secondary-fixed/40 border-secondary text-secondary ring-1 ring-secondary'
                        : 'bg-surface-container-low border-transparent text-on-surface-variant hover:bg-surface-container'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[22px] shrink-0">
                      admin_panel_settings
                    </span>
                    <div className="min-w-0">
                      <p className="font-label-lg text-label-lg font-bold truncate">
                        Nhân viên
                      </p>
                      <p className="font-label-sm text-label-sm opacity-80">STAFF</p>
                    </div>
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-label-md text-label-md font-semibold text-on-surface">
                  Tên đăng nhập
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[20px] text-outline">
                    person
                  </span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={
                      role === 'PATIENT'
                        ? 'Ví dụ: leminhtuan92'
                        : role === 'DOCTOR'
                          ? 'Ví dụ: bs.nguyenvanan hoặc bs.lananh'
                          : 'Ví dụ: letan.linh'
                    }
                    className="w-full h-11 pl-10 pr-4 rounded-xl bg-surface-container-low text-on-surface font-body-md focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-label-md text-label-md font-semibold text-on-surface">
                  Mật khẩu
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[20px] text-outline">
                    lock
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu..."
                    className="w-full h-11 pl-10 pr-11 rounded-xl bg-surface-container-low text-on-surface font-body-md focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface"
                    aria-label="Hiện hoặc ẩn mật khẩu"
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-2 cursor-pointer text-body-sm text-on-surface-variant">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 accent-primary rounded"
                  />
                  <span>Ghi nhớ đăng nhập</span>
                </label>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-error-container text-on-error-container text-body-sm font-medium flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">error</span>
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full h-12 rounded-xl bg-primary hover:bg-primary-container text-on-primary font-label-lg text-label-lg font-bold shadow-md transition-all flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[20px]">login</span>
                <span>Đăng nhập</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="flex flex-col gap-space-sm">
              <div>
                <h2 className="font-headline-sm text-headline-sm text-on-surface">
                  Tạo tài khoản Người bệnh mới
                </h2>
                <div className="mt-2 p-2.5 rounded-lg bg-primary-fixed/30 text-on-primary-fixed text-body-sm flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] text-primary">
                    verified
                  </span>
                  <span>
                    Đăng ký trực tuyến chỉ áp dụng cho vai trò <strong>Người bệnh (PATIENT)</strong>.
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm mt-1">
                <div className="flex flex-col gap-1">
                  <label className="font-label-md text-label-md font-semibold text-on-surface">
                    Họ và tên <span className="text-error">*</span>
                  </label>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-outline">
                      badge
                    </span>
                    <input
                      type="text"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Nguyễn Văn Minh"
                      className="w-full h-10 pl-9 pr-3 rounded-lg bg-surface-container-low text-on-surface font-body-md focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label-md text-label-md font-semibold text-on-surface">
                    Năm sinh <span className="text-error">*</span>
                  </label>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-outline">
                      calendar_today
                    </span>
                    <input
                      type="number"
                      min={1900}
                      max={2025}
                      value={regBirthYear}
                      onChange={(e) => setRegBirthYear(e.target.value)}
                      className="w-full h-10 pl-9 pr-3 rounded-lg bg-surface-container-low text-on-surface font-body-md focus:outline-none focus:ring-2 focus:ring-primary tabular-nums"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label-md text-label-md font-semibold text-on-surface">
                    Số điện thoại <span className="text-error">*</span>
                  </label>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-outline">
                      call
                    </span>
                    <input
                      type="tel"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="0912345678"
                      className="w-full h-10 pl-9 pr-3 rounded-lg bg-surface-container-low text-on-surface font-body-md focus:outline-none focus:ring-2 focus:ring-primary tabular-nums"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label-md text-label-md font-semibold text-on-surface">
                    Email <span className="text-error">*</span>
                  </label>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-outline">
                      mail
                    </span>
                    <input
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="minh.nguyen@gmail.com"
                      className="w-full h-10 pl-9 pr-3 rounded-lg bg-surface-container-low text-on-surface font-body-md focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-label-md text-label-md font-semibold text-on-surface">
                  Tên đăng nhập <span className="text-error">*</span>
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-outline">
                    person
                  </span>
                  <input
                    type="text"
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    placeholder="nguyenvanminh"
                    className="w-full h-10 pl-9 pr-3 rounded-lg bg-surface-container-low text-on-surface font-body-md focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm">
                <div className="flex flex-col gap-1">
                  <label className="font-label-md text-label-md font-semibold text-on-surface">
                    Mật khẩu <span className="text-error">*</span>
                  </label>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-outline">
                      lock
                    </span>
                    <input
                      type="password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Tối thiểu 4 ký tự"
                      className="w-full h-10 pl-9 pr-3 rounded-lg bg-surface-container-low text-on-surface font-body-md focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label-md text-label-md font-semibold text-on-surface">
                    Xác nhận mật khẩu <span className="text-error">*</span>
                  </label>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-outline">
                      lock_reset
                    </span>
                    <input
                      type="password"
                      value={regConfirm}
                      onChange={(e) => setRegConfirm(e.target.value)}
                      placeholder="Nhập lại mật khẩu"
                      className="w-full h-10 pl-9 pr-3 rounded-lg bg-surface-container-low text-on-surface font-body-md focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-error-container text-on-error-container text-body-sm font-medium flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">error</span>
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full h-11 mt-1 rounded-xl bg-primary hover:bg-primary-container text-on-primary font-label-lg text-label-lg font-bold shadow-md transition-all flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[20px]">person_add</span>
                <span>Hoàn tất đăng ký &amp; Đặt lịch ngay</span>
              </button>
            </form>
          )}
      </div>
    </div>
  );
};
