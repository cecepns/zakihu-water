import { useEffect, useState, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Clock,
  MapPin,
  Camera,
  LogIn,
  LogOut,
  FileCheck2,
  Settings,
  CheckCircle2,
  XCircle,
  RefreshCw,
  History,
  ArrowRight,
  Trash2,
} from 'lucide-react';
import { request, getErrorMessage } from '@/utils/request';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { formatDate, formatTimeOnly, toYMD } from '@/utils/format';
import { getHighAccuracyPosition } from '@/utils/gps';
import { compressImageToMaxSize } from '@/utils/compressImage';
import { useAuth } from '@/hooks/useAuth';
import { SelectField } from '@/components/ui/SelectField';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { DepotLocationMap } from '@/components/ui/DepotLocationMap';
import { Modal } from '@/components/ui/Modal';
import { confirmToast } from '@/components/ui/confirmToast';
import { StatusBadge } from '@/components/ui/StatusBadge';

const REQUEST_TYPE_OPTIONS = [
  { value: 'koreksi_gps', label: 'Koreksi Kendala GPS / Internet' },
  { value: 'koreksi_masuk', label: 'Koreksi Jam Masuk' },
  { value: 'koreksi_pulang', label: 'Koreksi Jam Pulang' },
  { value: 'izin', label: 'Pengajuan Izin' },
  { value: 'sakit', label: 'Pengajuan Sakit' },
];

const STATUS_OPTIONS = [
  { value: 'hadir', label: 'Hadir' },
  { value: 'terlambat', label: 'Terlambat' },
  { value: 'izin', label: 'Izin' },
  { value: 'sakit', label: 'Sakit' },
  { value: 'koreksi', label: 'Koreksi' },
];

const WORK_DAYS_OPTIONS = [
  { value: 'senin-sabtu', label: 'Senin - Sabtu' },
  { value: 'senin-minggu', label: 'Senin - Minggu' },
  { value: 'senin-jumat', label: 'Senin - Jumat' },
];

const calcDistanceMeters = (lat1, lon1, lat2, lon2) => {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
};

