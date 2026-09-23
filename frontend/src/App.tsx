import React, { useState, useEffect } from 'react';
import { PunchScreen } from './components/kiosk/PunchScreen';
import { PunchSuccessModal } from './components/kiosk/PunchSuccessModal';
import { ChangePinModal } from './components/kiosk/ChangePinModal';
import { AdminLoginModal } from './components/admin/AdminLoginModal';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { DevicePairingScreen } from './components/common/DevicePairingScreen';
import { DeviceAccessRestrictedScreen } from './components/common/DeviceAccessRestrictedScreen';
import { ToastContainer, ToastMessage } from './components/common/Toast';
import { SystemSettings, PunchType, AuthorizedDevice } from './types';
import { api } from './services/api';
import { Loader2 } from 'lucide-react';

export const App: React.FC = () => {
  // Navigation View: 'kiosk' | 'admin'
  const [currentView, setCurrentView] = useState<'kiosk' | 'admin'>('kiosk');

  // Device Security State
  const [isDeviceChecking, setIsDeviceChecking] = useState<boolean>(true);
  const [isDeviceAuthorized, setIsDeviceAuthorized] = useState<boolean>(true);
  const [isRegistrationLocked, setIsRegistrationLocked] = useState<boolean>(false);
  const [currentDevice, setCurrentDevice] = useState<AuthorizedDevice | null>(null);

  // Modals & States
  const [successData, setSuccessData] = useState<{
    formattedTime: string;
    employeeName: string;
    punchType: PunchType;
    shiftDuration?: string;
  } | null>(null);
  const [changePinBadge, setChangePinBadge] = useState<string | null>(null);
  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState<boolean>(false);

  // Settings
  const [settings, setSettings] = useState<SystemSettings | null>(null);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const newToast: ToastMessage = {
      id: Math.random().toString(36).substring(2, 9),
      type,
      message,
    };
    setToasts((prev) => [...prev, newToast]);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Verify device hardware authorization
  const checkDeviceAuth = async () => {
    try {
      const res = await api.verifyDevice();
      setIsDeviceAuthorized(res.data.isAuthorized);
      setCurrentDevice(res.data.device);
      setIsRegistrationLocked(Boolean(res.data.isRegistrationLocked));
    } catch {
      // In case of network delay, fallback to allowed
      setIsDeviceAuthorized(true);
    } finally {
      setIsDeviceChecking(false);
    }
  };

  // Load Settings
  const fetchSettings = async () => {
    try {
      const res = await api.getSettings();
      if (res.data) setSettings(res.data);
    } catch {
      // Backend starting up
    }
  };

  useEffect(() => {
    checkDeviceAuth();
    fetchSettings();

    // Check if URL specifies direct admin entry (e.g. http://localhost:3000/#admin or ?admin=true)
    if (window.location.hash === '#admin' || window.location.search.includes('admin=true')) {
      setIsAdminLoginOpen(true);
    }
  }, [currentView]);

  if (isDeviceChecking) {
    return (
      <div className="min-h-screen bg-[#2A2E35] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-sky-400" />
      </div>
    );
  }

  // If device is not paired and authorization is strictly enforced
  if (!isDeviceAuthorized) {
    if (isRegistrationLocked) {
      return (
        <>
          <ToastContainer toasts={toasts} onDismiss={removeToast} />
          <DeviceAccessRestrictedScreen
            onRetry={checkDeviceAuth}
            onOpenAdminLogin={() => setIsAdminLoginOpen(true)}
          />
          {isAdminLoginOpen && (
            <AdminLoginModal
              onSuccess={() => {
                setIsAdminLoginOpen(false);
                setIsDeviceAuthorized(true);
                setCurrentView('admin');
                addToast('Welcome to Admin Portal.', 'success');
              }}
              onClose={() => setIsAdminLoginOpen(false)}
            />
          )}
        </>
      );
    }

    return (
      <DevicePairingScreen
        onPairedSuccess={() => {
          checkDeviceAuth();
          addToast('Device paired and authorized successfully!', 'success');
        }}
      />
    );
  }

  // Admin button visibility logic:
  // Automatically hide on Network IP address (e.g. 192.168.x.x, 10.x.x.x, tablet LAN connections)
  // Show only on localhost / 127.0.0.1 (Manager PC), when device is paired as ADMIN, or when accessing via #admin
  const isLocalhost =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname === '';

  const isExplicitAdminUrl =
    window.location.hash === '#admin' ||
    window.location.search.includes('admin=true');

  const showAdminButton =
    isExplicitAdminUrl ||
    currentDevice?.deviceRole === 'ADMIN' ||
    (isLocalhost && !window.location.search.includes('kiosk=true') && currentDevice?.deviceRole !== 'KIOSK');

  return (
    <div className="min-h-screen bg-[#2A2E35] selection:bg-[#00A3FF] selection:text-white">
      {/* Toast Notification Container */}
      <ToastContainer toasts={toasts} onDismiss={removeToast} />

      {/* Main View Router */}
      {currentView === 'kiosk' ? (
        successData ? (
          /* Standalone Success Screen (Matches Image 2 with nothing behind it) */
          <PunchSuccessModal
            formattedTime={successData.formattedTime}
            employeeName={successData.employeeName}
            punchType={successData.punchType}
            shiftDuration={successData.shiftDuration}
            durationSeconds={settings?.punchSuccessTimeoutSeconds || 4}
            onDismiss={() => setSuccessData(null)}
          />
        ) : (
          /* Main Terminal Screen (Image 1) */
          <PunchScreen
            companyName={settings?.companyName}
            showAdminButton={showAdminButton}
            onPunchSuccess={(data) => setSuccessData(data)}
            onOpenChangePin={(badge) => setChangePinBadge(badge || '')}
            onOpenAdmin={() => setIsAdminLoginOpen(true)}
          />
        )
      ) : (
        /* Admin Management Portal */
        <AdminDashboard
          onBackToKiosk={() => setCurrentView('kiosk')}
          onShowToast={(msg, type) => addToast(msg, type)}
        />
      )}

      {/* Change PIN Modal (Image 3) */}
      {changePinBadge !== null && (
        <ChangePinModal
          initialBadge={changePinBadge}
          onSuccess={(msg) => {
            addToast(msg, 'success');
            setChangePinBadge(null);
          }}
          onClose={() => setChangePinBadge(null)}
        />
      )}

      {/* Admin Unlock Modal */}
      {isAdminLoginOpen && (
        <AdminLoginModal
          onSuccess={() => {
            setIsAdminLoginOpen(false);
            setCurrentView('admin');
            addToast('Welcome to Admin Portal.', 'success');
          }}
          onClose={() => setIsAdminLoginOpen(false)}
        />
      )}
    </div>
  );
};

export default App;
