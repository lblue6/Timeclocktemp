import React, { useState, useEffect } from 'react';
import { PunchScreen } from './components/kiosk/PunchScreen';
import { PunchSuccessModal } from './components/kiosk/PunchSuccessModal';
import { ChangePinModal } from './components/kiosk/ChangePinModal';
import { AdminLoginModal } from './components/admin/AdminLoginModal';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { DevicePairingScreen } from './components/common/DevicePairingScreen';
import { DeviceAccessRestrictedScreen } from './components/common/DeviceAccessRestrictedScreen';
import { ToastContainer, ToastMessage } from './components/common/Toast';
import { AdminSession, SystemSettings, PunchType } from './types';
import { api } from './services/api';
import { Loader2 } from 'lucide-react';

const DEFAULT_CORPORATE_SESSION: AdminSession = {
  id: 0,
  username: 'corporate',
  displayName: 'Corporate HQ Admin (Itasca)',
  role: 'CORPORATE_ADMIN',
  branchId: null,
  branchCode: null,
  branchName: null,
};

export const App: React.FC = () => {
  // Navigation View: 'kiosk' | 'admin' (defaults to 'admin' mode as requested)
  const [currentView, setCurrentView] = useState<'kiosk' | 'admin'>('admin');
  const [adminSession, setAdminSession] = useState<AdminSession>(() => {
    try {
      const saved = sessionStorage.getItem('surestaff_admin_session');
      if (saved) return JSON.parse(saved) as AdminSession;
    } catch {
      // Fallback to default corporate session
    }
    return DEFAULT_CORPORATE_SESSION;
  });

  // Device Security State
  const [isDeviceChecking, setIsDeviceChecking] = useState<boolean>(true);
  const [isDeviceAuthorized, setIsDeviceAuthorized] = useState<boolean>(true);
  const [isRegistrationLocked, setIsRegistrationLocked] = useState<boolean>(false);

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
      setIsRegistrationLocked(Boolean(res.data.isRegistrationLocked));
    } catch {
      // In case of network delay, fallback to allowed
      setIsDeviceAuthorized(true);
    } finally {
      setIsDeviceChecking(false);
    }
  };

  // Refresh settings helper to keep companyName and config synchronized
  const refreshSettings = async () => {
    try {
      const res = await api.getSettings();
      if (res.data) {
        setSettings(res.data);
      }
    } catch {
      // Ignore transient errors
    }
  };

  // Initial load: Verify device and fetch initial system settings
  useEffect(() => {
    const initialize = async () => {
      await checkDeviceAuth();
      try {
        const res = await api.getSettings();
        if (res.data) {
          setSettings(res.data);
          const isExplicitAdminUrl =
            window.location.hash === '#admin' ||
            window.location.search.includes('admin=true');

          if (isExplicitAdminUrl) {
            setCurrentView('admin');
            setIsAdminLoginOpen(true);
          } else if (res.data.operatingMode === 'kiosk') {
            setCurrentView('kiosk');
          } else {
            setCurrentView('admin');
          }
        }
      } catch {
        // Backend starting up
      }
    };

    initialize();

    // Listen for live settings updates (e.g. companyName change) across tabs & devices
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel('timeclock_sync');
      channel.onmessage = (event) => {
        if (event.data?.type === 'SETTINGS_UPDATED' && event.data?.settings) {
          setSettings(event.data.settings);
        } else {
          refreshSettings();
        }
      };
    } catch {
      // Ignore if BroadcastChannel is unsupported
    }

    let eventSource: EventSource | null = null;
    try {
      eventSource = new EventSource('/api/events');
      eventSource.addEventListener('SETTINGS_UPDATED', () => {
        refreshSettings();
      });
    } catch {
      // Ignore SSE errors
    }

    return () => {
      channel?.close();
      eventSource?.close();
    };
  }, []);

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
          <DeviceAccessRestrictedScreen onRetry={checkDeviceAuth} />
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

  // In Kiosk terminal mode, the Admin Portal button is always available
  // and protected by the Master Admin PIN modal.
  const showAdminButton = true;

  return (
    <div className="min-h-screen bg-[#2A2E35] selection:bg-[#a00032] selection:text-white">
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
            punchSoundEnabled={settings?.punchSound !== false}
            onPunchSuccess={(data) => setSuccessData(data)}
            onOpenChangePin={(badge) => setChangePinBadge(badge || '')}
            onOpenAdmin={() => setIsAdminLoginOpen(true)}
          />
        )
      ) : (
        /* Admin Management Portal */
        <AdminDashboard
          adminSession={adminSession}
          onBackToKiosk={() => setCurrentView('kiosk')}
          onSwitchRole={() => setIsAdminLoginOpen(true)}
          onShowToast={(msg, type) => addToast(msg, type)}
          onSettingsUpdated={(updated) => setSettings(updated)}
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

      {/* Admin Unlock / 3-Tier Role Switcher Modal */}
      {isAdminLoginOpen && (
        <AdminLoginModal
          onSuccess={(session) => {
            setAdminSession(session);
            try {
              sessionStorage.setItem('surestaff_admin_session', JSON.stringify(session));
            } catch {
              // Ignore storage quota errors
            }
            setIsAdminLoginOpen(false);
            setCurrentView('admin');
            const scopeLabel =
              session.role === 'BRANCH_MANAGER' && session.branchName
                ? `${session.displayName} (${session.branchCode} — ${session.branchName})`
                : session.displayName;
            addToast(`Signed in as ${scopeLabel}.`, 'success');
          }}
          onEnterEmployeeMode={() => {
            setIsAdminLoginOpen(false);
            setCurrentView('kiosk');
            addToast('Switched to Employee Punch Terminal mode.', 'info');
          }}
          onClose={() => setIsAdminLoginOpen(false)}
        />
      )}
    </div>
  );
};

export default App;