export function AttendancePage() {
  const { isOwner } = useAuth();
  const [now, setNow] = useState(new Date());
  const [activeTab, setActiveTab] = useState('absensi');

  const [todayData, setTodayData] = useState(null);

  // Camera + GPS Modal state
  const [clockModal, setClockModal] = useState(null); // 'in' | 'out' | null
  const [gps, setGps] = useState({ lat: null, lng: null, accuracy: null, distance: null, loading: false, error: '' });
  const [detectingDepotGps, setDetectingDepotGps] = useState(false);
  const [depotGpsAccuracy, setDepotGpsAccuracy] = useState(null);
  const [capturedBlob, setCapturedBlob] = useState(null);
  const [capturedSizeKB, setCapturedSizeKB] = useState(0);
  const [previewUrl, setPreviewUrl] = useState('');
  const [clockNotes, setClockNotes] = useState('');
  const [submittingClock, setSubmittingClock] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  // Correction / Leave Request state
  const [requests, setRequests] = useState([]);
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const [reqEmployee, setReqEmployee] = useState(null);
  const [reqForm, setReqForm] = useState({
    request_type: 'koreksi_gps',
    request_date: toYMD(new Date()),
    requested_time: '08:00',
    reason: '',
  });
  const [reqPhoto, setReqPhoto] = useState(null);

  // Settings state (Owner)
  const [settingsForm, setSettingsForm] = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);

  // Live clock
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const loadToday = useCallback(async () => {
    try {
      const res = await request.get(API_ENDPOINTS.ATTENDANCE.TODAY);
      setTodayData(res.data);
      if (res.data?.settings) {
        setSettingsForm(res.data.settings);
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }, []);

  const loadRequests = useCallback(async () => {
    try {
      const res = await request.get(API_ENDPOINTS.ATTENDANCE.REQUESTS, { limit: 50 });
      setRequests(res.data || []);
    } catch {
      setRequests([]);
    }
  }, []);

  useEffect(() => {
    loadToday();
    loadRequests();
  }, [loadToday, loadRequests]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
  }, []);

  const fetchGps = useCallback(async () => {
    setGps((g) => ({ ...g, loading: true, error: '' }));
    try {
      const pos = await getHighAccuracyPosition({ maxWaitMs: 3500, targetAccuracy: 15 });
      const depotLat = Number(todayData?.settings?.latitude || -6.2);
      const depotLng = Number(todayData?.settings?.longitude || 106.8166667);
      const distance = calcDistanceMeters(pos.latitude, pos.longitude, depotLat, depotLng);
      setGps({
        lat: pos.latitude,
        lng: pos.longitude,
        accuracy: pos.accuracy,
        distance,
        loading: false,
        error: '',
      });
    } catch (err) {
      setGps({
        lat: null,
        lng: null,
        accuracy: null,
        distance: null,
        loading: false,
        error: `Gagal mendeteksi GPS (${err.message}). Gunakan Koreksi Absensi jika bermasalah.`,
      });
    }
  }, [todayData]);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      // Fallback file input tetap tersedia
    }
  };

  const openClockModal = (type) => {
    setClockModal(type);
    setCapturedBlob(null);
    setCapturedSizeKB(0);
    setPreviewUrl('');
    setClockNotes('');
    fetchGps();
    setTimeout(() => startCamera(), 150);
  };

  const closeClockModal = () => {
    stopCamera();
    setClockModal(null);
  };

  const processSelfieFile = async (fileOrBlob) => {
    try {
      const compressed = await compressImageToMaxSize(fileOrBlob, 300);
      setCapturedBlob(compressed);
      setCapturedSizeKB(Math.round(compressed.size / 1024));
      setPreviewUrl(URL.createObjectURL(compressed));
      stopCamera();
    } catch (err) {
      toast.error(`Gagal mengompres foto: ${err.message}`);
    }
  };

  const captureSelfie = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    canvas.toBlob(
      async (blob) => {
        if (blob) {
          await processSelfieFile(blob);
        }
      },
      'image/jpeg',
      0.9
    );
  };

  const handleFallbackFile = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      await processSelfieFile(file);
    }
  };

  const handleClockSubmit = async (e) => {
    e.preventDefault();
    if (!gps.lat || !gps.lng) {
      toast.error('Koordinat GPS belum terdeteksi');
      return;
    }
    if (!capturedBlob) {
      toast.error('Ambil foto selfie terlebih dahulu');
      return;
    }
    setSubmittingClock(true);
    try {
      const fd = new FormData();
      fd.append('latitude', gps.lat);
      fd.append('longitude', gps.lng);
      fd.append('notes', clockNotes);
      fd.append('photo', capturedBlob, 'selfie.jpg');

      const endpoint = clockModal === 'in' ? API_ENDPOINTS.ATTENDANCE.CLOCK_IN : API_ENDPOINTS.ATTENDANCE.CLOCK_OUT;
      await request.post(endpoint, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success(clockModal === 'in' ? 'Absen masuk berhasil dicatat!' : 'Absen pulang berhasil dicatat!');
      closeClockModal();
      loadToday();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmittingClock(false);
    }
  };

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    if (isOwner && !reqEmployee?.value) {
      toast.error('Pilih karyawan yang akan dikoreksi / diberi izin');
      return;
    }
    if (!reqForm.reason.trim()) {
      toast.error('Alasan wajib diisi');
      return;
    }
    try {
      const fd = new FormData();
      if (isOwner && reqEmployee?.value) {
        fd.append('user_id', reqEmployee.value);
      }
      fd.append('request_type', reqForm.request_type);
      fd.append('request_date', reqForm.request_date);
      fd.append('requested_time', reqForm.requested_time);
      fd.append('reason', reqForm.reason);
      if (reqPhoto) fd.append('photo', reqPhoto);

      const res = await request.post(API_ENDPOINTS.ATTENDANCE.REQUESTS, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(res.message || 'Pengajuan koreksi / izin berhasil dikirim');
      setReqModalOpen(false);
      setReqEmployee(null);
      setReqForm({ request_type: 'koreksi_gps', request_date: toYMD(new Date()), requested_time: '08:00', reason: '' });
      setReqPhoto(null);
      loadRequests();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleReviewRequest = async (id, status) => {
    try {
      await request.put(API_ENDPOINTS.ATTENDANCE.REVIEW_REQUEST(id), { status });
      toast.success(status === 'approved' ? 'Pengajuan disetujui' : 'Pengajuan ditolak');
      loadRequests();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDeleteRequest = (r) => {
    confirmToast({
      title: 'Hapus Pengajuan Izin / Koreksi?',
      message: `Pengajuan ${r.request_type.replace('_', ' ')} oleh ${r.employee_name} akan dihapus.`,
      onConfirm: async () => {
        try {
          await request.delete(API_ENDPOINTS.ATTENDANCE.DELETE_REQUEST(r.id));
          toast.success('Pengajuan berhasil dihapus');
          loadRequests();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await request.put(API_ENDPOINTS.SETTINGS, settingsForm);
      toast.success('Pengaturan absensi & lokasi depo disimpan');
      loadToday();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingSettings(false);
    }
  };

  const setCurrentDepotGps = async () => {
    setDetectingDepotGps(true);
    try {
      const pos = await getHighAccuracyPosition({ maxWaitMs: 4000, targetAccuracy: 12 });
      setSettingsForm((s) => ({
        ...s,
        latitude: pos.latitude,
        longitude: pos.longitude,
      }));
      setDepotGpsAccuracy(pos.accuracy);
      toast.success(`Koordinat GPS presisi berhasil dideteksi (±${pos.accuracy}m)`);
    } catch (err) {
      toast.error(`Gagal membaca GPS: ${err.message}`);
    } finally {
      setDetectingDepotGps(false);
    }
  };

  const loadEmployeeOptions = async (inputValue) => {
    try {
      const res = await request.get(API_ENDPOINTS.EMPLOYEES.LIST, { search: inputValue, limit: 20 });
      return (res.data || []).map((u) => ({ value: u.id, label: `${u.name} (${u.position})` }));
    } catch {
      return [];
    }
  };

  const todayRecord = todayData?.today;
  const settings = todayData?.settings;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-[#0B3B8C] flex items-center gap-2">
            <Clock className="w-5 h-5 text-brand-600 shrink-0" />
            Absensi Karyawan
          </h2>
          <p className="text-xs text-slate-500">
            Radius {settings?.radius_meters || 150}m di area {settings?.depot_name || 'Depo Zakihu Water'}
          </p>
        </div>
        <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
          <Link
            to="/riwayat-absensi"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl shadow-xs"
          >
            <History className="w-4 h-4 text-brand-600 shrink-0" />
            <span className="truncate">Riwayat</span>
          </Link>
          <button
            type="button"
            onClick={() => setReqModalOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold rounded-xl shadow-sm"
          >
            <FileCheck2 className="w-4 h-4 shrink-0" />
            <span className="truncate">{isOwner ? 'Koreksi / Izin' : 'Izin / Koreksi'}</span>
          </button>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className={`grid ${isOwner ? 'grid-cols-3' : 'grid-cols-2'} sm:inline-flex p-1 bg-slate-200/70 rounded-2xl gap-1 no-print`}>
        {[
          { id: 'absensi', label: 'Absen Hari Ini' },
          { id: 'koreksi', label: `Izin (${requests.filter((r) => r.status === 'pending').length})` },
          ...(isOwner ? [{ id: 'pengaturan', label: 'Pengaturan' }] : []),
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all text-center truncate ${
              activeTab === tab.id
                ? 'bg-white text-[#0B3B8C] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'absensi' && (
        <>
          {/* Live Clock & Clock-in / Clock-out Card matching brainstorming mockup */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-100 shadow-xs no-print">
            <div className="text-center mb-5">
              <p className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight font-mono">
                {now.toLocaleTimeString('id-ID', { hour12: false })}
              </p>
              <p className="text-sm font-semibold text-slate-600 mt-1">
                {now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2 mb-4">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900">Status Kehadiran</p>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {String(settings?.work_start_time || '08:00').slice(0, 5)}–{String(settings?.work_end_time || '17:00').slice(0, 5)} • {settings?.depot_name || 'Depo Zakihu Water'}
                </p>
              </div>
              <div className="shrink-0">
                <StatusBadge
                  status={todayRecord?.status || 'hadir'}
                  label={todayRecord ? todayRecord.status.toUpperCase() : 'SIAP ABSEN'}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-4">
              <button
                type="button"
                disabled={!!todayRecord?.clock_in_time}
                onClick={() => openClockModal('in')}
                className="p-4 sm:p-5 rounded-2xl border-2 border-emerald-200 bg-emerald-50/70 hover:bg-emerald-50 disabled:opacity-60 disabled:cursor-not-allowed flex flex-col items-center gap-1.5 transition-all"
              >
                <LogIn className="w-6 h-6 sm:w-7 sm:h-7 text-emerald-600" />
                <span className="text-xs sm:text-sm font-extrabold text-slate-900">ABSEN MASUK</span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700">
                  {todayRecord?.clock_in_time ? formatTimeOnly(todayRecord.clock_in_time) : 'Belum absen'}
                </span>
              </button>

              <button
                type="button"
                disabled={!todayRecord?.clock_in_time || !!todayRecord?.clock_out_time}
                onClick={() => openClockModal('out')}
                className="p-4 sm:p-5 rounded-2xl border-2 border-amber-200 bg-amber-50/70 hover:bg-amber-50 disabled:opacity-60 disabled:cursor-not-allowed flex flex-col items-center gap-1.5 transition-all"
              >
                <LogOut className="w-6 h-6 sm:w-7 sm:h-7 text-amber-600" />
                <span className="text-xs sm:text-sm font-extrabold text-slate-900">ABSEN PULANG</span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-700">
                  {todayRecord?.clock_out_time ? formatTimeOnly(todayRecord.clock_out_time) : 'Belum absen'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
              <div>
                <p className="text-slate-500">Hadir Bulan Ini</p>
                <p className="text-base font-extrabold text-slate-900">{todayData?.monthStats?.present || 0} hari</p>
              </div>
              <div>
                <p className="text-slate-500">Terlambat</p>
                <p className="text-base font-extrabold text-amber-600">{todayData?.monthStats?.late || 0} kali</p>
              </div>
              <div>
                <p className="text-slate-500">Izin</p>
                <p className="text-base font-extrabold text-sky-600">{todayData?.monthStats?.leave || 0} hari</p>
              </div>
            </div>
          </div>

          {/* Link Card to Dedicated Attendance History Page */}
          <Link
            to="/riwayat-absensi"
            className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs hover:border-brand-200 hover:shadow-md transition-all flex items-center justify-between group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-sky-50 text-brand-600">
                <History className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Rekap & Riwayat Kehadiran Karyawan</h3>
                <p className="text-xs text-slate-500">Lihat riwayat lengkap, foto selfie, titik GPS, dan export Excel/PDF</p>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-brand-600 group-hover:translate-x-1 transition-all" />
          </Link>
        </>
      )}

      {activeTab === 'koreksi' && (
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs space-y-3">
          <h3 className="text-base font-bold text-slate-900">Daftar Pengajuan Izin & Koreksi Absensi</h3>
          {requests.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">Belum ada pengajuan koreksi atau izin.</p>
          ) : (
            <div className="space-y-3">
              {requests.map((r) => (
                <div key={r.id} className="p-4 rounded-xl border border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">{r.employee_name}</span>
                      <StatusBadge status={r.status} />
                      <span className="text-xs font-semibold text-brand-700 uppercase">{r.request_type.replace('_', ' ')}</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      Tanggal: <strong>{formatDate(r.request_date)}</strong> {r.requested_time ? `• Jam: ${r.requested_time.slice(0, 5)}` : ''}
                    </p>
                    <p className="text-xs text-slate-700 mt-1">Alasan: {r.reason}</p>
                  </div>
                  {isOwner && r.status === 'pending' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleReviewRequest(r.id, 'approved')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Setujui
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewRequest(r.id, 'rejected')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-rose-600 text-white rounded-lg hover:bg-rose-700"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Tolak
                      </button>
                    </div>
                  )}
                  {isOwner && r.status !== 'pending' && (
                    <button
                      type="button"
                      onClick={() => handleDeleteRequest(r)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-lg shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'pengaturan' && isOwner && settingsForm && (
        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-100 shadow-xs max-w-2xl">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-4">
            <Settings className="w-4 h-4 text-brand-600" />
            Pengaturan Absensi & Lokasi Depo Zakihu Water
          </h3>
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Jam Masuk Kerja</label>
                <input
                  type="time"
                  value={String(settingsForm.work_start_time || '08:00').slice(0, 5)}
                  onChange={(e) => setSettingsForm((s) => ({ ...s, work_start_time: e.target.value }))}
                  className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Jam Pulang Kerja</label>
                <input
                  type="time"
                  value={String(settingsForm.work_end_time || '17:00').slice(0, 5)}
                  onChange={(e) => setSettingsForm((s) => ({ ...s, work_end_time: e.target.value }))}
                  className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Toleransi Keterlambatan (Menit)</label>
                <input
                  type="number"
                  value={settingsForm.late_tolerance_minutes}
                  onChange={(e) => setSettingsForm((s) => ({ ...s, late_tolerance_minutes: Number(e.target.value) }))}
                  className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <SelectField
                label="Hari Kerja"
                options={WORK_DAYS_OPTIONS}
                value={settingsForm.work_days}
                onChange={(v) => setSettingsForm((s) => ({ ...s, work_days: v }))}
              />
            </div>

            <div className="p-4 rounded-xl bg-sky-50 border border-sky-100 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-sky-900">Titik Koordinat GPS & Radius Depo</span>
                  <p className="text-[11px] text-sky-700">
                    Klik peta atau geser marker biru jika hasil GPS kurang akurat
                    {depotGpsAccuracy !== null && ` • Akurasi GPS terakhir: ±${depotGpsAccuracy}m`}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={detectingDepotGps}
                  onClick={setCurrentDepotGps}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white rounded-lg disabled:opacity-60 shrink-0"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  {detectingDepotGps ? 'Mengunci GPS...' : 'Ambil GPS Presisi'}
                </button>
              </div>

              <DepotLocationMap
                latitude={settingsForm.latitude}
                longitude={settingsForm.longitude}
                radiusMeters={settingsForm.radius_meters}
                editable
                height="300px"
                onChange={({ latitude, longitude }) =>
                  setSettingsForm((s) => ({ ...s, latitude, longitude }))
                }
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Latitude</label>
                  <input
                    type="number"
                    step="0.0000001"
                    value={settingsForm.latitude}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, latitude: e.target.value }))}
                    className="w-full h-10 px-3 text-xs bg-white border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Longitude</label>
                  <input
                    type="number"
                    step="0.0000001"
                    value={settingsForm.longitude}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, longitude: e.target.value }))}
                    className="w-full h-10 px-3 text-xs bg-white border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Radius Maks (Meter)</label>
                  <input
                    type="number"
                    min="10"
                    value={settingsForm.radius_meters}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, radius_meters: Number(e.target.value) }))}
                    className="w-full h-10 px-3 text-xs bg-white border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="w-full h-11 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-xl"
            >
              {savingSettings ? 'Menyimpan...' : 'Tetapkan Pengaturan Absensi'}
            </button>
          </form>
        </div>
      )}

      {/* Clock-In / Clock-Out GPS + Selfie Modal */}
      <Modal
        open={!!clockModal}
        onClose={closeClockModal}
        title={clockModal === 'in' ? 'Absen Masuk (GPS + Selfie)' : 'Absen Pulang (GPS + Selfie)'}
      >
        <form onSubmit={handleClockSubmit} className="space-y-4">
          {/* GPS Status + Mini Map */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-brand-600" />
                Deteksi Lokasi GPS Presisi
              </span>
              <button type="button" onClick={fetchGps} className="text-brand-600 font-semibold inline-flex items-center gap-1">
                <RefreshCw className={`w-3 h-3 ${gps.loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
            {gps.loading ? (
              <p className="text-slate-500">Mengunci koordinat GPS presisi tinggi...</p>
            ) : gps.error ? (
              <p className="text-rose-600 font-medium">{gps.error}</p>
            ) : gps.lat ? (
              <>
                <p className={gps.distance <= (settings?.radius_meters || 150) ? 'text-emerald-700 font-medium' : 'text-rose-600 font-medium'}>
                  Jarak ke Depo: <strong>{gps.distance}m</strong> (Maks {settings?.radius_meters || 150}m) • Akurasi: ±{gps.accuracy ?? '-'}m
                </p>
                <DepotLocationMap
                  latitude={settings?.latitude || -6.2}
                  longitude={settings?.longitude || 106.8166667}
                  radiusMeters={settings?.radius_meters || 150}
                  editable={false}
                  height="160px"
                  userLocation={{ lat: gps.lat, lng: gps.lng }}
                />
              </>
            ) : null}
          </div>

          {/* Camera / Selfie */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600">Foto Selfie Kehadiran *</label>
            {previewUrl ? (
              <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-black">
                <img src={previewUrl} alt="Selfie" className="w-full h-56 object-cover" />
                <span className="absolute bottom-3 left-3 px-2.5 py-1 text-[11px] font-semibold bg-black/70 text-white rounded-lg">
                  Terkompres: {capturedSizeKB} KB
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCapturedBlob(null);
                    setCapturedSizeKB(0);
                    setPreviewUrl('');
                    startCamera();
                  }}
                  className="absolute bottom-3 right-3 px-3 py-1.5 text-xs font-semibold bg-white/90 text-slate-800 rounded-lg shadow"
                >
                  Ambil Ulang
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="rounded-2xl overflow-hidden bg-slate-900 relative">
                  <video ref={videoRef} autoPlay playsInline muted className="w-full h-56 object-cover" />
                  <button
                    type="button"
                    onClick={captureSelfie}
                    className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold rounded-full shadow-lg"
                  >
                    <Camera className="w-4 h-4" />
                    Ambil Foto Selfie
                  </button>
                </div>
                <label className="block text-center text-[11px] text-slate-500 cursor-pointer hover:text-brand-600">
                  Atau unggah foto kamera HP secara manual
                  <input type="file" accept="image/*" capture="user" onChange={handleFallbackFile} className="hidden" />
                </label>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Catatan (Opsional)</label>
            <input
              type="text"
              value={clockNotes}
              onChange={(e) => setClockNotes(e.target.value)}
              placeholder="Contoh: Shift pagi siap operasional"
              className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={closeClockModal} className="px-4 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">
              Batal
            </button>
            <button
              type="submit"
              disabled={submittingClock}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-xl disabled:opacity-60"
            >
              {submittingClock ? 'Mengirim...' : 'Kirim Absensi'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Correction / Leave Modal */}
      <Modal
        open={reqModalOpen}
        onClose={() => setReqModalOpen(false)}
        title={isOwner ? 'Koreksi / Izin Absensi Karyawan' : 'Pengajuan Koreksi Absensi / Izin'}
      >
        <form onSubmit={handleSubmitRequest} className="space-y-4">
          {isOwner && (
            <SelectField
              label="Pilih Karyawan"
              loadOptions={loadEmployeeOptions}
              value={reqEmployee}
              onChange={setReqEmployee}
              placeholder="Cari & pilih karyawan..."
              required
            />
          )}
          <SelectField
            label="Jenis Pengajuan"
            options={REQUEST_TYPE_OPTIONS}
            value={reqForm.request_type}
            onChange={(v) => setReqForm((f) => ({ ...f, request_type: v }))}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <DatePickerField
              label="Tanggal"
              value={reqForm.request_date}
              onChange={(v) => setReqForm((f) => ({ ...f, request_date: v }))}
              required
            />
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Jam (Untuk Koreksi)</label>
              <input
                type="time"
                value={reqForm.requested_time}
                onChange={(e) => setReqForm((f) => ({ ...f, requested_time: e.target.value }))}
                className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Alasan / Kronologi *</label>
            <textarea
              rows="3"
              value={reqForm.reason}
              onChange={(e) => setReqForm((f) => ({ ...f, reason: e.target.value }))}
              placeholder="Contoh: GPS error / sinyal internet di depo sedang gangguan"
              className="w-full p-3 text-sm border border-slate-200 rounded-xl"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Bukti Foto (Opsional)</label>
            <input
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) {
                  const compressed = await compressImageToMaxSize(file, 300);
                  setReqPhoto(compressed);
                } else {
                  setReqPhoto(null);
                }
              }}
              className="text-xs text-slate-600"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setReqModalOpen(false)} className="px-4 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">Batal</button>
            <button type="submit" className="px-5 py-2.5 text-xs font-semibold text-white bg-brand-600 rounded-xl">Kirim Pengajuan</button>
          </div>
        </form>
      </Modal>

    </div>
  );
}
