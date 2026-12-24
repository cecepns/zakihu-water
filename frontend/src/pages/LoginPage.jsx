import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Lock, User, Eye, EyeOff, Loader2, Download } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { getErrorMessage } from '@/utils/request';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(() => {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  });

  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallPwa = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        toast.success('Zakihu Water sedang diinstall...');
        setDeferredPrompt(null);
      }
      return;
    }

    const isIos = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
    if (isIos) {
      toast('Di iPhone/iPad: tekan ikon Share lalu pilih "Add to Home Screen"', { duration: 5000 });
    } else {
      toast('Buka menu browser (⋮) lalu pilih "Install Aplikasi / Add to Home screen"', { duration: 5000 });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      toast.error('Masukkan username dan password');
      return;
    }
    setLoading(true);
    try {
      const user = await login(username.trim(), password);
      toast.success(`Selamat datang, ${user.name}!`);
      navigate('/');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Login gagal'));
    } finally {
      setLoading(false);
    }
  };

  const quickFill = (u) => {
    setUsername(u);
    setPassword('password123');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-50 via-white to-cyan-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-100 p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <img src="/logo.png" alt="Zakihu Water" className="w-24 h-24 object-contain mb-3" />
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">ZAKIHU WATER</h1>
          <p className="text-xs text-slate-500 mt-1">Sistem Kontrol Depo Air & Absensi Karyawan</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Username</label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username"
                className="w-full h-11 pl-10 pr-4 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                className="w-full h-11 pl-10 pr-10 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
              />
              <button
                type="button"
                onClick={() => setShowPass((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm rounded-xl shadow-md shadow-brand-600/20 flex items-center justify-center gap-2 transition-all disabled:opacity-60"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading ? 'Memproses...' : 'Masuk Aplikasi'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-100">
          <p className="text-[11px] text-slate-500 text-center mb-2.5">Akun Demo Cepat (password: password123)</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => quickFill('pemilik')}
              className="px-3 py-2 text-xs font-semibold rounded-xl bg-sky-50 text-brand-700 hover:bg-sky-100 border border-sky-100 transition-colors"
            >
              Pemilik (Admin)
            </button>
            <button
              type="button"
              onClick={() => quickFill('budi')}
              className="px-3 py-2 text-xs font-semibold rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-100 transition-colors"
            >
              Karyawan (Budi)
            </button>
          </div>
        </div>
      </div>

      {/* Floating PWA Install Button */}
      {!isInstalled && (
        <button
          type="button"
          onClick={handleInstallPwa}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 pl-2.5 pr-4 py-2 bg-white hover:bg-sky-50 text-slate-800 border border-slate-200 rounded-full shadow-lg hover:shadow-xl transition-all group"
        >
          <img src="/logo.png" alt="Logo Zakihu Water" className="w-7 h-7 object-contain shrink-0" />
          <span className="text-xs font-bold text-slate-800">Install Aplikasi</span>
          <Download className="w-3.5 h-3.5 text-brand-600 group-hover:translate-y-0.5 transition-transform" />
        </button>
      )}
    </div>
  );
}
